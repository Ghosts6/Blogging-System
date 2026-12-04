import logging
from typing import List, Literal, Optional

from django.db.models import Count, Prefetch, Q
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel, Field

from service.api.deps import (
    article_out,
    get_current_user,
    get_optional_user,
    read_image_upload,
    user_out,
)
from service.models import Article, Category, Comment
from service.schemas import ArticleSerializer, CommentSerializer
from service.tasks import send_comment_notification_email

logger = logging.getLogger(__name__)
router = APIRouter()


class ArticleCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content: str
    tags: str = Field(default="", max_length=255)
    status: Optional[Literal["draft", "published"]] = None
    categories: Optional[List[int]] = None


class CommentCreate(BaseModel):
    content: str = Field(min_length=1)


def _article_queryset():
    return (
        Article.objects.select_related("author__profile")
        .prefetch_related(Prefetch("categories", queryset=Category.objects.order_by("name")))
        .annotate(comment_count=Count("comments", distinct=True))
    )


def _apply_payload(article: Article, payload: ArticleCreate):
    article.title = payload.title
    article.content = payload.content
    article.tags = payload.tags
    if payload.status is not None:
        article.status = payload.status
    article.save()
    if payload.categories is not None:
        categories = list(Category.objects.filter(id__in=payload.categories))
        if len(categories) != len(set(payload.categories)):
            raise HTTPException(status_code=400, detail="One or more categories do not exist")
        article.categories.set(categories)


def _get_own_article(article_id: int, user) -> Article:
    try:
        return Article.objects.get(id=article_id, author=user)
    except Article.DoesNotExist:
        raise HTTPException(status_code=404, detail="Article not found")


@router.get("/articles/", response_model=List[ArticleSerializer])
def list_articles(
    response: Response,
    author: Optional[str] = None,
    category: Optional[str] = None,
    tags: Optional[str] = None,
    search: Optional[str] = None,
    status: Optional[Literal["draft", "published"]] = None,
    sort: Literal["oldest", "newest"] = "oldest",
    skip: int = Query(0, ge=0),
    limit: int = Query(10, ge=1, le=100),
    user=Depends(get_optional_user),
):
    """List articles. `status=draft` only ever returns the signed-in user's own drafts.

    The total number of matches (before pagination) is returned in the `X-Total-Count` header.
    """
    articles = _article_queryset()
    if author:
        articles = articles.filter(author__username=author)
    if category:
        articles = articles.filter(categories__name=category)
    if tags:
        articles = articles.filter(tags__icontains=tags)
    if search:
        articles = articles.filter(Q(title__icontains=search) | Q(content__icontains=search))
    if status == "draft":
        if user is None:
            raise HTTPException(status_code=401, detail="Sign in to see drafts")
        articles = articles.filter(status="draft", author=user)
    elif status:
        articles = articles.filter(status=status)

    ordering = ("-published_date", "-id") if sort == "newest" else ("published_date", "id")
    articles = articles.distinct().order_by(*ordering)

    response.headers["X-Total-Count"] = str(articles.count())
    return [article_out(a) for a in articles[skip : skip + limit]]


@router.post("/articles/", response_model=ArticleSerializer)
def create_article(article: ArticleCreate, user=Depends(get_current_user)):
    new_article = Article(author=user)
    _apply_payload(new_article, article)
    return article_out(_article_queryset().get(id=new_article.id))


@router.get("/articles/{article_id}/", response_model=ArticleSerializer)
def get_article(article_id: int):
    try:
        return article_out(_article_queryset().get(id=article_id))
    except Article.DoesNotExist:
        raise HTTPException(status_code=404, detail="Article not found")


@router.put("/articles/{article_id}/", response_model=ArticleSerializer)
def update_article(article_id: int, article: ArticleCreate, user=Depends(get_current_user)):
    existing_article = _get_own_article(article_id, user)
    _apply_payload(existing_article, article)
    return article_out(_article_queryset().get(id=existing_article.id))


@router.delete("/articles/{article_id}/")
def delete_article(article_id: int, user=Depends(get_current_user)):
    article = _get_own_article(article_id, user)
    if article.cover_image:
        article.cover_image.delete(save=False)
    article.delete()
    return {"message": "Article deleted successfully"}


@router.post("/articles/{article_id}/cover/", response_model=ArticleSerializer)
def upload_cover(article_id: int, file: UploadFile = File(...), user=Depends(get_current_user)):
    article = _get_own_article(article_id, user)
    image = read_image_upload(file)
    if article.cover_image:
        article.cover_image.delete(save=False)
    article.cover_image.save(image.name, image, save=True)
    return article_out(_article_queryset().get(id=article.id))


@router.delete("/articles/{article_id}/cover/", response_model=ArticleSerializer)
def delete_cover(article_id: int, user=Depends(get_current_user)):
    article = _get_own_article(article_id, user)
    if article.cover_image:
        article.cover_image.delete(save=True)
    return article_out(_article_queryset().get(id=article.id))


def _comment_out(comment: Comment) -> CommentSerializer:
    return CommentSerializer(
        id=comment.id,
        article_id=comment.article_id,
        user=user_out(comment.user),
        content=comment.content,
        created_at=comment.created_at,
    )


@router.post("/articles/{article_id}/comments/", response_model=CommentSerializer)
def create_comment(article_id: int, comment: CommentCreate, user=Depends(get_current_user)):
    try:
        article = Article.objects.select_related("author").get(id=article_id)
    except Article.DoesNotExist:
        raise HTTPException(status_code=404, detail="Article not found")
    new_comment = Comment.objects.create(article=article, user=user, content=comment.content)
    try:
        send_comment_notification_email.delay(article.author.email, article.title)
    except Exception:  # A broker outage must not prevent commenting.
        logger.exception("Could not queue comment notification for article %s", article.id)
    return _comment_out(new_comment)


@router.get("/articles/{article_id}/comments/", response_model=List[CommentSerializer])
def list_comments(article_id: int):
    if not Article.objects.filter(id=article_id).exists():
        raise HTTPException(status_code=404, detail="Article not found")
    comments = (
        Comment.objects.filter(article_id=article_id)
        .select_related("user__profile")
        .order_by("created_at", "id")
    )
    return [_comment_out(c) for c in comments]


@router.delete("/articles/{article_id}/comments/{comment_id}/")
def delete_comment(article_id: int, comment_id: int, user=Depends(get_current_user)):
    """Delete a comment. Allowed for the comment's author and the article's author."""
    try:
        comment = Comment.objects.select_related("article").get(id=comment_id, article_id=article_id)
    except Comment.DoesNotExist:
        raise HTTPException(status_code=404, detail="Comment not found")
    if user.id not in (comment.user_id, comment.article.author_id):
        raise HTTPException(status_code=403, detail="You cannot delete this comment")
    comment.delete()
    return {"message": "Comment deleted successfully"}

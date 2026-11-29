from collections import Counter
from typing import List

from django.db.models import Count, Q
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from service.api.deps import get_current_user
from service.models import Article, Category
from service.schemas import CategorySerializer, TagSerializer

router = APIRouter()


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


def _clean_name(name: str, exclude_id: int = None) -> str:
    name = name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Category name cannot be empty")
    duplicates = Category.objects.filter(name__iexact=name)
    if exclude_id is not None:
        duplicates = duplicates.exclude(id=exclude_id)
    if duplicates.exists():
        raise HTTPException(status_code=400, detail="A category with this name already exists")
    return name


@router.post("/categories/", response_model=CategorySerializer)
def create_category(category: CategoryCreate, user=Depends(get_current_user)):
    new_category = Category.objects.create(name=_clean_name(category.name))
    return CategorySerializer(id=new_category.id, name=new_category.name, article_count=0)


@router.get("/categories/", response_model=List[CategorySerializer])
def list_categories():
    """All categories, each with the number of *published* articles it contains."""
    categories = Category.objects.annotate(
        article_count=Count("article", filter=Q(article__status="published"), distinct=True)
    ).order_by("name")
    return [CategorySerializer.model_validate(c) for c in categories]


@router.put("/categories/{category_id}/", response_model=CategorySerializer)
def update_category(category_id: int, category: CategoryCreate, user=Depends(get_current_user)):
    try:
        existing_category = Category.objects.get(id=category_id)
    except Category.DoesNotExist:
        raise HTTPException(status_code=404, detail="Category not found")
    existing_category.name = _clean_name(category.name, exclude_id=category_id)
    existing_category.save()
    return CategorySerializer(id=existing_category.id, name=existing_category.name)


@router.delete("/categories/{category_id}/", response_model=dict)
def delete_category(category_id: int, user=Depends(get_current_user)):
    try:
        category = Category.objects.get(id=category_id)
    except Category.DoesNotExist:
        raise HTTPException(status_code=404, detail="Category not found")
    category.delete()
    return {"message": "Category deleted successfully"}


@router.get("/tags/", response_model=List[TagSerializer])
def list_tags(limit: int = Query(30, ge=1, le=200)):
    """Most used tags across published articles (tags are stored comma separated)."""
    counter = Counter()
    for raw in Article.objects.filter(status="published").exclude(tags="").values_list("tags", flat=True):
        for tag in {t.strip().lower() for t in raw.split(",") if t.strip()}:
            counter[tag] += 1
    return [TagSerializer(name=name, count=count) for name, count in counter.most_common(limit)]

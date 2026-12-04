"""Shared helpers for the FastAPI routers: auth dependencies, output builders, uploads."""

import io
import uuid
from typing import Optional

from django.conf import settings
from django.core.files.base import ContentFile
from fastapi import Depends, HTTPException, UploadFile
from fastapi.security import OAuth2PasswordBearer
from PIL import Image, UnidentifiedImageError
from rest_framework.authtoken.models import Token

from service.schemas import ArticleSerializer, CategorySerializer, UserSerializer

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login")
optional_oauth2_scheme = OAuth2PasswordBearer(tokenUrl="login", auto_error=False)

MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp", "GIF": "gif"}


def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        return Token.objects.select_related("user").get(key=token).user
    except Token.DoesNotExist:
        raise HTTPException(status_code=401, detail="Invalid token")


def get_optional_user(token: Optional[str] = Depends(optional_oauth2_scheme)):
    if not token:
        return None
    try:
        return Token.objects.select_related("user").get(key=token).user
    except Token.DoesNotExist:
        return None


def media_url(field) -> Optional[str]:
    """Return the public URL of an ImageField value, or None when empty."""
    if not field:
        return None
    return f"{settings.MEDIA_URL}{field.name}"


def user_out(user) -> UserSerializer:
    """Public representation of a user (no email: it is private data)."""
    profile = getattr(user, "profile", None)
    return UserSerializer(
        id=user.id,
        username=user.username,
        avatar=media_url(profile.profile_picture) if profile else None,
    )


def article_out(article) -> ArticleSerializer:
    comment_count = getattr(article, "comment_count", None)
    if comment_count is None:
        comment_count = article.comments.count()
    return ArticleSerializer(
        id=article.id,
        title=article.title,
        content=article.content,
        author=user_out(article.author),
        published_date=article.published_date,
        tags=article.tags,
        status=article.status,
        categories=[CategorySerializer(id=c.id, name=c.name) for c in article.categories.all()],
        cover_image=media_url(article.cover_image),
        comment_count=comment_count,
    )


def read_image_upload(file: UploadFile) -> ContentFile:
    """Validate an uploaded image (size + real image content) and return it with a safe name."""
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image must be 5 MB or smaller")
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
            fmt = img.format
    except (UnidentifiedImageError, OSError, SyntaxError):
        raise HTTPException(status_code=400, detail="File is not a valid image")
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise HTTPException(status_code=400, detail="Supported formats: JPEG, PNG, WEBP, GIF")
    return ContentFile(data, name=f"{uuid.uuid4().hex}.{ALLOWED_IMAGE_FORMATS[fmt]}")

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, field_serializer

from service.models import CustomUser


class UserSerializer(BaseModel):
    """Public user info. Email is intentionally excluded (see ProfileSerializer for /me)."""

    id: int
    username: str
    avatar: Optional[str] = None


class CategorySerializer(BaseModel):
    id: int
    name: str
    article_count: Optional[int] = None

    model_config = {"from_attributes": True}


class ArticleSerializer(BaseModel):
    id: int
    title: str
    content: str
    author: UserSerializer
    published_date: datetime
    tags: Optional[str] = None
    status: str = "draft"
    categories: List[CategorySerializer] = []
    cover_image: Optional[str] = None
    comment_count: int = 0

    model_config = {"from_attributes": True}


class FAQSerializer(BaseModel):
    id: int
    question: str
    answer: str
    created_by: UserSerializer

    model_config = {"from_attributes": True}

    @field_serializer("created_by")
    def serialize_created_by(self, created_by, _info):
        if isinstance(created_by, CustomUser):
            return UserSerializer(id=created_by.id, username=created_by.username)
        return created_by


class CommentSerializer(BaseModel):
    id: int
    article_id: int
    user: UserSerializer
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ProfileSerializer(BaseModel):
    """Public profile page data."""

    id: int
    username: str
    first_name: str = ""
    last_name: str = ""
    bio: str = ""
    website: str = ""
    avatar: Optional[str] = None
    date_joined: datetime
    article_count: int = 0


class MeSerializer(ProfileSerializer):
    """Private data for the signed-in user."""

    email: str = ""


class TagSerializer(BaseModel):
    name: str
    count: int

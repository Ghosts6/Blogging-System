import logging
import secrets

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import URLValidator, validate_email
from django.utils import timezone
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from rest_framework.authtoken.models import Token

from service.api.deps import get_current_user, media_url, read_image_upload
from service.models import Article, Profile
from service.schemas import MeSerializer, ProfileSerializer
from service.tasks import send_password_reset_email

logger = logging.getLogger(__name__)
router = APIRouter()
User = get_user_model()


class UserCreate(BaseModel):
    username: str = Field(min_length=1, max_length=150)
    email: str
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class PasswordReset(BaseModel):
    username: str
    new_password: str


class PasswordResetRequest(BaseModel):
    email: str


class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str


class PasswordChange(BaseModel):
    current_password: str
    new_password: str


class ProfileUpdate(BaseModel):
    email: str | None = None
    first_name: str | None = Field(default=None, max_length=150)
    last_name: str | None = Field(default=None, max_length=150)
    bio: str | None = None
    website: str | None = Field(default=None, max_length=200)


def _check_password(password: str, user=None):
    try:
        validate_password(password, user=user)
    except ValidationError as e:
        raise HTTPException(status_code=400, detail=" ".join(e.messages))


def _profile(user) -> Profile:
    profile, _ = Profile.objects.get_or_create(user=user)
    return profile


def _profile_data(user) -> dict:
    profile = _profile(user)
    return dict(
        id=user.id,
        username=user.username,
        first_name=user.first_name,
        last_name=user.last_name,
        bio=profile.bio,
        website=profile.website,
        avatar=media_url(profile.profile_picture),
        date_joined=user.date_joined,
        article_count=Article.objects.filter(author=user, status="published").count(),
    )


def _me_out(user) -> MeSerializer:
    return MeSerializer(**_profile_data(user), email=user.email)


@router.post("/signup/")
def create_user(user: UserCreate):
    username = user.username.strip()
    if User.objects.filter(username__iexact=username).exists():
        raise HTTPException(status_code=400, detail="Username already exists")
    try:
        validate_email(user.email)
    except ValidationError:
        raise HTTPException(status_code=400, detail="Enter a valid email address")
    if User.objects.filter(email__iexact=user.email).exists():
        raise HTTPException(status_code=400, detail="An account with this email already exists")
    _check_password(user.password, User(username=username, email=user.email))
    User.objects.create_user(username=username, email=user.email, password=user.password)
    return {"message": "User created successfully"}


@router.post("/login/")
def login(form_data: UserLogin):
    try:
        user = authenticate(username=form_data.username, password=form_data.password)
        if not user:
            raise HTTPException(status_code=400, detail="Invalid credentials")
        token, _ = Token.objects.get_or_create(user=user)
        return {"access_token": token.key, "token_type": "bearer"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/logout/")
def logout(user=Depends(get_current_user)):
    Token.objects.filter(user=user).delete()
    return {"message": "Logged out"}


@router.post("/password_reset/")
def reset_password(data: PasswordReset, current_user=Depends(get_current_user)):
    """Set a new password for the signed-in user (requires a valid token for that same user)."""
    try:
        user = User.objects.get(username=data.username)
    except User.DoesNotExist:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only change your own password")
    _check_password(data.new_password, user)
    user.set_password(data.new_password)
    user.save()
    return {"message": "Password updated successfully"}


@router.post("/password-reset-request/")
def password_reset_request(data: PasswordResetRequest):
    user = User.objects.filter(email__iexact=data.email).order_by("id").first()
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    token = secrets.token_urlsafe(32)
    user.password_reset_token = token
    user.password_reset_token_created_at = timezone.now()
    user.save()
    try:
        send_password_reset_email.delay(user.email, token)
    except Exception:
        logger.exception("Could not queue password reset email for user %s", user.id)
    response = {"message": "Password reset instructions have been sent to your email"}
    if settings.PASSWORD_RESET_EXPOSE_TOKEN:
        # Development/demo only: there is no real mail server configured.
        response["token"] = token
    return response


@router.post("/password-reset-confirm/")
def password_reset_confirm(data: PasswordResetConfirm):
    try:
        user = User.objects.get(password_reset_token=data.token)
    except User.DoesNotExist:
        raise HTTPException(status_code=404, detail="User not found")
    if user.password_reset_token_created_at is None:
        raise HTTPException(status_code=400, detail="Invalid token")
    time_diff = timezone.now() - user.password_reset_token_created_at
    if time_diff.total_seconds() > 3600:
        raise HTTPException(status_code=400, detail="Token expired")
    _check_password(data.new_password, user)
    user.set_password(data.new_password)
    user.password_reset_token = None
    user.password_reset_token_created_at = None
    user.save()
    Token.objects.filter(user=user).delete()  # sign out everywhere
    return {"message": "Password updated successfully"}


@router.get("/me/", response_model=MeSerializer)
def get_me(user=Depends(get_current_user)):
    return _me_out(user)


@router.put("/me/", response_model=MeSerializer)
def update_me(data: ProfileUpdate, user=Depends(get_current_user)):
    profile = _profile(user)
    if data.email is not None and data.email != user.email:
        try:
            validate_email(data.email)
        except ValidationError:
            raise HTTPException(status_code=400, detail="Enter a valid email address")
        if User.objects.filter(email__iexact=data.email).exclude(id=user.id).exists():
            raise HTTPException(status_code=400, detail="An account with this email already exists")
        user.email = data.email
    if data.website:
        try:
            URLValidator(schemes=["http", "https"])(data.website)
        except ValidationError:
            raise HTTPException(status_code=400, detail="Website must be a valid http(s) URL")
    for field in ("first_name", "last_name"):
        value = getattr(data, field)
        if value is not None:
            setattr(user, field, value.strip())
    if data.bio is not None:
        profile.bio = data.bio
    if data.website is not None:
        profile.website = data.website
    user.save()
    profile.save()
    return _me_out(user)


@router.post("/me/avatar/", response_model=MeSerializer)
def upload_avatar(file: UploadFile = File(...), user=Depends(get_current_user)):
    profile = _profile(user)
    image = read_image_upload(file)
    if profile.profile_picture:
        profile.profile_picture.delete(save=False)
    profile.profile_picture.save(image.name, image, save=True)
    return _me_out(user)


@router.delete("/me/avatar/", response_model=MeSerializer)
def delete_avatar(user=Depends(get_current_user)):
    profile = _profile(user)
    if profile.profile_picture:
        profile.profile_picture.delete(save=True)
    return _me_out(user)


@router.post("/me/password/")
def change_password(data: PasswordChange, user=Depends(get_current_user)):
    """Change password; returns a fresh token (all other sessions are signed out)."""
    if not user.check_password(data.current_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    _check_password(data.new_password, user)
    user.set_password(data.new_password)
    user.save()
    Token.objects.filter(user=user).delete()
    token = Token.objects.create(user=user)
    return {"message": "Password updated successfully", "access_token": token.key, "token_type": "bearer"}


@router.get("/users/{username}/", response_model=ProfileSerializer)
def get_user_profile(username: str):
    try:
        user = User.objects.get(username=username, is_active=True)
    except User.DoesNotExist:
        raise HTTPException(status_code=404, detail="User not found")
    return ProfileSerializer(**_profile_data(user))

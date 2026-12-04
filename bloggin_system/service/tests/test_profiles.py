import io

import pytest
from django.contrib.auth import authenticate, get_user_model
from PIL import Image
from rest_framework.authtoken.models import Token

User = get_user_model()


def _png_bytes():
    buf = io.BytesIO()
    Image.new("RGB", (4, 4), "red").save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.django_db(transaction=True)
def test_get_me(auth_client, test_user):
    response = auth_client.get("/me/")
    assert response.status_code == 200
    data = response.json()
    assert data["username"] == "testuser"
    assert data["email"] == "test@example.com"
    assert data["avatar"] is None


@pytest.mark.django_db(transaction=True)
def test_get_me_requires_auth(client):
    assert client.get("/me/").status_code == 401


@pytest.mark.django_db(transaction=True)
def test_update_me(auth_client, test_user):
    response = auth_client.put("/me/", json={
        "first_name": "Ada",
        "bio": "Writes about engines.",
        "website": "https://example.com",
    })
    assert response.status_code == 200
    data = response.json()
    assert data["first_name"] == "Ada"
    assert data["bio"] == "Writes about engines."
    assert data["website"] == "https://example.com"


@pytest.mark.django_db(transaction=True)
def test_update_me_rejects_bad_website(auth_client):
    response = auth_client.put("/me/", json={"website": "javascript:alert(1)"})
    assert response.status_code == 400


@pytest.mark.django_db(transaction=True)
def test_public_profile_hides_email(client, test_user):
    response = client.get("/users/testuser/")
    assert response.status_code == 200
    assert "email" not in response.json()
    assert client.get("/users/nobody-here/").status_code == 404


@pytest.mark.django_db(transaction=True)
def test_avatar_upload_and_delete(auth_client, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    response = auth_client.post("/me/avatar/", files={"file": ("a.png", _png_bytes(), "image/png")})
    assert response.status_code == 200
    avatar = response.json()["avatar"]
    assert avatar.startswith("/media/profile_pics/") and avatar.endswith(".png")

    response = auth_client.delete("/me/avatar/")
    assert response.status_code == 200
    assert response.json()["avatar"] is None


@pytest.mark.django_db(transaction=True)
def test_avatar_upload_rejects_non_image(auth_client, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    response = auth_client.post("/me/avatar/", files={"file": ("x.png", b"not an image", "image/png")})
    assert response.status_code == 400


@pytest.mark.django_db(transaction=True)
def test_change_password_rotates_token(auth_client, auth_token):
    response = auth_client.post("/me/password/", json={"current_password": "wrong", "new_password": "x12345678"})
    assert response.status_code == 400

    response = auth_client.post("/me/password/", json={
        "current_password": "testpassword",
        "new_password": "brandnewpass1",
    })
    assert response.status_code == 200
    new_token = response.json()["access_token"]
    assert new_token != auth_token
    assert not Token.objects.filter(key=auth_token).exists()
    assert authenticate(username="testuser", password="brandnewpass1") is not None


@pytest.mark.django_db(transaction=True)
def test_logout_revokes_token(auth_client, auth_token):
    assert auth_client.post("/logout/").status_code == 200
    assert not Token.objects.filter(key=auth_token).exists()
    assert auth_client.get("/me/").status_code == 401


@pytest.mark.django_db(transaction=True)
def test_password_reset_request_hides_token_by_default(client, test_user, settings):
    settings.PASSWORD_RESET_EXPOSE_TOKEN = False
    response = client.post("/password-reset-request/", json={"email": "test@example.com"})
    assert response.status_code == 200
    assert "token" not in response.json()

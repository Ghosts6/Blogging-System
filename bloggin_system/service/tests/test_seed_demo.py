import pytest
from django.contrib.auth import authenticate, get_user_model
from django.core.management import call_command

from service.management.commands.seed_demo import COMMENTS, DEMO_PASSWORD, STORIES, USERS
from service.models import Article, Comment

User = get_user_model()


@pytest.fixture
def media(settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)


@pytest.mark.django_db
def test_seed_demo_creates_content_idempotently(media):
    call_command("seed_demo", "--reset")
    call_command("seed_demo")
    call_command("seed_demo")
    demo = User.objects.filter(username__in=[u[0] for u in USERS])
    assert demo.count() == len(USERS)
    assert Article.objects.filter(author__in=demo).count() == len(STORIES)
    assert Comment.objects.filter(user__in=demo).count() == len(COMMENTS)
    assert authenticate(username="kia", password=DEMO_PASSWORD) is not None
    assert all(u.profile.profile_picture for u in demo)


@pytest.mark.django_db
def test_seed_demo_never_touches_real_users(media):
    call_command("seed_demo", "--reset")
    User.objects.filter(username="kia").delete()
    real = User.objects.create_user(username="kia", email="kia@real.example", password="real-password-1")
    call_command("seed_demo")
    call_command("seed_demo", "--reset")
    real.refresh_from_db()
    assert authenticate(username="kia", password="real-password-1") is not None
    assert not Article.objects.filter(author=real).exists()
    assert not User.objects.filter(username="lucia").exists()


def _fake_unsplash(mocker, fail=False):
    """Mock the Unsplash API: photo metadata, the image itself and the download ping."""
    import io as _io

    import requests
    from PIL import Image

    buf = _io.BytesIO()
    Image.new("RGB", (16, 9), "teal").save(buf, "JPEG")

    def fake_get(url, *args, **kwargs):
        resp = mocker.Mock()
        resp.raise_for_status = mocker.Mock()
        if fail:
            resp.raise_for_status.side_effect = requests.HTTPError("403 rate limited")
        if url.startswith("https://api.unsplash.com/photos/"):
            photo_id = url.rsplit("/", 1)[-1]
            resp.json.return_value = {
                "urls": {"raw": f"https://images.unsplash.com/{photo_id}?ixid=x"},
                "links": {"download_location": f"https://api.unsplash.com/photos/{photo_id}/download"},
                "user": {"name": "Jane Doe", "links": {"html": "https://unsplash.com/@jane"}},
            }
        resp.headers = {"Content-Type": "image/jpeg"}
        resp.content = buf.getvalue()
        return resp

    return mocker.patch("service.management.commands.seed_demo.requests.get", side_effect=fake_get)


@pytest.mark.django_db
def test_seed_demo_uses_unsplash_photos_with_credit(media, mocker, monkeypatch):
    from service.management.commands.seed_demo import UNSPLASH_PHOTOS

    call_command("seed_demo", "--reset")
    monkeypatch.setenv("UNSPLASH_ACCESS_KEY", "test-key")
    fake = _fake_unsplash(mocker)
    call_command("seed_demo")

    title, photo_id = next(iter(UNSPLASH_PHOTOS.items()))
    article = Article.objects.get(title=title)
    assert f"unsplash-{photo_id}" in article.cover_image.name
    assert article.content.rstrip().endswith("on [Unsplash](https://unsplash.com/?utm_source=blogging_system_demo&utm_medium=referral)._")
    assert "Jane Doe" in article.content
    # every API call carries the access key
    api_calls = [c for c in fake.call_args_list if c.args[0].startswith("https://api.unsplash.com")]
    assert api_calls and all(c.kwargs["headers"]["Authorization"] == "Client-ID test-key" for c in api_calls)

    # Re-running doesn't download again and keeps exactly one credit line
    fake.reset_mock()
    call_command("seed_demo")
    assert fake.call_count == 0
    article.refresh_from_db()
    assert article.content.count("Cover photo by") == 1


@pytest.mark.django_db
def test_seed_demo_falls_back_to_generated_covers(media, mocker, monkeypatch):
    call_command("seed_demo", "--reset")
    monkeypatch.setenv("UNSPLASH_ACCESS_KEY", "test-key")
    _fake_unsplash(mocker, fail=True)
    call_command("seed_demo")
    published = Article.objects.filter(author__username__in=[u[0] for u in USERS], status="published")
    assert all(a.cover_image and "demo-cover-" in a.cover_image.name for a in published)
    assert not any("Cover photo by" in a.content for a in published)

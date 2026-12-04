import os
import django
from django.apps import apps

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "bloggin_system.settings")
if not apps.ready:
    django.setup()

from django.conf import settings
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from service.api import articles, users, categories, faqs

app = FastAPI(
    title="Blogging System API",
    description="Articles, comments, categories, FAQs and user profiles.",
    version="2.0.0",
)

if settings.CORS_ALLOWED_ORIGINS_API:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ALLOWED_ORIGINS_API,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Total-Count"],
    )

app.include_router(users.router, tags=["Users"])
app.include_router(articles.router, tags=["Articles"])
app.include_router(categories.router, tags=["Categories"])
app.include_router(faqs.router, tags=["FAQs"])

# Uploaded cover images and avatars
app.mount(settings.MEDIA_URL.rstrip("/"), StaticFiles(directory=settings.MEDIA_ROOT), name="media")

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/diagnostics")
def diagnostics():
    import sys
    from service.models import Article, CustomUser, Comment
    return {
        "django_version": django.get_version(),
        "python_version": sys.version,
        "article_count": Article.objects.count(),
        "user_count": CustomUser.objects.count(),
        "comment_count": Comment.objects.count(),
    }

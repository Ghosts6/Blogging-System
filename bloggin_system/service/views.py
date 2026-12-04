from django.conf import settings
from django.shortcuts import redirect


def home_view(request):
    return redirect(settings.FRONTEND_URL)

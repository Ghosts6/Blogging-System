import pytest
from django.core.management import call_command

from service.management.commands.seed_faqs import DEFAULT_FAQS, TEAM_USERNAME
from service.models import FAQ


@pytest.mark.django_db
def test_seed_faqs_is_idempotent():
    FAQ.objects.filter(created_by__username=TEAM_USERNAME).delete()
    call_command("seed_faqs")
    call_command("seed_faqs")
    assert FAQ.objects.filter(created_by__username=TEAM_USERNAME).count() == len(DEFAULT_FAQS)


@pytest.mark.django_db
def test_seed_faqs_updates_answers_and_keeps_user_faqs(test_user):
    call_command("seed_faqs")
    question, answer = DEFAULT_FAQS[0]
    FAQ.objects.filter(question=question, created_by__username=TEAM_USERNAME).update(answer="outdated")
    user_faq = FAQ.objects.create(question=question, answer="my own answer", created_by=test_user)

    call_command("seed_faqs")

    assert FAQ.objects.get(question=question, created_by__username=TEAM_USERNAME).answer == answer
    user_faq.refresh_from_db()
    assert user_faq.answer == "my own answer"


@pytest.mark.django_db
def test_team_account_cannot_sign_in():
    from django.contrib.auth import get_user_model

    call_command("seed_faqs")
    team = get_user_model().objects.get(username=TEAM_USERNAME)
    assert not team.has_usable_password()

"""Create (or refresh) the built-in help FAQs.

Safe to run repeatedly: entries are matched by question, so re-running updates the
answers instead of duplicating them, and FAQs written by users are never touched.
"""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from service.models import FAQ, Profile

TEAM_USERNAME = "blogging-team"

# Answers support Markdown (rendered by the web UI).
DEFAULT_FAQS = [
    # --- Getting started ---
    (
        "How do I create an account?",
        "1. Click **Create account** in the sidebar (on a phone, tap **Sign in** in the bottom bar, "
        "then **Create an account**).\n"
        "2. Choose a username, enter your email and pick a password of at least 8 characters.\n"
        "3. That's it: you're signed in right away and can fill in your profile.",
    ),
    (
        "I forgot my password. How do I reset it?",
        "1. On the sign-in page, click **Forgot?** next to the password field.\n"
        "2. Enter the email address of your account and click **Send reset code**.\n"
        "3. Click **I have a reset code**, paste the code and choose a new password.\n\n"
        "The code is valid for one hour. After a reset you're signed out on all devices.",
    ),
    # --- Writing ---
    (
        "How do I write and publish a story?",
        "1. Click **New story** in the sidebar (on a phone, tap the pen button in the middle of the bottom bar).\n"
        "2. Add a title and write your story.\n"
        "3. In the **Publishing** panel, click **Save & publish**.\n\n"
        "Your story now appears on the Home feed and on your profile.",
    ),
    (
        "Can I save a draft and finish it later?",
        "Yes. In the editor, click **Save draft**, or press **Ctrl + S** (**⌘ + S** on a Mac) at any time.\n\n"
        "To continue later, go to **My stories → Drafts** and click the pencil icon next to the draft.",
    ),
    (
        "How do I format my story (headings, bold, links, lists)?",
        "The editor uses Markdown:\n\n"
        "- `## Heading` for a heading\n"
        "- `**bold**` and `_italic_`\n"
        "- `[link text](https://example.com)` for a link\n"
        "- `- item` for a bulleted list, `1. item` for a numbered list\n"
        "- `> quote` for a quotation\n"
        "- Wrap code in backticks: `` `code` ``\n\n"
        "Switch to the **Preview** tab to see how it will look before you publish.",
    ),
    (
        "How do I add a cover image?",
        "In the editor, use the **Cover image** panel and click **Add a cover image**. "
        "JPEG, PNG, WEBP and GIF files up to 5 MB are supported.\n\n"
        "The cover is shown at the top of your story and as a thumbnail in the feed. "
        "Use the trash icon on the image to remove it.",
    ),
    (
        "How do I add categories and tags to a story?",
        "In the editor:\n\n"
        "- **Categories**: click the categories that fit your story. To create a new one, type its name "
        "under the list and click **+**.\n"
        "- **Tags**: type a few keywords separated by commas, for example `python, beginners`.\n\n"
        "Readers can filter the Home feed by category and click a tag to see related stories.",
    ),
    (
        "How do I edit or delete a story?",
        "Open your story and click **Edit**, or the trash icon to delete it. You can also do both from "
        "**My stories**, using the pencil and trash icons.\n\n"
        "Deleting is permanent and also removes the story's responses.",
    ),
    (
        "How do I unpublish a story?",
        "Open the story, click **Edit**, switch **Publishing** to **Draft** and click **Save draft**. "
        "It disappears from the Home feed and your profile, and you can publish it again whenever you like.",
    ),
    (
        "Who can see my drafts?",
        "Drafts never appear on the Home feed, in search, or on your profile, and only you see them in "
        "**My stories**. Note that anyone you send the direct link to can still open it.",
    ),
    # --- Reading & community ---
    (
        "How do I find stories to read?",
        "- Use the **search box** at the top to search titles and text.\n"
        "- On **Home**, click a category to filter the feed.\n"
        "- Open **Topics** to browse all categories and popular tags.\n"
        "- Click an author's name to see all of their stories.",
    ),
    (
        "How do I respond to a story?",
        "Sign in, scroll to **Responses** at the bottom of the story, write your reply and click **Respond** "
        "(or press **Ctrl + Enter**).\n\n"
        "You can delete your own responses with the trash icon. Authors can also remove responses on their stories.",
    ),
    (
        "How do I create, rename or delete a category?",
        "Open **Topics** while signed in. Use **Add a category** to create one, or the pencil and trash icons "
        "on a category to rename or delete it. Deleting a category keeps its stories; they just lose that label.",
    ),
    # --- Account ---
    (
        "How do I change my profile picture, name or bio?",
        "Go to **My stories → Profile**. Click **Change photo** to upload a picture, edit your name, bio and "
        "website, then click **Save profile**.",
    ),
    (
        "Who can see my email address?",
        "Only you. Your public profile and stories show your username, name, bio and website, never your email.",
    ),
    (
        "How do I change my password?",
        "Go to **My stories → Security**, enter your current password and your new one, then click "
        "**Update password**. You stay signed in on this device and are signed out everywhere else.",
    ),
    (
        "How do I sign out of all my devices?",
        "Go to **My stories → Security** and click **Sign out everywhere**. Use this if you signed in on a "
        "shared or lost device.",
    ),
    (
        "Can I add my own question to this FAQ?",
        "Yes. While signed in, click **Add question** at the top of this page. You can edit or delete the "
        "questions you added at any time.",
    ),
]


class Command(BaseCommand):
    help = "Create or update the built-in help FAQs (idempotent)."

    @transaction.atomic
    def handle(self, *args, **options):
        User = get_user_model()
        team, created = User.objects.get_or_create(
            username=TEAM_USERNAME,
            defaults={"first_name": "Blogging System", "last_name": "team", "email": ""},
        )
        if created:
            team.set_unusable_password()  # nobody can sign in as this account
            team.save()
        profile, _ = Profile.objects.get_or_create(user=team)
        if not profile.bio:
            profile.bio = "Official help and answers from the Blogging System team."
            profile.save()

        added = updated = 0
        for question, answer in DEFAULT_FAQS:
            faq, was_created = FAQ.objects.get_or_create(
                question=question, created_by=team, defaults={"answer": answer}
            )
            if was_created:
                added += 1
            elif faq.answer != answer:
                faq.answer = answer
                faq.save(update_fields=["answer"])
                updated += 1

        self.stdout.write(self.style.SUCCESS(f"FAQs: {added} added, {updated} updated."))

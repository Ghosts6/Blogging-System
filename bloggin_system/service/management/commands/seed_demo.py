"""Fill the blog with demo users, stories and responses (for demos and screenshots).

    python bloggin_system/manage.py seed_demo           # create / refresh demo content
    python bloggin_system/manage.py seed_demo --reset   # remove all demo users and their content

All demo users share DEMO_PASSWORD below. Never run this against a production database.

Cover photos: set UNSPLASH_ACCESS_KEY (an Unsplash developer "Access Key", see
https://unsplash.com/developers) to fetch real photos through the official Unsplash API.
Without it, or if a download fails, generated abstract covers are used instead.
"""

import io
import logging
import math
import os
import random
import re
from datetime import timedelta

import requests

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone
from PIL import Image, ImageDraw, ImageFont

from service.models import Article, Category, Comment, FAQ, Profile

logger = logging.getLogger(__name__)

DEMO_PASSWORD = "demo-pass-2026"
DEMO_EMAIL_DOMAIN = "demo.blog"

USERS = [
    # username, first name, bio, website, avatar colour
    ("kia", "Kia", "Backend developer. I write about Django, APIs and keeping software simple.",
     "https://example.com/kia", (79, 70, 229)),
    ("lucia", "Lucia", "Product designer. Notes on typography, colour and calm interfaces.",
     "https://example.com/lucia", (219, 39, 119)),
    ("jason", "Jason", "Home cook and weekend baker. Mostly pasta, bread and things that take time.",
     "", (234, 88, 12)),
    ("alex", "Alex", "Travel writer who prefers slow trains and long walks to airports.",
     "https://example.com/alex", (13, 148, 136)),
    ("maya", "Maya", "Data analyst. Python, SQL and making charts people actually understand.",
     "", (37, 99, 235)),
    ("noah", "Noah", "Student and hobby photographer, learning in public one post a week.",
     "", (101, 163, 13)),
]

# Cover colour palettes per category
PALETTES = {
    "Engineering": [(30, 41, 59), (79, 70, 229), (129, 140, 248)],
    "Design": [(253, 242, 248), (219, 39, 119), (251, 207, 232)],
    "Food": [(255, 247, 237), (234, 88, 12), (253, 186, 116)],
    "Travel": [(240, 253, 250), (13, 148, 136), (94, 234, 212)],
    "Data": [(239, 246, 255), (37, 99, 235), (147, 197, 253)],
    "Photography": [(24, 24, 27), (101, 163, 13), (190, 242, 100)],
    "Learning": [(254, 252, 232), (202, 138, 4), (253, 224, 71)],
}

# Unsplash photo ids (free Unsplash License photos), keyed by story title.
UNSPLASH_PHOTOS = {
    "Running FastAPI and Django side by side": "evzHeMgbKOg",  # code on a laptop screen
    "Five Postgres habits that saved me hours": "2JJ3wBHu4_0",  # rack of servers
    "Designing for calm: fewer colours, more space": "btVTuAIhvk8",  # minimal desk setup
    "Choosing a typeface for long-form reading": "GkinCd2enIY",  # wooden letterpress type
    "The weeknight pasta I make every Tuesday": "98Xi5vMGKck",  # cooked pasta on a plate
    "What my sourdough starter taught me about patience": "b5v5dKikmRU",  # sourdough loaf
    "Lisbon on foot: three walks worth taking": "GwNkrz7Q9XY",  # yellow tram in Lisbon
    "Packing light for a two-week trip": "D0TKC9d4i78",  # backpacker on a train platform
    "Your first chart in Python, without the fuss": "JKUTrJ4vK00",  # charts on a laptop
    "Why I check the data before I trust the chart": "9fZuqBYlV1w",  # spreadsheet on a laptop
    "Learning photography with only a phone": "LX3YF0Rv524",  # taking a photo with a phone
    "What I learned writing one blog post a week": "6CQy1skIbRs",  # writing in a notebook
}
UNSPLASH_API = "https://api.unsplash.com"
UTM = "utm_source=blogging_system_demo&utm_medium=referral"
CREDIT_RE = re.compile(r"\n\n_Cover photo by .+ on \[Unsplash\]\(.+\)\._\s*$")

STORIES = [
    # author, title, categories, tags, days ago, has cover, status, content
    ("kia", "Running FastAPI and Django side by side", ["Engineering"], "fastapi, django, python", 2, True, "published",
     """Django gives you an ORM, migrations and an admin for free. FastAPI gives you fast, typed endpoints with automatic docs. You don't have to choose: this blog runs both.

## How it fits together

Django owns the **models** and the database. FastAPI imports those same models and exposes them as a JSON API. One codebase, one database, two entry points.

```python
os.environ.setdefault("DJANGO_SETTINGS_MODULE", "bloggin_system.settings")
django.setup()

from fastapi import FastAPI
app = FastAPI()
```

## Things to watch out for

1. Call `django.setup()` **before** importing any models.
2. Django's ORM is synchronous, so keep your FastAPI routes as plain `def` functions.
3. Reuse Django's auth instead of building a second user system.

It's a surprisingly pleasant setup once those three rules are in place."""),
    ("kia", "Five Postgres habits that saved me hours", ["Engineering", "Data"], "postgres, databases, performance", 9, True, "published",
     """Most slow pages I've debugged weren't slow because of Python. They were slow because of the database. These habits catch most of it early.

1. **Look at the query plan.** `EXPLAIN ANALYZE` tells you exactly where the time goes.
2. **Index what you filter on.** If a column appears in `WHERE` on every page load, it probably wants an index.
3. **Count less often.** `COUNT(*)` on a big table is not free; cache it if you can.
4. **Fetch related rows together.** In Django, `select_related` and `prefetch_related` turn 100 queries into 2.
5. **Paginate everything.** Nobody reads row 10,000, so don't send it.

> The fastest query is the one you don't run.

None of these are clever. They're just easy to forget when a deadline is close."""),
    ("kia", "Notes on background jobs with Celery", ["Engineering"], "celery, redis", 1, False, "draft",
     """Still drafting this one.

- When to move work out of the request
- Retries and idempotency
- Monitoring the queue"""),
    ("lucia", "Designing for calm: fewer colours, more space", ["Design"], "design, ui, accessibility", 1, True, "published",
     """Busy interfaces make people feel rushed. Calm ones make them feel in control. The difference is rarely one big decision; it's dozens of small ones.

## One accent colour

Pick a single colour for actions and active states, and let everything else be neutral. When everything is highlighted, nothing is.

## Space is a feature

Generous spacing groups related things and separates unrelated ones. It does the work that borders and boxes usually try to do, but quietly.

## A short checklist

- Can you remove a colour?
- Can you remove a border and use space instead?
- Is there exactly one primary button on this screen?

Calm isn't about being plain. It's about making the important thing obvious."""),
    ("lucia", "Choosing a typeface for long-form reading", ["Design"], "typography, reading", 12, True, "published",
     """Interfaces and articles have different jobs, so they often deserve different fonts.

For **buttons, menus and labels**, a clean sans-serif is easy to scan at small sizes. For **long paragraphs**, a well-made serif can be gentler on the eyes.

What matters more than the font itself:

- **Line length** around 60–75 characters
- **Line height** of about 1.6 to 1.8 for body text
- **Contrast** that is strong but not pure black on pure white

Get those three right and almost any decent typeface will read well."""),
    ("jason", "The weeknight pasta I make every Tuesday", ["Food"], "recipes, pasta, quick", 3, True, "published",
     """This takes twenty minutes, uses one pan and a pot, and nobody has ever complained.

## Ingredients (for two)

- 200 g spaghetti
- 3 cloves of garlic, thinly sliced
- A pinch of chilli flakes
- 4 tbsp olive oil
- A handful of parsley
- Lemon zest and parmesan to finish

## Method

1. Boil the pasta in well-salted water.
2. Warm the oil gently with the garlic and chilli until the garlic just turns golden.
3. Move the pasta straight into the pan with a ladle of cooking water and toss hard.
4. Finish with parsley, lemon zest and cheese.

The pasta water is the secret: it turns oil into a silky sauce."""),
    ("jason", "What my sourdough starter taught me about patience", ["Food", "Learning"], "baking, sourdough", 15, True, "published",
     """My first three loaves were flat, dense and sour. The starter wasn't ready, and neither was I.

Sourdough doesn't care about your schedule. It rises when it's ready, which depends on temperature, flour and time. You can't rush it; you can only pay attention.

What finally worked:

- Feeding the starter at the **same time every day**
- Using the **float test** before baking
- Letting the dough rise in the fridge **overnight**

Now baking day is the calmest day of my week."""),
    ("alex", "Lisbon on foot: three walks worth taking", ["Travel"], "lisbon, walking, portugal", 5, True, "published",
     """Lisbon is a city of hills, so bring good shoes and take it slowly.

## 1. Alfama in the morning

Get lost in the narrow streets before the crowds arrive. Follow the sound of the trams uphill and stop at the first viewpoint you find.

## 2. Along the river to Belém

A flat, easy walk next to the water. Reward yourself with a custard tart at the end.

## 3. Sunset in Bairro Alto

Start at a miradouro, watch the sky turn orange over the rooftops, then wander down for dinner.

Three walks, one day, no taxis needed."""),
    ("alex", "Packing light for a two-week trip", ["Travel"], "packing, tips", 20, True, "published",
     """I travelled for two weeks with a single 30-litre backpack, and I'll never check a bag again.

- **Three tops, two bottoms.** Pick colours that all go together.
- **One warm layer** that also works as a pillow.
- **Laundry every few days** in a sink is easier than it sounds.
- **Digital everything**: tickets, books, maps.

The best part isn't the money saved. It's walking out of the station and straight into the city."""),
    ("maya", "Your first chart in Python, without the fuss", ["Data", "Learning"], "python, charts, beginners", 4, True, "published",
     """If you have a list of numbers, you're five lines away from a chart.

```python
import matplotlib.pyplot as plt

months = ["Jan", "Feb", "Mar", "Apr"]
visits = [120, 180, 150, 240]
plt.plot(months, visits)
plt.show()
```

## Make it readable

1. **Title it with the answer**, not the topic: "Visits doubled in April" beats "Visits".
2. **Remove what doesn't help**: extra gridlines, borders and legends for a single line.
3. **Label the axes** so nobody has to guess.

A simple chart that people understand beats a clever one they don't."""),
    ("maya", "Why I check the data before I trust the chart", ["Data"], "analysis, data-quality", 18, True, "published",
     """The most dangerous chart is a beautiful one built on broken data.

Before I plot anything, I ask three questions:

- **How many rows are missing?** Blanks hide in plain sight.
- **Are there duplicates?** Joined tables love to double-count.
- **Do the totals match the source?** If not, stop and find out why.

Ten minutes of checking has saved me from presenting the wrong answer more times than I'd like to admit."""),
    ("noah", "Learning photography with only a phone", ["Photography", "Learning"], "photography, phone, beginners", 6, True, "published",
     """I don't own a camera, and for now I don't need one. A phone teaches the parts that matter most: light and composition.

## What helped me improve

- **Shoot at golden hour.** The hour after sunrise and before sunset makes everything look better.
- **Use the grid.** Put your subject on a third, not in the middle.
- **Get closer.** Then get a little closer.
- **Delete ruthlessly.** Keep one great photo instead of ten okay ones.

My rule: take one photo every day, and write one sentence about why it works (or doesn't)."""),
    ("noah", "What I learned writing one blog post a week", ["Learning"], "writing, habits", 8, True, "published",
     """Twelve weeks ago I promised myself one post a week. Here's what happened.

1. **Short posts are fine.** Some weeks I wrote 200 words, and that was enough.
2. **Writing clarifies thinking.** If I can't explain it, I don't understand it yet.
3. **Consistency beats quality at the start.** The quality came later, because I kept going.

If you've been thinking about starting, write something small today and press publish."""),
]

COMMENTS = [
    # story title, commenter, text, hours after the story was published
    ("Running FastAPI and Django side by side", "maya", "Rule 2 is the one that bit me last month. Wish I'd read this first!", 3),
    ("Running FastAPI and Django side by side", "noah", "Clear and short, thanks. Is the admin still usable in this setup?", 6),
    ("Running FastAPI and Django side by side", "kia", "Yes, the Django admin works exactly as usual, since Django still owns the models.", 8),
    ("Designing for calm: fewer colours, more space", "kia", "The 'exactly one primary button' rule is going straight into our review checklist.", 4),
    ("Designing for calm: fewer colours, more space", "alex", "This explains why some apps just feel nicer to use. Great post.", 10),
    ("The weeknight pasta I make every Tuesday", "lucia", "Made this last night. The pasta water trick really works!", 20),
    ("The weeknight pasta I make every Tuesday", "noah", "Student-budget approved. Adding it to my rotation.", 30),
    ("Lisbon on foot: three walks worth taking", "jason", "Those custard tarts are worth the walk alone.", 12),
    ("Lisbon on foot: three walks worth taking", "maya", "Saving this for my trip in spring.", 26),
    ("Your first chart in Python, without the fuss", "noah", "'Title it with the answer' is such a good tip.", 5),
    ("Your first chart in Python, without the fuss", "kia", "Nice intro. Seaborn next?", 9),
    ("Your first chart in Python, without the fuss", "maya", "Definitely, that's the plan for the next post!", 11),
    ("Learning photography with only a phone", "lucia", "Getting closer is the tip I always forget. Lovely post.", 7),
    ("Learning photography with only a phone", "alex", "Golden hour saves every travel photo I take.", 15),
    ("What I learned writing one blog post a week", "jason", "Needed this nudge. Publishing my first post this weekend.", 18),
    ("Five Postgres habits that saved me hours", "maya", "Number 4 should be printed on every Django developer's monitor.", 14),
    ("Packing light for a two-week trip", "noah", "Did a week with a backpack after reading this. Never going back.", 40),
]

COMMUNITY_FAQS = [
    ("lucia", "Is there a dark mode?",
     "Yes! Click **Dark mode** at the bottom of the sidebar, or the sun/moon icon in the top bar on a phone. "
     "Your choice is remembered on this device."),
    ("kia", "Is there an API I can use?",
     "Yes. Open **API docs** at the bottom of the sidebar to see every endpoint and try them out in the browser."),
]


def _font(size):
    try:
        return ImageFont.load_default(size=size)
    except TypeError:  # very old Pillow
        return ImageFont.load_default()


def make_avatar(letter, colour):
    size = 256
    img = Image.new("RGB", (size, size), colour)
    draw = ImageDraw.Draw(img)
    light = tuple(min(255, c + 60) for c in colour)
    for i in range(size):  # soft diagonal gradient
        draw.line([(i, 0), (0, i)], fill=tuple(int(colour[k] + (light[k] - colour[k]) * i / size) for k in range(3)))
        draw.line([(size - 1, i), (i, size - 1)], fill=colour)
    draw.text((size / 2, size / 2), letter.upper(), font=_font(120), fill="white", anchor="mm")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return ContentFile(buf.getvalue(), name=f"demo-{letter.lower()}.png")


def make_cover(seed, category):
    w, h = 1600, 900
    bg, main, soft = PALETTES.get(category, PALETTES["Engineering"])
    rnd = random.Random(seed)
    img = Image.new("RGB", (w, h), bg)
    draw = ImageDraw.Draw(img)
    for _ in range(6):
        r = rnd.randint(140, 420)
        x, y = rnd.randint(-100, w + 100), rnd.randint(-100, h + 100)
        draw.ellipse([x - r, y - r, x + r, y + r], fill=rnd.choice([main, soft]))
    for i in range(0, w, 6):  # a gentle wave across the image
        y = h * 0.62 + math.sin(i / 90 + seed) * 40
        draw.ellipse([i, y, i + 10, y + 10], fill=bg)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85)
    return ContentFile(buf.getvalue(), name=f"demo-cover-{seed}.jpg")


def fetch_unsplash_photo(photo_id, access_key):
    """Download a photo through the official Unsplash API.

    Returns (ContentFile, credit_markdown) or None if anything goes wrong.
    """
    headers = {"Authorization": f"Client-ID {access_key}", "Accept-Version": "v1"}
    try:
        meta = requests.get(f"{UNSPLASH_API}/photos/{photo_id}", headers=headers, timeout=15)
        meta.raise_for_status()
        info = meta.json()
        image = requests.get(info["urls"]["raw"], params={"w": 1600, "q": 80, "fm": "jpg", "fit": "max"}, timeout=30)
        image.raise_for_status()
        if not image.headers.get("Content-Type", "").startswith("image/"):
            return None
        # Unsplash API guidelines: register the download when a photo is used.
        requests.get(info["links"]["download_location"], headers=headers, timeout=15)
    except (requests.RequestException, KeyError, ValueError) as exc:
        logger.warning("Unsplash photo %s unavailable: %s", photo_id, exc)
        return None
    user = info.get("user", {})
    name = user.get("name") or user.get("username") or "an Unsplash photographer"
    profile = f"{user.get('links', {}).get('html', 'https://unsplash.com')}?{UTM}"
    credit = f"\n\n_Cover photo by [{name}]({profile}) on [Unsplash](https://unsplash.com/?{UTM})._"
    return ContentFile(image.content, name=f"unsplash-{photo_id}.jpg"), credit


class Command(BaseCommand):
    help = "Create demo users, stories and responses (use --reset to remove them)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete all demo users and their content.")

    @transaction.atomic
    def handle(self, *args, **options):
        User = get_user_model()
        demo_users = User.objects.filter(email__endswith=f"@{DEMO_EMAIL_DOMAIN}")

        if options["reset"]:
            for user in demo_users:
                for article in Article.objects.filter(author=user):
                    if article.cover_image:
                        article.cover_image.delete(save=False)
                profile = Profile.objects.filter(user=user).first()
                if profile and profile.profile_picture:
                    profile.profile_picture.delete(save=False)
            count = demo_users.count()
            demo_users.delete()  # cascades to their stories, comments and FAQs
            self.stdout.write(self.style.SUCCESS(f"Removed {count} demo users and their content."))
            return

        now = timezone.now()
        users = {}
        for username, first_name, bio, website, colour in USERS:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={"email": f"{username}@{DEMO_EMAIL_DOMAIN}", "first_name": first_name},
            )
            if not user.email.endswith(f"@{DEMO_EMAIL_DOMAIN}"):
                self.stdout.write(self.style.WARNING(f"Skipping '{username}': a real user with that name exists."))
                continue
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save()
            profile, _ = Profile.objects.get_or_create(user=user)
            profile.bio, profile.website = bio, website
            if not profile.profile_picture:
                profile.profile_picture.save(f"demo-{username}.png", make_avatar(first_name[0], colour), save=False)
            profile.save()
            users[username] = user

        categories = {}
        for name in PALETTES:
            category = Category.objects.filter(name__iexact=name).first() or Category.objects.create(name=name)
            categories[name] = category

        access_key = os.environ.get("UNSPLASH_ACCESS_KEY", "").strip()
        photos_used = 0
        articles = {}
        for i, (author, title, cats, tags, days_ago, has_cover, status, content) in enumerate(STORIES):
            if author not in users:
                continue
            article, _ = Article.objects.get_or_create(author=users[author], title=title)
            previous_credit = CREDIT_RE.search(article.content or "")
            article.tags, article.status = tags, status
            photo_id = UNSPLASH_PHOTOS.get(title)
            credit = ""
            if has_cover and photo_id and photo_id in (article.cover_image.name or ""):
                credit = previous_credit.group(0) if previous_credit else ""  # already has this photo
            elif has_cover and photo_id and access_key:
                fetched = fetch_unsplash_photo(photo_id, access_key)
                if fetched:
                    photo, credit = fetched
                    if article.cover_image:
                        article.cover_image.delete(save=False)
                    article.cover_image.save(photo.name, photo, save=False)
                    photos_used += 1
            if has_cover and not article.cover_image:
                article.cover_image.save(f"demo-cover-{i}.jpg", make_cover(i, cats[0]), save=False)
            article.content = content + credit
            article.save()
            article.categories.set([categories[c] for c in cats])
            published = now - timedelta(days=days_ago, hours=i % 5, minutes=17 * i % 60)
            Article.objects.filter(pk=article.pk).update(published_date=published)  # bypass auto_now_add
            articles[title] = (article, published)

        comments_added = 0
        for title, username, text, hours_after in COMMENTS:
            if title not in articles or username not in users:
                continue
            article, published = articles[title]
            comment, created = Comment.objects.get_or_create(article=article, user=users[username], content=text)
            comments_added += created
            Comment.objects.filter(pk=comment.pk).update(created_at=published + timedelta(hours=hours_after))

        for username, question, answer in COMMUNITY_FAQS:
            if username in users:
                FAQ.objects.update_or_create(question=question, created_by=users[username], defaults={"answer": answer})

        self.stdout.write(
            self.style.SUCCESS(
                f"Demo ready: {len(users)} users, {len(articles)} stories, {comments_added} new responses, "
                f"{photos_used} Unsplash photos downloaded"
                f"{'' if access_key else ' (set UNSPLASH_ACCESS_KEY for real cover photos)'}. "
                f"Sign in as any of {', '.join(users)} with the password in DEMO_PASSWORD (seed_demo.py)."
            )
        )

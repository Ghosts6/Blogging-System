![baner](https://github.com/Ghosts6/Local-website/blob/main/img/Baner.png)

# 📝 Blogging System
Welcome to the Blogging System! This project allows users to create, manage, and interact with articles. It features user authentication, article management, and a powerful API built with Django and FastAPI.

## 🚀 Features
- **User Authentication**: Sign up, log in, and manage user profiles securely.
- **Article Management**: Create, read, update, and delete articles with tags and publication dates.
- **Advanced Article Features**: Articles can be saved as drafts, published, and have cover images.
- **User Profiles**: Users have profiles with a bio, website, and profile picture.
- **API Improvements**: The API now supports pagination, filtering (by author, category, and tags), and searching (in title and content).
- **FastAPI Integration**: FastAPI provides a lightweight and high-performance API for article interactions.
- **Password Management**: Forgot password functionality with secure reset tokens.
- **Health Check and Diagnostics**: Endpoints to monitor the service's health and view application diagnostics.
- **Web UI**: A responsive React interface for reading, writing (Markdown editor with preview, cover images), commenting, profiles, topics, FAQs and system status — with light and dark themes.

## 🛠️ Technologies Used
- **Django**: Web framework for building the application and handling backend logic.
- **FastAPI**: For building a fast and efficient RESTful API.
- **Docker**: For containerizing the application and its services.
- **Django REST Framework**: To extend Django’s capabilities for building APIs.
- **Redis**: Used for caching and session management, improving performance.
- **PostgreSQL**: The database used for storing user and article data.
- **React + Vite + TypeScript**: The web UI, served by nginx in Docker.
- **Celery**: Distributed task queue used for handling asynchronous tasks such as background jobs and scheduled tasks, integrated with Redis as a message broker.

## ⚙️ Configuration
### Logging
- Configured to log messages to both the console and a file (`debug.log`) for easy debugging and monitoring.

### Caching
- Redis is configured as the cache backend to store frequently accessed data, speeding up response times and reducing database load.

### User Model
- A custom user model (`CustomUser`) extends the default Django user model, and a `Profile` model is linked to it.

## 🗺️ API Endpoints
Here are the main API endpoints:

### User Authentication
- `POST /signup/`: Register a new user (usernames and emails must be unique).
- `POST /login/`: Authenticate a user and get an access token.
- `POST /logout/`: Revoke the current user's tokens (signs out everywhere).
- `POST /password-reset-request/`: Request a password reset token (delivered by the Celery email task).
- `POST /password-reset-confirm/`: Confirm password reset with a token and new password.
- `POST /password_reset/`: Set a new password for the signed-in user (requires that user's token).

### Profiles
- `GET /me/`: The signed-in user's profile (includes private email).
- `PUT /me/`: Update name, email, bio and website.
- `POST /me/avatar/` / `DELETE /me/avatar/`: Upload or remove a profile picture (JPEG/PNG/WEBP/GIF, max 5 MB).
- `POST /me/password/`: Change password (requires the current one; returns a fresh token).
- `GET /users/{username}/`: Public profile (no email).

### Articles
- `GET /articles/`: Retrieve a list of articles with optional pagination (`skip`, `limit`), filtering (`author`, `category`, `tags`, `status`), searching (`search`) and ordering (`sort=newest|oldest`). The total match count is returned in the `X-Total-Count` header. `status=draft` only returns your own drafts.
- `POST /articles/`: Create a new article (requires authentication).
- `GET /articles/{article_id}/`: Retrieve a specific article.
- `PUT /articles/{article_id}/`: Update an existing article (requires authentication and ownership).
- `DELETE /articles/{article_id}/`: Delete an article (requires authentication and ownership).
- `POST /articles/{article_id}/cover/` / `DELETE /articles/{article_id}/cover/`: Upload or remove a cover image (owner only).

Articles accept optional `status` (`draft`/`published`) and `categories` (list of category IDs) on create/update.

### Comments
- `POST /articles/{article_id}/comments/`: Add a comment to an article (requires authentication).
- `GET /articles/{article_id}/comments/`: Retrieve comments for a specific article.
- `DELETE /articles/{article_id}/comments/{comment_id}/`: Delete a comment (comment author or article author).

### Categories & Tags
- `POST /categories/`: Create a new category (requires authentication; names are unique).
- `GET /categories/`: Retrieve categories with their published article counts.
- `PUT /categories/{category_id}/` / `DELETE /categories/{category_id}/`: Rename or delete a category (requires authentication).
- `GET /tags/`: Most used tags across published articles.

### FAQs
- `POST /faqs/`: Create a new FAQ (requires authentication).
- `GET /faqs/`: Retrieve a list of FAQs.
- `GET /faqs/{faq_id}/`: Retrieve a specific FAQ.
- `PUT /faqs/{faq_id}/`: Update an existing FAQ (requires authentication and ownership).
- `DELETE /faqs/{faq_id}/`: Delete an FAQ (requires authentication and ownership).

### System
- `GET /health/`: Check the health of the service.
- `GET /diagnostics/`: Get diagnostic information about the application.

## 📦 Getting Started
1. Clone the repository:
   ```bash
   git clone https://github.com/Ghosts6/Blogging-System
   cd Blogging-System
   ```
2. Create a `.env` file from the template and change the secrets:
   ```bash
   cp .env.example .env
   ```
   If ports 8000/8001/3000 are already in use on your machine, change `WEB_PORT`, `API_PORT` or `UI_PORT` there.
3. Build and run the Docker containers:
   ```bash
   docker compose up --build -d
   ```
4. Open the web UI at http://127.0.0.1:3000. The API docs are at http://127.0.0.1:3000/api/docs (or directly at http://127.0.0.1:8001/docs).

## 🎬 Demo video 

[blogging_system.webm](https://github.com/user-attachments/assets/51471c2b-1332-47d3-95de-19fa230b209b)

### Demo data
Fill the blog with demo users (kia, lucia, jason, alex, maya, noah), stories, cover images and responses, e.g. before recording a demo:
```bash
docker compose exec web python bloggin_system/manage.py seed_demo          # add / refresh demo content
docker compose exec web python bloggin_system/manage.py seed_demo --reset  # remove it again
```
All demo users share the password defined as `DEMO_PASSWORD` in `service/management/commands/seed_demo.py`. Only use this on a local/dev database.

For real cover photos, create a free app at [unsplash.com/developers](https://unsplash.com/developers), set `UNSPLASH_ACCESS_KEY` in `.env`, restart (`docker compose up -d`) and run `seed_demo` again. Without a key, generated covers are used. Photographers are credited at the end of each story, as the Unsplash API guidelines require.

The built-in help FAQs are created automatically on startup (`manage.py seed_faqs`).

### Frontend development
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to FastAPI on :8001
```
Set `API_TARGET` to point the dev proxy at a different FastAPI URL. Other optional backend settings: `POSTGRES_HOST`, `POSTGRES_PORT`, `REDIS_URL`, `FRONTEND_URL` (where Django's `/` redirects) and `CORS_ALLOWED_ORIGINS` (comma separated, for clients that call FastAPI directly).

## 💬 Contributing
Contributions are welcome! Feel free to submit a pull request or create an issue to discuss improvements.

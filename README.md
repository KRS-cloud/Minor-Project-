# EduPath AI

**Intelligent Academic, Document & Career Intelligence Platform**
*Learn Smarter. Understand Better. Build Your Future.*

B.Tech CSE (AI & ML) minor project. The platform has three modules that share one student profile:

| Module | What it does | Status |
|---|---|---|
| DocuMind AI | Document summaries, Q&A (RAG), quizzes | Phase 2 (not built yet) |
| EduPredict | Academic performance analysis with ML | Phase 3 (not built yet) |
| CareerMap AI | Resume skills, career match, skill gaps, roadmap | Phase 4 (not built yet) |

**Phase 1 (done):** Flask app, PostgreSQL database, register/login/logout, student profile, dashboard.
See [DEVELOPMENT_CHECKLIST.md](DEVELOPMENT_CHECKLIST.md) for what is done and what is pending.

## Project structure

```
app/
  __init__.py          create_app(): builds the app, registers blueprints, error pages, security headers
  config.py            settings read from .env (Development / Production / Testing)
  extensions.py        db, migrate, login_manager, csrf
  models/              user.py (User), student_profile.py (StudentProfile)
  auth/                register, login, logout (forms.py + routes.py)
  profile/             view and edit own profile
  dashboard/           landing page and dashboard
  modules/
    documind/          Phase 2
    edupredict/        Phase 3
    careermap/         Phase 4
  services/            shared logic: profile_service.py, security.py (intelligence engine goes here later)
  templates/           Jinja2 HTML pages (Bootstrap 5)
  static/              CSS, and Bootstrap files stored locally (no CDN needed)
migrations/            database migrations (Flask-Migrate / Alembic)
tests/                 pytest tests
run.py                 entry point
```

## Setup (Windows, macOS or Linux)

You need **Python 3.11+** and **PostgreSQL 14+**.

1. **Create the database** (in `psql` as the postgres user):
   ```sql
   CREATE USER edupath WITH PASSWORD 'choose_a_password';
   CREATE DATABASE edupath OWNER edupath;
   CREATE DATABASE edupath_test OWNER edupath;
   ```
2. **Create a virtual environment and install packages:**
   ```bash
   python -m venv venv
   # Windows: venv\Scripts\activate      macOS/Linux: source venv/bin/activate
   pip install -r requirements.txt
   ```
3. **Create your `.env` file:** copy `.env.example` to `.env`, put your password in the two database URLs,
   and set a new `SECRET_KEY`:
   ```bash
   python -c "import secrets; print(secrets.token_hex(32))"
   ```
   Never commit `.env` to GitHub (it is already in `.gitignore`).
4. **Create the tables:**
   ```bash
   flask --app run db upgrade
   ```
5. **Run the app:**
   ```bash
   flask --app run run --debug
   ```
   Open http://127.0.0.1:5000 and create an account.
6. **(Optional) Create an admin account.** Admins are only created from the command line, never from the website:
   ```bash
   flask --app run create-admin
   ```

## Run the tests

```bash
python -m pytest -q
```
Tests use the database in `TEST_DATABASE_URL`. **Warning:** the tests delete and recreate all tables in that
database, so never point it at your real database.

## Changing the database

After you change a model in `app/models/`, create and apply a migration:
```bash
flask --app run db migrate -m "describe the change"
flask --app run db upgrade
```

## Security in Phase 1

- Passwords are hashed with scrypt (Werkzeug). Plain passwords are never stored.
- CSRF protection on every form (Flask-WTF). Logout is a POST request, so other sites cannot log you out.
- All database access goes through SQLAlchemy, which prevents SQL injection.
- Jinja2 escapes all user input in HTML, which prevents XSS.
- Login gives the same error for a wrong email or a wrong password.
- Redirects after login only go to pages on this site (no open redirects).
- A student can only view and edit their own profile (there is no profile id in the URL to change).
- Secret key and database password come from `.env`, never from code.
- Secure cookie settings, `X-Frame-Options`, `X-Content-Type-Options` and `Referrer-Policy` headers.
- Request size limit of 10 MB is already set, ready for file uploads in Phase 2.

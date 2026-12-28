# EduPath AI

**Intelligent Academic, Document & Career Intelligence Platform**
*Learn Smarter. Understand Better. Build Your Future.*

B.Tech CSE (AI & ML) minor project. The platform has three modules that share one student profile:

| Module | What it does | Status |
|---|---|---|
| DocuMind AI | Document summaries, Q&A (RAG), quizzes | Done (Phase 2) |
| EduPredict | Academic performance analysis with ML | Done (Phase 3) |
| CareerMap AI | Resume skills, career match, skill gaps, roadmap | Done (Phase 4) |

**Phase 1 (done):** Flask app, PostgreSQL database, register/login/logout, student profile, dashboard.
**Phase 2 (done):** DocuMind AI – secure uploads, text extraction, keywords, summaries, quizzes, flashcards and Q&A with page references.
**Phase 3 (done):** EduPredict – marks entry, SGPA/CGPA, strong/weak subjects, charts, a measured ML model and explainable recommendations.
**Phases 4 to 7 (done):** CareerMap AI, intelligence engine, admin and privacy tools, deployment files and documents.
See [DEVELOPMENT_CHECKLIST.md](docs/DEVELOPMENT_CHECKLIST.md) for what is done and what is pending.

## Documents for your submission

- [Project report](docs/PROJECT_REPORT.md)
- [Diagrams: architecture, use case, ER, sequence, class](docs/DIAGRAMS.md) (PNG files in `docs/diagrams/`)
- [Test results](docs/TEST_RESULTS.md)
- [Deploy on Render](docs/DEPLOYMENT.md)
- [ML model card](backend/ml/MODEL_CARD.md)
- [Development checklist](docs/DEVELOPMENT_CHECKLIST.md)

## Project structure

The project has two main folders: `backend/` (all Python and working files) and `frontend/` (everything the user sees).

```
backend/
  app/
    __init__.py          create_app(): builds the app, connects it to frontend/, error pages, security headers
    config.py            settings read from .env, and the main folder paths
    extensions.py        database, migrations, login, CSRF, rate limits
    forms.py             small form shared by all delete and action buttons
    models/              database tables
    admin/               admin pages logic
    auth/                register, login, logout
    dashboard/           landing page, dashboard and report logic
    profile/             student profile, account and privacy
    todo/                the student's to-do list
    modules/
      documind/          documents, search, Q&A, summaries, quizzes
      edupredict/        marks, SGPA/CGPA, predictions
      careermap/         resume, career match, roadmap (skill and career lists in data/)
    services/            shared logic: intelligence engine, LLM, security, account, data for the 3D scenes
  ml/                    dataset, training script and saved models
  migrations/            database migrations (Flask-Migrate / Alembic)
  tests/                 pytest tests
  requirements.txt       Python packages
  run.py                 entry point
frontend/
  templates/             HTML pages (Jinja2 + Bootstrap 5), one folder per part
  static/
    css/                 base, layout, components, pages, mountain, scenes, motion
    js/                  app (all pages), upload, practice, roadmap, charts, mountain (3D home page)
      scenes/            3D scene and characters of every other section
    img/                 pictures
    ml/                  charts made by the training script
    vendor/              Bootstrap, icons, Chart.js, Three.js, Sora font (stored locally, no CDN)
docs/                    report, diagrams, test results, deployment guide, checklist
.env.example             sample settings (copy to .env in this main folder)
render.yaml              deployment settings
```

**How they connect:** Flask (backend) fills the HTML pages from `frontend/templates` with data and serves the CSS and JS
from `frontend/static`. It is one app, so you start only one program.

**Private files:** `.env` and `instance/` (local database and uploads) stay in the main folder, outside `frontend/`, and are never uploaded to GitHub.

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
   pip install -r backend/requirements.txt
   ```
3. **Create your `.env` file:** copy `.env.example` to `.env` (both in the main folder), put your password in the two database URLs,
   and set a new `SECRET_KEY`:
   ```bash
   python -c "import secrets; print(secrets.token_hex(32))"
   ```
   Never commit `.env` to GitHub (it is already in `.gitignore`).
4. **Go into the backend folder and create the tables** (run all commands below from `backend`):
   ```bash
   cd backend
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

## Database: PostgreSQL or SQLite

PostgreSQL is recommended. For a quick local setup without PostgreSQL, put this in `.env`:
```
DATABASE_URL=sqlite:///edupath.db
```
Everything works the same; run `flask --app run db upgrade` once (from `backend`) to create the tables.

## DocuMind AI: how it works (simple version)

1. **Upload** – the file is checked (real type, size, no macros/scripts), saved with a random name in a private folder.
2. **Read** – text is extracted page by page (PyMuPDF, python-docx, python-pptx).
3. **Understand** – headings, keywords (TF-IDF) and document type are detected, with the reason shown.
4. **Chunk** – text is split into ~900-character passages that remember their page and section.
5. **Search** – a question is matched against the student's own passages (TF-IDF, or Sentence Transformers + FAISS).
6. **Answer** – with an LLM key: the AI model answers using only those passages and cites them as [S1], [S2].
   For a question bank (questions without answers) it may use its own knowledge, and the page says so.
   Without a key: the best-matching sentences are shown. If nothing matches well enough, the app says
   **"Not found in your documents"** instead of guessing.

**ML model vs LLM:** EduPredict (Phase 3) trains its own ML models on a dataset and reports measured metrics.
The LLM (Google Gemini or Claude) is a pre-trained model we only call through an API; we do not train it, and every LLM result is labelled.

**Optional AI key:** add `GEMINI_API_KEY=...` (from https://aistudio.google.com/apikey) or `ANTHROPIC_API_KEY=...` to `.env`,
then restart the app, to turn on LLM summaries, quizzes and answers. If both are set, Gemini is used unless `LLM_PROVIDER=claude`.
The document text needed for a request is sent to that company. On Gemini's free tier Google may use it to improve its products,
so do not use private documents such as a resume or marksheet there.
Without it, everything still works using extractive methods. The key stays on the server and is never sent to the browser.

**Optional better search:** `pip install sentence-transformers` and set `EMBEDDING_BACKEND=sentence-transformers`
(downloads a ~90 MB model once). Without it, keyword search (TF-IDF) is used.

**Licence note:** PyMuPDF is AGPL-3.0 licensed. That is fine for a college project; a commercial product would need a commercial licence or another PDF library.

## CareerMap AI: how it works (simple version)

1. Upload your resume. It goes through the same safety checks as DocuMind uploads.
2. The parser finds sections (Skills, Projects, Experience...) and matches skill names from
   `backend/app/modules/careermap/data/skills.json`. No AI guessing: every skill found is a real word in your resume.
3. Each career in `careers.json` lists the skills it needs, with weights. Your score is
   skills 60% + marks in related subjects 20% + interests 10% + text similarity 10%. The page shows every part.
4. Pick a career to get a roadmap: missing skills become tasks, known skills are pre-ticked. Tick tasks to track progress.

## Intelligence engine (Phase 5)

`backend/app/services/intelligence.py` joins the three modules. It builds one snapshot of a student
(documents, marks, ML predictions, skills, career matches, roadmaps) and turns it into
ranked "next steps". Example: if you scored 40% in Machine Learning, your best career match
is Data Scientist, and you uploaded ML notes, the top step is "Improve Machine Learning: it
matters for Data Scientist", with a link to make a quiz from those notes.
The same data makes the **Development report** page, which you can save or print as PDF.

## EduPredict: the ML model

Retrain the models (takes a few seconds; also needed if you change your scikit-learn version):
```bash
cd backend
python -m ml.train
```
This reads the real dataset in `backend/ml/data/`, compares several algorithms, saves the chosen models to
`backend/ml/models/` and writes all measured scores to `metrics.json` and `MODEL_CARD.md`.
See `backend/ml/MODEL_CARD.md` for the results and their limits.

## Run the tests

```bash
cd backend
python -m pytest -q
```
Tests use the database in `TEST_DATABASE_URL`, or an in-memory SQLite database if it is not set. **Warning:** the tests delete and recreate all tables in that
database, so never point it at your real database.

## Changing the database

After you change a model in `backend/app/models/`, create and apply a migration (from `backend`):
```bash
flask --app run db migrate -m "describe the change"
flask --app run db upgrade
```

## Admin

Create an admin account from the command line, inside `backend` (never from the website):
```bash
flask --app run create-admin --name "Admin" --email admin@example.com --password "a-strong-password"
```
Admins see totals only. They can disable accounts and edit career descriptions, but cannot open any
student's documents, marks or reports.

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
- Uploads: real file-type check, 10 MB limit, macro/script/zip-bomb blocking, random private file names, owner-only download and delete.
- Rate limits on login, registration, uploads and AI features.
- One student's documents are never searched for another student (tested).

## Interface: Career mountain

The home page shows your roadmap as a 3D mountain. Each flag is a stage, and the climber stands at your real progress.
Colors follow the 60:30:10 rule: ice (page), pine green (text and dark cards) and coral (main buttons and progress).

Every other section has its own 3D scene and character, always with your real data:

| Section | Character | What it shows |
|---|---|---|
| My documents | Owl | Your three newest files on the shelf |
| Ask my documents | Robot | If the answer was found in your notes |
| Practice | Fox | One jump for each right answer |
| Marks | Goat | One cliff per semester, a higher SGPA is a higher cliff |
| Prediction | Bear | Risk as weather: sunny, cloudy or rainy |
| Career matches | Hiker | A road to each of your three best careers |
| My skills | Penguin | Skills still missing in your bag |
| Resume | Rabbit | Your resume being checked and stamped |
| My profile | Hiker and fox | One lamp for each filled part |

- Home scene: `frontend/static/js/mountain.js`. Section scenes: `frontend/static/js/scenes/`. Their data comes from `backend/app/services/scenes.py`.
- Colours and fonts: `frontend/static/css/base.css`.
- Three.js (MIT) and the Sora font (OFL) are stored in `frontend/static/vendor`, so nothing loads from other websites.
- The 3D pauses when hidden, stays still if your system asks for less motion, and lowers its quality on slow computers. Without WebGL the flags and task lists still work.

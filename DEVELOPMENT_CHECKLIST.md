# EduPath AI – Development Checklist

Legend: [x] done and tested · [ ] pending

## Phase 1: Project Foundation  (status: complete, 16 automated tests passing)
- [x] Architecture and folder plan
- [x] Flask app factory, config from `.env`, blueprints per module
- [x] PostgreSQL via SQLAlchemy, Flask-Migrate set up, first migration (`users`, `student_profiles`)
- [x] Register, login, logout (Flask-Login, Flask-WTF, scrypt password hashing)
- [x] Student profile: view and edit, with validation and completeness percentage
- [x] Dashboard with profile summary and honest empty states for future modules
- [x] Placeholder pages for DocuMind AI, EduPredict, CareerMap AI (clearly marked "not built yet")
- [x] Admin role in the database + `flask create-admin` command
- [x] Security headers, CSRF, open-redirect protection, error pages (403, 404, 413, 500)
- [x] Bootstrap and icons served locally (works offline, no third-party CDN)
- [x] Tests: auth, profile, data isolation between students, XSS escaping, CSRF, security headers
- [ ] Push code to GitHub repository (waiting for go-ahead)

### Known limits of Phase 1 (to do later)
- [ ] Login rate limiting / account lockout (planned with Flask-Limiter, together with AI endpoint limits)
- [ ] Password reset by email (needs an email service)
- [ ] Admin pages (user management, analytics) – only the role and the CLI command exist now
- [ ] Settings page

## Phase 2: DocuMind AI
- [ ] Secure file upload (PDF, DOCX, PPTX, TXT): extension + real file-type check, size limit, random file names, files stored outside `static/`
- [ ] Document parsers (PyMuPDF, python-docx, python-pptx), optional OCR
- [ ] `documents` and `document_chunks` tables
- [ ] Embeddings (Sentence Transformers) + FAISS index per student
- [ ] RAG question answering with page references and "not found in your documents" answers
- [ ] Summaries, MCQs, flashcards
- [ ] Secure delete of documents

## Phase 3: EduPredict
- [ ] Choose a real public dataset, document source and licence
- [ ] Cleaning, EDA, train/validation/test split, baseline models, honest metrics
- [ ] Academic records entry, charts, recommendations

## Phase 4: CareerMap AI
- [ ] Resume upload and parsing, skill extraction
- [ ] Career profiles table, transparent matching scores with explanations
- [ ] Skill gap analysis, personalised roadmap, learning progress

## Phase 5–7
- [ ] Intelligence engine, integration, full testing, deployment (Render), report and diagrams

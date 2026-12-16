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
- [x] Code pushed to GitHub (main branch)

### Known limits of Phase 1 (to do later)
- [x] Login rate limiting (done in Phase 2)
- [ ] Password reset by email (needs an email service)
- [ ] Admin pages (user management, analytics) – only the role and the CLI command exist now
- [ ] Settings page

## Phase 2: DocuMind AI  (status: complete, tested on PostgreSQL and SQLite)
- [x] Secure upload: extension + real file-type check (magic bytes), 10 MB limit, macro / script / zip-bomb / password-PDF blocking, UTF-8 check for TXT
- [x] Random file names, files stored in `instance/uploads/<student>/` outside `static/`, per-student quota (100 files / 200 MB)
- [x] Duplicate upload detection (SHA-256), so the same file is not processed twice
- [x] Download as attachment (owner only); delete removes file, text, chunks, embeddings and generated results
- [x] Parsers: PDF (PyMuPDF, page numbers + heading detection by font size), DOCX (heading styles, tables), PPTX (slide titles, notes), TXT
- [x] Document type detection (resume, marksheet, question paper, syllabus, slides, notes) with the reason shown
- [x] Keywords (TF-IDF), headings/topics, word count, page count
- [x] Chunking that keeps exact page/slide and section for every passage
- [x] Retrieval: TF-IDF (default) or Sentence Transformers + FAISS (optional); only the student's own documents
- [x] Q&A (RAG) with [S1] citations, source document + page, and a clear "not found in your documents"
- [x] Summaries: overview, section-wise, important points, likely exam topics; LLM version adds simple explanations of difficult concepts
- [x] Practice: MCQs with instant feedback, flashcards, short and long questions
- [x] Optional Claude LLM (ANTHROPIC_API_KEY); automatic fallback to extractive method; every result labelled with its method
- [x] Rate limits: login 10/min, register 20/hour, upload 30/hour, AI generation 10/min, questions 20/min
- [x] Animated UI: staggered card entrance, drag-and-drop upload with progress bar, loaders, flip flashcards, quiz feedback, count-up stats, respects "reduce motion"
- [x] 24 new automated tests (40 total)

### Known limits of Phase 2
- [ ] OCR for scanned PDFs (Tesseract) – scanned PDFs are detected and the student is told clearly
- [ ] The LLM path is tested with a mocked model only (no API key was available while building). Test it live once you add your key.
- [ ] Sentence Transformers path is tested with a small fake encoder (model download was not possible in the build environment)
- [ ] Files are deleted from disk with a normal delete; on SSDs no software can guarantee the old bytes are physically erased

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

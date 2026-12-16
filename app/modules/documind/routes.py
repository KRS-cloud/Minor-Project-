"""DocuMind AI pages: upload, list, view, download, delete, summary, quiz, Q&A."""
import hashlib
import logging

from flask import (Blueprint, abort, current_app, flash, redirect, render_template, request,
                   send_file, url_for)
from flask_login import current_user, login_required
from sqlalchemy import func

from ...extensions import db, limiter
from ...models import AIAnalysisHistory, Document
from ...models.document import STATUS_PROCESSING
from ...services import llm
from .forms import ActionForm, QuestionForm, UploadForm
from .processing import process_document
from .qa import answer_question
from .quiz import extractive_quiz, llm_quiz
from .storage import delete_document_files, file_path, new_stored_name, save_file
from .summarizer import extractive_summary, llm_summary
from .text_analysis import TYPE_LABELS
from .validation import UploadError, clean_display_name, validate_upload

bp = Blueprint("documind", __name__, url_prefix="/documind")
log = logging.getLogger(__name__)

MIME = {"pdf": "application/pdf", "txt": "text/plain",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"}


@bp.app_context_processor
def _labels():
    return {"doc_type_labels": TYPE_LABELS}


def own_document(document_id):
    """Fetch a document ONLY if it belongs to the logged-in student (404 otherwise,
    so other students cannot even learn that the id exists)."""
    return Document.query.filter_by(id=document_id, student_id=current_user.id).first_or_404()


def _save_analysis(analysis_type, method, result, title, document=None):
    record = AIAnalysisHistory(student_id=current_user.id, module_name="documind",
                               analysis_type=analysis_type, method=method, result=result,
                               title=title[:255], document_id=document.id if document else None)
    db.session.add(record)
    db.session.commit()
    return record


# ---------------- Library ----------------
@bp.route("/")
@login_required
def index():
    query = Document.query.filter_by(student_id=current_user.id)
    subject = request.args.get("subject", "").strip()
    category = request.args.get("category", "").strip()
    if subject:
        query = query.filter(Document.subject == subject)
    if category:
        query = query.filter(Document.category == category)
    documents = query.order_by(Document.upload_date.desc()).all()
    subjects = [s for (s,) in db.session.query(Document.subject).filter(
        Document.student_id == current_user.id, Document.subject.isnot(None)).distinct().order_by(Document.subject)]
    return render_template("documind/index.html", documents=documents, form=UploadForm(),
                           action_form=ActionForm(), subjects=subjects, subject=subject,
                           category=category, llm_enabled=llm.is_enabled())


@bp.route("/upload", methods=["POST"])
@login_required
@limiter.limit("30 per hour")
def upload():
    form = UploadForm()
    if not form.validate_on_submit():
        for errors in form.errors.values():
            for err in errors:
                flash(err, "danger")
        return redirect(url_for("documind.index"))

    cfg = current_app.config
    storage = form.file.data
    data = storage.read(cfg["MAX_CONTENT_LENGTH"] + 1)
    try:
        ext = validate_upload(storage.filename, data, cfg["ALLOWED_EXTENSIONS"], cfg["MAX_CONTENT_LENGTH"])
    except UploadError as exc:
        flash(str(exc), "danger")
        return redirect(url_for("documind.index"))

    count, used = db.session.query(func.count(Document.id), func.coalesce(func.sum(Document.file_size), 0)) \
        .filter(Document.student_id == current_user.id).one()
    if count >= cfg["MAX_DOCUMENTS_PER_STUDENT"]:
        flash("You have reached the maximum number of documents. Delete some first.", "warning")
        return redirect(url_for("documind.index"))
    if used + len(data) > cfg["MAX_STORAGE_PER_STUDENT"]:
        flash("You have used all your storage space. Delete some documents first.", "warning")
        return redirect(url_for("documind.index"))

    digest = hashlib.sha256(data).hexdigest()
    existing = Document.query.filter_by(student_id=current_user.id, sha256=digest).first()
    if existing:
        flash("You already uploaded this exact file, so it was not processed again.", "info")
        return redirect(url_for("documind.detail", document_id=existing.id))

    document = Document(student_id=current_user.id, original_name=clean_display_name(storage.filename),
                        stored_name=new_stored_name(ext), file_type=ext, file_size=len(data),
                        sha256=digest, subject=(form.subject.data or "").strip() or None,
                        category=form.category.data, processing_status=STATUS_PROCESSING)
    db.session.add(document)
    db.session.flush()
    try:
        save_file(current_user.id, document.stored_name, data)
    except OSError:
        db.session.rollback()
        log.exception("Could not save upload")
        flash("The file could not be saved. Please try again.", "danger")
        return redirect(url_for("documind.index"))

    process_document(document, data)
    db.session.commit()
    if document.is_ready:
        flash(f"“{document.original_name}” was uploaded and analysed.", "success")
    else:
        flash(f"Uploaded, but the text could not be read: {document.error_message}", "warning")
    return redirect(url_for("documind.detail", document_id=document.id))


@bp.route("/<int:document_id>")
@login_required
def detail(document_id):
    document = own_document(document_id)
    analyses = (AIAnalysisHistory.query.filter_by(student_id=current_user.id, document_id=document.id)
                .order_by(AIAnalysisHistory.created_at.desc()).all())
    latest = {}
    for a in analyses:
        latest.setdefault(a.analysis_type, a)
    return render_template("documind/detail.html", document=document, summary=latest.get("summary"),
                           quiz=latest.get("quiz"), action_form=ActionForm(), llm_enabled=llm.is_enabled(),
                           question_form=QuestionForm(document_id=document.id))


@bp.route("/<int:document_id>/download")
@login_required
def download(document_id):
    document = own_document(document_id)
    try:
        path = file_path(current_user.id, document.stored_name)
        return send_file(path, mimetype=MIME[document.file_type], as_attachment=True,
                         download_name=document.original_name, max_age=0)
    except FileNotFoundError:
        abort(404)


@bp.route("/<int:document_id>/delete", methods=["POST"])
@login_required
def delete(document_id):
    form = ActionForm()
    if not form.validate_on_submit():
        abort(400)
    document = own_document(document_id)
    name, stored, doc_id = document.original_name, document.stored_name, document.id
    AIAnalysisHistory.query.filter_by(student_id=current_user.id, document_id=doc_id).delete()
    db.session.delete(document)  # chunks are deleted with it
    db.session.commit()
    delete_document_files(current_user.id, stored, doc_id)
    flash(f"“{name}” and everything generated from it were deleted.", "success")
    return redirect(url_for("documind.index"))


# ---------------- AI features ----------------
def _run(kind, document, llm_fn, extractive_fn):
    """Try the LLM method when enabled; fall back to the extractive one if it fails."""
    if llm.is_enabled():
        try:
            return "llm", llm_fn(document)
        except (llm.LLMError, ValueError) as exc:
            log.warning("LLM %s failed, using extractive method: %s", kind, exc)
            flash(f"The AI model could not create the {kind} ({exc}). "
                  "Showing the extractive version instead.", "warning")
    return "extractive", extractive_fn(document)


@bp.route("/<int:document_id>/summary", methods=["POST"])
@login_required
@limiter.limit("10 per minute")
def summary(document_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    document = own_document(document_id)
    if not document.is_ready:
        flash("This document has no readable text.", "warning")
        return redirect(url_for("documind.detail", document_id=document.id))
    method, result = _run("summary", document, llm_summary, extractive_summary)
    _save_analysis("summary", method, result, f"Summary of {document.original_name}", document)
    return redirect(url_for("documind.detail", document_id=document.id, _anchor="summary"))


@bp.route("/<int:document_id>/quiz", methods=["POST"])
@login_required
@limiter.limit("10 per minute")
def quiz(document_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    document = own_document(document_id)
    if not document.is_ready:
        flash("This document has no readable text.", "warning")
        return redirect(url_for("documind.detail", document_id=document.id))
    method, result = _run("quiz", document, llm_quiz, extractive_quiz)
    record = _save_analysis("quiz", method, result, f"Quiz on {document.original_name}", document)
    if not result["mcqs"] and not result["flashcards"]:
        flash("Not enough content to build questions from this document.", "warning")
    return redirect(url_for("documind.practice", analysis_id=record.id))


@bp.route("/practice/<int:analysis_id>")
@login_required
def practice(analysis_id):
    record = AIAnalysisHistory.query.filter_by(id=analysis_id, student_id=current_user.id,
                                               analysis_type="quiz").first_or_404()
    return render_template("documind/practice.html", record=record, quiz=record.result)


@bp.route("/ask", methods=["GET", "POST"])
@login_required
@limiter.limit("20 per minute", methods=["POST"])
def ask():
    form = QuestionForm()
    docs = (Document.query.filter_by(student_id=current_user.id, processing_status="ready")
            .order_by(Document.original_name).all())
    form.document_id.choices = [(0, "All my documents")] + [(d.id, d.original_name) for d in docs]
    if request.method == "GET" and request.args.get("document_id", type=int):
        form.document_id.data = request.args.get("document_id", type=int)

    result = None
    if form.validate_on_submit():
        doc_ids = [form.document_id.data] if form.document_id.data else None
        question = form.question.data.strip()
        try:
            result = answer_question(current_user.id, question, doc_ids)
        except llm.LLMError as exc:
            flash(f"The AI model could not answer ({exc}). Showing the extractive answer instead.", "warning")
            result = answer_question(current_user.id, question, doc_ids, use_llm=False)
        stored = dict(result, question=question)
        stored["sources"] = [dict(s, text=s["text"][:700]) for s in result["sources"]]
        _save_analysis("qa", result["method"], stored, question)

    history = (AIAnalysisHistory.query.filter_by(student_id=current_user.id, module_name="documind",
                                                 analysis_type="qa")
               .order_by(AIAnalysisHistory.created_at.desc()).limit(8).all())
    return render_template("documind/ask.html", form=form, result=result, history=history,
                           has_documents=bool(docs), llm_enabled=llm.is_enabled())


@bp.route("/history/<int:analysis_id>")
@login_required
def history_item(analysis_id):
    record = AIAnalysisHistory.query.filter_by(id=analysis_id, student_id=current_user.id).first_or_404()
    if record.analysis_type == "quiz":
        return redirect(url_for("documind.practice", analysis_id=record.id))
    if record.analysis_type == "summary" and record.document_id:
        return redirect(url_for("documind.detail", document_id=record.document_id, _anchor="summary"))
    return render_template("documind/answer.html", record=record, result=record.result)


@bp.app_template_filter("cite_badges")
def cite_badges(text):
    """Escape the answer, then turn [S1] into small clickable source badges."""
    import re

    from markupsafe import Markup, escape

    safe = str(escape(text or ""))
    return Markup(re.sub(r"\[(S\d+)\]", r'<a href="#src-\1" class="cite">\1</a>', safe))

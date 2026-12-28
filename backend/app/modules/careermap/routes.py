"""CareerMap AI pages: resume analysis, skills, career matches, skill gaps, roadmaps, progress."""

import json
import logging
from datetime import datetime, timezone

from flask import (
    Blueprint,
    abort,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
from flask_login import current_user, login_required

from ...extensions import db, limiter
from ...forms import ActionForm
from ...models import (
    AIAnalysisHistory,
    CareerProfile,
    LearningProgress,
    LearningRoadmap,
    Resume,
    Skill,
    StudentSkill,
)
from ...services import llm, scenes
from ..documind.parsers import extract_lines
from ..documind.storage import file_path
from ..documind.upload_service import handle_upload
from ..documind.validation import UploadError
from .catalog import ensure_seeded
from .forms import ResumeForm, SkillForm
from .matching import (
    academic_notes_for,
    apply_resume_skills,
    build_roadmap,
    recommend,
    skill_gap,
    student_skills,
)
from .resume_parser import parse_resume
from .stages import current_stage, mountain_data, roadmap_stages

bp = Blueprint("careermap", __name__, url_prefix="/careermap")
log = logging.getLogger(__name__)


@bp.before_request
def _seed():
    ensure_seeded()


def latest_resume(student_id):
    return Resume.query.filter_by(student_id=student_id).order_by(Resume.created_at.desc()).first()


@bp.route("/")
@login_required
def index():
    resume = latest_resume(current_user.id)
    results = recommend(current_user, resume.extracted_data if resume else None)
    skills = student_skills(current_user.id)
    return render_template(
        "careermap/index.html",
        results=results,
        skills=skills,
        resume=resume,
        scene=scenes.career_matches(results),
        roadmaps=LearningRoadmap.query.filter_by(student_id=current_user.id, is_active=True).all(),
    )


@bp.route("/resume", methods=["GET", "POST"])
@login_required
@limiter.limit("20 per hour", methods=["POST"])
def resume():
    form = ResumeForm()
    if form.validate_on_submit():
        _analyse_resume(form.file.data)
        return redirect(url_for("careermap.resume"))
    record = latest_resume(current_user.id)
    return render_template(
        "careermap/resume.html", form=form, resume=record, scene=scenes.resume(record)
    )


def _analyse_resume(file):
    """Check and save the file, read it, store the result and tell the student what was found."""
    try:
        document, duplicate = handle_upload(
            current_user.id, file, category="resume", allowed={"pdf", "docx"}
        )
    except UploadError as exc:
        flash(str(exc), "danger")
        return
    if not document.is_ready:
        flash(f"The resume text could not be read: {document.error_message}", "warning")
        return

    parsed = parse_resume(_resume_text(document))
    _save_resume(document, parsed)
    added, _updated = apply_resume_skills(current_user.id, parsed)

    message = f"Found {len(parsed['skills'])} skills in your resume."
    if added:
        message += f" Added {len(added)} new skills to your profile."
    if duplicate:
        message += " (This file was already uploaded, so it was re-analysed.)"
    flash(message, "success")


def _resume_text(document):
    try:
        with open(file_path(current_user.id, document.stored_name), "rb") as fh:
            return extract_lines(fh.read(), document.file_type)
    except FileNotFoundError:  # the host lost the stored file; the saved text still works
        return document.extracted_text


def _save_resume(document, parsed):
    record = Resume.query.filter_by(document_id=document.id).first()
    if record is None:
        record = Resume(student_id=current_user.id, document_id=document.id, extracted_data=parsed)
        db.session.add(record)
    else:
        record.extracted_data = parsed
        record.created_at = datetime.now(timezone.utc)
    _add_history(
        "resume",
        f"Resume analysis: {document.original_name}",
        {"skills": sorted(parsed["skills"]), "sections": parsed["sections_found"]},
        document_id=document.id,
    )
    db.session.commit()


def _add_history(analysis_type, title, result, method="extractive", document_id=None):
    db.session.add(
        AIAnalysisHistory(
            student_id=current_user.id,
            module_name="careermap",
            analysis_type=analysis_type,
            method=method,
            title=title,
            document_id=document_id,
            result=result,
        )
    )


@bp.route("/skills", methods=["GET", "POST"])
@login_required
def skills():
    form = SkillForm()
    all_skills = Skill.query.order_by(Skill.category, Skill.skill_name).all()
    form.skill_id.choices = [
        (s.id, f"{s.skill_name} ({s.category.replace('_', ' ')})") for s in all_skills
    ]
    if form.validate_on_submit():
        row = StudentSkill.query.filter_by(
            student_id=current_user.id, skill_id=form.skill_id.data
        ).first()
        if row is None:
            row = StudentSkill(student_id=current_user.id, skill_id=form.skill_id.data)
            db.session.add(row)
        row.proficiency_level = form.level.data
        row.evidence_source = "manual"  # the student's own correction always wins
        row.evidence_text = "Set by you"
        db.session.commit()
        flash("Skill saved.", "success")
        session["skill_packed"] = True  # the penguin packs it on the next page
        return redirect(url_for("careermap.skills"))
    rows = (
        StudentSkill.query.filter_by(student_id=current_user.id)
        .join(Skill)
        .order_by(Skill.category, Skill.skill_name)
        .all()
    )
    grouped = {}
    for r in rows:
        grouped.setdefault(r.skill.category, []).append(r)
    best = _best_career()
    gap = skill_gap(current_user.id, best) if best else {"missing": [], "coverage": 0}
    return render_template(
        "careermap/skills.html",
        form=form,
        grouped=grouped,
        action_form=ActionForm(),
        best=best,
        gap=gap,
        scene=scenes.skill_bag(
            gap["missing"],
            {s.skill_name: s.id for s in all_skills},
            packed=session.pop("skill_packed", False),
        ),
    )


def _best_career():
    """The best career match, or None if the admin has turned off every career."""
    resume = latest_resume(current_user.id)
    matches = recommend(current_user, resume.extracted_data if resume else None, save=False)
    return matches[0]["career"] if matches else None


@bp.route("/skills/<int:row_id>/delete", methods=["POST"])
@login_required
def delete_skill(row_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    row = StudentSkill.query.filter_by(id=row_id, student_id=current_user.id).first_or_404()
    db.session.delete(row)
    db.session.commit()
    flash("Skill removed.", "success")
    return redirect(url_for("careermap.skills"))


def active_career(career_id):
    return CareerProfile.query.filter_by(id=career_id, is_active=True).first_or_404()


@bp.route("/career/<int:career_id>")
@login_required
def career(career_id):
    career = active_career(career_id)
    roadmap = LearningRoadmap.query.filter_by(
        student_id=current_user.id, career_id=career.id, is_active=True
    ).first()
    gap = skill_gap(current_user.id, career)
    return render_template(
        "careermap/career.html",
        career=career,
        gap=gap,
        scene=scenes.skill_bag(gap["missing"]),
        roadmap=roadmap,
        action_form=ActionForm(),
        notes=academic_notes_for(current_user.id, career),
    )


TIPS_SYSTEM = (
    "You are a friendly career mentor for an Indian engineering student. Use ONLY the facts given. "
    "Do not invent courses, companies or statistics. Simple English."
)


@bp.route("/career/<int:career_id>/roadmap", methods=["POST"])
@login_required
@limiter.limit("10 per minute")
def make_roadmap(career_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    career = active_career(career_id)
    roadmap = build_roadmap(current_user, career, academic_notes_for(current_user.id, career))
    method = "llm" if _add_llm_tips(roadmap, career) else "extractive"
    _add_history(
        "roadmap",
        f"Roadmap: {career.career_name}",
        {"roadmap_id": roadmap.id, "coverage": roadmap.roadmap_data["coverage_at_start"]},
        method=method,
    )
    db.session.commit()
    flash(f"Your personalised {career.career_name} roadmap is ready.", "success")
    return redirect(url_for("careermap.roadmap", roadmap_id=roadmap.id))


def _add_llm_tips(roadmap, career):
    """Add short AI tips to the roadmap. Returns False if the AI model is off or fails."""
    if not llm.is_enabled():
        return False
    facts = {"career": career.career_name, "stages": roadmap.roadmap_data["stages"]}
    prompt = (
        "Here is the student's personalised roadmap as JSON:\n"
        f"{json.dumps(facts)}\n\nWrite 4 short, practical tips (one sentence each) "
        "for following this roadmap over the next 3 months. Return them as plain lines."
    )
    try:
        text = llm.generate(TIPS_SYSTEM, prompt, max_tokens=4000)
    except llm.LLMError as exc:
        log.warning("Roadmap tips failed: %s", exc)
        return False
    tips = [line.strip(" -•*\t") for line in text.splitlines() if line.strip()]
    roadmap.roadmap_data = {**roadmap.roadmap_data, "llm_tips": tips[:6]}
    return True


@bp.route("/roadmaps")
@login_required
def roadmaps():
    items = (
        LearningRoadmap.query.filter_by(student_id=current_user.id, is_active=True)
        .order_by(LearningRoadmap.created_at.desc())
        .all()
    )
    return render_template("careermap/roadmaps.html", roadmaps=items)


@bp.route("/roadmaps/<int:roadmap_id>")
@login_required
def roadmap(roadmap_id):
    roadmap = LearningRoadmap.query.filter_by(
        id=roadmap_id, student_id=current_user.id
    ).first_or_404()
    stages = roadmap_stages(roadmap)
    links = {
        task["task"][:255]: task["resource"]
        for stage in roadmap.roadmap_data["stages"]
        for task in stage["tasks"]
        if task.get("resource")
    }
    return render_template(
        "careermap/roadmap.html",
        roadmap=roadmap,
        stages=stages,
        resources=links,
        current=current_stage(stages),
        mountain=mountain_data(stages, roadmap.progress_pct),
        action_form=ActionForm(),
    )


@bp.route("/progress/<int:task_id>/toggle", methods=["POST"])
@login_required
def toggle_task(task_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    task = LearningProgress.query.filter_by(id=task_id, student_id=current_user.id).first_or_404()
    task.completion_status = not task.completion_status
    task.completed_at = datetime.now(timezone.utc) if task.completion_status else None
    db.session.commit()
    roadmap = db.session.get(LearningRoadmap, task.roadmap_id)
    if request.headers.get("X-Requested-With") == "fetch":
        return jsonify(done=task.completion_status, progress=roadmap.progress_pct)
    return redirect(url_for("careermap.roadmap", roadmap_id=task.roadmap_id))

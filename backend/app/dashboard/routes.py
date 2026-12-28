from flask import Blueprint, flash, redirect, render_template, url_for
from flask_login import current_user, login_required

from ..extensions import db
from ..forms import ActionForm
from ..models import AIAnalysisHistory
from ..modules.careermap.stages import current_stage, mountain_data, roadmap_stages
from ..services import intelligence
from ..todo.routes import open_items

bp = Blueprint("dashboard", __name__)


@bp.route("/")
def home():
    if current_user.is_authenticated:
        return redirect(url_for("dashboard.index"))
    return render_template("dashboard/landing.html")


def analysis_link(a):
    """Where a history item opens. Each module has its own detail page."""
    if a.module_name == "documind":
        return url_for("documind.history_item", analysis_id=a.id)
    if a.module_name == "intelligence":
        return url_for("dashboard.saved_report", analysis_id=a.id)
    if a.module_name == "careermap":
        return url_for("careermap.index")
    return url_for("dashboard.index")


@bp.app_context_processor
def _helpers():
    return {"analysis_link": analysis_link}


@bp.route("/dashboard")
@login_required
def index():
    snap = intelligence.snapshot(current_user)
    documents = snap["documents"]["study"]
    recent_analyses = (
        AIAnalysisHistory.query.filter_by(student_id=current_user.id)
        .order_by(AIAnalysisHistory.created_at.desc())
        .limit(5)
        .all()
    )
    sgpa_chart = [
        {"label": f"Sem {semester['semester']}", "sgpa": semester["sgpa"]}
        for semester in snap["academics"]["semesters"]
        if semester["sgpa"] is not None
    ]
    roadmap = snap["roadmaps"][0] if snap["roadmaps"] else None
    stages = roadmap_stages(roadmap) if roadmap else []
    return render_template(
        "dashboard/index.html",
        snap=snap,
        profile=snap["profile"],
        completeness=snap["completeness"],
        missing=snap["missing_profile"],
        dashboard_stats=_dashboard_stats(snap),
        suggestions=intelligence.suggestions(snap, url_for, limit=6),
        roadmap=roadmap,
        stages=stages,
        current=current_stage(stages),
        mountain=mountain_data(stages, roadmap.progress_pct if roadmap else 0),
        sgpa_chart=sgpa_chart,
        recent_documents=documents[:5],
        recent_analyses=recent_analyses,
        next_tasks=open_items().limit(4).all(),
        action_form=ActionForm(),
    )


def _dashboard_stats(snap):
    """(number, label, icon, link) for the coloured band under the mountain."""
    return [
        (
            len(snap["documents"]["study"]),
            "Study documents",
            "file-earmark-text",
            url_for("documind.index"),
        ),
        (
            len(snap["academics"]["results"]),
            "Subjects tracked",
            "graph-up",
            url_for("edupredict.index"),
        ),
        (len(snap["skills"]), "Skills recorded", "tools", url_for("careermap.skills")),
        (
            snap["activity"]["analyses"],
            "AI activities this week",
            "stars",
            url_for("dashboard.report"),
        ),
    ]


def _saved_reports():
    return (
        AIAnalysisHistory.query.filter_by(student_id=current_user.id, module_name="intelligence")
        .order_by(AIAnalysisHistory.created_at.desc())
        .limit(10)
        .all()
    )


@bp.route("/report")
@login_required
def report():
    snap = intelligence.snapshot(current_user, save_careers=True)
    return render_template(
        "dashboard/report.html",
        report=intelligence.report(snap, url_for),
        snap=snap,
        saved=_saved_reports(),
        action_form=ActionForm(),
        live=True,
    )


@bp.route("/report/save", methods=["POST"])
@login_required
def save_report():
    if not ActionForm().validate_on_submit():
        flash("Your session expired. Please try again.", "warning")
        return redirect(url_for("dashboard.report"))
    data = intelligence.report(intelligence.snapshot(current_user), url_for)
    item = AIAnalysisHistory(
        student_id=current_user.id,
        module_name="intelligence",
        analysis_type="report",
        method="rules",
        title=f"Development report, {data['generated_at']}",
        result=data,
    )
    db.session.add(item)
    db.session.commit()
    flash("Report saved. You can compare it with later reports to see your progress.", "success")
    return redirect(url_for("dashboard.saved_report", analysis_id=item.id))


@bp.route("/report/<int:analysis_id>")
@login_required
def saved_report(analysis_id):
    item = AIAnalysisHistory.query.filter_by(
        id=analysis_id, student_id=current_user.id, module_name="intelligence"
    ).first_or_404()
    return render_template(
        "dashboard/report.html",
        report=item.result,
        snap=None,
        saved=_saved_reports(),
        action_form=ActionForm(),
        live=False,
        item=item,
    )

from flask import Blueprint, redirect, render_template, url_for
from flask_login import current_user, login_required

from ..models import AIAnalysisHistory, Document
from ..services.profile_service import (get_or_create_profile, missing_profile_fields,
                                        profile_completeness)

bp = Blueprint("dashboard", __name__)


@bp.route("/")
def home():
    if current_user.is_authenticated:
        return redirect(url_for("dashboard.index"))
    return render_template("dashboard/landing.html")


@bp.route("/dashboard")
@login_required
def index():
    profile = get_or_create_profile(current_user)
    documents = (Document.query.filter_by(student_id=current_user.id)
                 .order_by(Document.upload_date.desc()))
    analyses = (AIAnalysisHistory.query.filter_by(student_id=current_user.id)
                .order_by(AIAnalysisHistory.created_at.desc()).limit(5).all())
    return render_template(
        "dashboard/index.html",
        profile=profile,
        recent_documents=documents.limit(5).all(),
        recent_analyses=analyses,
        dashboard_stats=[
            (documents.count(), "Documents", "file-earmark-text", url_for("documind.index")),
            (AIAnalysisHistory.query.filter_by(student_id=current_user.id).count(), "AI analyses", "stars",
             url_for("documind.ask")),
            (0, "Academic records", "graph-up", url_for("edupredict.index")),
            (0, "Career matches", "compass", url_for("careermap.index")),
        ],
        pending_cards=[
            ("edupredict.index", "graph-up", "Academic overview", "Academic analysis arrives in Phase 3."),
            ("careermap.index", "compass", "Career paths", "Career matching arrives in Phase 4."),
            ("careermap.index", "signpost-split", "Roadmap progress", "Your roadmap arrives in Phase 4."),
        ],
        completeness=profile_completeness(profile),
        missing=missing_profile_fields(profile),
    )

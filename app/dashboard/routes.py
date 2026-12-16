from flask import Blueprint, redirect, render_template, url_for
from flask_login import current_user, login_required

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
    return render_template(
        "dashboard/index.html",
        profile=profile,
        completeness=profile_completeness(profile),
        missing=missing_profile_fields(profile),
    )

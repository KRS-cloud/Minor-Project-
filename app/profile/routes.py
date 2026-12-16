from flask import Blueprint, flash, redirect, render_template, url_for
from flask_login import current_user, login_required

from ..extensions import db
from ..services.profile_service import get_or_create_profile, profile_completeness
from .forms import ProfileForm

bp = Blueprint("profile", __name__, url_prefix="/profile")


def _clean(text):
    text = (text or "").strip()
    return text or None


@bp.route("/")
@login_required
def view():
    profile = get_or_create_profile(current_user)
    return render_template("profile/view.html", profile=profile,
                           completeness=profile_completeness(profile))


@bp.route("/edit", methods=["GET", "POST"])
@login_required
def edit():
    # A student can only ever edit their own profile: there is no profile id in the URL.
    profile = get_or_create_profile(current_user)
    form = ProfileForm(obj=profile)
    if not form.is_submitted():
        form.name.data = current_user.name
    if form.validate_on_submit():
        current_user.name = form.name.data.strip()
        profile.college = _clean(form.college.data)
        profile.degree = _clean(form.degree.data)
        profile.branch = _clean(form.branch.data)
        profile.current_semester = form.current_semester.data
        profile.graduation_year = form.graduation_year.data
        interests = [i.strip() for i in (form.interests.data or "").split(",") if i.strip()]
        profile.interests = ", ".join(dict.fromkeys(interests)) or None
        db.session.commit()
        flash("Profile saved.", "success")
        return redirect(url_for("profile.view"))
    return render_template("profile/edit.html", form=form)

"""EduPredict module. Built in Phase 3; Phase 1 only reserves its place."""
from flask import Blueprint, render_template
from flask_login import login_required

bp = Blueprint("edupredict", __name__, url_prefix="/edupredict")


@bp.route("/")
@login_required
def index():
    return render_template("modules/coming_soon.html", module_key="edupredict",
                           title="EduPredict", section="Academic Analysis", phase=3)

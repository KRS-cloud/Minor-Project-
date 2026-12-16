"""CareerMap AI module. Built in Phase 4; Phase 1 only reserves its place."""
from flask import Blueprint, render_template
from flask_login import login_required

bp = Blueprint("careermap", __name__, url_prefix="/careermap")


@bp.route("/")
@login_required
def index():
    return render_template("modules/coming_soon.html", module_key="careermap",
                           title="CareerMap AI", section="Career Intelligence", phase=4)

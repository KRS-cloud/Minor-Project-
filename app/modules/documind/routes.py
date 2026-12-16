"""DocuMind AI module. Built in Phase 2; Phase 1 only reserves its place."""
from flask import Blueprint, render_template
from flask_login import login_required

bp = Blueprint("documind", __name__, url_prefix="/documind")


@bp.route("/")
@login_required
def index():
    return render_template("modules/coming_soon.html", module_key="documind",
                           title="DocuMind AI", section="Document Intelligence", phase=2)

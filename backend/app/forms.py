"""Forms used by more than one part of the app."""

from flask_wtf import FlaskForm
from wtforms import SubmitField


class ActionForm(FlaskForm):
    """Empty form: only carries the CSRF token for POST buttons (delete, generate, toggle)."""

    submit = SubmitField("Go")

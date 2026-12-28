from flask_wtf import FlaskForm
from wtforms import DateField, SelectField, StringField, SubmitField
from wtforms.validators import DataRequired, Length, Optional

from ..models.todo import MEDIUM, PRIORITIES


class TodoForm(FlaskForm):
    title = StringField(
        "Task",
        validators=[DataRequired(message="Write the task first."), Length(max=200)],
        render_kw={"placeholder": "e.g. Finish DBMS assignment", "autocomplete": "off"},
    )
    due_date = DateField("Due date (optional)", validators=[Optional()])
    priority = SelectField(
        "Priority", coerce=int, choices=list(PRIORITIES.items()), default=MEDIUM
    )
    submit = SubmitField("Save")

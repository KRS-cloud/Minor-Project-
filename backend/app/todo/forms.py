from datetime import date

from flask_wtf import FlaskForm
from wtforms import BooleanField, DateField, IntegerField, SelectField, StringField, SubmitField
from wtforms.validators import DataRequired, Length, NumberRange, Optional

from ..models.todo import GROUPS, B


class TodoForm(FlaskForm):
    title = StringField(
        "Task",
        validators=[DataRequired(message="Write the task first."), Length(max=200)],
        render_kw={"placeholder": "e.g. Review Chapter 4 notes", "autocomplete": "off"},
    )
    priority = SelectField(
        "Group",
        coerce=int,
        choices=[(number, f"{'ABC'[number - 1]}: {name}") for number, name in GROUPS.items()],
        default=B,
    )
    minutes = IntegerField(
        "Minutes",
        validators=[Optional(), NumberRange(1, 600, message="Use 1 to 600.")],
        render_kw={"placeholder": "25", "min": 1, "max": 600},
    )
    due_date = DateField("Day", validators=[Optional()], default=date.today)
    repeat_daily = BooleanField("Repeat every day")
    submit = SubmitField("Save")

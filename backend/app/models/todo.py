"""The student's own to-do list."""

from datetime import date, datetime, timezone

from ..extensions import db

# The three groups of a day. The number is saved in the "priority" column.
A, B, C = 1, 2, 3
GROUPS = {A: "Do first", B: "Important", C: "Life and admin"}


class TodoItem(db.Model):
    __tablename__ = "todo_items"

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = db.Column(db.String(200), nullable=False)
    due_date = db.Column(db.Date)
    priority = db.Column(db.SmallInteger, nullable=False, default=B)
    minutes = db.Column(db.SmallInteger)  # planned time, empty if the student did not say
    repeat_daily = db.Column(db.Boolean, nullable=False, default=False, server_default=db.false())
    top_date = db.Column(db.Date)  # the day for which this task is a top pick
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    completed_at = db.Column(db.DateTime(timezone=True))  # empty while the task is open

    __table_args__ = (db.CheckConstraint("priority BETWEEN 1 AND 3", name="ck_todo_priority"),)

    @property
    def is_done(self):
        return self.completed_at is not None

    @property
    def letter(self):
        return "ABC"[self.priority - 1]

    @property
    def group_label(self):
        return f"{self.letter}: {GROUPS[self.priority]}"

    @property
    def is_top(self):
        return self.top_date is not None and self.top_date == self.due_date

    @property
    def is_late(self):
        return not self.is_done and self.due_date is not None and self.due_date < date.today()

    @property
    def due_label(self):
        """The due date in simple words."""
        if self.due_date is None:
            return "No due date"
        days = (self.due_date - date.today()).days
        if not self.is_done:
            if days < 0:
                return f"{-days} day{'' if days == -1 else 's'} late"
            if days == 0:
                return "Due today"
            if days == 1:
                return "Due tomorrow"
        return f"Due {self.due_date.day} {self.due_date:%b %Y}"

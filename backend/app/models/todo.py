"""The student's own to-do list."""

from datetime import date, datetime, timezone

from ..extensions import db

HIGH, MEDIUM, LOW = 1, 2, 3
PRIORITIES = {HIGH: "High", MEDIUM: "Medium", LOW: "Low"}


class TodoItem(db.Model):
    __tablename__ = "todo_items"

    id = db.Column(db.Integer, primary_key=True)
    student_id = db.Column(
        db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title = db.Column(db.String(200), nullable=False)
    due_date = db.Column(db.Date)
    priority = db.Column(db.SmallInteger, nullable=False, default=MEDIUM)
    created_at = db.Column(
        db.DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    completed_at = db.Column(db.DateTime(timezone=True))  # empty while the task is open

    __table_args__ = (db.CheckConstraint("priority BETWEEN 1 AND 3", name="ck_todo_priority"),)

    @property
    def is_done(self):
        return self.completed_at is not None

    @property
    def priority_label(self):
        return PRIORITIES[self.priority]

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

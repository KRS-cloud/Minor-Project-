from datetime import datetime, timezone

from flask_login import UserMixin
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db, login_manager

ROLE_STUDENT = "student"
ROLE_ADMIN = "admin"


class User(UserMixin, db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), nullable=False, unique=True, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default=ROLE_STUDENT)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False,
                           default=lambda: datetime.now(timezone.utc))

    profile = db.relationship("StudentProfile", back_populates="user",
                              uselist=False, cascade="all, delete-orphan")
    subjects = db.relationship("Subject", cascade="all, delete-orphan", passive_deletes=True, lazy="dynamic")
    documents = db.relationship("Document", cascade="all, delete-orphan",
                                passive_deletes=True, lazy="dynamic")

    __table_args__ = (
        db.CheckConstraint(f"role IN ('{ROLE_STUDENT}', '{ROLE_ADMIN}')", name="ck_users_role"),
    )

    def set_password(self, password: str) -> None:
        # Werkzeug uses scrypt with a random salt by default.
        self.password_hash = generate_password_hash(password)

    def check_password(self, password: str) -> bool:
        return check_password_hash(self.password_hash, password)

    @property
    def is_admin(self) -> bool:
        return self.role == ROLE_ADMIN

    def __repr__(self):
        return f"<User {self.id} {self.email}>"


@login_manager.user_loader
def load_user(user_id):
    if not str(user_id).isdigit():
        return None
    return db.session.get(User, int(user_id))

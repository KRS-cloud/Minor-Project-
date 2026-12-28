import hashlib
import hmac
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
    # An admin can disable an account (e.g. misuse). A disabled user cannot log in.
    is_disabled = db.Column(db.Boolean, nullable=False, default=False, server_default=db.false())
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

    def get_id(self) -> str:
        """The value kept in the login cookie: the user id plus a short fingerprint of the password hash.

        Changing the password logs out every other device, and a cookie from a deleted account can
        never open a newer account that was given the same id (SQLite reuses ids)."""
        fingerprint = hashlib.sha256(self.password_hash.encode()).hexdigest()[:20]
        return f"{self.id}-{fingerprint}"

    @property
    def is_active(self) -> bool:  # used by Flask-Login: disabled users are logged out and cannot log in
        return not self.is_disabled

    @property
    def is_admin(self) -> bool:
        return self.role == ROLE_ADMIN

    def __repr__(self):
        return f"<User {self.id} {self.email}>"


@login_manager.user_loader
def load_user(user_id):
    number = str(user_id).split("-")[0]
    if not (number.isascii() and number.isdigit()):
        return None
    user = db.session.get(User, int(number))
    if user is None or not hmac.compare_digest(user.get_id().encode(), str(user_id).encode()):
        return None
    return user

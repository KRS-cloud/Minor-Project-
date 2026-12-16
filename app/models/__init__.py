"""Database models. Phase 1 has User and StudentProfile.
Later phases add Documents, AcademicRecords, Skills, etc. in their own files."""
from .student_profile import StudentProfile
from .user import User

__all__ = ["User", "StudentProfile"]

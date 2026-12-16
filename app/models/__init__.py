"""Database models. Each phase adds its own model files."""
from .academic import AcademicRecord, Subject
from .analysis import AIAnalysisHistory
from .document import Document, DocumentChunk
from .student_profile import StudentProfile
from .user import User

__all__ = ["User", "StudentProfile", "Document", "DocumentChunk", "AIAnalysisHistory",
           "Subject", "AcademicRecord"]

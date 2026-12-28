"""Account privacy tools: export all of a student's data, and delete the account with all its files."""

import json
import os
import shutil
from datetime import datetime, timezone

from flask import current_app

from ..extensions import db
from ..models import (
    AIAnalysisHistory,
    Document,
    LearningRoadmap,
    Resume,
    StudentSkill,
    Subject,
    TodoItem,
)

PROFILE_FIELDS = (
    "college",
    "degree",
    "branch",
    "current_semester",
    "graduation_year",
    "interests",
)
RECORD_FIELDS = (
    "internal_marks",
    "internal_max",
    "external_marks",
    "external_max",
    "assignment_marks",
    "assignment_max",
    "attendance",
    "academic_year",
)


def _iso(dt):
    return dt.isoformat() if dt else None


def export_data(user):
    """Everything stored about this user, as JSON. Uploaded files themselves are not included
    (the student can download each one from DocuMind); their metadata is."""
    own = {"student_id": user.id}
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "created_at": _iso(user.created_at),
        },
        "profile": _pick(user.profile, PROFILE_FIELDS),
        "subjects": [_subject(s) for s in Subject.query.filter_by(**own)],
        "documents": [_document(d) for d in Document.query.filter_by(**own)],
        "skills": [_skill(s) for s in StudentSkill.query.filter_by(**own)],
        "resumes": [r.extracted_data for r in Resume.query.filter_by(**own)],
        "roadmaps": [_roadmap(r) for r in LearningRoadmap.query.filter_by(**own)],
        "todo_list": [_todo(t) for t in TodoItem.query.filter_by(**own)],
        "ai_history": [_analysis(a) for a in AIAnalysisHistory.query.filter_by(**own)],
    }
    return json.dumps(data, indent=2, ensure_ascii=False, default=str)


def _pick(row, fields):
    """{field: value} for the given columns, or None if the row does not exist."""
    return {name: getattr(row, name) for name in fields} if row else None


def _subject(subject):
    return {
        "name": subject.subject_name,
        "code": subject.subject_code,
        "semester": subject.semester,
        "credits": subject.credits,
        "record": _pick(subject.record, RECORD_FIELDS),
    }


def _document(document):
    return {
        "name": document.original_name,
        "type": document.file_type,
        "size_bytes": document.file_size,
        "subject": document.subject,
        "category": document.category,
        "uploaded": _iso(document.upload_date),
        "status": document.processing_status,
    }


def _skill(row):
    return {
        "skill": row.skill.skill_name,
        "level": row.proficiency_level,
        "source": row.evidence_source,
    }


def _roadmap(roadmap):
    return {
        "career": roadmap.career.career_name,
        "active": roadmap.is_active,
        "created": _iso(roadmap.created_at),
        "tasks": [{"task": t.task_name, "done": t.completion_status} for t in roadmap.tasks],
    }


def _todo(item):
    return {
        "task": item.title,
        "due_date": _iso(item.due_date),
        "group": item.group_label,
        "minutes": item.minutes,
        "every_day": item.repeat_daily,
        "created": _iso(item.created_at),
        "completed": _iso(item.completed_at),
    }


def _analysis(analysis):
    return {
        "module": analysis.module_name,
        "type": analysis.analysis_type,
        "title": analysis.title,
        "method": analysis.method,
        "created": _iso(analysis.created_at),
        "result": analysis.result,
    }


def delete_account(user):
    """Delete the user, every database row that belongs to them, and their files on disk."""
    sid = int(user.id)
    db.session.delete(user)  # database rows are removed by ON DELETE CASCADE / ORM cascades
    db.session.commit()
    for key in ("UPLOAD_FOLDER", "EMBEDDINGS_FOLDER"):
        base = os.path.abspath(current_app.config[key])
        folder = os.path.abspath(os.path.join(base, str(sid)))
        if folder.startswith(base + os.sep) and os.path.isdir(folder):
            shutil.rmtree(folder, ignore_errors=True)

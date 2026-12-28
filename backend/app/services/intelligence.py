"""Centralized intelligence engine.

It reads ONE student's data from all three modules (documents, academics, skills/careers)
and combines it into:
  * a snapshot   – one place with everything known about the student
  * suggestions  – cross-module, explainable next steps, sorted by priority
  * a report     – the integrated student development report

Everything here is rule based and transparent: each suggestion says which data it used
and why it was made. Every query is filtered by student_id, so one student's data is
never mixed with another's.
"""

from datetime import datetime, timedelta, timezone

from ..models import AIAnalysisHistory, Document, LearningProgress, LearningRoadmap, Resume
from ..modules.careermap.catalog import resources
from ..modules.careermap.matching import recommend, skill_gap, student_skills
from ..modules.edupredict.analytics import MIN_ATTENDANCE, analyse
from ..modules.edupredict.predictor import get_predictor
from .profile_service import get_or_create_profile, missing_profile_fields, profile_completeness

SOURCE_LABELS = {
    "documents": "DocuMind",
    "academics": "EduPredict",
    "career": "CareerMap",
    "profile": "Profile",
}


# ---------------- Snapshot: everything known about one student ----------------
def snapshot(student, save_careers=False):
    """Everything EduPath AI knows about one student, gathered from all modules."""
    student_id = student.id
    profile = get_or_create_profile(student)
    academics = analyse(student_id, get_predictor())
    resume = (
        Resume.query.filter_by(student_id=student_id).order_by(Resume.created_at.desc()).first()
    )

    # Recomputed each time (9 careers, fast) so it always reflects the latest skills and marks.
    # save_careers=True also stores the result in career_recommendations.
    careers = recommend(student, resume.extracted_data if resume else None, save=save_careers)
    top_career = careers[0] if careers and careers[0]["score"] > 0 else None

    return {
        "student": student,
        "profile": profile,
        "completeness": profile_completeness(profile),
        "missing_profile": missing_profile_fields(profile),
        "academics": academics,
        "skills": student_skills(student_id),
        "documents": _documents(student_id),
        "resume": resume,
        "careers": careers,
        "top_career": top_career,
        "gap": skill_gap(student_id, top_career["career"]) if top_career else None,
        "roadmaps": _active_roadmaps(student_id),
        "activity": _activity(student_id),
    }


def _documents(student_id):
    documents = (
        Document.query.filter_by(student_id=student_id).order_by(Document.upload_date.desc()).all()
    )
    study = [d for d in documents if d.category != "resume"]
    return {"all": documents, "study": study, "ready": [d for d in study if d.is_ready]}


def _active_roadmaps(student_id):
    return (
        LearningRoadmap.query.filter_by(student_id=student_id, is_active=True)
        .order_by(LearningRoadmap.created_at.desc())
        .all()
    )


def _activity(student_id, days=7):
    """What the student did in the last few days."""
    since = datetime.now(timezone.utc) - timedelta(days=days)
    analyses = AIAnalysisHistory.query.filter(
        AIAnalysisHistory.student_id == student_id, AIAnalysisHistory.created_at >= since
    ).all()
    by_type = {}
    for analysis in analyses:
        by_type[analysis.analysis_type] = by_type.get(analysis.analysis_type, 0) + 1
    tasks_done = LearningProgress.query.filter(
        LearningProgress.student_id == student_id, LearningProgress.completed_at >= since
    ).count()
    return {"days": days, "analyses": len(analyses), "by_type": by_type, "tasks_done": tasks_done}


# ---------------- Suggestions: explainable next steps ----------------
def suggestions(snap, url_for, limit=8):
    """Combine signals from all modules into explainable next steps.

    Priority (higher = more urgent) comes from simple rules, listed here so it is easy to check:
      100 weak or at-risk subject that the top career also needs (academics + career)
       90 weak or at-risk subject, with your own notes to revise from (academics + documents)
       80 weak or at-risk subject without notes (academics)
       70 low attendance (academics)
       60 missing key skill for the top career that your notes already cover (career + documents)
       50 next unfinished roadmap task (career)
       40 missing key skill for the top career (career)
       30 a missing input (no marks, no skills, no notes, profile incomplete)
    """
    steps = [
        *_weak_subject_steps(snap, url_for),
        *_attendance_steps(snap, url_for),
        *_missing_skill_steps(snap, url_for),
        *_roadmap_steps(snap, url_for),
        *_missing_input_steps(snap, url_for),
    ]
    steps.sort(key=lambda step: -step["priority"])
    return steps[:limit]


def _step(priority, title, why, sources, action=None, link=None, icon="lightbulb"):
    return {
        "priority": priority,
        "title": title,
        "why": why,
        "sources": [SOURCE_LABELS[s] for s in sources],
        "action": action,
        "link": link,
        "icon": icon,
    }


def _mentions(document, term):
    """True if the document's subject, name or top keywords contain this term."""
    keywords = [k["term"] for k in (document.keywords or [])[:25]]
    text = " ".join([document.subject or "", document.original_name, *keywords])
    return term.lower() in text.lower()


def _notes_for_subject(documents, subject_name):
    name = subject_name.lower()
    return [
        d
        for d in documents
        if _mentions(d, subject_name) or (d.subject and d.subject.lower() in name)
    ]


def _weak_subject_steps(snap, url_for):
    top = snap["top_career"]
    career = top["career"] if top else None
    career_subjects = [k.lower() for k in career.related_subjects] if career else []

    for result in snap["academics"]["weak"][:4]:
        name = result.subject.subject_name
        reason = _weak_subject_reason(result)
        notes = _notes_for_subject(snap["documents"]["ready"], name)
        notes_link = url_for("documind.detail", document_id=notes[0].id) if notes else None

        if any(key in name.lower() for key in career_subjects):
            yield _step(
                100,
                f"Improve {name}: it matters for {career.career_name}",
                f"{reason}. {career.career_name} is your best career match and uses this subject.",
                ["academics", "career", "documents"] if notes else ["academics", "career"],
                action="Make a practice quiz from your notes"
                if notes
                else "Upload your notes for this subject",
                link=notes_link or url_for("documind.index"),
                icon="exclamation-triangle",
            )
        elif notes:
            yield _step(
                90,
                f"Revise {name} from your notes",
                f'{reason}. Your document "{notes[0].original_name}" covers it.',
                ["academics", "documents"],
                action="Open the document and take a quiz",
                link=notes_link,
                icon="journal-check",
            )
        else:
            yield _step(
                80,
                f"Give extra time to {name}",
                f"{reason}. No notes for it are uploaded yet.",
                ["academics"],
                action="Upload notes so EduPath AI can make quizzes",
                link=url_for("documind.index"),
                icon="journal-x",
            )


def _weak_subject_reason(result):
    name = result.subject.subject_name
    reason = (
        f"{name}: {result.pct:.0f}% so far" if result.pct is not None else f"{name}: no marks yet"
    )
    if result.at_risk:
        risk = result.prediction["risk_probability"] * 100
        reason += (
            f"; the ML model (experimental) estimates a {risk:.0f}% risk of finishing below 50%"
        )
    return reason


def _attendance_steps(snap, url_for):
    for result in snap["academics"]["results"]:
        if result.low_attendance:
            yield _step(
                70,
                f"Raise attendance in {result.subject.subject_name}",
                f"Attendance is {result.attendance:.0f}%; many universities require "
                f"{MIN_ATTENDANCE}% to sit the exam.",
                ["academics"],
                link=url_for("edupredict.index"),
                icon="calendar-x",
            )


def _missing_skill_steps(snap, url_for):
    if not snap["gap"]:
        return
    career = snap["top_career"]["career"]
    important = [item for item in snap["gap"]["missing"] if item["weight"] >= 2]

    for item in important[:3]:
        skill = item["skill"]
        reason = f"{skill} is a {item['priority'].lower()}-priority skill for {career.career_name}"
        notes = [d for d in snap["documents"]["ready"] if _mentions(d, skill)]
        if notes:
            yield _step(
                60,
                f"Learn {skill} from your own notes",
                f'{reason}, and your document "{notes[0].original_name}" mentions it.',
                ["career", "documents"],
                action="Ask your documents about it",
                link=url_for("documind.ask"),
                icon="book",
            )
        else:
            gap_page = url_for("careermap.career", career_id=career.id)
            action, link = resources().get(skill) or ("See the skill gap", gap_page)
            yield _step(
                40,
                f"Learn {skill}",
                f"{reason} and is not in your skills yet.",
                ["career"],
                action=action,
                link=link,
                icon="tools",
            )


def _roadmap_steps(snap, url_for):
    for roadmap in snap["roadmaps"][:2]:
        next_task = next((t for t in roadmap.tasks if not t.completion_status), None)
        if next_task:
            yield _step(
                50,
                f"Next on your {roadmap.career.career_name} roadmap: {next_task.task_name}",
                f"You have finished {roadmap.progress_pct}% of this roadmap.",
                ["career"],
                action="Open roadmap",
                link=url_for("careermap.roadmap", roadmap_id=roadmap.id),
                icon="signpost-split",
            )


def _missing_input_steps(snap, url_for):
    if not snap["academics"]["results"]:
        yield _step(
            30,
            "Add your subject marks",
            "Academic analysis and predictions need your marks.",
            ["academics"],
            action="Add marks",
            link=url_for("edupredict.records"),
            icon="journal-plus",
        )
    if not snap["skills"]:
        yield _step(
            30,
            "Upload your resume or add skills",
            "Career matching needs your skills.",
            ["career"],
            action="Add skills",
            link=url_for("careermap.resume"),
            icon="file-earmark-person",
        )
    if not snap["documents"]["study"]:
        yield _step(
            30,
            "Upload your study notes",
            "Summaries, quizzes and answers are made from your own notes.",
            ["documents"],
            action="Upload notes",
            link=url_for("documind.index"),
            icon="cloud-upload",
        )
    if snap["missing_profile"]:
        yield _step(
            30,
            "Complete your profile",
            "Missing: " + ", ".join(snap["missing_profile"]) + ".",
            ["profile"],
            action="Edit profile",
            link=url_for("profile.edit"),
            icon="person-circle",
        )


# ---------------- Report ----------------
def report(snap, url_for):
    """Integrated student development report (plain data, shown by a template and saved to history)."""
    academics, gap = snap["academics"], snap["gap"]
    return {
        "generated_at": datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC"),
        "academic": {
            "cgpa": academics["cgpa"],
            "overall_pct": academics["overall_pct"],
            "credits": academics["credits_completed"],
            "semesters": academics["semesters"],
            "trend": academics["trend"],
            "subjects": len(academics["results"]),
        },
        "strengths": _strengths(snap),
        "weaknesses": _weaknesses(snap),
        "skills": sorted(snap["skills"]),
        "documents": len(snap["documents"]["study"]),
        "careers": [
            {
                "name": match["career"].career_name,
                "score": match["score"],
                "reasons": match["explanation"].get("reasons", [])[:3],
            }
            for match in snap["careers"][:3]
            if match["score"] > 0
        ],
        "gap": {
            "coverage": gap["coverage"],
            "missing": [item["skill"] for item in gap["missing"]][:8],
        }
        if gap
        else None,
        "roadmaps": [
            {"career": r.career.career_name, "progress": r.progress_pct} for r in snap["roadmaps"]
        ],
        "activity": snap["activity"],
        "suggestions": [
            {key: step[key] for key in ("title", "why", "sources")}
            for step in suggestions(snap, url_for)
        ],
    }


def _strengths(snap):
    subjects = [f"{r.subject.subject_name} ({r.pct:.0f}%)" for r in snap["academics"]["strong"][:5]]
    advanced_skills = [
        f"{name} ({skill.level_label})"
        for name, skill in snap["skills"].items()
        if skill.proficiency_level == 3
    ]
    return subjects + advanced_skills[:5]


def _weaknesses(snap):
    subjects = [
        f"{r.subject.subject_name} ({r.pct:.0f}%)"
        for r in snap["academics"]["weak"][:5]
        if r.pct is not None
    ]
    missing = snap["gap"]["missing"] if snap["gap"] else []
    key_skills = [
        f"{item['skill']} (missing, {item['priority'].lower()} priority)"
        for item in missing
        if item["weight"] >= 3
    ]
    return subjects + key_skills[:5]

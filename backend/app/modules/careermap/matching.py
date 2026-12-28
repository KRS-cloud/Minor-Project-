"""Career matching, skill gaps and roadmaps – transparent, weighted and explainable.

Matching score (0-100) = weighted average of up to four parts:
  Skills    60%  required skills you have, weighted by importance and by your level
  Academics 20%  your marks in subjects related to the career (from EduPredict)
  Interests 10%  overlap between your profile interests and the career
  Profile text similarity 10%  TF-IDF similarity of your skills/projects to the career description
If a part has no data (e.g. no marks yet), it is left out and the others are re-weighted.
A high score means "your profile looks similar to what this career needs", NOT "you are qualified".
"""

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from ...extensions import db
from ...models import (
    CareerProfile,
    CareerRecommendation,
    LearningProgress,
    LearningRoadmap,
    Skill,
    StudentSkill,
    Subject,
)
from ..edupredict.analytics import subject_result
from .catalog import ensure_seeded, resources

WEIGHTS = {"skills": 0.6, "academics": 0.2, "interests": 0.1, "similarity": 0.1}
LEVEL_FACTOR = {1: 0.6, 2: 0.85, 3: 1.0}
PRIORITY = {3: "High", 2: "Medium", 1: "Low"}


def student_skills(student_id):
    rows = StudentSkill.query.filter_by(student_id=student_id).all()
    return {r.skill.skill_name: r for r in rows}


def _related_subjects(student_id, career):
    out = []
    for s in Subject.query.filter_by(student_id=student_id).all():
        name = s.subject_name.lower()
        if any(k in name for k in career.related_subjects):
            res = subject_result(s)
            if res.pct is not None:
                out.append((s.subject_name, res.pct))
    return out


def _interest_overlap(profile, career):
    interests = [i.lower() for i in (profile.interest_list if profile else [])]
    hits = [i for i in interests if any(k in i or i in k for k in career.interests)]
    return hits, interests


def _profile_text(skills, profile, resume_data):
    parts = [" ".join(skills)]
    if profile:
        parts.append(" ".join(profile.interest_list))
    if resume_data:
        parts += resume_data.get("projects", []) + resume_data.get("experience", [])
    return " ".join(parts)


def score_career(career, skills, related, interest_hits, interests, similarity):
    """Return (score 0-100, explanation) for one career."""
    required = career.required_skills
    have = [req["skill"] for req in required if req["skill"] in skills]
    missing_high = [r["skill"] for r in required if r["weight"] == 3 and r["skill"] not in skills]

    parts = {"skills": _skill_part(required, skills)}
    if related:
        parts["academics"] = min(1.0, sum(pct for _, pct in related) / len(related) / 100)
    if interests:
        parts["interests"] = min(1.0, len(interest_hits) / max(1, min(len(interests), 3)))
    if similarity is not None:
        parts["similarity"] = similarity

    # Parts without data are left out, so the remaining weights are scaled up.
    weight_sum = sum(WEIGHTS[name] for name in parts)
    score = sum(parts[name] * WEIGHTS[name] for name in parts) / weight_sum * 100
    return round(score, 1), {
        "parts": {name: round(value * 100) for name, value in parts.items()},
        "weights": {name: WEIGHTS[name] for name in parts},
        "reasons": _match_reasons(have, len(required), related, interest_hits, missing_high),
        "have": have,
        "missing_high": missing_high,
    }


def _skill_part(required, skills):
    """Share of the required skill weight the student has (0-1), adjusted by their level."""
    total = sum(req["weight"] for req in required)
    got = sum(
        req["weight"] * LEVEL_FACTOR[skills[req["skill"]].proficiency_level]
        for req in required
        if req["skill"] in skills
    )
    return got / total if total else 0


def _match_reasons(have, required_count, related, interest_hits, missing_high):
    reasons = []
    if have:
        names = ", ".join(have[:6]) + ("…" if len(have) > 6 else "")
        reasons.append(f"You have {len(have)} of {required_count} required skills: {names}")
    if related:
        subjects = ", ".join(f"{name} ({pct:.0f}%)" for name, pct in related[:4])
        reasons.append(f"Related subjects: {subjects}")
    if interest_hits:
        reasons.append("Matches your interests: " + ", ".join(interest_hits))
    if missing_high:
        reasons.append("Key skills still missing: " + ", ".join(missing_high[:5]))
    return reasons


def recommend(student, resume_data=None, save=True):
    """All active careers with their score and explanation, best match first."""
    ensure_seeded()
    careers = (
        CareerProfile.query.filter_by(is_active=True).order_by(CareerProfile.career_name).all()
    )
    skills = student_skills(student.id)
    similarities = _text_similarities(
        _profile_text(list(skills), student.profile, resume_data), careers
    )

    results = []
    for career in careers:
        related = _related_subjects(student.id, career)
        hits, interests = _interest_overlap(student.profile, career)
        score, explanation = score_career(
            career, skills, related, hits, interests, similarities.get(career.id)
        )
        results.append({"career": career, "score": score, "explanation": explanation})
    results.sort(key=lambda result: -result["score"])

    if save:
        _save_recommendations(student.id, results)
    return results


def _text_similarities(text, careers):
    """{career id: TF-IDF similarity between the student's text and the career}"""
    if not text.strip():
        return {}
    descriptions = [
        career.career_description + " " + " ".join(r["skill"] for r in career.required_skills)
        for career in careers
    ]
    vectorizer = TfidfVectorizer(stop_words="english").fit([*descriptions, text])
    scores = cosine_similarity(
        vectorizer.transform([text]), vectorizer.transform(descriptions)
    ).ravel()
    return {career.id: float(score) for career, score in zip(careers, scores)}


def _save_recommendations(student_id, results):
    CareerRecommendation.query.filter_by(student_id=student_id).delete()
    for result in results:
        db.session.add(
            CareerRecommendation(
                student_id=student_id,
                career_id=result["career"].id,
                matching_score=result["score"],
                explanation=result["explanation"],
            )
        )
    db.session.commit()


def _in_learning_order(required_skills):
    """By stage, then the most important skill first."""
    return sorted(required_skills, key=lambda req: (req["stage"], -req["weight"]))


def skill_gap(student_id, career):
    """Compare the student's skills with what a career needs."""
    skills = student_skills(student_id)
    existing, missing, weak = [], [], []
    for req in _in_learning_order(career.required_skills):
        item = {
            "skill": req["skill"],
            "weight": req["weight"],
            "priority": PRIORITY[req["weight"]],
            "stage": req["stage"],
            "stage_name": career.stages[req["stage"] - 1],
        }
        skill = skills.get(req["skill"])
        if skill is None:
            missing.append(item)
            continue
        item.update(
            level=skill.proficiency_level,
            level_label=skill.level_label,
            source=skill.evidence_source,
        )
        existing.append(item)
        if skill.proficiency_level == 1 and req["weight"] >= 2:
            weak.append(item)

    required_count = len(career.required_skills)
    return {
        "existing": existing,
        "missing": missing,
        "weak": weak,
        "learning_order": _in_learning_order(missing + weak),
        "coverage": round(len(existing) * 100 / required_count) if required_count else 0,
    }


def build_roadmap(student, career, academic_notes=None):
    """Create a personalised roadmap: known skills are marked as done (or 'strengthen' if
    Beginner), missing skills become tasks in stage order, weak related subjects are added
    to stage 1. A new roadmap replaces the active one for the same career."""
    gap = skill_gap(student.id, career)
    known = {item["skill"]: item for item in gap["existing"]}
    stages = [{"name": name, "tasks": []} for name in career.stages]

    for req in _in_learning_order(career.required_skills):
        stages[req["stage"] - 1]["tasks"].append(_skill_task(req, known.get(req["skill"])))
    for note in academic_notes or []:
        stages[0]["tasks"].insert(0, _task(note))
    stages[-1]["tasks"] += [
        _task(f"Build a portfolio project for {career.career_name}"),
        _task("Update your resume and re-upload it here", priority="Medium"),
    ]
    data = {
        "career": career.career_name,
        "coverage_at_start": gap["coverage"],
        "stages": stages,
    }
    return _save_roadmap(student.id, career.id, data)


def _task(text, skill=None, done=False, priority="High"):
    return {"task": text, "skill": skill, "done": done, "priority": priority}


def _skill_task(req, known):
    """The roadmap task for one required skill. `known` is the student's own level, if any."""
    name, priority = req["skill"], PRIORITY[req["weight"]]
    if known and known["level"] >= 2:
        text = f"{name}: already known ({known['level_label']}) – keep practising"
        return _task(text, name, done=True, priority=priority)

    task = _task(f"{'Strengthen' if known else 'Learn'} {name}", name, priority=priority)
    resource = resources().get(name)
    if resource:
        task["resource"] = {"title": resource[0], "url": resource[1]}
    return task


def _save_roadmap(student_id, career_id, data):
    LearningRoadmap.query.filter_by(
        student_id=student_id, career_id=career_id, is_active=True
    ).update({"is_active": False})
    roadmap = LearningRoadmap(student_id=student_id, career_id=career_id, roadmap_data=data)
    db.session.add(roadmap)
    db.session.flush()

    tasks = [
        (stage_number, task)
        for stage_number, stage in enumerate(data["stages"], start=1)
        for task in stage["tasks"]
    ]
    for position, (stage_number, task) in enumerate(tasks):
        db.session.add(
            LearningProgress(
                student_id=student_id,
                roadmap_id=roadmap.id,
                position=position,
                stage=stage_number,
                task_name=task["task"][:255],
                skill_name=task["skill"],
                completion_status=task["done"],
            )
        )
    db.session.commit()
    return roadmap


def academic_notes_for(student_id, career):
    return [
        f"Revise {name} – you scored {pct:.0f}% and it matters for this career"
        for name, pct in _related_subjects(student_id, career)
        if pct < 60
    ]


def apply_resume_skills(student_id, parsed):
    """Add skills found in a resume. Never lowers or overwrites skills the student set by hand.
    Returns (added names, updated names)."""
    added, updated = [], []
    current = student_skills(student_id)
    for name, info in parsed.get("skills", {}).items():
        existing = current.get(name)
        evidence = info["evidence"][:300]
        if existing is None:
            skill = Skill.query.filter_by(skill_name=name).first()
            if skill:
                db.session.add(
                    StudentSkill(
                        student_id=student_id,
                        skill_id=skill.id,
                        proficiency_level=info["level"],
                        evidence_source="resume",
                        evidence_text=evidence,
                    )
                )
                added.append(name)
        elif existing.evidence_source == "resume" and info["level"] > existing.proficiency_level:
            existing.proficiency_level = info["level"]
            existing.evidence_text = evidence
            updated.append(name)
    db.session.commit()
    return added, updated

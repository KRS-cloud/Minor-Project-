"""Academic performance analysis: percentages, grade points, SGPA/CGPA, strengths,
weaknesses, trends and explainable recommendations.

Grade-point scale: a common Indian 10-point scale (UGC-style). Universities differ,
so the scale is defined in one place (GRADE_SCALE) and shown to the student."""

from dataclasses import dataclass, field

from ...models import Document, Subject

# (minimum %, grade, points)
GRADE_SCALE = [
    (90, "O", 10),
    (80, "A+", 9),
    (70, "A", 8),
    (60, "B+", 7),
    (50, "B", 6),
    (45, "C", 5),
    (40, "P", 4),
    (0, "F", 0),
]
STRONG_PCT = 75
WEAK_PCT = 50
MIN_ATTENDANCE = 75
WEEKLY_STUDY_HOURS = 12


@dataclass
class SubjectResult:
    """The calculated result of one subject."""

    subject: Subject
    pct: float | None
    internal_pct: float | None
    complete: bool  # external marks entered
    grade: str | None = None
    points: int | None = None
    attendance: float | None = None
    prediction: dict | None = None
    flags: list = field(default_factory=list)

    @property
    def at_risk(self):
        return bool(self.prediction and self.prediction["at_risk"])

    @property
    def low_attendance(self):
        return self.attendance is not None and self.attendance < MIN_ATTENDANCE


# ---------------- One subject ----------------
def grade_for(pct):
    for minimum, grade, points in GRADE_SCALE:
        if pct >= minimum:
            return grade, points
    return "F", 0


def subject_result(subject):
    record = subject.record
    if record is None:
        return SubjectResult(subject, None, None, False)

    internal_pct = _percent([(record.internal_marks, record.internal_max)])
    pct = _percent(
        [
            (record.internal_marks, record.internal_max),
            (record.external_marks, record.external_max),
            (record.assignment_marks, record.assignment_max),
        ]
    )
    result = SubjectResult(
        subject,
        pct=round(pct, 1) if pct is not None else None,
        internal_pct=round(internal_pct, 1) if internal_pct is not None else None,
        complete=record.external_marks is not None,
        attendance=record.attendance,
    )
    if result.complete and pct is not None:
        result.grade, result.points = grade_for(pct)
    if result.low_attendance:
        result.flags.append(f"Attendance {result.attendance:.0f}% is below {MIN_ATTENDANCE}%")
    return result


def _percent(marks):
    """Percentage over all (marks, maximum) pairs that are filled in, or None."""
    entered = [(got, maximum) for got, maximum in marks if got is not None and maximum]
    if not entered:
        return None
    return sum(got for got, _ in entered) / sum(maximum for _, maximum in entered) * 100


# ---------------- All subjects ----------------
def analyse(student_id, predictor=None):
    """Full academic picture of one student: results, SGPA/CGPA, trend, strengths and advice."""
    subjects = (
        Subject.query.filter_by(student_id=student_id)
        .order_by(Subject.semester, Subject.subject_name)
        .all()
    )
    results = [subject_result(subject) for subject in subjects]
    completed = _completed(results)

    # Past failures = completed subjects below the pass mark, used by the ML model.
    past_failures = sum(1 for r in completed if r.points == 0)
    if predictor is not None:
        for result in results:
            if not result.complete and result.internal_pct is not None:
                result.prediction = predictor.predict(result.internal_pct, past_failures)

    scored = [r for r in results if r.pct is not None]
    strong = sorted((r for r in scored if r.pct >= STRONG_PCT), key=lambda r: -r.pct)
    weak = sorted((r for r in scored if r.pct < WEAK_PCT or r.at_risk), key=lambda r: r.pct)
    semesters = _semester_summary(results)

    return {
        "results": results,
        "semesters": semesters,
        "cgpa": _grade_point_average(completed),
        "overall_pct": _average([r.pct for r in completed]),
        "credits_completed": sum(r.subject.credits for r in completed),
        "strong": strong,
        "weak": weak,
        "trend": _trend(semesters),
        "past_failures": past_failures,
        "recommendations": recommendations(student_id, results, weak),
    }


def _completed(results):
    return [r for r in results if r.complete and r.points is not None]


def _average(values):
    return round(sum(values) / len(values), 1) if values else None


def _grade_point_average(completed):
    """Grade points weighted by credits (SGPA for one semester, CGPA for all)."""
    credits = sum(r.subject.credits for r in completed)
    if not credits:
        return None
    return round(sum(r.points * r.subject.credits for r in completed) / credits, 2)


def _semester_summary(results):
    by_semester = {}
    for result in results:
        by_semester.setdefault(result.subject.semester, []).append(result)

    summary = []
    for semester, semester_results in sorted(by_semester.items()):
        completed = _completed(semester_results)
        summary.append(
            {
                "semester": semester,
                "sgpa": _grade_point_average(completed),
                "subjects": len(semester_results),
                "completed": len(completed),
                "avg_pct": _average([r.pct for r in semester_results if r.pct is not None]),
            }
        )
    return summary


def _trend(semesters):
    """SGPA change between the last two finished semesters, or None."""
    finished = [s for s in semesters if s["sgpa"] is not None]
    if len(finished) < 2:
        return None
    previous, latest = finished[-2:]
    return {
        "from": previous["semester"],
        "to": latest["semester"],
        "change": round(latest["sgpa"] - previous["sgpa"], 2),
    }


# ---------------- Advice ----------------
def recommendations(student_id, results, weak, weekly_hours=WEEKLY_STUDY_HOURS):
    """Explainable, rule-based advice. Each item says WHY it was suggested."""
    items = [_weak_subject_advice(student_id, r) for r in weak[:5]]
    items += [_attendance_advice(r) for r in results if r.low_attendance]
    return {
        "items": items[:8],
        "weekly_plan": _weekly_plan(results, weekly_hours),
        "weekly_hours": weekly_hours,
    }


def _weak_subject_advice(student_id, result):
    name = result.subject.subject_name
    why = f"Your score is {result.pct:.0f}%" if result.pct is not None else "No marks yet"
    if result.at_risk:
        risk = result.prediction["risk_probability"] * 100
        why += f"; the model estimates a {risk:.0f}% risk of finishing below 50%"
    documents = _matching_documents(student_id, name)
    return {
        "title": f"Give extra time to {name}",
        "why": why,
        "documents": [{"id": d.id, "name": d.original_name} for d in documents],
        "action": "Revise its weakest units, practise past questions and generate a DocuMind quiz.",
    }


def _attendance_advice(result):
    return {
        "title": f"Improve attendance in {result.subject.subject_name}",
        "why": f"Attendance is {result.attendance:.0f}%. "
        f"Many universities require {MIN_ATTENDANCE}% to sit the exam.",
        "documents": [],
        "action": "Attend every remaining class and speak to the teacher if needed.",
    }


def _matching_documents(student_id, subject_name):
    """Up to three of the student's own documents about this subject."""
    name = subject_name.lower()
    matches = []
    for document in Document.query.filter_by(student_id=student_id, processing_status="ready"):
        keywords = [k["term"] for k in (document.keywords or [])[:10]]
        text = " ".join([document.subject or "", document.original_name, *keywords]).lower()
        if name in text or (document.subject and document.subject.lower() in name):
            matches.append(document)
    return matches[:3]


def _weekly_plan(results, weekly_hours):
    """Share the weekly hours between current subjects: more need means more hours."""
    # Only subjects without final marks can still be improved.
    current = [(_need(r), r) for r in results if r.pct is not None and not r.complete]
    current.sort(key=lambda pair: -pair[0])
    total_need = sum(need for need, _ in current) or 1
    return [
        {
            "subject": result.subject.subject_name,
            "hours": max(1, round(weekly_hours * need / total_need)),
            "why": _plan_reason(result),
        }
        for need, result in current[:5]
    ]


def _need(result):
    """How far below 100% a subject is, weighted by credits. Risky subjects get a boost."""
    need = (100 - result.pct) * result.subject.credits
    if result.at_risk:
        need *= 1.5
    if result.low_attendance:
        need *= 1.2
    return need


def _plan_reason(result):
    reasons = [f"{result.pct:.0f}% so far"]
    if result.at_risk:
        reasons.append("predicted at risk")
    if result.low_attendance:
        reasons.append(f"attendance {result.attendance:.0f}%")
    return ", ".join(reasons)

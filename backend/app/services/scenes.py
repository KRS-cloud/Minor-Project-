"""Small JSON for the 3D scene at the top of each page.

Each function returns {"name", "script", "data"}:
- name:   which scene to show (a function in frontend/static/js/scenes/)
- script: the file that holds this scene
- data:   what the scene needs: the first words of the character ("say") and the objects ("items")

Only the student's own data goes in, and it is the same data the page already shows.
"""

from flask import url_for

# Prediction weather. The model itself says "at risk" from 50%. "Some risk" is only a display step below that.
SOME_RISK_FROM = 0.25
LOW, SOME, HIGH = 0, 1, 2


def _scene(name, script, say, **data):
    return {"name": name, "script": script, "data": {"say": say, **data}}


def _short(text, length=22):
    text = str(text)
    return text if len(text) <= length else text[: length - 1].rstrip() + "…"


# ---------------- Documents ----------------
def library(documents):
    """The owl shows the three newest documents."""
    items = [
        {
            "label": _short(d.original_name),
            "url": url_for("documind.detail", document_id=d.id),
            "say": "Let me open it for you.",
        }
        for d in documents[:3]
    ]
    say = (
        "Pick a page. I will open it for you."
        if items
        else "The shelf is waiting for your first notes."
    )
    return _scene(
        "library", "documents", say, items=items, working="A new file! Let me check it first."
    )


def document(doc):
    say = (
        "Here it is. What shall we do with it?"
        if doc.is_ready
        else "I could not read the text of this file."
    )
    return _scene(
        "library", "documents", say, items=[{"label": _short(doc.original_name), "say": say}]
    )


def ask(has_documents, result=None):
    """The robot. After a question it shows if the answer was found."""
    data = {"working": "Let me look in your notes…"}
    if result:
        found = bool(result.get("found"))
        say = "Found it! Here is the page." if found else "Sorry, it is not in your notes."
        data.update(after="answer", result="yes" if found else "no")
    else:
        say = (
            "I only answer from your own notes."
            if has_documents
            else "Upload some notes first, then ask me."
        )
    return _scene("ask", "documents", say, **data)


def practice(question_count):
    say = (
        "Help me reach the flag!" if question_count else "There are no questions for this document."
    )
    return _scene("quiz", "documents", say, count=question_count)


# ---------------- Marks ----------------
def marks(semesters):
    """The goat. One cliff for each semester with an SGPA, as high as the SGPA."""
    items = [
        {
            "semester": s["semester"],
            "sgpa": s["sgpa"],
            "say": f"Semester {s['semester']}: SGPA {s['sgpa']:.1f}.",
        }
        for s in semesters
        if s["sgpa"] is not None
    ]
    if not items:
        return _scene("marks", "marks", "Add your marks and I will start to climb.", items=[])
    return _scene(
        "marks", "marks", "Click a cliff and I will jump there.", items=items, pick=len(items) - 1
    )


def risk_level(prediction):
    if prediction["at_risk"]:
        return HIGH
    return SOME if prediction["risk_probability"] >= SOME_RISK_FROM else LOW


WEATHER = {LOW: ("Sunny", "Low risk"), SOME: ("Cloudy", "Some risk"), HIGH: ("Rainy", "High risk")}


def prediction(pending):
    """The bear. The weather comes from the model result of the chosen subject."""
    words = {
        LOW: "Sunny! Keep going like this.",
        SOME: "Some clouds. Study a little more.",
        HIGH: "Rain! Let us make a plan now.",
    }
    items = [
        {"level": risk_level(r.prediction), "say": words[risk_level(r.prediction)]} for r in pending
    ]
    if not items:
        return _scene(
            "predict", "marks", "No forecast yet. Add a subject without final marks.", items=[]
        )
    # Start with the subject that needs help the most.
    worst = max(range(len(pending)), key=lambda i: pending[i].prediction["risk_probability"])
    return _scene("predict", "marks", items[worst]["say"], items=items, pick=worst)


def weather_examples():
    """The page about the model: one example of each weather, not a real result."""
    items = [
        {"level": level, "say": f"{sky} means {risk.lower()}."}
        for level, (sky, risk) in WEATHER.items()
    ]
    return _scene("predict", "marks", "I show the risk as weather.", items=items, pick=LOW)


# ---------------- Career ----------------
def career_matches(results):
    """The hiker and the roads to the three best matches."""
    items = [{"label": r["career"].career_name, "say": "Let us go this way!"} for r in results[:3]]
    return _scene("career", "career", "Which road shall I take?", items=items)


def skill_bag(missing, skill_ids=None, packed=False):
    """The penguin and up to four tools: the skills to learn next."""
    ids = skill_ids or {}
    items = [
        {
            "label": m["skill"],
            "option": ids.get(m["skill"]),
            "say": f"{m['skill']}: {m['priority'].lower()} priority.",
        }
        for m in missing[:4]
    ]
    if packed:
        return _scene(
            "skills", "career", "Packed! Your bag is getting better.", items=items, after="packed"
        )
    say = (
        "These tools are still missing in your bag."
        if items
        else "Your bag has everything it needs."
    )
    return _scene("skills", "career", say, items=items)


def resume(record):
    """The rabbit. The stamp is there when a resume was already read."""
    if record is None:
        return _scene("resume", "career", "Next resume, please!", working="Scanning your resume…")
    count = len(record.extracted_data.get("skills") or [])
    return _scene(
        "resume",
        "career",
        f"Stamped! I found {count} skill{'' if count == 1 else 's'}.",
        checked=True,
        after="done",
        working="Scanning your resume…",
    )


# ---------------- To-do list ----------------
def todo(today, done_today, just_done=False):
    """The squirrel. One acorn for each of today's next four tasks. Tasks finished today are in the basket."""
    items = [
        {
            "label": _short(t.title),
            "say": f"{t.group_label}. " + (f"{t.minutes} minutes." if t.minutes else t.due_label),
        }
        for t in today[:4]
    ]
    data = {"items": items, "open": len(today), "done": done_today}
    if just_done:
        say = "One more acorn in the basket!" if items else "Today is done! Time to rest."
        return _scene("todo", "todo", say, after="stored", **data)
    if items:
        say = "Start with the first acorn. Click it to hear more."
    elif done_today:
        say = "Today is done! Time to rest."
    else:
        say = "Nothing planned for today. Add a task and I will bring an acorn."
    return _scene("todo", "todo", say, **data)


# ---------------- Profile ----------------
def camp(parts):
    """Your camp. parts is a list of (label, filled): one lamp each."""
    on = [filled for _, filled in parts]
    say = "Welcome! All lamps are on." if all(on) else "Fill your profile to light the lamps."
    return _scene("profile", "profile", say, parts=on)

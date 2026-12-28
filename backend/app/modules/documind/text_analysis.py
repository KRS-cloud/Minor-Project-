"""Simple, explainable NLP helpers: sentence splitting, keywords and document type."""

import re

from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer

EXTRA_STOP = {
    "also",
    "using",
    "used",
    "use",
    "example",
    "fig",
    "figure",
    "page",
    "slide",
    "chapter",
    "unit",
    "et",
    "al",
    "eg",
    "ie",
    "etc",
    "may",
    "can",
    "will",
    "one",
    "two",
}
STOP_WORDS = list(ENGLISH_STOP_WORDS | EXTRA_STOP)

_ABBREV = r"(?<!\be\.g)(?<!\bi\.e)(?<!\betc)(?<!\bvs)(?<!\bDr)(?<!\bMr)(?<!\bMs)(?<!\bFig)"
_SENT_SPLIT = re.compile(_ABBREV + r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")


def split_sentences(text: str) -> list[str]:
    sentences = []
    for part in _SENT_SPLIT.split(text or ""):
        part = part.strip()
        if len(part.split()) >= 4:
            sentences.append(part)
    return sentences


def word_count(text: str) -> int:
    return len(re.findall(r"\b\w+\b", text or ""))


def extract_keywords(passages: list[str], top_n: int = 25) -> list[dict]:
    """Top terms by TF-IDF across the document's passages (1-3 word phrases)."""
    passages = [passage for passage in passages if passage.strip()]
    if not passages:
        return []
    vectorizer = TfidfVectorizer(
        stop_words=STOP_WORDS,
        ngram_range=(1, 3),
        max_features=5000,
        token_pattern=r"(?u)\b[A-Za-z][A-Za-z0-9+#-]{2,}\b",
        sublinear_tf=True,
    )
    try:
        scores = vectorizer.fit_transform(passages).sum(axis=0).A1
    except ValueError:  # only stop words
        return []

    ranked = sorted(
        zip(vectorizer.get_feature_names_out(), scores), key=lambda pair: pair[1], reverse=True
    )
    picked = []
    for term, score in ranked:
        # Skip a phrase that contains, or is part of, an already picked phrase.
        if any(term in p["term"] or p["term"] in term for p in picked):
            continue
        picked.append({"term": term, "score": round(float(score), 3)})
        if len(picked) >= top_n:
            break
    return picked


# Rule-based document type detection. Each rule lists signal words; the type with
# the most distinct signals wins. The matched words are shown to the student, so the
# decision is explainable (no black box).
TYPE_RULES = {
    "resume": [
        "curriculum vitae",
        "resume",
        "work experience",
        "experience",
        "education",
        "skills",
        "projects",
        "certifications",
        "linkedin",
        "github",
        "objective",
        "internship",
    ],
    "marksheet": [
        "marksheet",
        "grade card",
        "statement of marks",
        "sgpa",
        "cgpa",
        "seat no",
        "enrollment",
        "result",
        "credits earned",
        "grade points",
        "total marks",
    ],
    "question_paper": [
        "question paper",
        "attempt any",
        "answer any",
        "max. marks",
        "maximum marks",
        "time:",
        "q.1",
        "q1",
        "instructions to candidates",
        "marks]",
    ],
    "syllabus": [
        "syllabus",
        "course outcomes",
        "course objectives",
        "unit i",
        "unit 1",
        "teaching scheme",
        "examination scheme",
        "credits",
        "reference books",
        "prerequisite",
    ],
    "question_bank": [],  # found by counting questions, see is_question_bank()
    "lecture_slides": [],
    "notes": [],
}
TYPE_LABELS = {
    "resume": "Resume",
    "marksheet": "Marksheet",
    "question_paper": "Question paper",
    "question_bank": "Question bank",
    "syllabus": "Syllabus",
    "lecture_slides": "Lecture slides",
    "notes": "Study notes",
}


# A numbered item such as "Q.6 A temperature..." or "14.What is...".
_NUMBERED_ITEM = re.compile(
    r"(?:\bQ\s*\.?\s*\d{1,3}|(?<![\d.])\d{1,3})\s*[.):]\s*(?=[A-Z])|\bQ\.\s*\d{1,3}\s+"
)
_TASK_WORD = re.compile(
    r"\b(?:what|why|how|explain|define|describe|differentiate|distinguish|compare|calculate|find|"
    r"state|list|derive|discuss|draw|write|solve|prove)\b",
    re.I,
)
MIN_QUESTIONS = 8


def is_question_bank(text: str) -> bool:
    """True if the document is mostly a list of questions (question bank, question paper).

    Such a document has almost no answers in it, so the AI model must be told to use its
    own subject knowledge. Rule: at least 8 numbered items, and most of them ask something."""
    items = _NUMBERED_ITEM.split((text or "")[:60000])[1:]
    asking = [item for item in items if _TASK_WORD.search(item[:400]) and len(item) < 700]
    return len(asking) >= MIN_QUESTIONS and len(asking) >= 0.7 * len(items)


def detect_document_type(text: str, ext: str) -> tuple[str, str]:
    """Return (type, human-readable reason)."""
    lower = (text or "")[:60000].lower()
    best, best_hits = None, []
    for doc_type, signals in TYPE_RULES.items():
        hits = [s for s in signals if s in lower]
        if len(hits) > len(best_hits):
            best, best_hits = doc_type, hits
    if best and len(best_hits) >= 3:
        return best, "Found: " + ", ".join(f"“{h}”" for h in best_hits[:6])
    if is_question_bank(text):
        return "question_bank", "Most of the text is a numbered list of questions"
    if ext == "pptx":
        return "lecture_slides", "PowerPoint file without strong signals of another type"
    return "notes", "No strong signals of a resume, marksheet, question paper or syllabus"

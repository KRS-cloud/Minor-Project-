"""Rule-based resume parser (explainable NLP).

Steps:
1. split the resume into sections by common headings (Education, Projects, Skills, ...)
2. find contact details with regular expressions
3. find skills by matching a curated skill list (with aliases) as whole words
4. estimate a proficiency level from WHERE a skill appears:
   only listed in "Skills"           -> Beginner
   used in a project or job          -> Intermediate
   used in projects/jobs 3+ times or in a certification -> Advanced
Every skill keeps an evidence sentence so the student can check (and correct) it.
"""

import re

from .catalog import skill_patterns

SECTION_HEADINGS = {
    "education": [
        "education",
        "academic details",
        "academics",
        "qualifications",
        "academic qualification",
    ],
    "experience": [
        "experience",
        "work experience",
        "internships",
        "internship",
        "employment",
        "professional experience",
    ],
    "projects": ["projects", "academic projects", "personal projects", "project work"],
    "skills": [
        "skills",
        "technical skills",
        "key skills",
        "core competencies",
        "technologies",
        "tools",
    ],
    "certifications": ["certifications", "certificates", "courses", "online courses", "licenses"],
    "achievements": [
        "achievements",
        "awards",
        "accomplishments",
        "extracurricular",
        "activities",
        "positions of responsibility",
    ],
    "summary": ["summary", "objective", "profile", "career objective", "about me"],
}
# Where the best evidence for a skill is, strongest first.
EVIDENCE_ORDER = ("experience", "projects", "certifications", "skills")

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s-]?\d{3,5}[\s-]?\d{3,5}")
LINK = re.compile(r"(?:https?://)?(?:www\.)?(?:linkedin\.com/in/[\w-]+|github\.com/[\w-]+)", re.I)
DEGREE = re.compile(
    r"\b(b\.?\s?tech|b\.?e\b|m\.?\s?tech|bachelor|master|b\.?sc|m\.?sc|diploma|hsc|ssc|12th|10th|class x|class xii|ph\.?d|mba|bca|mca)",
    re.I,
)
SCORE = re.compile(
    r"\b(?:cgpa|gpa|sgpa|percentage|score)\s*[:\-]?\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:/\s*10|%)?", re.I
)


def _heading_key(line):
    clean = re.sub(r"[^a-z ]", "", line.lower()).strip()
    if not clean or len(clean) > 40:
        return None
    for key, names in SECTION_HEADINGS.items():
        if clean in names:
            return key
    return None


def split_sections(text):
    sections = {"header": []}
    current = "header"
    for raw in text.splitlines():
        line = raw.strip(" \t•-*●▪◦|")
        if not line:
            continue
        key = _heading_key(line)
        if key:
            current = key
            sections.setdefault(current, [])
            continue
        sections.setdefault(current, []).append(line)
    return sections


def parse_resume(text):
    text = text or ""
    sections = split_sections(text)
    header = sections["header"]
    email = EMAIL.search(text)
    phone = PHONE.search(" ".join(header))
    education, scores = _education(sections.get("education", []))
    return {
        "name": _find_name(header),
        "email": email.group(0) if email else None,
        "phone": phone.group(0) if phone else None,
        "links": sorted({match.group(0) for match in LINK.finditer(text)}),
        "education": education[:8],
        "education_scores": scores[:4],
        "experience": sections.get("experience", [])[:15],
        "projects": sections.get("projects", [])[:15],
        "certifications": sections.get("certifications", [])[:10],
        "achievements": sections.get("achievements", [])[:10],
        "sections_found": sorted(k for k, lines in sections.items() if k != "header" and lines),
        "skills": _find_skills(sections),
    }


def _find_name(header):
    """The first header line that looks like a name: 2-4 words, no email, no digits."""
    for line in header[:5]:
        has_digit = any(ch.isdigit() for ch in line)
        if 2 <= len(line.split()) <= 4 and not EMAIL.search(line) and not has_digit:
            return line.title() if line.isupper() else line
    return None


def _education(lines):
    """Return (lines about degrees or scores, the scores as numbers)."""
    degrees = [line for line in lines if DEGREE.search(line) or SCORE.search(line)]
    scores = [float(match.group(1)) for match in map(SCORE.search, lines) if match]
    return degrees or lines[:6], scores


def _find_skills(sections):
    """{skill name: level, sections where it appears, evidence sentence}"""
    skills = {}
    for skill_name, pattern in skill_patterns():
        hits = {}
        for section, lines in sections.items():
            matching = [line for line in lines if pattern.search(line)]
            if matching:
                hits[section] = matching
        if not hits:
            continue
        best_section = next((s for s in EVIDENCE_ORDER if s in hits), next(iter(hits)))
        skills[skill_name] = {
            "level": _skill_level(hits),
            "sections": sorted(hits),
            "evidence": hits[best_section][0][:280],
            "evidence_section": best_section,
        }
    return skills


def _skill_level(hits):
    """1 = Beginner, 2 = Intermediate, 3 = Advanced (see the rules at the top of this file)."""
    times_used = len(hits.get("experience", [])) + len(hits.get("projects", []))
    if times_used >= 3 or "certifications" in hits:
        return 3
    return 2 if times_used >= 1 else 1

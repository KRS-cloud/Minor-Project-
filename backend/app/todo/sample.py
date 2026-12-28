"""A sample student day. It is only added when the student asks for it."""

from ..models.todo import A, B, C

# (group, task, minutes, repeat every day)
SAMPLE_DAY = [
    (A, "Review Chapter 4 lecture notes and highlight unclear concepts", 25, False),
    (A, "Submit math problem set on the class portal", 20, False),
    (A, "Outline history essay thesis and 3 main points", 30, False),
    (B, "Make 15 flashcards for biology quiz", 20, False),
    (B, "Email lab partner to confirm data table", 10, False),
    (B, "Read assigned pages for tomorrow's seminar", 30, False),
    (C, "Refill water bottle and pack charger/ID card", None, True),
    (C, "Quick groceries or mess/cafeteria check-in", None, False),
    (C, "20-minute walk or stretch break", 20, True),
]

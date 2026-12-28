"""The 3D scene at the top of each page: right scene, real data, and only the student's own data."""

import html
import io
import json
import re

from app.models import Document, Skill
from app.services import scenes

from .conftest import register

PAGES = {
    "/documind/": "library",
    "/documind/ask": "ask",
    "/edupredict/": "marks",
    "/edupredict/records": "marks",
    "/edupredict/prediction": "predict",
    "/edupredict/model": "predict",
    "/careermap/": "career",
    "/careermap/skills": "skills",
    "/careermap/resume": "resume",
    "/todo/": "todo",
    "/profile/": "profile",
    "/profile/edit": "profile",
}
NOTES = (
    "Normalization is the process of organising data to reduce redundancy. "
    "A primary key is a column that identifies every row in a table. "
    "A foreign key is a column that points to the primary key of another table. "
    "An index is a structure that makes searching a table faster. "
) * 4


def scene(page):
    found = re.search(r"data-scene-name=\"(\w+)\"\s+data-scene='([^']*)'", page)
    return found.group(1), json.loads(html.unescape(found.group(2)))


def get(client, url):
    response = client.get(url)
    assert response.status_code == 200, url
    return response.get_data(as_text=True)


def upload(client, name, text=NOTES):
    client.post(
        "/documind/upload",
        data={"file": (io.BytesIO((text + name).encode()), name)},
        content_type="multipart/form-data",
    )
    return Document.query.order_by(Document.id.desc()).first()


def add_subject(client, name, semester, internal, external=""):
    client.post(
        "/edupredict/records",
        data={
            "subject_name": name,
            "semester": semester,
            "credits": 4,
            "internal_marks": internal,
            "internal_max": 30,
            "external_marks": external,
            "external_max": 70,
        },
    )


def test_every_section_has_its_scene_for_a_new_student(client):
    register(client)
    for url, name in PAGES.items():
        page = get(client, url)
        got, data = scene(page)
        assert got == name and data["say"], url
        for file in re.findall(r'src="(/static/js/scenes/\w+\.js)"', page):
            assert client.get(file).status_code == 200, file
        assert page.count("js/scenes/") == 5
        assert page.count("<h1") == 1, url


def test_scene_pages_need_login(client):
    assert client.get("/edupredict/prediction").status_code == 302


def test_library_shows_only_own_documents_and_escapes_names(client):
    register(client)
    upload(client, "secret-plan.txt")
    client.post("/auth/logout")
    register(client, email="second@example.com")
    for i in range(4):
        upload(client, f"it's <b>{i}</b>.txt")
    page = get(client, "/documind/")
    _, data = scene(page)
    assert len(data["items"]) == 3  # the three newest
    assert "secret-plan" not in page
    assert "<b>0</b>" not in page
    for item in data["items"]:
        assert client.get(item["url"]).status_code == 200


def test_robot_knows_if_the_answer_was_found(client):
    register(client)
    upload(client, "dbms.txt")
    for question, result in (
        ("What is a primary key?", "yes"),
        ("Who won the cricket world cup?", "no"),
    ):
        page = client.post("/documind/ask", data={"question": question, "document_id": 0}).get_data(
            as_text=True
        )
        name, data = scene(page)
        assert (name, data["after"], data["result"]) == ("ask", "answer", result)


def test_fox_gets_the_number_of_questions(client):
    register(client)
    doc = upload(client, "dbms.txt")
    page = client.post(f"/documind/{doc.id}/quiz", follow_redirects=True).get_data(as_text=True)
    name, data = scene(page)
    assert name == "quiz" and data["count"] == page.count('class="mcq"')


def test_cliffs_use_the_real_sgpa(client):
    register(client)
    add_subject(client, "C Programming", 1, 24, 60)
    add_subject(client, "DBMS", 2, 15, 30)
    add_subject(client, "Compilers", 3, 20)  # no final marks yet, so no cliff
    page = get(client, "/edupredict/")
    _, data = scene(page)
    assert [i["semester"] for i in data["items"]] == [1, 2]
    assert data["pick"] == 1
    for item in data["items"]:
        assert f"Semester {item['semester']}: SGPA {item['sgpa']:.2f}" in page


def test_weather_follows_the_model_result(client):
    register(client)
    add_subject(client, "Strong subject", 3, 29)
    add_subject(client, "Weak subject", 3, 3)
    page = get(client, "/edupredict/prediction")
    _, data = scene(page)
    assert len(data["items"]) == page.count("data-pick=") == 2
    levels = {i["level"] for i in data["items"]}
    assert scenes.HIGH in levels and len(levels) == 2
    assert (
        data["items"][data["pick"]]["level"] == scenes.HIGH
    )  # starts with the subject that needs help


def test_risk_levels():
    def level(p):
        return scenes.risk_level({"risk_probability": p, "at_risk": p >= 0.5})

    assert [level(p) for p in (0, 0.24, 0.25, 0.49, 0.5, 1)] == [0, 0, 1, 1, 2, 2]


def test_career_roads_and_skill_bag(client):
    register(client)
    _, data = scene(get(client, "/careermap/"))
    assert len(data["items"]) == 3
    _, data = scene(get(client, "/careermap/skills"))
    tool = data["items"][0]
    skill = Skill.query.filter_by(skill_name=tool["label"]).one()
    assert tool["option"] == skill.id and len(data["items"]) <= 4
    client.post("/careermap/skills", data={"skill_id": skill.id, "level": 2})
    _, data = scene(get(client, "/careermap/skills"))
    assert data["after"] == "packed"
    _, data = scene(get(client, "/careermap/skills"))
    assert "after" not in data  # the penguin celebrates only once


def test_lamps_follow_the_profile(client):
    register(client)
    assert scene(get(client, "/profile/"))[1]["parts"] == [False] * 6
    client.post(
        "/profile/edit", data={"name": "Asha Patil", "college": "ABC", "current_semester": 5}
    )
    assert scene(get(client, "/profile/"))[1]["parts"] == [True, False, False, True, False, False]


def test_messages_show_once_in_the_panel(client):
    register(client)
    client.post(
        "/documind/upload",
        data={"file": (io.BytesIO(b"MZ"), "bad.exe")},
        content_type="multipart/form-data",
    )
    page = get(client, "/documind/")
    assert page.count("alert-danger alert-dismissible") == 1

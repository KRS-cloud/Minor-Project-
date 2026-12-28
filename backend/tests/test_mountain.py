"""The Career mountain interface: menu, home page scene, roadmap scene and stage counts."""

import html
import json
import re

from app.extensions import db
from app.models import CareerProfile, LearningProgress, LearningRoadmap

from .conftest import register


def scene(page):
    return json.loads(html.unescape(re.search(r"data-mountain='([^']*)'", page).group(1)))


def make_roadmap(client):
    client.get("/careermap/")  # loads the career catalogue
    career = CareerProfile.query.filter_by(career_name="Data Scientist").first()
    client.post(f"/careermap/career/{career.id}/roadmap")
    return LearningRoadmap.query.first()


def test_public_pages_use_the_mountain(client):
    for url in ("/", "/auth/login", "/auth/register"):
        page = client.get(url).get_data(as_text=True)
        assert len(scene(page)["flags"]) == 3
        assert "js/mountain.js" in page


def test_new_student_sees_an_empty_mountain(client):
    register(client)
    page = client.get("/dashboard").get_data(as_text=True)
    assert scene(page) == {"progress": 0, "flags": []}
    assert "Choose your summit" in page


def test_mountain_shows_real_progress(client):
    register(client)
    roadmap = make_roadmap(client)
    first = LearningProgress.query.filter_by(roadmap_id=roadmap.id, stage=1).all()
    for task in first:
        if not task.completion_status:
            client.post(f"/careermap/progress/{task.id}/toggle")
    db.session.refresh(roadmap)
    for url in ("/dashboard", f"/careermap/roadmaps/{roadmap.id}"):
        page = client.get(url).get_data(as_text=True)
        data = scene(page)
        assert data["progress"] == roadmap.progress_pct > 0
        assert len(data["flags"]) == len(roadmap.roadmap_data["stages"])
        assert data["flags"][0] == {"id": 1, "done": True}
        assert data["flags"][1]["done"] is False
        assert page.count("data-toggle-task") == len(roadmap.tasks)


def test_three_js_loads_only_where_needed(client):
    register(client)
    assert b"three.min.js" in client.get("/dashboard").data
    assert b"three.min.js" in client.get("/documind/").data
    assert b"three.min.js" not in client.get("/report").data


def test_menu_reaches_every_section(client):
    register(client)
    page = client.get("/report").get_data(as_text=True)
    for url in (
        "/dashboard",
        "/documind/",
        "/edupredict/",
        "/careermap/",
        "/profile/",
        "/profile/security",
    ):
        assert f'href="{url}"' in page
    assert "/admin/" not in page
    assert client.get("/static/vendor/three/three.min.js").status_code == 200
    assert client.get("/static/vendor/sora/sora-latin-wght-normal.woff2").status_code == 200

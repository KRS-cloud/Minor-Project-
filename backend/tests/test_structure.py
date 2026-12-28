"""The backend finds the frontend folder, and private files never sit inside it."""

import os

from app.config import BASE_DIR, FRONTEND_DIR, INSTANCE_DIR, Config


def test_pages_and_static_files_come_from_frontend(app, client):
    assert app.template_folder == os.path.join(FRONTEND_DIR, "templates")
    assert app.static_folder == os.path.join(FRONTEND_DIR, "static")
    assert client.get("/auth/login").status_code == 200
    for name in ("css/base.css", "js/app.js", "js/mountain.js", "ml/eda_final_grades.png"):
        assert client.get(f"/static/{name}").status_code == 200, name


def test_private_data_is_outside_frontend(app, client):
    assert app.instance_path == INSTANCE_DIR == os.path.join(BASE_DIR, "instance")
    for folder in (INSTANCE_DIR, Config.UPLOAD_FOLDER, Config.EMBEDDINGS_FOLDER):
        assert os.path.commonpath([os.path.abspath(folder), FRONTEND_DIR]) != FRONTEND_DIR
    for url in (
        "/static/../../.env",
        "/static/..%2f..%2f.env",
        "/static/../../instance/edupath.db",
    ):
        assert client.get(url).status_code == 404

"""The to-do list: add, edit, finish, open again, delete, order and the squirrel scene."""

from datetime import date, timedelta

import pytest

from app import create_app
from app.models import TodoItem

from .conftest import register
from .test_scenes import get, scene


def add(client, title, days=None, priority=2):
    due = (date.today() + timedelta(days=days)).isoformat() if days is not None else ""
    return client.post(
        "/todo/",
        data={"title": title, "due_date": due, "priority": priority},
        follow_redirects=True,
    ).get_data(as_text=True)


def test_add_edit_finish_reopen_and_delete(client):
    register(client)
    assert "Finish DBMS assignment" in add(client, "  Finish DBMS assignment ", 1, 1)
    item = TodoItem.query.one()
    assert (item.title, item.priority, item.is_done) == ("Finish DBMS assignment", 1, False)

    assert 'value="Finish DBMS assignment"' in get(client, f"/todo/{item.id}/edit")
    client.post(f"/todo/{item.id}/edit", data={"title": "Finish it", "due_date": "", "priority": 3})
    item = TodoItem.query.one()
    assert (item.title, item.due_date, item.priority) == ("Finish it", None, 3)

    for _ in range(2):  # a double click must not open the task again
        client.post(f"/todo/{item.id}/finish", data={"done": 1})
        assert TodoItem.query.one().is_done
    client.post(f"/todo/{item.id}/finish", data={"done": 0})
    assert not TodoItem.query.one().is_done

    client.post(f"/todo/{item.id}/delete")
    assert TodoItem.query.count() == 0


@pytest.mark.parametrize(
    "data",
    [
        {"title": "   ", "priority": 2},
        {"title": "x" * 201, "priority": 2},
        {"title": "ok", "priority": 9},
        {"title": "ok", "priority": 2, "due_date": "not-a-date"},
    ],
)
def test_wrong_input_is_refused(client, data):
    register(client)
    assert client.post("/todo/", data=data).status_code == 200
    assert TodoItem.query.count() == 0


def test_order_and_words_for_the_due_date(client):
    register(client)
    for title, days in (("No date", None), ("Later", 9), ("Late", -2), ("Today", 0), ("Next", 1)):
        add(client, title, days)
    page = get(client, "/todo/")
    _, data = scene(page)
    assert [i["label"] for i in data["items"]] == ["Late", "Today", "Next", "Later"]
    for words in ("2 days late", "Due today", "Due tomorrow", "No due date"):
        assert words in page
    home = get(client, "/dashboard")
    assert "2 days late" in home and "No date" not in home  # home shows the next four


def test_html_in_a_task_is_escaped(client):
    register(client)
    page = add(client, "<script>alert(1)</script> it's")
    assert "<script>alert(1)" not in page and "&lt;script&gt;" in page


def test_squirrel_celebrates_once_with_real_numbers(client):
    register(client)
    add(client, "One")
    add(client, "Two")
    client.post(f"/todo/{TodoItem.query.first().id}/finish", data={"done": 1})
    _, data = scene(get(client, "/todo/"))
    assert (data["open"], data["done"], data["after"]) == (1, 1, "stored")
    assert "after" not in scene(get(client, "/todo/"))[1]


def test_changes_need_the_csrf_token():
    app = create_app("testing")
    app.config["WTF_CSRF_ENABLED"] = True
    client = app.test_client()
    for url in ("/todo/", "/todo/1/finish", "/todo/1/delete"):
        assert client.post(url).status_code == 400, url

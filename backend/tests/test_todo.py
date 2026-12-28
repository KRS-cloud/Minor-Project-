"""The to-do list: add, edit, finish, open again, delete, order and the squirrel scene."""

from datetime import date, timedelta

import pytest

from app import create_app
from app.models import TodoItem

from .conftest import register
from .test_scenes import get, scene


def add(client, title, days=None, priority=2, **more):
    due = (date.today() + timedelta(days=days)).isoformat() if days is not None else ""
    return client.post(
        "/todo/",
        data={"title": title, "due_date": due, "priority": priority, **more},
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
        {"title": "ok", "priority": 2, "minutes": 0},
        {"title": "ok", "priority": 2, "minutes": 99999},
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
    assert [i["label"] for i in data["items"]] == ["Late", "Today"]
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
    add(client, "One", 0)
    add(client, "Two", 0)
    client.post(f"/todo/{TodoItem.query.first().id}/finish", data={"done": 1})
    _, data = scene(get(client, "/todo/"))
    assert (data["open"], data["done"], data["after"]) == (1, 1, "stored")
    assert "after" not in scene(get(client, "/todo/"))[1]


def by_title(title):
    return TodoItem.query.filter_by(title=title, completed_at=None).one_or_none()


def test_today_is_grouped_and_counts_minutes(client):
    register(client)
    add(client, "Walk", 0, 3)
    add(client, "Flashcards", 0, 2, minutes=20)
    add(client, "Lecture notes", 0, 1, minutes=25)
    add(client, "Math set", 0, 1, minutes=20)
    client.post(f"/todo/{by_title('Math set').id}/finish", data={"done": 1})
    page = get(client, "/todo/")
    assert page.index("</span>Do first") < page.index("</span>Important")
    assert page.index("</span>Important") < page.index("</span>Life and admin")
    assert "1 of 4 done today, 45 minutes left." in page
    labels = [i["label"] for i in scene(page)[1]["items"]]
    assert labels == ["Lecture notes", "Flashcards", "Walk"]


def test_daily_task_comes_back_tomorrow_only_once(client):
    register(client)
    add(client, "Drink water", -3, 3, repeat_daily="y")
    first = TodoItem.query.one().id
    for done in (1, 0, 1):  # finish, open again, finish again
        client.post(f"/todo/{first}/finish", data={"done": done})
    copy = by_title("Drink water")
    assert TodoItem.query.count() == 2
    assert copy.due_date == date.today() + timedelta(days=1) and copy.repeat_daily


def test_sample_day_is_only_for_an_empty_list(client):
    register(client)
    assert "Fill in a sample day" in get(client, "/todo/")
    for _ in range(2):
        client.post("/todo/sample")
    assert TodoItem.query.count() == 9
    assert "0 of 9 done today, 155 minutes left." in get(client, "/todo/")


def test_reset_moves_tasks_and_sets_top_picks(client):
    register(client)
    add(client, "Move me", 0)
    add(client, "Leave me", 0)
    add(client, "Old top", 1)
    add(client, "No day")
    add(client, "Next week", 7)
    page = get(client, "/todo/reset")
    assert "Move me" in page and "No day" in page and "Next week" not in page
    ids = {t.title: t.id for t in TodoItem.query}
    tomorrow = date.today() + timedelta(days=1)

    too_many = [ids["Move me"], ids["Old top"], ids["No day"]]
    page = client.post("/todo/reset", data={"top": too_many}).get_data(as_text=True)
    assert "Pick only 2" in page and by_title("Move me").due_date == date.today()

    client.post("/todo/reset", data={"top": [ids["Old top"]]})
    assert by_title("Old top").is_top
    client.post(
        "/todo/reset",
        data={"move": [ids["Move me"], ids["Next week"]], "top": [ids["No day"]]},
    )
    assert by_title("Move me").due_date == tomorrow and not by_title("Move me").is_top
    assert by_title("Leave me").due_date == date.today()
    assert by_title("No day").due_date == tomorrow and by_title("No day").is_top
    assert not by_title("Old top").is_top
    assert by_title("Next week").due_date == date.today() + timedelta(days=7)
    assert "Top pick" in get(client, "/todo/")


def test_reset_never_touches_another_student(client):
    register(client)
    add(client, "Private", 0)
    item_id = TodoItem.query.one().id
    client.post("/auth/logout")
    register(client, email="second@example.com")
    client.post("/todo/reset", data={"move": [item_id], "top": [item_id]})
    assert by_title("Private").due_date == date.today() and not by_title("Private").is_top
    assert "Private" not in get(client, "/todo/reset")


def test_changes_need_the_csrf_token():
    app = create_app("testing")
    app.config["WTF_CSRF_ENABLED"] = True
    client = app.test_client()
    for url in ("/todo/", "/todo/1/finish", "/todo/1/delete", "/todo/sample", "/todo/reset"):
        assert client.post(url).status_code == 400, url

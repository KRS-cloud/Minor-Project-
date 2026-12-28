"""To-do list pages: the plan for today, later tasks and the end-of-day reset.

Every query is limited to the student who is logged in."""

from datetime import date, datetime, time, timedelta, timezone

from flask import Blueprint, abort, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, login_required

from ..extensions import db
from ..forms import ActionForm
from ..models import TodoItem
from ..models.todo import GROUPS
from ..services import scenes
from .forms import TodoForm
from .sample import SAMPLE_DAY

bp = Blueprint("todo", __name__, url_prefix="/todo")

FINISHED_SHOWN = 30  # only the newest finished tasks are listed
MAX_TOP_PICKS = 2


def own_items():
    return TodoItem.query.filter_by(student_id=current_user.id)


def own_item(item_id):
    return own_items().filter_by(id=item_id).first_or_404()


def open_items():
    """Open tasks: the nearest day first, tasks without a day last."""
    return (
        own_items()
        .filter(TodoItem.completed_at.is_(None))
        .order_by(TodoItem.due_date.is_(None), TodoItem.due_date, TodoItem.priority, TodoItem.id)
    )


def split_today(items):
    """(tasks for today with the top picks first, all other tasks). Late tasks belong to today."""
    today = date.today()
    now = [t for t in items if t.due_date and t.due_date <= today]
    now.sort(key=lambda t: (not t.is_top, t.priority))  # keeps the date order inside each group
    return now, [t for t in items if not t.due_date or t.due_date > today]


def _finished_today():
    midnight = datetime.combine(date.today(), time.min).astimezone(timezone.utc)
    return own_items().filter(TodoItem.completed_at >= midnight).all()


def _day_summary(today, finished_today):
    total = len(today) + len(finished_today)
    return {
        "done": len(finished_today),
        "total": total,
        "percent": round(100 * len(finished_today) / total) if total else 0,
        "minutes_left": sum(t.minutes or 0 for t in today),
        "minutes_done": sum(t.minutes or 0 for t in finished_today),
    }


def _fill(item, form):
    item.title = form.title.data.strip()
    item.priority = form.priority.data
    item.minutes = form.minutes.data
    item.due_date = form.due_date.data
    item.repeat_daily = form.repeat_daily.data


@bp.route("/", methods=["GET", "POST"])
@login_required
def index():
    form = TodoForm()
    if form.validate_on_submit():
        item = TodoItem(student_id=current_user.id)
        _fill(item, form)
        db.session.add(item)
        db.session.commit()
        flash("Task added.", "success")
        return redirect(url_for("todo.index"))
    today, later = split_today(open_items().all())
    finished = own_items().filter(TodoItem.completed_at.is_not(None))
    finished_today = _finished_today()
    return render_template(
        "todo/index.html",
        form=form,
        today=today,
        groups=[
            ("ABC"[number - 1], name, [t for t in today if t.priority == number])
            for number, name in GROUPS.items()
        ],
        later=later,
        day=_day_summary(today, finished_today),
        finished=finished.order_by(TodoItem.completed_at.desc()).limit(FINISHED_SHOWN).all(),
        done_count=finished.count(),
        action_form=ActionForm(),
        scene=scenes.todo(today, len(finished_today), just_done=session.pop("todo_done", False)),
    )


@bp.route("/<int:item_id>/edit", methods=["GET", "POST"])
@login_required
def edit(item_id):
    item = own_item(item_id)
    form = TodoForm(obj=item)
    if form.validate_on_submit():
        _fill(item, form)
        db.session.commit()
        flash("Task saved.", "success")
        return redirect(url_for("todo.index"))
    return render_template("todo/edit.html", form=form, item=item)


@bp.route("/<int:item_id>/finish", methods=["POST"])
@login_required
def finish(item_id):
    """done=1 finishes the task, done=0 opens it again. A double click therefore changes nothing."""
    if not ActionForm().validate_on_submit():
        abort(400)
    item = own_item(item_id)
    done = request.form.get("done") == "1"
    if done != item.is_done:
        item.completed_at = datetime.now(timezone.utc) if done else None
        if done and item.repeat_daily:
            _plan_next_day(item)
        db.session.commit()
        if done:
            session["todo_done"] = True  # the squirrel celebrates on the next page
        flash("Well done! Task finished." if done else "Task is open again.", "success")
    return redirect(url_for("todo.index"))


def _plan_next_day(item):
    """Copy a daily task to the next day. The copy now carries the repeat, so opening the finished
    one again never makes a second copy."""
    today = date.today()
    db.session.add(
        TodoItem(
            student_id=item.student_id,
            title=item.title,
            priority=item.priority,
            minutes=item.minutes,
            due_date=max(item.due_date or today, today) + timedelta(days=1),
            repeat_daily=True,
        )
    )
    item.repeat_daily = False


@bp.route("/<int:item_id>/delete", methods=["POST"])
@login_required
def delete(item_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    db.session.delete(own_item(item_id))
    db.session.commit()
    flash("Task deleted.", "success")
    return redirect(url_for("todo.index"))


@bp.route("/sample", methods=["POST"])
@login_required
def sample():
    """Fill an empty list with a sample day. The student can then edit or delete each task."""
    if not ActionForm().validate_on_submit():
        abort(400)
    if open_items().first() is None:
        for group, title, minutes, daily in SAMPLE_DAY:
            db.session.add(
                TodoItem(
                    student_id=current_user.id,
                    title=title,
                    priority=group,
                    minutes=minutes,
                    due_date=date.today(),
                    repeat_daily=daily,
                )
            )
        db.session.commit()
        flash("Sample day added. Change it to fit your own day.", "success")
    return redirect(url_for("todo.index"))


@bp.route("/reset", methods=["GET", "POST"])
@login_required
def reset():
    """End of the day: move unfinished tasks to tomorrow and pick the top tasks for tomorrow."""
    tomorrow = date.today() + timedelta(days=1)
    unfinished, later = split_today(open_items().all())
    planned = [t for t in later if t.due_date is None or t.due_date == tomorrow]
    move = {t.id for t in unfinished}
    top = {t.id for t in planned if t.is_top}
    if ActionForm().validate_on_submit():
        move &= set(request.form.getlist("move", type=int))
        top = set(request.form.getlist("top", type=int)) & {t.id for t in unfinished + planned}
        if len(top) <= MAX_TOP_PICKS:
            for t in unfinished + planned:
                if t.id in move or t.id in top:
                    t.due_date = tomorrow
                if t.id in top:
                    t.top_date = tomorrow
                elif t.top_date == tomorrow:
                    t.top_date = None
            db.session.commit()
            flash("Tomorrow is planned. Have a good rest!", "success")
            return redirect(url_for("todo.index"))
        flash(f"Pick only {MAX_TOP_PICKS} top tasks for tomorrow.", "warning")
    return render_template(
        "todo/reset.html",
        unfinished=unfinished,
        planned=planned,
        move=move,
        top=top,
        action_form=ActionForm(),
    )

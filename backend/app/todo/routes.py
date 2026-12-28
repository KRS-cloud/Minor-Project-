"""To-do list pages. Every query is limited to the student who is logged in."""

from datetime import datetime, timezone

from flask import Blueprint, abort, flash, redirect, render_template, request, session, url_for
from flask_login import current_user, login_required

from ..extensions import db
from ..forms import ActionForm
from ..models import TodoItem
from ..services import scenes
from .forms import TodoForm

bp = Blueprint("todo", __name__, url_prefix="/todo")

FINISHED_SHOWN = 30  # only the newest finished tasks are listed


def own_items():
    return TodoItem.query.filter_by(student_id=current_user.id)


def own_item(item_id):
    return own_items().filter_by(id=item_id).first_or_404()


def open_items():
    """Open tasks: the nearest due date first, tasks without a date last."""
    return (
        own_items()
        .filter(TodoItem.completed_at.is_(None))
        .order_by(
            TodoItem.due_date.is_(None), TodoItem.due_date, TodoItem.priority, TodoItem.id
        )
    )


def _fill(item, form):
    item.title = form.title.data.strip()
    item.due_date = form.due_date.data
    item.priority = form.priority.data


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
    todo = open_items().all()
    finished = own_items().filter(TodoItem.completed_at.is_not(None))
    done_count = finished.count()
    return render_template(
        "todo/index.html",
        form=form,
        todo=todo,
        finished=finished.order_by(TodoItem.completed_at.desc()).limit(FINISHED_SHOWN).all(),
        done_count=done_count,
        action_form=ActionForm(),
        scene=scenes.todo(todo, done_count, just_done=session.pop("todo_done", False)),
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
        db.session.commit()
        if done:
            session["todo_done"] = True  # the squirrel celebrates on the next page
        flash("Well done! Task finished." if done else "Task is open again.", "success")
    return redirect(url_for("todo.index"))


@bp.route("/<int:item_id>/delete", methods=["POST"])
@login_required
def delete(item_id):
    if not ActionForm().validate_on_submit():
        abort(400)
    db.session.delete(own_item(item_id))
    db.session.commit()
    flash("Task deleted.", "success")
    return redirect(url_for("todo.index"))

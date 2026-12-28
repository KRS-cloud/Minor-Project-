"""Roadmap stages with their tasks, ready for the 3D mountain and the stage cards."""


def roadmap_stages(roadmap):
    """One dict per stage: number, name, its tasks, and how many are done."""
    by_stage = {}
    for task in roadmap.tasks:
        by_stage.setdefault(task.stage, []).append(task)
    out = []
    for number, stage in enumerate(roadmap.roadmap_data["stages"], start=1):
        tasks = by_stage.get(number, [])
        done = sum(1 for t in tasks if t.completion_status)
        out.append(
            {
                "number": number,
                "name": stage["name"],
                "tasks": tasks,
                "done": done,
                "percent": round(done * 100 / len(tasks)) if tasks else 100,
            }
        )
    return out


def current_stage(stages):
    """Number of the first stage that still has open tasks (the last stage if everything is done)."""
    return next(
        (s["number"] for s in stages if s["done"] < len(s["tasks"])),
        stages[-1]["number"] if stages else 0,
    )


def mountain_data(stages, progress):
    """The small JSON the 3D scene needs. No task names or personal data."""
    return {
        "progress": progress,
        "flags": [{"id": s["number"], "done": s["done"] == len(s["tasks"])} for s in stages],
    }

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from .. import models, schemas
from ..db import get_db
from ..deps import get_current_user, get_project_for, require_role
from ..events import publish

router = APIRouter(tags=["tasks"])
GAP = 1024.0


def _check_assignee(db: Session, workspace_id: int, assignee_id: int | None):
    if assignee_id is None:
        return
    ok = db.scalar(select(models.Member).where(
        models.Member.workspace_id == workspace_id, models.Member.user_id == assignee_id))
    if not ok:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Assignee is not in this workspace")


def _task_event(t: models.Task) -> dict:
    return schemas.TaskOut.model_validate(t).model_dump(mode="json")


def _notify_assignee(db: Session, task: models.Task, actor: models.User, ws_id: int):
    if task.assignee_id and task.assignee_id != actor.id:
        db.add(models.Notification(user_id=task.assignee_id,
                                   message=f"{actor.name} assigned you '{task.title}'"))
        return [task.assignee_id]
    return []


@router.post("/projects/{project_id}/tasks", response_model=schemas.TaskOut, status_code=201)
def create_task(project_id: int, body: schemas.TaskIn, db: Session = Depends(get_db),
                user: models.User = Depends(get_current_user)):
    project, _ = get_project_for(db, user, project_id, "member")
    _check_assignee(db, project.workspace_id, body.assignee_id)
    col = db.get(models.Column, body.column_id) if body.column_id else project.columns[0]
    if not col or col.project_id != project_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid column")
    last = max((t.position for t in col.tasks), default=0.0)
    task = models.Task(project_id=project_id, column_id=col.id, title=body.title,
                       description=body.description, assignee_id=body.assignee_id,
                       due_date=body.due_date, position=last + GAP, created_by=user.id)
    db.add(task)
    db.flush()
    notify = _notify_assignee(db, task, user, project.workspace_id)
    db.commit()
    publish("task.created", project.workspace_id, project_id, _task_event(task), notify)
    return task


def _load_task(db: Session, user: models.User, task_id: int, minimum: str):
    task = db.get(models.Task, task_id)
    if not task:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    project, _ = get_project_for(db, user, task.project_id, minimum)
    return task, project


@router.patch("/tasks/{task_id}", response_model=schemas.TaskOut)
def update_task(task_id: int, body: schemas.TaskPatch, db: Session = Depends(get_db),
                user: models.User = Depends(get_current_user)):
    task, project = _load_task(db, user, task_id, "member")
    data = body.model_dump(exclude_unset=True)
    notify: list[int] = []
    if "assignee_id" in data:
        _check_assignee(db, project.workspace_id, data["assignee_id"])
        changed = data["assignee_id"] != task.assignee_id
    else:
        changed = False
    for k, v in data.items():
        setattr(task, k, v)
    if changed:
        notify = _notify_assignee(db, task, user, project.workspace_id)
    db.commit()
    publish("task.updated", project.workspace_id, project.id, _task_event(task), notify)
    return task


@router.post("/tasks/{task_id}/move", response_model=schemas.TaskOut)
def move_task(task_id: int, body: schemas.TaskMoveIn, db: Session = Depends(get_db),
              user: models.User = Depends(get_current_user)):
    task, project = _load_task(db, user, task_id, "member")
    col = db.get(models.Column, body.column_id)
    if not col or col.project_id != project.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid column")
    siblings = [t for t in col.tasks if t.id != task.id]  # ordered by position
    if body.after_task_id is None:
        task.position = (siblings[0].position - GAP) if siblings else GAP
    else:
        idx = next((i for i, t in enumerate(siblings) if t.id == body.after_task_id), None)
        if idx is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "after_task_id not in target column")
        prev = siblings[idx]
        nxt = siblings[idx + 1] if idx + 1 < len(siblings) else None
        task.position = (prev.position + nxt.position) / 2 if nxt else prev.position + GAP
    task.column_id = col.id
    db.commit()
    publish("task.moved", project.workspace_id, project.id, _task_event(task))
    return task


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    task, project = _load_task(db, user, task_id, "member")
    tid = task.id
    db.delete(task)
    db.commit()
    publish("task.deleted", project.workspace_id, project.id, {"id": tid})

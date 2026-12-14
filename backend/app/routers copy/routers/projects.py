from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from .. import models, schemas
from ..db import get_db
from ..deps import get_current_user, get_project_for, require_role
from ..events import publish

router = APIRouter(tags=["projects"])
DEFAULT_COLUMNS = ["To Do", "In Progress", "Done"]


@router.post("/workspaces/{workspace_id}/projects", response_model=schemas.ProjectOut, status_code=201)
def create_project(workspace_id: int, body: schemas.ProjectIn, db: Session = Depends(get_db),
                   user: models.User = Depends(get_current_user)):
    require_role(db, user, workspace_id, "member")
    p = models.Project(workspace_id=workspace_id, name=body.name, description=body.description)
    p.columns = [models.Column(name=n, position=(i + 1) * 1024.0) for i, n in enumerate(DEFAULT_COLUMNS)]
    db.add(p)
    db.commit()
    publish("project.created", workspace_id, p.id, {"name": p.name})
    return p


@router.get("/workspaces/{workspace_id}/projects", response_model=list[schemas.ProjectOut])
def list_projects(workspace_id: int, db: Session = Depends(get_db),
                  user: models.User = Depends(get_current_user)):
    require_role(db, user, workspace_id, "viewer")
    return db.scalars(select(models.Project).where(models.Project.workspace_id == workspace_id)).all()


@router.get("/projects/{project_id}/board", response_model=schemas.BoardOut)
def get_board(project_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    project, _ = get_project_for(db, user, project_id, "viewer")
    cols = db.scalars(
        select(models.Column).where(models.Column.project_id == project_id)
        .options(selectinload(models.Column.tasks)).order_by(models.Column.position)
    ).all()
    return {"project": project, "columns": cols}


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    project, _ = get_project_for(db, user, project_id, "admin")
    ws_id = project.workspace_id
    db.delete(project)
    db.commit()
    publish("project.deleted", ws_id, project_id)

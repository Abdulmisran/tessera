from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from .. import models, schemas
from ..db import get_db
from ..deps import get_current_user, require_role
from ..events import publish

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


def _notify(db: Session, user_id: int, message: str):
    db.add(models.Notification(user_id=user_id, message=message))


@router.post("", response_model=schemas.WorkspaceOut, status_code=201)
def create_workspace(body: schemas.WorkspaceIn, db: Session = Depends(get_db),
                     user: models.User = Depends(get_current_user)):
    ws = models.Workspace(name=body.name)
    db.add(ws)
    db.flush()
    db.add(models.Member(workspace_id=ws.id, user_id=user.id, role="owner"))
    db.commit()
    return ws


@router.get("", response_model=list[schemas.WorkspaceOut])
def list_workspaces(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return db.scalars(
        select(models.Workspace).join(models.Member).where(models.Member.user_id == user.id)
    ).all()


@router.get("/{workspace_id}/members", response_model=list[schemas.MemberOut])
def list_members(workspace_id: int, db: Session = Depends(get_db),
                 user: models.User = Depends(get_current_user)):
    require_role(db, user, workspace_id, "viewer")
    return db.scalars(select(models.Member).where(models.Member.workspace_id == workspace_id)).all()


@router.post("/{workspace_id}/members", response_model=schemas.MemberOut, status_code=201)
def add_member(workspace_id: int, body: schemas.MemberAddIn, db: Session = Depends(get_db),
               user: models.User = Depends(get_current_user)):
    actor = require_role(db, user, workspace_id, "admin")
    if body.role == "owner" and actor.role != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only owners can add owners")
    target = db.scalar(select(models.User).where(models.User.email == body.email.lower()))
    if not target:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No user with that email (invite flow comes later)")
    if db.scalar(select(models.Member).where(
            models.Member.workspace_id == workspace_id, models.Member.user_id == target.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Already a member")
    m = models.Member(workspace_id=workspace_id, user_id=target.id, role=body.role)
    db.add(m)
    ws = db.get(models.Workspace, workspace_id)
    _notify(db, target.id, f"You were added to workspace '{ws.name}' as {body.role}")
    db.commit()
    publish("member.added", workspace_id, payload={"user_id": target.id},
            notify_user_ids=[target.id])
    return m


@router.patch("/{workspace_id}/members/{member_id}", response_model=schemas.MemberOut)
def change_role(workspace_id: int, member_id: int, body: schemas.MemberRoleIn,
                db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    actor = require_role(db, user, workspace_id, "admin")
    m = db.get(models.Member, member_id)
    if not m or m.workspace_id != workspace_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Member not found")
    if (m.role == "owner" or body.role == "owner") and actor.role != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only owners can change owner roles")
    if m.role == "owner" and body.role != "owner":
        owners = db.scalars(select(models.Member).where(
            models.Member.workspace_id == workspace_id, models.Member.role == "owner")).all()
        if len(owners) <= 1:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Workspace needs at least one owner")
    m.role = body.role
    db.commit()
    return m

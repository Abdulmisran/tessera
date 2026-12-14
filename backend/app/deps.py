"""Auth + the single permission-check layer."""
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session
from . import models
from .db import get_db
from .security import decode_token

bearer = HTTPBearer(auto_error=False)
ROLE_RANK = {"viewer": 0, "member": 1, "admin": 2, "owner": 3}


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> models.User:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        user_id = decode_token(creds.credentials)
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return user


def require_role(db: Session, user: models.User, workspace_id: int, minimum: str = "viewer") -> models.Member:
    """Raise 404 if not a member (don't leak existence), 403 if role too low."""
    member = db.scalar(
        select(models.Member).where(
            models.Member.workspace_id == workspace_id, models.Member.user_id == user.id
        )
    )
    if not member:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Workspace not found")
    if ROLE_RANK[member.role] < ROLE_RANK[minimum]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, f"Requires {minimum} role")
    return member


def get_project_for(db: Session, user: models.User, project_id: int, minimum: str = "viewer"):
    project = db.get(models.Project, project_id)
    if not project:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Project not found")
    member = require_role(db, user, project.workspace_id, minimum)
    return project, member

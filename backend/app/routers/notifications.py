from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session
from .. import models, schemas
from ..db import get_db
from ..deps import get_current_user

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[schemas.NotificationOut])
def list_notifications(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return db.scalars(
        select(models.Notification).where(models.Notification.user_id == user.id)
        .order_by(models.Notification.id.desc()).limit(50)
    ).all()


@router.post("/read-all", status_code=204)
def read_all(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    db.execute(update(models.Notification).where(
        models.Notification.user_id == user.id, models.Notification.read.is_(False)).values(read=True))
    db.commit()


@router.post("/{notification_id}/read", response_model=schemas.NotificationOut)
def read_one(notification_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    n = db.get(models.Notification, notification_id)
    if not n or n.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    n.read = True
    db.commit()
    return n

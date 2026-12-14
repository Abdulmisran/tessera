from datetime import date
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict

Role = Literal["owner", "admin", "member", "viewer"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RegisterIn(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(ORM):
    id: int
    email: EmailStr
    name: str


class WorkspaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)


class WorkspaceOut(ORM):
    id: int
    name: str


class MemberAddIn(BaseModel):
    email: EmailStr
    role: Role = "member"


class MemberRoleIn(BaseModel):
    role: Role


class MemberOut(ORM):
    id: int
    user_id: int
    role: str
    user: UserOut


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = ""


class ProjectOut(ORM):
    id: int
    workspace_id: int
    name: str
    description: str


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: str = ""
    column_id: Optional[int] = None  # defaults to first column
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None


class TaskPatch(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=255)
    description: Optional[str] = None
    assignee_id: Optional[int] = None
    due_date: Optional[date] = None


class TaskMoveIn(BaseModel):
    column_id: int
    after_task_id: Optional[int] = None  # None = move to top of column


class TaskOut(ORM):
    id: int
    project_id: int
    column_id: int
    title: str
    description: str
    assignee_id: Optional[int]
    due_date: Optional[date]
    position: float


class ColumnOut(ORM):
    id: int
    name: str
    position: float
    tasks: list[TaskOut]


class BoardOut(BaseModel):
    project: ProjectOut
    columns: list[ColumnOut]


from datetime import datetime  # noqa: E402


class NotificationOut(ORM):
    id: int
    message: str
    read: bool
    created_at: datetime

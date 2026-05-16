from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from app.models.user import ProjectRole


class UserCreate(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6)
    full_name: Optional[str] = None


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    full_name: Optional[str]
    is_admin: bool
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class UserListResponse(BaseModel):
    users: List[UserResponse]
    total: int


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ProjectMembershipCreate(BaseModel):
    user_id: int
    role: ProjectRole


class ProjectMembershipUpdate(BaseModel):
    role: ProjectRole


class ProjectMembershipResponse(BaseModel):
    id: int
    user_id: int
    project_id: int
    role: ProjectRole
    user: UserResponse
    created_at: datetime

    class Config:
        from_attributes = True

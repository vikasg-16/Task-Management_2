from pydantic import BaseModel, Field
from typing import Optional, List, Dict
from datetime import datetime
from app.models.task import TaskStatus
from app.schemas.user import UserResponse
from app.schemas.project import TagResponse


class TaskMetadataValueCreate(BaseModel):
    metadata_definition_id: int
    value: str


class TaskMetadataValueResponse(BaseModel):
    id: int
    metadata_definition_id: int
    metadata_name: Optional[str] = None
    value: str

    class Config:
        from_attributes = True


class TaskCreate(BaseModel):
    title: str = Field(..., max_length=255)
    description: Optional[str] = None
    assignee_id: Optional[int] = None
    metadata_values: List[TaskMetadataValueCreate] = []
    tag_ids: List[int] = []


class TaskUpdate(BaseModel):
    title: Optional[str] = Field(None, max_length=255)
    description: Optional[str] = None
    status: Optional[TaskStatus] = None
    assignee_id: Optional[int] = None
    metadata_values: Optional[List[TaskMetadataValueCreate]] = None
    tag_ids: Optional[List[int]] = None


class TaskAttachmentResponse(BaseModel):
    id: int
    filename: str
    original_filename: str
    content_type: Optional[str]
    file_size: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True


class TaskCommentCreate(BaseModel):
    content: str = Field(..., min_length=1)
    parent_id: Optional[int] = None


class TaskCommentResponse(BaseModel):
    id: int
    task_id: int
    user_id: int
    user: UserResponse
    parent_id: Optional[int]
    content: str
    created_at: datetime
    updated_at: Optional[datetime]
    replies: List["TaskCommentResponse"] = []

    class Config:
        from_attributes = True


class TaskAuditLogResponse(BaseModel):
    id: int
    task_id: int
    user_id: Optional[int]
    user: Optional[UserResponse]
    action: str
    field_name: Optional[str]
    old_value: Optional[str]
    new_value: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class TaskResponse(BaseModel):
    id: int
    project_id: int
    title: str
    description: Optional[str]
    status: TaskStatus
    assignee_id: Optional[int]
    assignee: Optional[UserResponse]
    creator_id: int
    creator: Optional[UserResponse]
    metadata_values: List[TaskMetadataValueResponse] = []
    tags: List[TagResponse] = []
    attachments: List[TaskAttachmentResponse] = []
    comments: List[TaskCommentResponse] = []
    audit_logs: List[TaskAuditLogResponse] = []
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class TaskListResponse(BaseModel):
    tasks: List[TaskResponse]
    total: int


class TaskSearchParams(BaseModel):
    query: Optional[str] = None
    status: Optional[TaskStatus] = None
    assignee_id: Optional[int] = None
    tag_ids: Optional[List[int]] = None
    metadata_filters: Optional[Dict[int, str]] = None  # metadata_definition_id -> value

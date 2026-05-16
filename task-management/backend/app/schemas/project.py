from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime
from app.schemas.user import ProjectMembershipResponse


class MetadataChoiceCreate(BaseModel):
    value: str = Field(..., max_length=255)


class MetadataDefinitionCreate(BaseModel):
    name: str = Field(..., max_length=100)
    default_value: str = "Not Applicable"
    choices: List[MetadataChoiceCreate]


class MetadataChoiceResponse(BaseModel):
    id: int
    value: str

    class Config:
        from_attributes = True


class MetadataDefinitionResponse(BaseModel):
    id: int
    name: str
    default_value: str
    choices: List[MetadataChoiceResponse]
    created_at: datetime

    class Config:
        from_attributes = True


class TagCreate(BaseModel):
    name: str = Field(..., max_length=50, pattern=r'^[a-zA-Z0-9_-]+$')


class TagResponse(BaseModel):
    id: int
    name: str
    created_at: datetime

    class Config:
        from_attributes = True


class ProjectCreate(BaseModel):
    name: str = Field(..., max_length=100)
    description: Optional[str] = None
    manager_id: int


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, max_length=100)
    description: Optional[str] = None


class ProjectResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime]
    memberships: List[ProjectMembershipResponse] = []
    metadata_definitions: List[MetadataDefinitionResponse] = []
    tags: List[TagResponse] = []

    class Config:
        from_attributes = True


class ProjectListResponse(BaseModel):
    projects: List[ProjectResponse]
    total: int

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.database import get_db
from app.models.user import User, ProjectMembership, ProjectRole
from app.models.project import Project, MetadataDefinition, MetadataChoice, Tag
from app.schemas.project import (
    ProjectCreate, ProjectUpdate, ProjectResponse, ProjectListResponse,
    MetadataDefinitionCreate, MetadataDefinitionResponse,
    TagCreate, TagResponse
)
from app.schemas.user import ProjectMembershipCreate, ProjectMembershipResponse, ProjectMembershipUpdate
from app.api.deps import get_current_user, get_current_admin, get_project_membership, require_project_manager

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    project_data: ProjectCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Create a new project (admin only). Must specify a manager."""
    manager = db.query(User).filter(User.id == project_data.manager_id).first()
    if not manager:
        raise HTTPException(status_code=404, detail="Manager user not found")
    
    project = Project(
        name=project_data.name,
        description=project_data.description
    )
    db.add(project)
    db.flush()
    
    # Add manager membership
    membership = ProjectMembership(
        user_id=project_data.manager_id,
        project_id=project.id,
        role=ProjectRole.MANAGER
    )
    db.add(membership)
    db.commit()
    db.refresh(project)
    
    return project


@router.get("", response_model=ProjectListResponse)
def list_projects(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """List projects the current user has access to."""
    if current_user.is_admin:
        # Admins see all projects
        total = db.query(Project).count()
        projects = db.query(Project).offset(skip).limit(limit).all()
    else:
        # Regular users see only their projects
        query = db.query(Project).join(ProjectMembership).filter(
            ProjectMembership.user_id == current_user.id
        )
        total = query.count()
        projects = query.offset(skip).limit(limit).all()
    
    return ProjectListResponse(projects=projects, total=total)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Get project details."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.patch("/{project_id}", response_model=ProjectResponse)
def update_project(
    project_id: int,
    project_data: ProjectUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Update project (admin only)."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    update_data = project_data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(project, field, value)
    
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Delete project (admin only)."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    db.delete(project)
    db.commit()


# --- Project Memberships ---

@router.post("/{project_id}/members", response_model=ProjectMembershipResponse, status_code=status.HTTP_201_CREATED)
def add_project_member(
    project_id: int,
    membership_data: ProjectMembershipCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Add a user to a project (admin only)."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    user = db.query(User).filter(User.id == membership_data.user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    existing = db.query(ProjectMembership).filter(
        ProjectMembership.project_id == project_id,
        ProjectMembership.user_id == membership_data.user_id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="User already in project")
    
    membership = ProjectMembership(
        user_id=membership_data.user_id,
        project_id=project_id,
        role=membership_data.role
    )
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return membership


@router.patch("/{project_id}/members/{user_id}", response_model=ProjectMembershipResponse)
def update_project_member(
    project_id: int,
    user_id: int,
    membership_data: ProjectMembershipUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Update a project member role (admin only)."""
    membership = db.query(ProjectMembership).filter(
        ProjectMembership.project_id == project_id,
        ProjectMembership.user_id == user_id
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Membership not found")

    membership.role = membership_data.role
    db.commit()
    db.refresh(membership)
    return membership


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_project_member(
    project_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin)
):
    """Remove a user from a project (admin only)."""
    membership = db.query(ProjectMembership).filter(
        ProjectMembership.project_id == project_id,
        ProjectMembership.user_id == user_id
    ).first()
    if not membership:
        raise HTTPException(status_code=404, detail="Membership not found")
    
    db.delete(membership)
    db.commit()


# --- Metadata Definitions (Manager only) ---

@router.post("/{project_id}/metadata", response_model=MetadataDefinitionResponse, status_code=status.HTTP_201_CREATED)
def create_metadata_definition(
    project_id: int,
    metadata_data: MetadataDefinitionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_project_manager)
):
    """Create a metadata definition for a project (manager only)."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    metadata_def = MetadataDefinition(
        project_id=project_id,
        name=metadata_data.name,
        default_value=metadata_data.default_value
    )
    db.add(metadata_def)
    db.flush()
    
    for choice in metadata_data.choices:
        db.add(MetadataChoice(
            metadata_definition_id=metadata_def.id,
            value=choice.value
        ))
    
    db.commit()
    db.refresh(metadata_def)
    return metadata_def


@router.delete("/{project_id}/metadata/{metadata_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_metadata_definition(
    project_id: int,
    metadata_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_project_manager)
):
    """Delete a metadata definition (manager only)."""
    metadata_def = db.query(MetadataDefinition).filter(
        MetadataDefinition.id == metadata_id,
        MetadataDefinition.project_id == project_id
    ).first()
    if not metadata_def:
        raise HTTPException(status_code=404, detail="Metadata definition not found")
    
    db.delete(metadata_def)
    db.commit()


# --- Tags (Manager only) ---

@router.post("/{project_id}/tags", response_model=TagResponse, status_code=status.HTTP_201_CREATED)
def create_tag(
    project_id: int,
    tag_data: TagCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_project_manager)
):
    """Create a tag for a project (manager only)."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    existing = db.query(Tag).filter(
        Tag.project_id == project_id,
        Tag.name == tag_data.name
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Tag already exists")
    
    tag = Tag(project_id=project_id, name=tag_data.name)
    db.add(tag)
    db.commit()
    db.refresh(tag)
    return tag


@router.delete("/{project_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(
    project_id: int,
    tag_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_project_manager)
):
    """Delete a tag (manager only)."""
    tag = db.query(Tag).filter(Tag.id == tag_id, Tag.project_id == project_id).first()
    if not tag:
        raise HTTPException(status_code=404, detail="Tag not found")
    
    db.delete(tag)
    db.commit()

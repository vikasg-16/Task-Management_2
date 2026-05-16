from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from typing import List, Optional
import os
import uuid
import json
from app.database import get_db
from app.models.user import User, ProjectMembership
from app.models.project import Project, MetadataDefinition, Tag
from app.models.task import (
    Task, TaskStatus, TaskMetadataValue, TaskTag,
    TaskAttachment, TaskComment, TaskAuditLog
)
from app.schemas.task import (
    TaskCreate, TaskUpdate, TaskResponse, TaskListResponse,
    TaskCommentCreate, TaskCommentResponse,
    TaskAttachmentResponse, TaskAuditLogResponse
)
from app.api.deps import get_current_user, get_project_membership
from app.services.search import search_tasks

router = APIRouter(tags=["Tasks"])

UPLOAD_DIR = "/app/uploads"


def create_audit_log(
    db: Session,
    task_id: int,
    user_id: int,
    action: str,
    field_name: str = None,
    old_value: str = None,
    new_value: str = None
):
    """Create an audit log entry for a task."""
    log = TaskAuditLog(
        task_id=task_id,
        user_id=user_id,
        action=action,
        field_name=field_name,
        old_value=old_value,
        new_value=new_value
    )
    db.add(log)


# --- Tasks ---

@router.post("/projects/{project_id}/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(
    project_id: int,
    task_data: TaskCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Create a new task in a project."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    
    # Validate assignee is in project
    if task_data.assignee_id:
        assignee_membership = db.query(ProjectMembership).filter(
            ProjectMembership.project_id == project_id,
            ProjectMembership.user_id == task_data.assignee_id
        ).first()
        if not assignee_membership and not current_user.is_admin:
            raise HTTPException(status_code=400, detail="Assignee not in project")
    
    task = Task(
        project_id=project_id,
        title=task_data.title,
        description=task_data.description,
        assignee_id=task_data.assignee_id,
        creator_id=current_user.id,
        status=TaskStatus.ASSIGNED
    )
    db.add(task)
    db.flush()
    
    # Add metadata values
    for meta_value in task_data.metadata_values:
        meta_def = db.query(MetadataDefinition).filter(
            MetadataDefinition.id == meta_value.metadata_definition_id,
            MetadataDefinition.project_id == project_id
        ).first()
        if meta_def:
            db.add(TaskMetadataValue(
                task_id=task.id,
                metadata_definition_id=meta_value.metadata_definition_id,
                value=meta_value.value
            ))
    
    # Set default values for missing metadata
    existing_meta_ids = {mv.metadata_definition_id for mv in task_data.metadata_values}
    for meta_def in project.metadata_definitions:
        if meta_def.id not in existing_meta_ids:
            db.add(TaskMetadataValue(
                task_id=task.id,
                metadata_definition_id=meta_def.id,
                value=meta_def.default_value
            ))
    
    # Add tags
    for tag_id in task_data.tag_ids:
        tag = db.query(Tag).filter(Tag.id == tag_id, Tag.project_id == project_id).first()
        if tag:
            db.add(TaskTag(task_id=task.id, tag_id=tag_id))
    
    # Create audit log
    create_audit_log(db, task.id, current_user.id, "created")
    
    db.commit()
    db.refresh(task)
    
    return _build_task_response(task)


@router.get("/projects/{project_id}/tasks", response_model=TaskListResponse)
def list_tasks(
    project_id: int,
    query: Optional[str] = None,
    status: Optional[TaskStatus] = None,
    assignee_id: Optional[int] = None,
    tag_ids: Optional[str] = None,  # Comma-separated
    metadata_filters: Optional[str] = None,  # JSON string: {"meta_def_id": "value"}
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """List and search tasks in a project."""
    # Parse tag_ids
    parsed_tag_ids = None
    if tag_ids:
        parsed_tag_ids = [int(t) for t in tag_ids.split(",") if t.strip()]
    
    # Parse metadata filters
    parsed_meta_filters = None
    if metadata_filters:
        try:
            parsed_meta_filters = {int(k): v for k, v in json.loads(metadata_filters).items()}
        except (json.JSONDecodeError, ValueError):
            pass
    
    tasks, total = search_tasks(
        db=db,
        project_id=project_id,
        query=query,
        status=status,
        assignee_id=assignee_id,
        tag_ids=parsed_tag_ids,
        metadata_filters=parsed_meta_filters,
        skip=skip,
        limit=limit
    )
    
    return TaskListResponse(
        tasks=[_build_task_response(t) for t in tasks],
        total=total
    )


@router.get("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def get_task(
    project_id: int,
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Get task details."""
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    return _build_task_response(task)


@router.patch("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def update_task(
    project_id: int,
    task_id: int,
    task_data: TaskUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Update a task. All changes are logged."""
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    update_data = task_data.model_dump(exclude_unset=True)
    
    # Handle simple field updates with audit logging
    simple_fields = ["title", "description", "status", "assignee_id"]
    for field in simple_fields:
        if field in update_data:
            old_value = str(getattr(task, field)) if getattr(task, field) is not None else None
            new_value = str(update_data[field]) if update_data[field] is not None else None
            if old_value != new_value:
                create_audit_log(
                    db, task.id, current_user.id,
                    action="updated",
                    field_name=field,
                    old_value=old_value,
                    new_value=new_value
                )
                setattr(task, field, update_data[field])
    
    # Handle metadata values
    if "metadata_values" in update_data and update_data["metadata_values"] is not None:
        # Clear existing and add new
        old_meta = {mv.metadata_definition_id: mv.value for mv in task.metadata_values}
        db.query(TaskMetadataValue).filter(TaskMetadataValue.task_id == task_id).delete()
        
        new_meta = {}
        for meta_value in update_data["metadata_values"]:
            meta_def = db.query(MetadataDefinition).filter(
                MetadataDefinition.id == meta_value.metadata_definition_id,
                MetadataDefinition.project_id == project_id
            ).first()
            if meta_def:
                db.add(TaskMetadataValue(
                    task_id=task.id,
                    metadata_definition_id=meta_value.metadata_definition_id,
                    value=meta_value.value
                ))
                new_meta[meta_value.metadata_definition_id] = meta_value.value
        
        # Log metadata changes
        if old_meta != new_meta:
            create_audit_log(
                db, task.id, current_user.id,
                action="updated",
                field_name="metadata",
                old_value=json.dumps(old_meta),
                new_value=json.dumps(new_meta)
            )
    
    # Handle tags
    if "tag_ids" in update_data and update_data["tag_ids"] is not None:
        old_tags = [tt.tag_id for tt in task.task_tags]
        db.query(TaskTag).filter(TaskTag.task_id == task_id).delete()
        
        new_tags = []
        for tag_id in update_data["tag_ids"]:
            tag = db.query(Tag).filter(Tag.id == tag_id, Tag.project_id == project_id).first()
            if tag:
                db.add(TaskTag(task_id=task.id, tag_id=tag_id))
                new_tags.append(tag_id)
        
        if set(old_tags) != set(new_tags):
            create_audit_log(
                db, task.id, current_user.id,
                action="updated",
                field_name="tags",
                old_value=json.dumps(old_tags),
                new_value=json.dumps(new_tags)
            )
    
    db.commit()
    db.refresh(task)
    
    return _build_task_response(task)


# --- Attachments ---

@router.post("/projects/{project_id}/tasks/{task_id}/attachments", response_model=TaskAttachmentResponse)
async def upload_attachment(
    project_id: int,
    task_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Upload an attachment to a task."""
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Generate unique filename
    ext = os.path.splitext(file.filename)[1] if file.filename else ""
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(UPLOAD_DIR, filename)
    
    # Save file
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    content = await file.read()
    with open(filepath, "wb") as f:
        f.write(content)
    
    attachment = TaskAttachment(
        task_id=task_id,
        filename=filename,
        original_filename=file.filename or "unnamed",
        content_type=file.content_type,
        file_size=len(content),
        uploaded_by_id=current_user.id
    )
    db.add(attachment)
    
    create_audit_log(db, task_id, current_user.id, "attachment_added", new_value=file.filename)
    
    db.commit()
    db.refresh(attachment)
    return attachment


@router.get("/projects/{project_id}/tasks/{task_id}/attachments/{attachment_id}")
def download_attachment(
    project_id: int,
    task_id: int,
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Download an attachment."""
    attachment = db.query(TaskAttachment).filter(
        TaskAttachment.id == attachment_id,
        TaskAttachment.task_id == task_id
    ).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")
    
    filepath = os.path.join(UPLOAD_DIR, attachment.filename)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail="File not found")
    
    return FileResponse(
        filepath,
        filename=attachment.original_filename,
        media_type=attachment.content_type
    )


@router.delete("/projects/{project_id}/tasks/{task_id}/attachments/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(
    project_id: int,
    task_id: int,
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Delete an attachment."""
    attachment = db.query(TaskAttachment).filter(
        TaskAttachment.id == attachment_id,
        TaskAttachment.task_id == task_id
    ).first()
    if not attachment:
        raise HTTPException(status_code=404, detail="Attachment not found")
    
    # Delete file
    filepath = os.path.join(UPLOAD_DIR, attachment.filename)
    if os.path.exists(filepath):
        os.remove(filepath)
    
    create_audit_log(db, task_id, current_user.id, "attachment_removed", old_value=attachment.original_filename)
    
    db.delete(attachment)
    db.commit()


# --- Comments ---

@router.post("/projects/{project_id}/tasks/{task_id}/comments", response_model=TaskCommentResponse, status_code=status.HTTP_201_CREATED)
def create_comment(
    project_id: int,
    task_id: int,
    comment_data: TaskCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """Add a comment to a task."""
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    
    # Validate parent comment if provided
    if comment_data.parent_id:
        parent = db.query(TaskComment).filter(
            TaskComment.id == comment_data.parent_id,
            TaskComment.task_id == task_id
        ).first()
        if not parent:
            raise HTTPException(status_code=404, detail="Parent comment not found")
    
    comment = TaskComment(
        task_id=task_id,
        user_id=current_user.id,
        parent_id=comment_data.parent_id,
        content=comment_data.content
    )
    db.add(comment)
    
    create_audit_log(db, task_id, current_user.id, "comment_added")
    
    db.commit()
    db.refresh(comment)
    return comment


@router.get("/projects/{project_id}/tasks/{task_id}/comments", response_model=List[TaskCommentResponse])
def list_comments(
    project_id: int,
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """List comments for a task (threaded)."""
    comments = db.query(TaskComment).filter(
        TaskComment.task_id == task_id,
        TaskComment.parent_id.is_(None)
    ).order_by(TaskComment.created_at).all()
    
    return comments


# --- Audit Logs ---

@router.get("/projects/{project_id}/tasks/{task_id}/audit-logs", response_model=List[TaskAuditLogResponse])
def list_audit_logs(
    project_id: int,
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    membership: ProjectMembership = Depends(get_project_membership)
):
    """List audit logs for a task."""
    logs = db.query(TaskAuditLog).filter(
        TaskAuditLog.task_id == task_id
    ).order_by(TaskAuditLog.created_at.desc()).all()
    
    return logs


# --- Helper Functions ---

def _build_task_response(task: Task) -> TaskResponse:
    """Build a TaskResponse with all related data."""
    return TaskResponse(
        id=task.id,
        project_id=task.project_id,
        title=task.title,
        description=task.description,
        status=task.status,
        assignee_id=task.assignee_id,
        assignee=task.assignee,
        creator_id=task.creator_id,
        creator=task.creator,
        metadata_values=[
            {
                "id": mv.id,
                "metadata_definition_id": mv.metadata_definition_id,
                "metadata_name": mv.metadata_definition.name if mv.metadata_definition else None,
                "value": mv.value
            }
            for mv in task.metadata_values
        ],
        tags=[tt.tag for tt in task.task_tags],
        attachments=task.attachments,
        comments=[c for c in task.comments if c.parent_id is None],
        audit_logs=task.audit_logs,
        created_at=task.created_at,
        updated_at=task.updated_at
    )

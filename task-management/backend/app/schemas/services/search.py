from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from typing import List, Optional, Dict
from app.models.task import Task, TaskStatus, TaskMetadataValue, TaskTag
from app.models.project import Tag
import re


def search_tasks(
    db: Session,
    project_id: int,
    query: Optional[str] = None,
    status: Optional[TaskStatus] = None,
    assignee_id: Optional[int] = None,
    tag_ids: Optional[List[int]] = None,
    metadata_filters: Optional[Dict[int, str]] = None,
    skip: int = 0,
    limit: int = 50
) -> tuple[List[Task], int]:
    """
    Search tasks within a project with full-text search across title, description,
    status, metadata values, and tags.
    """
    base_query = db.query(Task).filter(Task.project_id == project_id)

    # Text search across title and description
    if query:
        search_term = f"%{query.lower()}%"
        # Strip HTML tags for description search
        base_query = base_query.filter(
            or_(
                Task.title.ilike(search_term),
                Task.description.ilike(search_term),
                Task.status.cast(str).ilike(search_term),
                # Search in metadata values
                Task.id.in_(
                    db.query(TaskMetadataValue.task_id)
                    .filter(TaskMetadataValue.value.ilike(search_term))
                ),
                # Search in tags
                Task.id.in_(
                    db.query(TaskTag.task_id)
                    .join(Tag)
                    .filter(Tag.name.ilike(search_term))
                )
            )
        )

    # Filter by status
    if status:
        base_query = base_query.filter(Task.status == status)

    # Filter by assignee
    if assignee_id:
        base_query = base_query.filter(Task.assignee_id == assignee_id)

    # Filter by tags
    if tag_ids:
        for tag_id in tag_ids:
            base_query = base_query.filter(
                Task.id.in_(
                    db.query(TaskTag.task_id).filter(TaskTag.tag_id == tag_id)
                )
            )

    # Filter by metadata values
    if metadata_filters:
        for meta_def_id, value in metadata_filters.items():
            base_query = base_query.filter(
                Task.id.in_(
                    db.query(TaskMetadataValue.task_id).filter(
                        and_(
                            TaskMetadataValue.metadata_definition_id == meta_def_id,
                            TaskMetadataValue.value == value
                        )
                    )
                )
            )

    total = base_query.count()
    tasks = base_query.order_by(Task.created_at.desc()).offset(skip).limit(limit).all()

    return tasks, total

from typing import Dict, List, Optional

from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from app.models.project import Tag
from app.models.task import Task, TaskMetadataValue, TaskStatus, TaskTag


def search_tasks(
    db: Session,
    project_id: int,
    query: Optional[str] = None,
    status: Optional[TaskStatus] = None,
    assignee_id: Optional[int] = None,
    tag_ids: Optional[List[int]] = None,
    metadata_filters: Optional[Dict[int, str]] = None,
    skip: int = 0,
    limit: int = 50,
) -> tuple[List[Task], int]:
    base_query = db.query(Task).filter(Task.project_id == project_id)

    if query:
        search_term = f"%{query.lower()}%"
        base_query = base_query.filter(
            or_(
                Task.title.ilike(search_term),
                Task.description.ilike(search_term),
                Task.status.cast(str).ilike(search_term),
                Task.id.in_(
                    db.query(TaskMetadataValue.task_id).filter(
                        TaskMetadataValue.value.ilike(search_term)
                    )
                ),
                Task.id.in_(
                    db.query(TaskTag.task_id).join(Tag).filter(Tag.name.ilike(search_term))
                ),
            )
        )

    if status:
        base_query = base_query.filter(Task.status == status)

    if assignee_id:
        base_query = base_query.filter(Task.assignee_id == assignee_id)

    if tag_ids:
        for tag_id in tag_ids:
            base_query = base_query.filter(
                Task.id.in_(db.query(TaskTag.task_id).filter(TaskTag.tag_id == tag_id))
            )

    if metadata_filters:
        for meta_def_id, value in metadata_filters.items():
            base_query = base_query.filter(
                Task.id.in_(
                    db.query(TaskMetadataValue.task_id).filter(
                        and_(
                            TaskMetadataValue.metadata_definition_id == meta_def_id,
                            TaskMetadataValue.value == value,
                        )
                    )
                )
            )

    total = base_query.count()
    tasks = base_query.order_by(Task.created_at.desc()).offset(skip).limit(limit).all()

    return tasks, total

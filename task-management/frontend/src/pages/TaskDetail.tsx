import { useState, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { projectsApi, tasksApi, Task, TaskStatus, TaskComment } from '../api/client'
import RichTextEditor from '../components/RichTextEditor'

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'completed', label: 'Completed' },
]

export default function TaskDetail() {
  const { projectId, taskId } = useParams<{ projectId: string; taskId: string }>()

  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [isEditing, setIsEditing] = useState(false)
  const [editData, setEditData] = useState<Partial<Task>>({})
  const [newComment, setNewComment] = useState('')
  const [replyingTo, setReplyingTo] = useState<number | null>(null)

  const pId = Number(projectId)
  const tId = Number(taskId)

  if (!pId || !tId) return <div>Invalid URL</div>

  const { data: projectData } = useQuery({
    queryKey: ['project', pId],
    queryFn: () => projectsApi.get(pId),
    enabled: !!pId,
  })

  const { data: taskData, isLoading } = useQuery({
    queryKey: ['task', pId, tId],
    queryFn: () => tasksApi.get(pId, tId),
    enabled: !!pId && !!tId,
  })

  const project = projectData?.data
  const task = taskData?.data

  // ---------------- MUTATIONS ----------------

  const updateMutation = useMutation({
    mutationFn: (data: any) => tasksApi.update(pId, tId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', pId, tId] })
      setIsEditing(false)
    },
  })

  const uploadMutation = useMutation({
    mutationFn: (file: File) => tasksApi.uploadAttachment(pId, tId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', pId, tId] })
    },
  })

  const deleteAttachmentMutation = useMutation({
    mutationFn: (id: number) => tasksApi.deleteAttachment(pId, tId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', pId, tId] })
    },
  })

  const addCommentMutation = useMutation({
    mutationFn: (data: { content: string; parent_id?: number }) =>
      tasksApi.addComment(pId, tId, data.content, data.parent_id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['task', pId, tId] })
      setNewComment('')
      setReplyingTo(null)
    },
  })

  // ---------------- HANDLERS ----------------

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) uploadMutation.mutate(file)
  }

  const startEditing = () => {
    if (!task) return
    setEditData({
      title: task.title,
      description: task.description || '',
      status: task.status,
      assignee_id: task.assignee_id,
    })
    setIsEditing(true)
  }

  const saveChanges = () => {
    if (!project || !task) return

    const metadataValues = project.metadata_definitions.map(md => ({
      metadata_definition_id: md.id,
      value:
        (editData as Record<string, any>)[`meta_${md.id}`] ??
        task.metadata_values?.find(mv => mv.metadata_definition_id === md.id)?.value ??
        md.default_value,
    }))

    const tagIds =
      (editData as Record<string, any>).tag_ids ??
      task.tags?.map(t => t.id) ??
      []

    updateMutation.mutate({
      title: editData.title,
      description: editData.description,
      status: editData.status,
      assignee_id: editData.assignee_id || undefined,
      metadata_values: metadataValues,
      tag_ids: tagIds,
    })
  }

  const renderComment = (comment: TaskComment, depth = 0): JSX.Element => (
    <div key={comment.id} style={{ marginLeft: depth * 20 }}>
      <div>
        <strong>{comment.user.full_name || comment.user.username}</strong>
        <div>{comment.content}</div>
        <button onClick={() => setReplyingTo(comment.id)}>Reply</button>
      </div>
      {comment.replies?.map(r => renderComment(r, depth + 1))}
    </div>
  )

  if (isLoading || !task || !project) {
    return <div>Loading task...</div>
  }

  // ---------------- UI ----------------

  return (
    <div>
      <Link to={`/projects/${pId}`}>← Back</Link>

      {/* TITLE */}
      {isEditing ? (
        <input
          value={editData.title || ''}
          onChange={(e) => setEditData({ ...editData, title: e.target.value })}
        />
      ) : (
        <h1>{task.title}</h1>
      )}

      {/* ACTIONS */}
      {!isEditing ? (
        <button onClick={startEditing}>Edit</button>
      ) : (
        <>
          <button onClick={saveChanges}>Save</button>
          <button onClick={() => setIsEditing(false)}>Cancel</button>
        </>
      )}

      {/* STATUS */}
      {isEditing ? (
        <select
          value={editData.status}
          onChange={(e) =>
            setEditData({ ...editData, status: e.target.value as TaskStatus })
          }
        >
          {STATUS_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      ) : (
        <div>{task.status}</div>
      )}

      {/* DESCRIPTION */}
      {isEditing ? (
        <RichTextEditor
          value={editData.description || ''}
          onChange={(val) => setEditData({ ...editData, description: val })}
        />
      ) : (
        <div dangerouslySetInnerHTML={{ __html: task.description || '' }} />
      )}

      {/* ATTACHMENTS */}
      <input type="file" ref={fileInputRef} onChange={handleFileChange} />
      {task.attachments?.map(att => (
        <div key={att.id}>
          {att.original_filename}
          <button onClick={() => deleteAttachmentMutation.mutate(att.id)}>
            Delete
          </button>
        </div>
      ))}

      {/* COMMENTS */}
      <textarea
        value={newComment}
        onChange={(e) => setNewComment(e.target.value)}
      />

      <button
        onClick={() =>
          addCommentMutation.mutate({
            content: newComment,
            parent_id: replyingTo || undefined,
          })
        }
      >
        Post
      </button>

      {task.comments?.map(c => renderComment(c))}
    </div>
  )
}
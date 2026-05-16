import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { projectsApi, tasksApi, usersApi, ProjectRole, Task, User, TaskStatus } from '../api/client'
import { useAuth } from '../contexts/AuthContext'
import RichTextEditor from '../components/RichTextEditor'

const STATUS_OPTIONS: { value: TaskStatus; label: string }[] = [
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'deferred', label: 'Deferred' },
  { value: 'completed', label: 'Completed' },
]

const styles = {
  container: { display: 'flex', gap: '2rem' },
  main: { flex: 1 },
  sidebar: { width: '300px', backgroundColor: 'white', borderRadius: '8px', padding: '1.5rem', boxShadow: '0 2px 5px rgba(0,0,0,0.1)', height: 'fit-content' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' },
  backLink: { color: '#1a73e8', textDecoration: 'none', marginBottom: '1rem', display: 'inline-block' },
  button: { padding: '0.5rem 1rem', backgroundColor: '#1a73e8', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.875rem' },
  buttonSmall: { padding: '0.25rem 0.5rem', backgroundColor: '#e8f0fe', color: '#1a73e8', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem' },
  buttonDanger: { padding: '0.25rem 0.5rem', backgroundColor: '#fce8e6', color: '#d93025', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem' },
  searchBar: { display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', flexWrap: 'wrap' as const },
  input: { padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.875rem' },
  select: { padding: '0.5rem', borderRadius: '4px', border: '1px solid #ddd', fontSize: '0.875rem' },
  taskList: { display: 'flex', flexDirection: 'column' as const, gap: '0.75rem' },
  taskCard: { backgroundColor: 'white', borderRadius: '8px', padding: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', textDecoration: 'none', color: 'inherit' },
  taskTitle: { fontWeight: 'bold', marginBottom: '0.25rem', color: '#1a73e8' },
  taskMeta: { fontSize: '0.75rem', color: '#666', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' as const },
  statusBadge: { padding: '0.125rem 0.5rem', borderRadius: '12px', fontSize: '0.75rem', backgroundColor: '#e8f0fe', color: '#1a73e8' },
  tagBadge: { padding: '0.125rem 0.5rem', borderRadius: '12px', fontSize: '0.75rem', backgroundColor: '#f1f3f4', color: '#5f6368' },
  sectionTitle: { fontSize: '1rem', fontWeight: 'bold', marginBottom: '0.75rem', marginTop: '1rem' },
  memberItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid #eee' },
  tagItem: { display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem', backgroundColor: '#f1f3f4', borderRadius: '4px', marginRight: '0.5rem', marginBottom: '0.5rem' },
  modal: { position: 'fixed' as const, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modalContent: { backgroundColor: 'white', padding: '2rem', borderRadius: '8px', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflow: 'auto' },
  form: { display: 'flex', flexDirection: 'column' as const, gap: '1rem' },
  buttonGroup: { display: 'flex', gap: '1rem', justifyContent: 'flex-end' },
  cancelButton: { padding: '0.5rem 1rem', backgroundColor: '#f5f5f5', border: '1px solid #ddd', borderRadius: '4px', cursor: 'pointer' },
}

export default function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  //const navigate = useNavigate()

  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('')
  const [showCreateTask, setShowCreateTask] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)
  const [showAddMetadata, setShowAddMetadata] = useState(false)
  const [showAddTag, setShowAddTag] = useState(false)

  const [newTask, setNewTask] = useState({ title: '', description: '', assignee_id: 0, metadata_values: [] as { metadata_definition_id: number; value: string }[], tag_ids: [] as number[] })
  const [newMember, setNewMember] = useState({ user_id: 0, role: 'team_member' as ProjectRole })
  const [newMetadata, setNewMetadata] = useState({ name: '', default_value: 'Not Applicable', choices: [{ value: '' }] })
  const [newTag, setNewTag] = useState('')

  const { data: projectData, isLoading: projectLoading } = useQuery({
    queryKey: ['project', projectId],
    queryFn: () => projectsApi.get(parseInt(projectId!)),
  })

  const { data: tasksData, isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks', projectId, searchQuery, statusFilter],
    queryFn: () => tasksApi.list(parseInt(projectId!), {
      query: searchQuery || undefined,
      status: statusFilter || undefined,
    }),
  })

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
    enabled: user?.is_admin,
  })

  const project = projectData?.data
  const tasks = tasksData?.data.tasks || []

  // Check if current user is manager
  const isManager = user?.is_admin || project?.memberships.some(m => m.user_id === user?.id && m.role === 'manager')

  // Mutations
  const createTaskMutation = useMutation({
    mutationFn: (data: typeof newTask) => tasksApi.create(parseInt(projectId!), {
      ...data,
      assignee_id: data.assignee_id || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', projectId] })
      setShowCreateTask(false)
      setNewTask({ title: '', description: '', assignee_id: 0, metadata_values: [], tag_ids: [] })
    },
  })

  const addMemberMutation = useMutation({
    mutationFn: (data: typeof newMember) => projectsApi.addMember(parseInt(projectId!), data.user_id, data.role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      setShowAddMember(false)
      setNewMember({ user_id: 0, role: 'team_member' })
    },
  })

  const updateMemberMutation = useMutation({
    mutationFn: (data: { userId: number; role: ProjectRole }) =>
      projectsApi.updateMember(parseInt(projectId!), data.userId, data.role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
  })

  const removeMemberMutation = useMutation({
    mutationFn: (userId: number) => projectsApi.removeMember(parseInt(projectId!), userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
  })

  const addMetadataMutation = useMutation({
    mutationFn: (data: typeof newMetadata) => projectsApi.createMetadata(parseInt(projectId!), {
      ...data,
      choices: data.choices.filter(c => c.value.trim()),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      setShowAddMetadata(false)
      setNewMetadata({ name: '', default_value: 'Not Applicable', choices: [{ value: '' }] })
    },
  })

  const deleteMetadataMutation = useMutation({
    mutationFn: (metadataId: number) => projectsApi.deleteMetadata(parseInt(projectId!), metadataId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
  })

  const addTagMutation = useMutation({
    mutationFn: (name: string) => projectsApi.createTag(parseInt(projectId!), name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project', projectId] })
      setShowAddTag(false)
      setNewTag('')
    },
  })

  const deleteTagMutation = useMutation({
    mutationFn: (tagId: number) => projectsApi.deleteTag(parseInt(projectId!), tagId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
  })

  if (projectLoading) return <div>Loading project...</div>
  if (!project) return <div>Project not found</div>

  return (
    <div>
      <Link to="/" style={styles.backLink}>← Back to Projects</Link>
      
      <div style={styles.container}>
        <div style={styles.main}>
          <div style={styles.header}>
            <div>
              <h1>{project.name}</h1>
              <p style={{ color: '#666' }}>{project.description || 'No description'}</p>
            </div>
            <button style={styles.button} onClick={() => setShowCreateTask(true)}>
              Create Task
            </button>
          </div>

          <div style={styles.searchBar}>
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ ...styles.input, flex: 1 }}
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as TaskStatus | '')}
              style={styles.select}
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {tasksLoading ? (
            <div>Loading tasks...</div>
          ) : tasks.length === 0 ? (
            <p>No tasks found. Create one to get started.</p>
          ) : (
            <div style={styles.taskList}>
              {tasks.map((task: Task) => (
                <Link
                  key={task.id}
                  to={`/projects/${projectId}/tasks/${task.id}`}
                  style={styles.taskCard}
                >
                  <div style={styles.taskTitle}>{task.title}</div>
                  <div style={styles.taskMeta}>
                    <span style={styles.statusBadge}>{task.status.replace('_', ' ')}</span>
                    {task.assignee && <span>Assigned to: {task.assignee.full_name || task.assignee.username}</span>}
                    {task.tags.map(tag => (
                      <span key={tag.id} style={styles.tagBadge}>{tag.name}</span>
                    ))}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div style={styles.sidebar}>
          <h3 style={styles.sectionTitle}>Members</h3>
          {project.memberships.map(m => (
            <div key={m.id} style={styles.memberItem}>
              <span>{m.user.full_name || m.user.username}</span>
              {user?.is_admin ? (
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <select
                    value={m.role}
                    onChange={(e) => updateMemberMutation.mutate({ userId: m.user_id, role: e.target.value as ProjectRole })}
                    style={styles.select}
                    disabled={updateMemberMutation.isPending}
                  >
                    <option value="team_member">Team Member</option>
                    <option value="manager">Manager</option>
                  </select>
                  <button
                    style={styles.buttonDanger}
                    onClick={() => removeMemberMutation.mutate(m.user_id)}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <span>{m.role === 'manager' ? 'Manager' : 'Team Member'}</span>
              )}
            </div>
          ))}
          {user?.is_admin && (
            <button style={{ ...styles.buttonSmall, marginTop: '0.5rem' }} onClick={() => setShowAddMember(true)}>
              + Add Member
            </button>
          )}

          <h3 style={styles.sectionTitle}>Tags</h3>
          <div>
            {project.tags.map(tag => (
              <span key={tag.id} style={styles.tagItem}>
                {tag.name}
                {isManager && (
                  <button
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#999' }}
                    onClick={() => deleteTagMutation.mutate(tag.id)}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          {isManager && (
            <button style={{ ...styles.buttonSmall, marginTop: '0.5rem' }} onClick={() => setShowAddTag(true)}>
              + Add Tag
            </button>
          )}

          <h3 style={styles.sectionTitle}>Metadata Fields</h3>
          {project.metadata_definitions.map(md => (
            <div key={md.id} style={{ marginBottom: '0.5rem' }}>
              <strong>{md.name}</strong>
              <div style={{ fontSize: '0.75rem', color: '#666' }}>
                Options: {md.choices.map(c => c.value).join(', ')}
              </div>
              {isManager && (
                <button style={styles.buttonDanger} onClick={() => deleteMetadataMutation.mutate(md.id)}>
                  Delete
                </button>
              )}
            </div>
          ))}
          {isManager && (
            <button style={{ ...styles.buttonSmall, marginTop: '0.5rem' }} onClick={() => setShowAddMetadata(true)}>
              + Add Metadata Field
            </button>
          )}
        </div>
      </div>

      {/* Create Task Modal */}
      {showCreateTask && (
        <div style={styles.modal} onClick={() => setShowCreateTask(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <h2>Create Task</h2>
            <form onSubmit={(e) => { e.preventDefault(); createTaskMutation.mutate(newTask); }} style={styles.form}>
              <input
                type="text"
                placeholder="Task Title"
                value={newTask.title}
                onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                style={styles.input}
                required
              />
              <div>
                <label>Description</label>
                <RichTextEditor
                  value={newTask.description}
                  onChange={(val) => setNewTask({ ...newTask, description: val })}
                  placeholder="Task description..."
                />
              </div>
              <select
                value={newTask.assignee_id}
                onChange={(e) => setNewTask({ ...newTask, assignee_id: parseInt(e.target.value) })}
                style={styles.select}
              >
                <option value={0}>Unassigned</option>
                {project.memberships.map(m => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.user.full_name || m.user.username}
                  </option>
                ))}
              </select>

              {project.metadata_definitions.map(md => (
                <div key={md.id}>
                  <label>{md.name}</label>
                  <select
                    value={newTask.metadata_values.find(mv => mv.metadata_definition_id === md.id)?.value || md.default_value}
                    onChange={(e) => {
                      const existing = newTask.metadata_values.filter(mv => mv.metadata_definition_id !== md.id)
                      setNewTask({
                        ...newTask,
                        metadata_values: [...existing, { metadata_definition_id: md.id, value: e.target.value }]
                      })
                    }}
                    style={styles.select}
                  >
                    <option value={md.default_value}>{md.default_value}</option>
                    {md.choices.map(c => (
                      <option key={c.id} value={c.value}>{c.value}</option>
                    ))}
                  </select>
                </div>
              ))}

              <div>
                <label>Tags</label>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {project.tags.map(tag => (
                    <label key={tag.id} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <input
                        type="checkbox"
                        checked={newTask.tag_ids.includes(tag.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewTask({ ...newTask, tag_ids: [...newTask.tag_ids, tag.id] })
                          } else {
                            setNewTask({ ...newTask, tag_ids: newTask.tag_ids.filter(id => id !== tag.id) })
                          }
                        }}
                      />
                      {tag.name}
                    </label>
                  ))}
                </div>
              </div>

              <div style={styles.buttonGroup}>
                <button type="button" style={styles.cancelButton} onClick={() => setShowCreateTask(false)}>Cancel</button>
                <button type="submit" style={styles.button} disabled={createTaskMutation.isPending}>
                  {createTaskMutation.isPending ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddMember && (
        <div style={styles.modal} onClick={() => setShowAddMember(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <h2>Add Member</h2>
            <form onSubmit={(e) => { e.preventDefault(); addMemberMutation.mutate(newMember); }} style={styles.form}>
              <select
                value={newMember.user_id}
                onChange={(e) => setNewMember({ ...newMember, user_id: parseInt(e.target.value) })}
                style={styles.select}
                required
              >
                <option value={0}>Select User</option>
                {usersData?.data.users
                  .filter((u: User) => u.is_active && !project.memberships.some(m => m.user_id === u.id))
                  .map((u: User) => (
                    <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
                  ))
                }
              </select>
              <select
                value={newMember.role}
                onChange={(e) => setNewMember({ ...newMember, role: e.target.value as ProjectRole })}
                style={styles.select}
              >
                <option value="team_member">Team Member</option>
                <option value="manager">Manager</option>
              </select>
              <div style={styles.buttonGroup}>
                <button type="button" style={styles.cancelButton} onClick={() => setShowAddMember(false)}>Cancel</button>
                <button type="submit" style={styles.button} disabled={addMemberMutation.isPending}>Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Metadata Modal */}
      {showAddMetadata && (
        <div style={styles.modal} onClick={() => setShowAddMetadata(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <h2>Add Metadata Field</h2>
            <form onSubmit={(e) => { e.preventDefault(); addMetadataMutation.mutate(newMetadata); }} style={styles.form}>
              <input
                type="text"
                placeholder="Field Name (e.g., Environment)"
                value={newMetadata.name}
                onChange={(e) => setNewMetadata({ ...newMetadata, name: e.target.value })}
                style={styles.input}
                required
              />
              <input
                type="text"
                placeholder="Default Value"
                value={newMetadata.default_value}
                onChange={(e) => setNewMetadata({ ...newMetadata, default_value: e.target.value })}
                style={styles.input}
              />
              <div>
                <label>Choices</label>
                {newMetadata.choices.map((choice, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <input
                      type="text"
                      placeholder={`Choice ${idx + 1}`}
                      value={choice.value}
                      onChange={(e) => {
                        const updated = [...newMetadata.choices]
                        updated[idx] = { value: e.target.value }
                        setNewMetadata({ ...newMetadata, choices: updated })
                      }}
                      style={{ ...styles.input, flex: 1 }}
                    />
                    {newMetadata.choices.length > 1 && (
                      <button
                        type="button"
                        style={styles.buttonDanger}
                        onClick={() => {
                          setNewMetadata({
                            ...newMetadata,
                            choices: newMetadata.choices.filter((_, i) => i !== idx)
                          })
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  style={styles.buttonSmall}
                  onClick={() => setNewMetadata({ ...newMetadata, choices: [...newMetadata.choices, { value: '' }] })}
                >
                  + Add Choice
                </button>
              </div>
              <div style={styles.buttonGroup}>
                <button type="button" style={styles.cancelButton} onClick={() => setShowAddMetadata(false)}>Cancel</button>
                <button type="submit" style={styles.button} disabled={addMetadataMutation.isPending}>Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Tag Modal */}
      {showAddTag && (
        <div style={styles.modal} onClick={() => setShowAddTag(false)}>
          <div style={styles.modalContent} onClick={e => e.stopPropagation()}>
            <h2>Add Tag</h2>
            <form onSubmit={(e) => { e.preventDefault(); addTagMutation.mutate(newTag); }} style={styles.form}>
              <input
                type="text"
                placeholder="Tag Name (alphanumeric, -, _)"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                style={styles.input}
                pattern="^[a-zA-Z0-9_-]+$"
                required
              />
              <div style={styles.buttonGroup}>
                <button type="button" style={styles.cancelButton} onClick={() => setShowAddTag(false)}>Cancel</button>
                <button type="submit" style={styles.button} disabled={addTagMutation.isPending}>Add</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { projectsApi, usersApi, Project, User } from '../api/client'
import { useAuth } from '../contexts/AuthContext'

const styles = {
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '2rem',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '1.5rem',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '1.5rem',
    boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
    textDecoration: 'none',
    color: 'inherit',
    transition: 'transform 0.2s, box-shadow 0.2s',
  },
  cardTitle: {
    fontSize: '1.25rem',
    fontWeight: 'bold',
    marginBottom: '0.5rem',
    color: '#1a73e8',
  },
  cardDescription: {
    color: '#666',
    marginBottom: '1rem',
  },
  cardMeta: {
    fontSize: '0.875rem',
    color: '#999',
  },
  button: {
    padding: '0.75rem 1.5rem',
    backgroundColor: '#1a73e8',
    color: 'white',
    border: 'none',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '1rem',
  },
  modal: {
    position: 'fixed' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  modalContent: {
    backgroundColor: 'white',
    padding: '2rem',
    borderRadius: '8px',
    width: '100%',
    maxWidth: '500px',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '1rem',
  },
  input: {
    padding: '0.75rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '1rem',
  },
  select: {
    padding: '0.75rem',
    borderRadius: '4px',
    border: '1px solid #ddd',
    fontSize: '1rem',
  },
  buttonGroup: {
    display: 'flex',
    gap: '1rem',
    justifyContent: 'flex-end',
    marginTop: '1rem',
  },
  cancelButton: {
    padding: '0.75rem 1.5rem',
    backgroundColor: '#f5f5f5',
    border: '1px solid #ddd',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '1rem',
  },
}

export default function Projects() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [showModal, setShowModal] = useState(false)
  const [newProject, setNewProject] = useState({ name: '', description: '', manager_id: 0 })

  const { data: projectsData, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => projectsApi.list(),
  })

  const { data: usersData } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
    enabled: user?.is_admin,
  })

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; manager_id: number }) =>
      projectsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] })
      setShowModal(false)
      setNewProject({ name: '', description: '', manager_id: 0 })
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (newProject.name && newProject.manager_id) {
      createMutation.mutate(newProject)
    }
  }

  if (isLoading) {
    return <div>Loading projects...</div>
  }

  const projects = projectsData?.data.projects || []
  const managerOptions = usersData?.data.users.filter((u: User) => u.is_active) || []

  return (
    <div>
      <div style={styles.header}>
        <h1>My Projects</h1>
        {user?.is_admin && (
          <button style={styles.button} onClick={() => setShowModal(true)}>
            Create Project
          </button>
        )}
      </div>

      {projects.length === 0 ? (
        <p>No projects found. {user?.is_admin ? 'Create one to get started.' : 'Ask an admin to add you to a project.'}</p>
      ) : (
        <div style={styles.grid}>
          {projects.map((project: Project) => (
            <Link key={project.id} to={`/projects/${project.id}`} style={styles.card}>
              <h3 style={styles.cardTitle}>{project.name}</h3>
              <p style={styles.cardDescription}>{project.description || 'No description'}</p>
              <p style={styles.cardMeta}>
                {project.memberships.length} member{project.memberships.length !== 1 ? 's' : ''} • 
                {project.tags.length} tag{project.tags.length !== 1 ? 's' : ''}
              </p>
            </Link>
          ))}
        </div>
      )}

      {showModal && (
        <div style={styles.modal} onClick={() => setShowModal(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <h2>Create New Project</h2>
            <form onSubmit={handleSubmit} style={styles.form}>
              <input
                type="text"
                placeholder="Project Name"
                value={newProject.name}
                onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                style={styles.input}
                required
              />
              <textarea
                placeholder="Description (optional)"
                value={newProject.description}
                onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                style={{ ...styles.input, minHeight: '100px', resize: 'vertical' as const }}
              />
              <select
                value={newProject.manager_id}
                onChange={(e) => setNewProject({ ...newProject, manager_id: parseInt(e.target.value) })}
                style={styles.select}
                required
              >
                <option value={0}>Select Manager</option>
                {managerOptions.map((u: User) => (
                  <option key={u.id} value={u.id}>{u.full_name || u.username}</option>
                ))}
              </select>
              <div style={styles.buttonGroup}>
                <button type="button" style={styles.cancelButton} onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" style={styles.button} disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Creating...' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

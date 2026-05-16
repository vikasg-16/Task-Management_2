import axios from 'axios'

const apiClient = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add auth token to requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle auth errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export interface User {
  id: number
  username: string
  full_name: string | null
  is_admin: boolean
  is_active: boolean
  created_at: string
}

export interface ProjectMembership {
  id: number
  user_id: number
  project_id: number
  role: ProjectRole
  user: User
  created_at: string
}

export type ProjectRole = 'manager' | 'team_member'

export interface MetadataChoice {
  id: number
  value: string
}

export interface MetadataDefinition {
  id: number
  name: string
  default_value: string
  choices: MetadataChoice[]
  created_at: string
}

export interface Tag {
  id: number
  name: string
  created_at: string
}

export interface Project {
  id: number
  name: string
  description: string | null
  created_at: string
  updated_at: string | null
  memberships: ProjectMembership[]
  metadata_definitions: MetadataDefinition[]
  tags: Tag[]
}

export interface TaskMetadataValue {
  id: number
  metadata_definition_id: number
  metadata_name: string | null
  value: string
}

export interface TaskAttachment {
  id: number
  filename: string
  original_filename: string
  content_type: string | null
  file_size: number | null
  created_at: string
}

export interface TaskComment {
  id: number
  task_id: number
  user_id: number
  user: User
  parent_id: number | null
  content: string
  created_at: string
  updated_at: string | null
  replies: TaskComment[]
}

export interface TaskAuditLog {
  id: number
  task_id: number
  user_id: number | null
  user: User | null
  action: string
  field_name: string | null
  old_value: string | null
  new_value: string | null
  created_at: string
}

export type TaskStatus = 'assigned' | 'in_progress' | 'on_hold' | 'rejected' | 'deferred' | 'completed'

export interface Task {
  id: number
  project_id: number
  title: string
  description: string | null
  status: TaskStatus
  assignee_id: number | null
  assignee: User | null
  creator_id: number
  creator: User | null
  metadata_values: TaskMetadataValue[]
  tags: Tag[]
  attachments: TaskAttachment[]
  comments: TaskComment[]
  audit_logs: TaskAuditLog[]
  created_at: string
  updated_at: string | null
}

// Auth API
export const authApi = {
  login: (username: string, password: string) =>
    apiClient.post<{ access_token: string; user: User }>('/auth/login', { username, password }),
  register: (username: string, password: string, full_name?: string) =>
    apiClient.post<{ access_token: string; user: User }>('/auth/register', { username, password, full_name }),
}

// Users API
export const usersApi = {
  getMe: () => apiClient.get<User>('/users/me'),
  list: () => apiClient.get<{ users: User[]; total: number }>('/users'),
  toggleActive: (userId: number) => apiClient.patch<User>(`/users/${userId}/activate`),
}

// Projects API
export const projectsApi = {
  list: () => apiClient.get<{ projects: Project[]; total: number }>('/projects'),
  get: (id: number) => apiClient.get<Project>(`/projects/${id}`),
  create: (data: { name: string; description?: string; manager_id: number }) =>
    apiClient.post<Project>('/projects', data),
  update: (id: number, data: { name?: string; description?: string }) =>
    apiClient.patch<Project>(`/projects/${id}`, data),
  delete: (id: number) => apiClient.delete(`/projects/${id}`),
  addMember: (projectId: number, userId: number, role: ProjectRole) =>
    apiClient.post<ProjectMembership>(`/projects/${projectId}/members`, { user_id: userId, role }),
  updateMember: (projectId: number, userId: number, role: ProjectRole) =>
    apiClient.patch<ProjectMembership>(`/projects/${projectId}/members/${userId}`, { role }),
  removeMember: (projectId: number, userId: number) =>
    apiClient.delete(`/projects/${projectId}/members/${userId}`),
  createMetadata: (projectId: number, data: { name: string; default_value?: string; choices: { value: string }[] }) =>
    apiClient.post<MetadataDefinition>(`/projects/${projectId}/metadata`, data),
  deleteMetadata: (projectId: number, metadataId: number) =>
    apiClient.delete(`/projects/${projectId}/metadata/${metadataId}`),
  createTag: (projectId: number, name: string) =>
    apiClient.post<Tag>(`/projects/${projectId}/tags`, { name }),
  deleteTag: (projectId: number, tagId: number) =>
    apiClient.delete(`/projects/${projectId}/tags/${tagId}`),
}

// Tasks API
export const tasksApi = {
  list: (projectId: number, params?: {
    query?: string
    status?: TaskStatus
    assignee_id?: number
    tag_ids?: string
    metadata_filters?: string
  }) => apiClient.get<{ tasks: Task[]; total: number }>(`/projects/${projectId}/tasks`, { params }),
  get: (projectId: number, taskId: number) =>
    apiClient.get<Task>(`/projects/${projectId}/tasks/${taskId}`),
  create: (projectId: number, data: {
    title: string
    description?: string
    assignee_id?: number
    metadata_values?: { metadata_definition_id: number; value: string }[]
    tag_ids?: number[]
  }) => apiClient.post<Task>(`/projects/${projectId}/tasks`, data),
  update: (projectId: number, taskId: number, data: {
    title?: string
    description?: string
    status?: TaskStatus
    assignee_id?: number | null
    metadata_values?: { metadata_definition_id: number; value: string }[]
    tag_ids?: number[]
  }) => apiClient.patch<Task>(`/projects/${projectId}/tasks/${taskId}`, data),
  uploadAttachment: (projectId: number, taskId: number, file: File) => {
    const formData = new FormData()
    formData.append('file', file)
    return apiClient.post<TaskAttachment>(`/projects/${projectId}/tasks/${taskId}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
  deleteAttachment: (projectId: number, taskId: number, attachmentId: number) =>
    apiClient.delete(`/projects/${projectId}/tasks/${taskId}/attachments/${attachmentId}`),
  addComment: (projectId: number, taskId: number, content: string, parent_id?: number) =>
    apiClient.post<TaskComment>(`/projects/${projectId}/tasks/${taskId}/comments`, { content, parent_id }),
  getComments: (projectId: number, taskId: number) =>
    apiClient.get<TaskComment[]>(`/projects/${projectId}/tasks/${taskId}/comments`),
  getAuditLogs: (projectId: number, taskId: number) =>
    apiClient.get<TaskAuditLog[]>(`/projects/${projectId}/tasks/${taskId}/audit-logs`),
}

export default apiClient

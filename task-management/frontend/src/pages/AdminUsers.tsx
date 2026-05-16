import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { usersApi, User } from '../api/client'
import { useAuth } from '../contexts/AuthContext'
import { Navigate } from 'react-router-dom'

const styles = {
  table: {
    width: '100%',
    backgroundColor: 'white',
    borderRadius: '8px',
    boxShadow: '0 2px 5px rgba(0,0,0,0.1)',
    borderCollapse: 'collapse' as const,
  },
  th: {
    padding: '1rem',
    textAlign: 'left' as const,
    borderBottom: '2px solid #eee',
    backgroundColor: '#f9f9f9',
  },
  td: {
    padding: '1rem',
    borderBottom: '1px solid #eee',
  },
  badge: {
    padding: '0.25rem 0.5rem',
    borderRadius: '12px',
    fontSize: '0.75rem',
  },
  activeBadge: {
    backgroundColor: '#e6f4ea',
    color: '#1e8e3e',
  },
  inactiveBadge: {
    backgroundColor: '#fce8e6',
    color: '#d93025',
  },
  adminBadge: {
    backgroundColor: '#e8f0fe',
    color: '#1a73e8',
  },
  button: {
    padding: '0.25rem 0.5rem',
    borderRadius: '4px',
    border: 'none',
    cursor: 'pointer',
    fontSize: '0.75rem',
  },
}

export default function AdminUsers() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const { data, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => usersApi.list(),
  })

  const toggleMutation = useMutation({
    mutationFn: (userId: number) => usersApi.toggleActive(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  })

  if (!user?.is_admin) {
    return <Navigate to="/" replace />
  }

  if (isLoading) {
    return <div>Loading users...</div>
  }

  const users = data?.data.users || []

  return (
    <div>
      <h1 style={{ marginBottom: '1.5rem' }}>Manage Users</h1>
      
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Username</th>
            <th style={styles.th}>Full Name</th>
            <th style={styles.th}>Status</th>
            <th style={styles.th}>Role</th>
            <th style={styles.th}>Registered</th>
            <th style={styles.th}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u: User) => (
            <tr key={u.id}>
              <td style={styles.td}>{u.username}</td>
              <td style={styles.td}>{u.full_name || '-'}</td>
              <td style={styles.td}>
                <span style={{ ...styles.badge, ...(u.is_active ? styles.activeBadge : styles.inactiveBadge) }}>
                  {u.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td style={styles.td}>
                {u.is_admin && <span style={{ ...styles.badge, ...styles.adminBadge }}>Admin</span>}
              </td>
              <td style={styles.td}>{new Date(u.created_at).toLocaleDateString()}</td>
              <td style={styles.td}>
                {!u.is_admin && (
                  <button
                    style={{
                      ...styles.button,
                      backgroundColor: u.is_active ? '#fce8e6' : '#e6f4ea',
                      color: u.is_active ? '#d93025' : '#1e8e3e',
                    }}
                    onClick={() => toggleMutation.mutate(u.id)}
                    disabled={toggleMutation.isPending}
                  >
                    {u.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

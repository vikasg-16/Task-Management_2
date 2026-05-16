import { Outlet, Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

const styles = {
  container: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column' as const,
  },
  header: {
    backgroundColor: '#1a73e8',
    color: 'white',
    padding: '1rem 2rem',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    fontSize: '1.5rem',
    fontWeight: 'bold',
    textDecoration: 'none',
    color: 'white',
  },
  nav: {
    display: 'flex',
    gap: '1.5rem',
    alignItems: 'center',
  },
  navLink: {
    color: 'white',
    textDecoration: 'none',
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
  },
  logoutBtn: {
    padding: '0.5rem 1rem',
    backgroundColor: 'transparent',
    border: '1px solid white',
    borderRadius: '4px',
    color: 'white',
    cursor: 'pointer',
  },
  main: {
    flex: 1,
    padding: '2rem',
    maxWidth: '1400px',
    margin: '0 auto',
    width: '100%',
  },
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div style={styles.container}>
      <header style={styles.header}>
        <Link to="/" style={styles.logo}>Task Manager</Link>
        <nav style={styles.nav}>
          <Link to="/" style={styles.navLink}>Projects</Link>
          {user?.is_admin && (
            <Link to="/admin/users" style={styles.navLink}>Manage Users</Link>
          )}
          <div style={styles.userInfo}>
            <span>{user?.full_name || user?.username}</span>
            {user?.is_admin && <span style={{ fontSize: '0.8rem', opacity: 0.8 }}>(Admin)</span>}
            <button onClick={handleLogout} style={styles.logoutBtn}>Logout</button>
          </div>
        </nav>
      </header>
      <main style={styles.main}>
        <Outlet />
      </main>
    </div>
  )
}

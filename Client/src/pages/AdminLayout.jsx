import { BookOpenText, LayoutDashboard, LogOut, MessageSquareText, PenSquare, Plus } from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../useAuth.js'

export default function AdminLayout() {
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const isAdmin = user?.role === 'admin'
  const workspacePath = isAdmin ? '/admin' : '/writer'
  const newPostPath = isAdmin ? '/admin/posts/new' : '/writer/posts/new'

  function handleSignOut() {
    signOut()
    navigate(isAdmin ? '/admin/login' : '/login', { replace: true })
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <NavLink className="brand admin-brand" to="/"><span className="brand-mark"><PenSquare size={16} /></span><span>shipblog<span className="brand-period">.</span></span></NavLink>
        <p className="sidebar-label">{isAdmin ? 'Admin workspace' : 'Writer workspace'}</p>
        <nav className="admin-nav" aria-label="Admin navigation">
          {isAdmin && <NavLink end to="/admin"><LayoutDashboard size={17} /> Overview</NavLink>}
          <NavLink to={`${workspacePath}${isAdmin ? '/posts' : ''}`}><BookOpenText size={17} /> {isAdmin ? 'Stories' : 'My stories'}</NavLink>
          {isAdmin && <NavLink to="/admin/comments"><MessageSquareText size={17} /> Comments</NavLink>}
        </nav>
        <div className="sidebar-bottom">
          <div className="editor-profile"><span className="editor-avatar">{(user?.name || 'S').slice(0, 1).toUpperCase()}</span><span><strong>{user?.name || 'Editor'}</strong><small>{isAdmin ? 'Administrator' : 'Writer account'}</small></span></div>
          <button className="sidebar-logout" onClick={handleSignOut}><LogOut size={16} /> Sign out</button>
          <NavLink className="view-site-link" to="/"><span>View publication</span><BookOpenText size={15} /></NavLink>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <span className="admin-mobile-brand">SHIPBLOG / STUDIO</span>
          <span className="topbar-status"><span className="status-dot" /> Your workspace is ready</span>
          <NavLink className="button button-small button-accent" to={newPostPath}><Plus size={16} /> New story</NavLink>
        </header>
        <main className="admin-content"><Outlet /></main>
      </div>
    </div>
  )
}

import { ArrowRight, ArrowUpRight, BookOpenText, MessageSquareText, PenLine, Plus, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest, ApiError } from '../api.js'
import { useAuth } from '../useAuth.js'
import { formatDate } from '../utils/date.js'
import Loading from '../components/Loading.jsx'

export default function AdminDashboardPage() {
  const { token, signOut } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiRequest('/admin/dashboard', { token })
      .then(({ dashboardData }) => setDashboard(dashboardData))
      .catch((requestError) => {
        setError(requestError.message)
        if (requestError instanceof ApiError && requestError.status === 401) signOut()
      })
      .finally(() => setLoading(false))
  }, [token, signOut])

  if (loading) return <Loading label="Opening your workspace" />
  if (error) return <div className="notice notice-error">{error}</div>

  const stats = [
    { label: 'Total stories', value: dashboard.blogs, icon: BookOpenText, tone: 'lavender' },
    { label: 'Published comments', value: dashboard.comments, icon: MessageSquareText, tone: 'peach' },
    { label: 'Drafts in progress', value: dashboard.drafts, icon: PenLine, tone: 'mint' },
  ]

  return (
    <section>
      <div className="admin-page-heading">
        <div><p className="eyebrow">The editor’s studio</p><h1>Good things <em>start here.</em></h1><p className="admin-subtitle">A clear view of what’s happening at ShipBlog.</p></div>
        <Link className="button button-dark" to="/admin/posts/new"><Plus size={16} /> Create a story</Link>
      </div>
      <div className="stat-grid">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <article className="stat-card" key={label}>
            <span className={`stat-icon ${tone}`}><Icon size={19} /></span>
            <span className="stat-label">{label}</span>
            <strong>{value ?? 0}</strong>
            <span className="stat-footnote">Across your publication</span>
          </article>
        ))}
      </div>
      <div className="dashboard-lower">
        <section className="panel recent-panel">
          <div className="panel-heading"><div><p className="eyebrow">Your latest work</p><h2>Recent stories</h2></div><Link className="text-link" to="/admin/posts">All stories <ArrowRight size={15} /></Link></div>
          {dashboard.recentBlogs?.length ? (
            <div className="recent-list">
              {dashboard.recentBlogs.map((blog) => (
                <article className="recent-row" key={blog._id}>
                  <span className="recent-thumbnail">{blog.image ? <img src={blog.image} alt="" /> : <BookOpenText size={19} />}</span>
                  <span className="recent-title"><strong>{blog.title}</strong><small>{blog.category} · {formatDate(blog.createdAt)}</small></span>
                  <span className={`publish-badge ${blog.isPublished ? 'published' : 'draft'}`}>{blog.isPublished ? 'Published' : 'Draft'}</span>
                </article>
              ))}
            </div>
          ) : <div className="empty-panel"><p>No stories yet. Every great publication starts with one.</p><Link className="text-link" to="/admin/posts/new">Write the first one <ArrowUpRight size={15} /></Link></div>}
        </section>
        <aside className="writing-prompt">
          <span className="prompt-sparkle"><Sparkles size={20} /></span>
          <p className="eyebrow">A little inspiration</p>
          <h2>Start with a<br /><em>question.</em></h2>
          <p>What have you noticed lately that you can’t stop thinking about?</p>
          <Link to="/admin/posts/new">Open the editor <ArrowUpRight size={15} /></Link>
          <span className="prompt-watermark">?</span>
        </aside>
      </div>
    </section>
  )
}

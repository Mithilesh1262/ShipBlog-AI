import { ArrowUpRight, FilePlus2, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiRequest } from '../api.js'
import Loading from '../components/Loading.jsx'
import Pagination from '../components/Pagination.jsx'
import { useAuth } from '../useAuth.js'
import { formatDate } from '../utils/date.js'

function getStatus(blog) {
  if (blog.reviewStatus === 'pending') return ['Needs review', 'draft']
  if (blog.reviewStatus === 'rejected') return ['Not approved', 'draft']
  if (blog.isPublished) return ['Published', 'published']
  return ['Draft', 'draft']
}

export default function WriterDashboardPage() {
  const { token, user, signOut } = useAuth()
  const [blogs, setBlogs] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const loadBlogs = useCallback(
    () => apiRequest(`/blog/mine?page=${page}&limit=25`, { token }),
    [page, token],
  )

  useEffect(() => {
    let active = true
    loadBlogs()
      .then((data) => {
        if (!active) return
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages)
          return
        }
        setBlogs(data.blogs)
        setPagination(data.pagination)
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.message)
        if (requestError instanceof ApiError && requestError.status === 401) signOut()
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadBlogs, page, signOut])

  async function remove(blog) {
    if (!window.confirm(`Delete “${blog.title}” and its comments? This cannot be undone.`)) return
    setBusyId(blog._id)
    setError('')
    try {
      await apiRequest('/blog/delete', { method: 'POST', body: { id: blog._id }, token })
      const data = await loadBlogs()
      if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
        setPage(data.pagination.totalPages)
      } else {
        setBlogs(data.blogs)
        setPagination(data.pagination)
      }
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setBusyId('')
    }
  }

  return (
    <section>
      <div className="admin-page-heading compact-heading">
        <div>
          <p className="eyebrow">Your writing space</p>
          <h1>Hello, <em>{user?.name || 'writer'}.</em></h1>
          <p className="admin-subtitle">Write a story, save a draft, or check your review status.</p>
        </div>
        <Link className="button button-dark" to="/writer/posts/new"><FilePlus2 size={17} /> Write a story</Link>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {loading ? <Loading label="Loading your stories" /> : blogs.length === 0 ? (
        <div className="empty-panel stories-empty">
          <p>Your writing space is ready.</p>
          <Link className="button button-accent" to="/writer/posts/new">Write your first story <ArrowUpRight size={16} /></Link>
        </div>
      ) : (
        <div className="panel table-panel">
          <div className="table-heading"><span>Story</span><span>Category</span><span>Created</span><span>Status</span><span>Actions</span></div>
          {blogs.map((blog) => {
            const [status, tone] = getStatus(blog)
            return (
              <article className="table-row" key={blog._id}>
                <div className="table-story">
                  <span className="table-thumbnail">{blog.image ? <img src={blog.image} alt="" /> : <FilePlus2 size={17} />}</span>
                  <span><strong>{blog.title}</strong><small>{formatDate(blog.createdAt)}</small></span>
                </div>
                <span className="table-category">{blog.category}</span>
                <span className="table-date">{formatDate(blog.createdAt)}</span>
                <span><span className={`publish-badge ${tone}`}>{status}</span></span>
                <span className="table-actions">
                  <Link className="icon-button" to={`/writer/posts/${blog._id}/edit`} title="Edit story" aria-label="Edit story"><Pencil size={17} /></Link>
                  {blog.isPublished && <Link className="icon-button" to={`/blog/${blog._id}`} title="View story" aria-label="View story"><ArrowUpRight size={17} /></Link>}
                  <button className="icon-button danger-icon" disabled={busyId === blog._id} onClick={() => remove(blog)} title="Delete story" aria-label="Delete story">
                    <Trash2 size={17} />
                  </button>
                </span>
              </article>
            )
          })}
        </div>
      )}
      {!loading && pagination && (
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          onChange={(nextPage) => {
            setPage(nextPage)
            setLoading(true)
            setError('')
          }}
        />
      )}
    </section>
  )
}

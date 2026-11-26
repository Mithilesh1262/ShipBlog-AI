import { ArrowUpRight, Check, Eye, EyeOff, FilePlus2, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest, ApiError } from '../api.js'
import { useAuth } from '../useAuth.js'
import { formatDate } from '../utils/date.js'
import Loading from '../components/Loading.jsx'
import Pagination from '../components/Pagination.jsx'

export default function AdminPostsPage() {
  const { token, signOut } = useAuth()
  const [blogs, setBlogs] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const loadBlogs = useCallback(() => apiRequest(`/admin/blogs?page=${page}&limit=25`, { token }), [page, token])

  const refresh = useCallback(async () => {
    setError('')
    try {
      const data = await loadBlogs()
      if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
        setPage(data.pagination.totalPages)
        return
      }
      setBlogs(data.blogs)
      setPagination(data.pagination)
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setLoading(false)
    }
  }, [loadBlogs, page, signOut])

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

  async function toggle(blog) {
    setBusyId(blog._id)
    try {
      await apiRequest('/blog/toggle-publish', { method: 'POST', body: { id: blog._id }, token })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  async function review(blog, decision) {
    setBusyId(blog._id)
    setError('')
    try {
      await apiRequest('/admin/review-blog', {
        method: 'POST',
        body: { id: blog._id, decision },
        token,
      })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setBusyId('')
    }
  }

  async function remove(blog) {
    if (!window.confirm(`Delete “${blog.title}” and its comments? This cannot be undone.`)) return
    setBusyId(blog._id)
    try {
      await apiRequest('/blog/delete', { method: 'POST', body: { id: blog._id }, token })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyId('')
    }
  }

  return (
    <section>
      <div className="admin-page-heading compact-heading">
        <div><p className="eyebrow">The archive</p><h1>Your <em>stories.</em></h1><p className="admin-subtitle">Review writer submissions, manage publication, or start a new story.</p></div>
        <Link className="button button-dark" to="/admin/posts/new"><FilePlus2 size={17} /> New story</Link>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {loading ? <Loading label="Loading stories" /> : blogs.length === 0 ? (
        <div className="empty-panel stories-empty"><p>Your story list is still blank.</p><Link className="button button-accent" to="/admin/posts/new">Write your first story <ArrowUpRight size={16} /></Link></div>
      ) : (
        <div className="panel table-panel">
          <div className="table-heading"><span>Story</span><span>Category</span><span>Created</span><span>Status</span><span>Actions</span></div>
          {blogs.map((blog) => (
            <article className="table-row" key={blog._id}>
              <div className="table-story">
                <span className="table-thumbnail">{blog.image ? <img src={blog.image} alt="" /> : <FilePlus2 size={17} />}</span>
                <span><strong>{blog.title}</strong><small>{blog.author?.name || 'Administrator'} · {formatDate(blog.createdAt)}</small></span>
              </div>
              <span className="table-category">{blog.category}</span>
              <span className="table-date">{formatDate(blog.createdAt)}</span>
              <span>
                <span className={`publish-badge ${blog.reviewStatus === 'pending' ? 'draft' : blog.isPublished ? 'published' : 'draft'}`}>
                  {blog.reviewStatus === 'pending'
                    ? 'Needs review'
                    : blog.reviewStatus === 'rejected'
                      ? 'Rejected'
                      : blog.isPublished ? 'Published' : 'Draft'}
                </span>
              </span>
              <span className="table-actions">
                {blog.reviewStatus === 'pending' ? (
                  <>
                    <button className="icon-button" disabled={busyId === blog._id} onClick={() => review(blog, 'approve')} title="Approve and publish" aria-label="Approve and publish story"><Check size={17} /></button>
                    <button className="icon-button danger-icon" disabled={busyId === blog._id} onClick={() => review(blog, 'reject')} title="Reject story" aria-label="Reject story"><X size={17} /></button>
                  </>
                ) : (
                  <button className="icon-button" disabled={busyId === blog._id} onClick={() => toggle(blog)} title={blog.isPublished ? 'Unpublish' : 'Publish'} aria-label={blog.isPublished ? 'Unpublish story' : 'Publish story'}>
                    {blog.isPublished ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                )}
                <button className="icon-button danger-icon" disabled={busyId === blog._id} onClick={() => remove(blog)} title="Delete story" aria-label="Delete story"><Trash2 size={17} /></button>
              </span>
            </article>
          ))}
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

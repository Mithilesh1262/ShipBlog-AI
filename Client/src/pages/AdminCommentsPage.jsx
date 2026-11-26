import { Check, MessageSquareText, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { apiRequest, ApiError } from '../api.js'
import { useAuth } from '../useAuth.js'
import { formatDate } from '../utils/date.js'
import Loading from '../components/Loading.jsx'
import Pagination from '../components/Pagination.jsx'

export default function AdminCommentsPage() {
  const { token, signOut } = useAuth()
  const [comments, setComments] = useState([])
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0 })
  const [pagination, setPagination] = useState(null)
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const loadComments = useCallback(
    () => apiRequest(`/admin/comments?status=${filter}&page=${page}&limit=25`, { token }),
    [filter, page, token],
  )

  const refresh = useCallback(async () => {
    setError('')
    try {
      const data = await loadComments()
      if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
        setPage(data.pagination.totalPages)
        return
      }
      setComments(data.comments)
      setCounts(data.counts)
      setPagination(data.pagination)
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setLoading(false)
    }
  }, [loadComments, page, signOut])

  useEffect(() => {
    let active = true
    loadComments()
      .then((data) => {
        if (!active) return
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages)
          return
        }
        setComments(data.comments)
        setCounts(data.counts)
        setPagination(data.pagination)
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.message)
        if (requestError instanceof ApiError && requestError.status === 401) signOut()
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [loadComments, page, signOut])

  const visibleComments = comments

  async function update(comment, action) {
    setBusyId(comment._id)
    setError('')
    try {
      await apiRequest(`/admin/${action}`, { method: 'POST', body: { id: comment._id }, token })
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
        <div><p className="eyebrow">From your readers</p><h1>Good <em>conversations.</em></h1><p className="admin-subtitle">A little care goes a long way. Review comments before they appear.</p></div>
      </div>
      <div className="comment-filter-row">
        <div className="filter-tabs">
          {[['all', `All (${counts.all})`], ['pending', `Needs review (${counts.pending})`], ['approved', `Published (${counts.approved})`]].map(([value, label]) => (
            <button
              className={filter === value ? 'active' : ''}
              key={value}
              onClick={() => {
                if (filter === value) return
                setFilter(value)
                setPage(1)
                setLoading(true)
                setError('')
              }}
              type="button"
            >{label}</button>
          ))}
        </div>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      {loading ? <Loading label="Gathering comments" /> : visibleComments.length === 0 ? (
        <div className="empty-panel comments-empty"><MessageSquareText size={25} /><h3>Nothing to review.</h3><p>When readers leave a thought, it’ll find its way here.</p></div>
      ) : (
        <div className="moderation-list">
          {visibleComments.map((comment) => (
            <article className="moderation-card" key={comment._id}>
              <span className="comment-avatar">{comment.name.slice(0, 1).toUpperCase()}</span>
              <div className="moderation-copy">
                <div className="comment-meta"><strong>{comment.name}</strong><time>{formatDate(comment.createdAt)}</time><span className={`publish-badge ${comment.isApproved ? 'published' : 'draft'}`}>{comment.isApproved ? 'Published' : 'Pending'}</span></div>
                <p className="moderation-blog">On: {comment.blog?.title || 'Story no longer available'}</p>
                <p className="moderation-content">{comment.content}</p>
                <div className="moderation-actions">
                  {!comment.isApproved && <button className="text-button approve-action" disabled={busyId === comment._id} onClick={() => update(comment, 'approve-comment')}><Check size={15} /> Approve</button>}
                  <button className="text-button delete-action" disabled={busyId === comment._id} onClick={() => update(comment, 'delete-comment')}><Trash2 size={15} /> Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {!loading && pagination && (
        <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={(nextPage) => {
          setPage(nextPage)
          setLoading(true)
          setError('')
        }} />
      )}
    </section>
  )
}

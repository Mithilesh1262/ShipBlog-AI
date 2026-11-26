import { ArrowLeft, ArrowUpRight, MessageCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiRequest } from '../api.js'
import { currentYear, formatDate } from '../utils/date.js'
import Loading from '../components/Loading.jsx'
import Pagination from '../components/Pagination.jsx'
import SiteHeader from '../components/SiteHeader.jsx'

export default function BlogPage() {
  const { blogId } = useParams()
  const [result, setResult] = useState({ blogId: null, commentPage: 1, blog: null, comments: [], pagination: null, loading: true, error: '' })
  const [commentPageState, setCommentPageState] = useState({ blogId: null, page: 1 })
  const [commentError, setCommentError] = useState('')
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const commentPage = commentPageState.blogId === blogId ? commentPageState.page : 1

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest(`/blog/${encodeURIComponent(blogId)}`),
      apiRequest('/blog/comments', { method: 'POST', body: { blogId, page: commentPage, limit: 30 } }),
    ])
      .then(([blogData, commentData]) => {
        if (!active) return
        setResult({ blogId, commentPage, blog: blogData.blog, comments: commentData.comments, pagination: commentData.pagination, loading: false, error: '' })
      })
      .catch((requestError) => {
        if (active) setResult({ blogId, commentPage, blog: null, comments: [], pagination: null, loading: false, error: requestError.message })
      })
    return () => { active = false }
  }, [blogId, commentPage])

  const isCurrentResult = result.blogId === blogId && result.commentPage === commentPage
  const loading = !isCurrentResult || result.loading
  const error = isCurrentResult ? result.error : ''
  const blog = result.blogId === blogId ? result.blog : null
  const comments = isCurrentResult ? result.comments : []

  async function handleCommentSubmit(event) {
    event.preventDefault()
    const formElement = event.currentTarget
    setCommentError('')
    setNotice('')
    setSending(true)
    const form = new FormData(formElement)
    try {
      await apiRequest('/blog/add-comment', {
        method: 'POST',
        body: {
          blog: blogId,
          name: form.get('name'),
          content: form.get('content'),
        },
      })
      formElement.reset()
      setNotice('Thanks for sharing. Your comment is awaiting review.')
    } catch (requestError) {
      setCommentError(requestError.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="article-page">
        <Link className="back-link" to="/"><ArrowLeft size={16} /> Back to stories</Link>
        {loading && <Loading label="Opening this story" />}
        {error && <div className="notice notice-error">{error}<p><Link to="/">Return to stories</Link></p></div>}
        {!loading && !error && blog && (
          <>
            <article>
              <header className="article-header">
                <p className="category-label">{blog.category}</p>
                <h1>{blog.title}</h1>
                {blog.subTitle && <p className="article-subtitle">{blog.subTitle}</p>}
                <div className="article-byline">
                  <span className="author-avatar">S</span>
                  <span>{blog.author?.name || 'ShipBlog Editors'}</span>
                  <span className="byline-dot">·</span>
                  <time dateTime={blog.createdAt}>{formatDate(blog.createdAt)}</time>
                </div>
              </header>
              {blog.image && <img className="article-cover" src={blog.image} alt="" />}
              <div className="article-body">
                {blog.description.split(/\r?\n/).filter(Boolean).map((paragraph, index) => (
                  <p key={`${index}-${paragraph.slice(0, 12)}`}>{paragraph}</p>
                ))}
              </div>
              <div className="article-endmark">✳</div>
            </article>

            <section className="comments-section">
              <div className="comments-heading">
                <div>
                  <p className="eyebrow"><span className="eyebrow-line" /> Join the conversation</p>
                  <h2>Leave a <em>thought.</em></h2>
                </div>
                <span className="comment-count"><MessageCircle size={16} /> {result.pagination?.total || 0} published</span>
              </div>
              <form className="comment-form" onSubmit={handleCommentSubmit}>
                <label>
                  Your name
                  <input name="name" autoComplete="name" required maxLength={100} placeholder="How should we call you?" />
                </label>
                <label>
                  Your comment
                  <textarea name="content" required maxLength={2000} rows={4} placeholder="Add something thoughtful…" />
                </label>
                {commentError && <p className="form-error">{commentError}</p>}
                {notice && <p className="form-success">{notice}</p>}
                <button className="button button-dark" type="submit" disabled={sending}>
                  {sending ? 'Sending…' : 'Send for review'} <ArrowUpRight size={16} />
                </button>
              </form>

              {comments.length > 0 && (
                <div className="comment-list">
                  {comments.map((comment) => (
                    <article className="comment-card" key={comment._id}>
                      <div className="comment-avatar">{comment.name.slice(0, 1).toUpperCase()}</div>
                      <div>
                        <div className="comment-meta"><strong>{comment.name}</strong><time>{formatDate(comment.createdAt)}</time></div>
                        <p>{comment.content}</p>
                      </div>
                    </article>
                  ))}
                </div>
              )}
              {isCurrentResult && result.pagination && (
                <Pagination
                  page={commentPage}
                  totalPages={result.pagination.totalPages}
                  onChange={(page) => setCommentPageState({ blogId, page })}
                />
              )}
            </section>
          </>
        )}
      </main>
      <footer className="site-footer">
        <Link className="brand" to="/"><span className="brand-mark">S</span><span>shipblog<span className="brand-period">.</span></span></Link>
        <span>Made for the curious. © {currentYear}</span>
        <Link to="/admin/login">Editor sign in <ArrowUpRight size={14} /></Link>
      </footer>
    </div>
  )
}

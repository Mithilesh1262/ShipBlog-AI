import { ArrowLeft, ArrowUpRight, ImagePlus, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { apiRequest, ApiError } from '../api.js'
import { useAuth } from '../useAuth.js'

const categories = ['Culture', 'Creativity', 'Design', 'Life', 'Technology', 'Travel', 'Ideas']

export default function BlogEditorPage() {
  const { token, signOut, user } = useAuth()
  const navigate = useNavigate()
  const { blogId } = useParams()
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [blogLoad, setBlogLoad] = useState(null)
  const existingBlog = blogId && blogLoad?.id === blogId ? blogLoad.blog : null
  const blogLoadError = blogId && blogLoad?.id === blogId ? blogLoad.error : ''
  const loadingBlog = Boolean(blogId) && blogLoad?.id !== blogId
  const [isPublished, setIsPublished] = useState(false)
  const [submitForReview, setSubmitForReview] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const descriptionRef = useRef(null)
  const titleRef = useRef(null)
  const subtitleRef = useRef(null)
  const categoryRef = useRef(null)
  const fileInputRef = useRef(null)
  const previewUrlRef = useRef('')

  useEffect(() => () => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
  }, [])

  useEffect(() => {
    if (!blogId) return undefined

    let active = true
    apiRequest(`/blog/mine/${encodeURIComponent(blogId)}`, { token })
      .then(({ blog }) => {
        if (!active) return
        setBlogLoad({ id: blogId, blog, error: '' })
        if (titleRef.current) titleRef.current.value = blog.title
        if (subtitleRef.current) subtitleRef.current.value = blog.subTitle || ''
        if (descriptionRef.current) descriptionRef.current.value = blog.description
        if (categoryRef.current) categoryRef.current.value = blog.category
        setPreview(blog.image || '')
        setSubmitForReview(blog.reviewStatus === 'pending' || blog.reviewStatus === 'approved')
      })
      .catch((requestError) => {
        if (!active) return
        setBlogLoad({ id: blogId, blog: null, error: requestError.message })
        if (requestError instanceof ApiError && requestError.status === 401) signOut()
      })
    return () => { active = false }
  }, [blogId, signOut, token])

  function selectImage(nextFile) {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = nextFile ? URL.createObjectURL(nextFile) : ''
    setFile(nextFile)
    setPreview(previewUrlRef.current || existingBlog?.image || '')
  }

  async function generate() {
    if (!prompt.trim()) {
      setError('Add a topic or prompt before asking AI to write.')
      return
    }
    setError('')
    setGenerating(true)
    try {
      const data = await apiRequest('/blog/generate', { method: 'POST', body: { prompt }, token })
      if (descriptionRef.current) descriptionRef.current.value = data.content || ''
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setGenerating(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSaving(true)
    const form = new FormData(event.currentTarget)
    const blog = {
      title: form.get('title'),
      subTitle: form.get('subTitle'),
      description: form.get('description'),
      category: form.get('category'),
    }
    if (user?.role === 'writer') {
      blog.submissionStatus = submitForReview ? 'submit' : 'draft'
    } else {
      blog.isPublished = isPublished
    }
    const body = new FormData()
    body.set('blog', JSON.stringify(blog))
    if (file) body.set('image', file)

    try {
      await apiRequest(blogId ? `/blog/${encodeURIComponent(blogId)}` : '/blog/add', {
        method: blogId ? 'PUT' : 'POST',
        body,
        token,
      })
      navigate(user?.role === 'writer' ? '/writer' : '/admin/posts', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
      if (requestError instanceof ApiError && requestError.status === 401) signOut()
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="editor-page">
      <Link className="admin-back-link" to={user?.role === 'writer' ? '/writer' : '/admin/posts'}><ArrowLeft size={16} /> Back to stories</Link>
      <div className="admin-page-heading compact-heading">
        <div><p className="eyebrow">{blogId ? 'Continue your story' : 'A fresh page'}</p><h1>{blogId ? <>Keep it <em>growing.</em></> : <>Make a little <em>meaning.</em></>}</h1><p className="admin-subtitle">{user?.role === 'writer' ? 'Write your story and submit it for an admin review before publication.' : 'Shape the story, then decide when it’s ready to go live.'}</p></div>
      </div>
      {(error || blogLoadError) && <div className="notice notice-error">{error || blogLoadError}</div>}
      {loadingBlog ? <div className="panel"><p>Loading your story…</p></div> : blogId && !existingBlog ? null : (
      <form className="editor-form" onSubmit={submit}>
        <div className="editor-main-fields">
          <label className="field-label">Story title<input ref={titleRef} name="title" required maxLength={180} placeholder="Give your story a thoughtful title" /></label>
          <label className="field-label">Subtitle <span className="optional-label">Optional</span><input ref={subtitleRef} name="subTitle" maxLength={240} placeholder="A short line to draw readers in" /></label>
          <div className="field-label">
            <div className="field-label-row"><label htmlFor="description">Your story</label><span>Plain text · new lines are preserved</span></div>
            <textarea ref={descriptionRef} id="description" name="description" required minLength={10} rows={15} placeholder="Start with the detail you can’t stop thinking about…" />
          </div>
          <div className="ai-assist">
            <span className="ai-icon"><Sparkles size={18} /></span>
            <div className="ai-content"><strong>Need a first draft?</strong><p>Give the assistant a topic. You can edit everything it writes.</p>
              <div className="ai-prompt-row"><input value={prompt} maxLength={4000} onChange={(event) => setPrompt(event.target.value)} placeholder="e.g. Finding creativity in everyday rituals" /><button className="button button-accent button-small" disabled={generating} onClick={generate} type="button">{generating ? 'Writing…' : 'Draft with AI'} <ArrowUpRight size={14} /></button></div>
            </div>
          </div>
        </div>
        <aside className="editor-sidebar">
          <div className="panel editor-settings">
            <p className="eyebrow">Story settings</p>
            <label className="field-label">Category<select ref={categoryRef} name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
            {user?.role === 'writer' ? (
              <label className="publish-toggle"><span><strong>Submit for review</strong><small>{submitForReview ? 'An admin must approve it before it is public' : 'Save privately as a draft'}</small></span><input type="checkbox" checked={submitForReview} onChange={(event) => setSubmitForReview(event.target.checked)} /></label>
            ) : (
              <label className="publish-toggle"><span><strong>Publish story</strong><small>{isPublished ? 'Visible to everyone' : 'Keep it as a draft'}</small></span><input type="checkbox" checked={isPublished} onChange={(event) => setIsPublished(event.target.checked)} /></label>
            )}
          </div>
          <div className="panel image-panel">
            <div><p className="eyebrow">Cover image</p><span className="image-requirement">JPEG, PNG, WebP or GIF · max 5 MB</span></div>
            <label className={`image-picker${preview ? ' has-preview' : ''}`}>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" required={!file && !existingBlog?.image} onChange={(event) => selectImage(event.target.files?.[0] || null)} />
              {preview ? <img src={preview} alt="Selected cover preview" /> : <span className="image-picker-empty"><ImagePlus size={25} /><strong>Choose a cover</strong><small>Click to browse your files</small></span>}
            </label>
            {file && <button className="remove-image" onClick={() => { selectImage(null); if (fileInputRef.current) fileInputRef.current.value = '' }} type="button">Remove new image</button>}
          </div>
          <button className="button button-dark button-wide" disabled={saving} type="submit">{saving ? 'Saving story…' : user?.role === 'writer' ? (submitForReview ? 'Submit for review' : 'Save as draft') : isPublished ? 'Publish story' : 'Save as draft'} <ArrowUpRight size={16} /></button>
          <p className="save-note">{user?.role === 'writer' ? 'Submitted stories are published after admin approval.' : 'Your story is saved to the ShipBlog archive.'}</p>
        </aside>
      </form>
      )}
    </section>
  )
}

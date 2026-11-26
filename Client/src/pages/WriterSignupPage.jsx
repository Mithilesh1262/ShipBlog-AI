import { ArrowLeft, ArrowRight, PenLine } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { apiRequest } from '../api.js'
import { useAuth } from '../useAuth.js'

export default function WriterSignupPage() {
  const { token, user, signIn } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (token && user?.role === 'writer') return <Navigate to="/writer" replace />
  if (token && user?.role === 'admin') return <Navigate to="/admin" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const form = new FormData(event.currentTarget)
    const password = form.get('password')
    if (password !== form.get('confirmPassword')) {
      setError('The passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const { token: nextToken, user: nextUser } = await apiRequest('/auth/signup', {
        method: 'POST',
        body: {
          name: form.get('name'),
          email: form.get('email'),
          password,
        },
      })
      signIn(nextToken, nextUser)
      navigate('/writer', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <Link className="back-link login-back" to="/"><ArrowLeft size={16} /> Back to ShipBlog</Link>
      <section className="login-card">
        <Link className="brand" to="/"><span className="brand-mark"><PenLine size={17} /></span><span>shipblog<span className="brand-period">.</span></span></Link>
        <span className="login-icon"><PenLine size={21} /></span>
        <p className="eyebrow">Make room for your words</p>
        <h1>Start <em>writing.</em></h1>
        <p className="login-intro">Create a writer account to share your stories.</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>Your name<input name="name" autoComplete="name" required maxLength={80} placeholder="How readers will know you" /></label>
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
          <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} maxLength={128} /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark button-wide" disabled={loading} type="submit">
            {loading ? 'Creating account…' : 'Create account'} <ArrowRight size={16} />
          </button>
        </form>
        <p className="login-footnote">Already a writer? <Link to="/login">Sign in</Link></p>
        <p className="login-footnote">Posts are reviewed by an administrator before publication.</p>
      </section>
    </main>
  )
}

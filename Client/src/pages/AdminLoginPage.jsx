import { ArrowLeft, ArrowRight, LockKeyhole, PenLine } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { apiRequest } from '../api.js'
import { useAuth } from '../useAuth.js'

export default function AdminLoginPage() {
  const { token, user, signIn } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (token && user?.role === 'admin') return <Navigate to="/admin" replace />
  if (token && user?.role === 'writer') return <Navigate to="/writer" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    const form = new FormData(event.currentTarget)
    try {
      const { token: nextToken, user: nextUser } = await apiRequest('/admin/login', {
        method: 'POST',
        body: { email: form.get('email'), password: form.get('password') },
      })
      signIn(nextToken, nextUser)
      navigate('/admin', { replace: true })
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
        <span className="login-icon"><LockKeyhole size={21} /></span>
        <p className="eyebrow">The editor’s room</p>
        <h1>Welcome <em>back.</em></h1>
        <p className="login-intro">Sign in to shape the next story.</p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label>Email address<input name="email" type="email" autoComplete="username" required placeholder="you@example.com" /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required placeholder="Your password" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark button-wide" disabled={loading} type="submit">
            {loading ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} />
          </button>
        </form>
        <p className="login-footnote">Writer? <Link to="/login">Sign in to your account</Link></p>
        <p className="login-footnote">Admin access is configured on the server.</p>
      </section>
    </main>
  )
}

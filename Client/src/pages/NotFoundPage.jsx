import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <main className="not-found-page">
      <span className="not-found-number">404</span>
      <p className="eyebrow">A page lost in the margins</p>
      <h1>That story isn’t <em>here.</em></h1>
      <p>It may have moved on, or perhaps the link took a wrong turn.</p>
      <Link className="button button-dark" to="/"><ArrowLeft size={16} /> Back to the journal</Link>
    </main>
  )
}

import { ArrowUpRight, PenLine } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand" to="/" aria-label="ShipBlog home">
        <span className="brand-mark"><PenLine size={17} strokeWidth={2.2} /></span>
        <span>shipblog<span className="brand-period">.</span></span>
      </Link>
      <nav className="site-nav" aria-label="Main navigation">
        <a href="/#stories">Stories</a>
        <a href="/#about">About</a>
        <Link className="nav-admin" to="/signup">Start writing <ArrowUpRight size={15} /></Link>
      </nav>
    </header>
  )
}

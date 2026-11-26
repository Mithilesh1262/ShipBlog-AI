import { ArrowDown, ArrowRight, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import BlogCard from '../components/BlogCard.jsx'
import Loading from '../components/Loading.jsx'
import Pagination from '../components/Pagination.jsx'
import SiteHeader from '../components/SiteHeader.jsx'
import { apiRequest } from '../api.js'
import { currentYear } from '../utils/date.js'

export default function HomePage() {
  const [blogs, setBlogs] = useState([])
  const [categories, setCategories] = useState([])
  const [pagination, setPagination] = useState(null)
  const [category, setCategory] = useState('All stories')
  const [search, setSearch] = useState('')
  const [submittedSearch, setSubmittedSearch] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const timer = setTimeout(() => {
      setSubmittedSearch(search.trim())
      setPage(1)
    }, 250)
    return () => clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams({ page: String(page), limit: '12' })
    if (category !== 'All stories') params.set('category', category)
    if (submittedSearch) params.set('search', submittedSearch)

    apiRequest(`/blog/all?${params}`)
      .then((data) => {
        if (!active) return
        setBlogs(data.blogs)
        setCategories(data.categories)
        setPagination(data.pagination)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [category, page, submittedSearch])

  const featured = blogs[0]
  const remaining = blogs.slice(featured ? 1 : 0)

  return (
    <div className="site-shell">
      <SiteHeader />
      <main>
        <section className="home-hero">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-line" /> A journal for curious minds</p>
            <h1>Ideas worth<br /><em>sitting with.</em></h1>
            <p className="hero-description">
              Thoughtful stories on creativity, culture, and the little things that make life feel bigger.
            </p>
            <a className="button button-dark" href="#stories">Explore the stories <ArrowDown size={16} /></a>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-sun" />
            <span className="hero-art-word">stay<br />curious</span>
            <span className="hero-art-caption">Vol. 01 — Made for the in-between</span>
          </div>
          <div className="hero-note"><span>Independent writing</span><span>Made to be read slowly</span></div>
        </section>

        <section className="stories-section" id="stories">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow-line" /> The latest</p>
              <h2>Stories to <em>keep.</em></h2>
            </div>
            <label className="search-field">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search stories"
                value={search}
                onChange={(event) => {
                  const nextSearch = event.target.value
                  setSearch(nextSearch)
                  if (nextSearch.trim() !== submittedSearch || page !== 1) setLoading(true)
                  setError('')
                }}
                aria-label="Search stories"
              />
            </label>
          </div>

          {!loading && categories.length > 0 && (
            <div className="category-list" aria-label="Filter stories by category">
              {['All stories', ...categories].map((item) => (
                <button
                  className={`category-chip${category === item ? ' is-selected' : ''}`}
                  key={item}
                  onClick={() => {
                    if (category === item) return
                    setCategory(item)
                    setPage(1)
                    setLoading(true)
                    setError('')
                  }}
                  type="button"
                >
                  {item}
                </button>
              ))}
            </div>
          )}

          {loading && <Loading label="Gathering the latest stories" />}
          {error && <div className="notice notice-error">{error}</div>}
          {!loading && !error && blogs.length === 0 && (
            <div className="empty-stories">
              <span className="empty-star">✳</span>
              <p className="eyebrow">{submittedSearch || category !== 'All stories' ? 'Try another search' : 'A little quiet for now'}</p>
              <h3>{submittedSearch || category !== 'All stories' ? 'No stories found.' : 'The first story is on its way.'}</h3>
              <p>{submittedSearch || category !== 'All stories' ? 'Try a different search or category.' : 'Check back soon for fresh ideas and new perspectives.'}</p>
            </div>
          )}
          {!loading && !error && featured && (
            <>
              <BlogCard blog={featured} featured />
              {remaining.length > 0 && (
                <div className="blog-grid">
                  {remaining.map((blog) => <BlogCard blog={blog} key={blog._id} />)}
                </div>
              )}
            </>
          )}
          {!loading && !error && pagination && (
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
          {!loading && !error && (
            <div className="stories-bottom">
              <span>{pagination && pagination.page < pagination.totalPages ? 'More stories await' : 'That’s all for now'}</span>
              <ArrowRight size={16} />
            </div>
          )}
        </section>

        <section className="about-strip" id="about">
          <span className="about-symbol">S.</span>
          <div>
            <p className="eyebrow">A note from the editors</p>
            <h2>Less noise.<br /><em>More meaning.</em></h2>
          </div>
          <p>ShipBlog is a home for considered writing: ideas shaped with care, stories told with honesty, and perspectives that stay with you after the last line.</p>
        </section>
      </main>
      <footer className="site-footer">
        <a className="brand" href="/"><span className="brand-mark">S</span><span>shipblog<span className="brand-period">.</span></span></a>
        <span>Made for the curious. © {currentYear}</span>
        <a href="/admin/login">Editor sign in <ArrowRight size={14} /></a>
      </footer>
    </div>
  )
}

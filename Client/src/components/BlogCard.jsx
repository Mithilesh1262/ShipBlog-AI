import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate } from '../utils/date.js'

export default function BlogCard({ blog, featured = false }) {
  return (
    <article className={`blog-card${featured ? ' blog-card-featured' : ''}`}>
      <Link className="blog-card-image" to={`/blog/${blog._id}`} aria-label={`Read ${blog.title}`}>
        {blog.image ? (
          <img src={blog.image} alt="" loading="lazy" />
        ) : (
          <span className="image-placeholder" aria-hidden="true">{blog.category?.slice(0, 1) || 'S'}</span>
        )}
        <span className="image-arrow"><ArrowUpRight size={18} /></span>
      </Link>
      <div className="blog-card-copy">
        <div className="article-meta">
          <span className="category-label">{blog.category || 'Journal'}</span>
          <span>{formatDate(blog.createdAt)}</span>
        </div>
        <h3><Link to={`/blog/${blog._id}`}>{blog.title}</Link></h3>
        {blog.subTitle && <p className="blog-card-subtitle">{blog.subTitle}</p>}
        <p className="blog-card-excerpt">{blog.description?.slice(0, 150)}{blog.description?.length > 150 ? '…' : ''}</p>
        <Link className="text-link" to={`/blog/${blog._id}`}>Read story <ArrowUpRight size={15} /></Link>
      </div>
    </article>
  )
}

import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import './BlogPage.css';

const BLOG_CATEGORIES = ['All', 'Event Report', 'Technical Writeup', 'Research', 'Club Update'];

export default function BlogPage() {
  const [posts, setPosts] = useState([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activePost, setActivePost] = useState(null);

  useEffect(() => {
    let active = true;
    apiRequest('/blogs')
      .then((data) => {
        if (active) setPosts(data.posts || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!activePost) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setActivePost(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePost]);

  const filtered =
    category === 'All' ? posts : posts.filter((p) => p.category === category);

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            DISPATCHES · EVENT REPORTS &amp; WRITEUPS
          </div>
          <h1 className="page-title">
            CIPHER CLUB{' '}
            <span className="page-title__accent">BLOG &amp; REPORTS.</span>
          </h1>
          <p className="page-lead">
            Post-event recaps, workshop notes, CTF writeups, and security research authored by
            Cipher Club OUCE wings.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="filter-bar" role="tablist" aria-label="Filter blog posts by category">
            {BLOG_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${category === cat ? 'filter-chip--active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {error && <div className="status-banner status-banner--error">{error}</div>}

          {loading ? (
            <div className="card">Loading Cipher Club articles…</div>
          ) : filtered.length === 0 ? (
            <div className="card">No published articles in this category yet.</div>
          ) : (
            <div className="blog-grid">
              {filtered.map((post) => (
                <article
                  key={post.slug || post._id}
                  className="card card--accent-top blog-card"
                >
                  {post.coverImage && (
                    <div className="blog-card__media">
                      <img
                        src={post.coverImage}
                        alt={post.title}
                        className="blog-card__img"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  )}

                  <div className="blog-card__body">
                    <div className="blog-card__top">
                      <span className="tag-pill tag-pill--crimson">{post.category}</span>
                      <span className="blog-card__date">{post.dateLabel}</span>
                    </div>

                    <h2 className="blog-card__title">{post.title}</h2>
                    <p className="card__text">{post.summary}</p>

                    {post.tags?.length > 0 && (
                      <div className="blog-card__tags">
                        {post.tags.map((t) => (
                          <span key={t} className="tag-pill">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="blog-card__footer">
                      <div className="blog-card__author">
                        <strong>{post.authorName}</strong>
                        <span>{post.authorRole}</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => setActivePost(post)}
                      >
                        Read Full Post →
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {activePost && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="blog-modal-title"
          onClick={() => setActivePost(null)}
        >
          <article className="modal-card blog-reader" onClick={(e) => e.stopPropagation()}>
            <div className="modal-card__head">
              <div>
                <div className="blog-card__top">
                  <span className="tag-pill tag-pill--crimson">{activePost.category}</span>
                  <span className="blog-card__date">{activePost.dateLabel}</span>
                </div>
                <h2 id="blog-modal-title" className="blog-reader__title">
                  {activePost.title}
                </h2>
                <div className="blog-reader__byline">
                  By <strong>{activePost.authorName}</strong> · {activePost.authorRole}
                </div>
              </div>
              <button
                type="button"
                className="modal-card__close"
                aria-label="Close article"
                onClick={() => setActivePost(null)}
              >
                ×
              </button>
            </div>

            {activePost.coverImage && (
              <div className="blog-reader__cover-wrap">
                <img
                  src={activePost.coverImage}
                  alt={activePost.title}
                  className="blog-reader__cover"
                />
              </div>
            )}

            <div className="blog-reader__content">
              {String(activePost.content || '')
                .split(/\n\s*\n/)
                .filter(Boolean)
                .map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
            </div>

            {activePost.tags?.length > 0 && (
              <div className="blog-card__tags" style={{ marginTop: '1.25rem' }}>
                {activePost.tags.map((t) => (
                  <span key={t} className="tag-pill">
                    {t}
                  </span>
                ))}
              </div>
            )}

            <div className="modal-form__actions" style={{ marginTop: '1.4rem' }}>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setActivePost(null)}
              >
                Close Article
              </button>
            </div>
          </article>
        </div>
      )}
    </main>
  );
}

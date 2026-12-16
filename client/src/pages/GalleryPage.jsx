import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import './GalleryPage.css';

const GALLERY_CATEGORIES = ['All', 'Events & Talks', 'CTF & Labs', 'College Fest', 'Campus'];

export default function GalleryPage() {
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    let active = true;
    apiRequest('/gallery')
      .then((data) => {
        if (active) setItems(data.items || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleItems =
    category === 'All' ? items : items.filter((item) => item.category === category);

  useEffect(() => {
    if (activeIndex < 0) return undefined;

    const handleKey = (e) => {
      if (e.key === 'Escape') setActiveIndex(-1);
      if (e.key === 'ArrowRight') {
        setActiveIndex((prev) => (prev + 1) % visibleItems.length);
      }
      if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, visibleItems.length]);

  const activePhoto = activeIndex >= 0 ? visibleItems[activeIndex] : null;

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container gallery-head-row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              CLUB ARCHIVE &amp; HIGHLIGHTS
            </div>
            <h1 className="page-title">
              CIPHER CLUB{' '}
              <span className="page-title__accent">GALLERY.</span>
            </h1>
            <p className="page-lead">
              Snapshots from UCEOU workshops, Capture The Flag tournaments, College Fest cyber
              activities, and campus sessions. Committee officers can publish new event photos via
              the Committee Portal.
            </p>
          </div>

          <Link to="/portal" className="btn btn--ghost">
            Manage Gallery →
          </Link>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="filter-bar" role="tablist" aria-label="Filter gallery by category">
            {GALLERY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`filter-chip ${category === cat ? 'filter-chip--active' : ''}`}
                onClick={() => {
                  setCategory(cat);
                  setActiveIndex(-1);
                }}
              >
                {cat}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="card">Loading Cipher Club gallery…</div>
          ) : visibleItems.length === 0 ? (
            <div className="card">No photos published in this category yet.</div>
          ) : (
            <div className="gallery-grid">
              {visibleItems.map((item, idx) => (
                <article key={item._id || item.title} className="card gallery-card">
                  <button
                    type="button"
                    className="gallery-card__media-btn"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View ${item.title}`}
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="gallery-card__img"
                      loading="lazy"
                    />
                  </button>
                  <div className="gallery-card__body">
                    <div className="gallery-card__meta">
                      <span className="tag-pill tag-pill--crimson">{item.category}</span>
                      {item.dateLabel && (
                        <span className="gallery-card__date">{item.dateLabel}</span>
                      )}
                    </div>
                    <h2 className="gallery-card__title">{item.title}</h2>
                    {item.caption && <p className="card__text">{item.caption}</p>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {activePhoto && (
        <div
          className="lightbox-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={() => setActiveIndex(-1)}
        >
          <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="lightbox-close"
              aria-label="Close lightbox"
              onClick={() => setActiveIndex(-1)}
            >
              ×
            </button>
            <div className="lightbox-media">
              <img src={activePhoto.imageUrl} alt={activePhoto.title} />
            </div>
            <div className="lightbox-footer">
              <div>
                <span className="tag-pill tag-pill--crimson">{activePhoto.category}</span>
                <h3 className="lightbox-title">{activePhoto.title}</h3>
                {activePhoto.caption && <p className="lightbox-caption">{activePhoto.caption}</p>}
              </div>
              {visibleItems.length > 1 && (
                <div className="lightbox-nav">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() =>
                      setActiveIndex(
                        (prev) => (prev - 1 + visibleItems.length) % visibleItems.length
                      )
                    }
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() =>
                      setActiveIndex((prev) => (prev + 1) % visibleItems.length)
                    }
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

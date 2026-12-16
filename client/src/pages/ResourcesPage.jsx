import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import './ResourcesPage.css';

const TRACK_FILTERS = [
  'All',
  'Foundations',
  'Web',
  'Cryptography',
  'Reverse & Pwn',
  'Blue Team',
];

const ROADMAP_STEPS = [
  {
    step: 'STEP 01',
    title: 'Linux CLI & Shell Basics',
    detail: 'Permissions, processes, piping, SSH, and writing simple Bash automation.',
  },
  {
    step: 'STEP 02',
    title: 'Networking & Web Internals',
    detail: 'TCP/IP, DNS, HTTP requests/responses, cookies, and packet capture inspection.',
  },
  {
    step: 'STEP 03',
    title: 'Pick Your Primary Wing',
    detail: 'Specialize in Web Exploitation, Cryptography, Forensics, Reverse Engineering, or Defense.',
  },
  {
    step: 'STEP 04',
    title: 'Compete & Author Writeups',
    detail: 'Play weekend CTFs with your UCEOU squad and publish clean post-event walkthroughs.',
  },
];

export default function ResourcesPage() {
  const [resources, setResources] = useState([]);
  const [track, setTrack] = useState('All');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest('/resources')
      .then((data) => {
        if (active) setResources(data.resources || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visible =
    track === 'All' ? resources : resources.filter((r) => r.track === track);

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            STUDY ROADMAP &amp; TOOLKIT
          </div>
          <h1 className="page-title">
            RESOURCES &amp;{' '}
            <span className="page-title__accent">PRACTICE LABS.</span>
          </h1>
          <p className="page-lead">
            Curated learning paths, interactive wargames, and security platforms recommended by
            Cipher Club mentors at UCEOU.
          </p>
        </div>
      </section>

      <section className="section section--white section--bordered">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            FRESHER PATHWAY
          </div>
          <h2 className="section-title roadmap-heading">Zero-to-CTF Four-Stage Path</h2>

          <div className="roadmap-grid">
            {ROADMAP_STEPS.map((item) => (
              <article key={item.step} className="roadmap-step">
                <span className="card__mono-tag">{item.step}</span>
                <h3 className="roadmap-step__title">{item.title}</h3>
                <p className="card__text">{item.detail}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="filter-bar" role="tablist" aria-label="Filter resources by track">
            {TRACK_FILTERS.map((t) => (
              <button
                key={t}
                type="button"
                className={`filter-chip ${track === t ? 'filter-chip--active' : ''}`}
                onClick={() => setTrack(t)}
              >
                {t}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="card">Loading learning resources…</div>
          ) : (
            <div className="resources-grid">
              {visible.map((res) => (
                <article key={res.title} className="card card--accent-top resource-card">
                  <div className="resource-card__top">
                    <span className="tag-pill tag-pill--crimson">{res.track}</span>
                    <span className="tag-pill">{res.level}</span>
                  </div>
                  <h3 className="card__title">{res.title}</h3>
                  <p className="card__text">{res.description}</p>
                  <div className="resource-card__footer">
                    <span className="resource-card__kind">{res.kind}</span>
                    <a
                      href={res.url}
                      target="_blank"
                      rel="noreferrer"
                      className="resource-card__link"
                    >
                      Open Platform ↗
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

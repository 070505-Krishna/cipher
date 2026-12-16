import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import PatronageSection from '../components/PatronageSection/PatronageSection';
import './HomePage.css';

const METHODOLOGY_PILLARS = [
  {
    code: '01 / LEARN',
    title: 'Structured Security Foundations',
    description:
      'Weekly peer-led sessions on Linux internals, TCP/IP networking, cryptography, and web architecture tailored for UCEOU students.',
  },
  {
    code: '02 / PRACTICE',
    title: 'Hands-On Red & Blue Labs',
    description:
      'Guided sandbox labs covering OWASP Top 10 exploitation, packet forensics, binary analysis, and defensive incident triage.',
  },
  {
    code: '03 / COMPETE',
    title: 'Campus & National CTFs',
    description:
      'Form UCEOU squads to compete in Jeopardy and Attack-Defense CTF tournaments, hackathons, and campus cyber exhibitions.',
  },
];

const SECURITY_TRACKS = [
  {
    tag: 'OFFENSIVE',
    name: 'Web & API Exploitation',
    tools: 'Burp Suite · SQLi · SSRF · JWT',
  },
  {
    tag: 'CRYPTO',
    name: 'Cryptography & Stego',
    tools: 'RSA · AES · Modular Math · CyberChef',
  },
  {
    tag: 'SYSTEMS',
    name: 'Reverse Engineering & Pwn',
    tools: 'Ghidra · GDB · ELF · Pwntools',
  },
  {
    tag: 'DFIR',
    name: 'Digital Forensics & OSINT',
    tools: 'Wireshark · Volatility · Autopsy',
  },
  {
    tag: 'DEFENSIVE',
    name: 'Blue Team & SOC Ops',
    tools: 'Log Triage · SIEM · Hardening',
  },
  {
    tag: 'EMERGING',
    name: 'Cloud & AI/LLM Security',
    tools: 'IAM · Containers · Prompt Defense',
  },
];

export default function HomePage() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest('/portal/overview')
      .then((data) => {
        if (active) setOverview(data);
      })
      .catch(() => {
        // Keep page functional even if API is temporarily offline.
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const events = overview?.featuredEvents || [];
  const announcements = overview?.announcements || [];
  const patronage = overview?.patronage || [];

  return (
    <main className="page-shell">
      <section className="hero">
        <div className="container hero__grid">
          <div className="hero__content">
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              UCEOU · UNIVERSITY COLLEGE OF ENGINEERING, OSMANIA UNIVERSITY
            </div>

            <h1 className="hero__title">
              DECODE THE UNKNOWN.
              <br />
              <span className="hero__title-accent">OWN THE CODE.</span>
            </h1>

            <p className="hero__lead">
              <strong>CIPHER CLUB</strong> is the official student-led cybersecurity collective at{' '}
              <strong>UCEOU</strong>. We train ethical hackers, builders, and defenders through
              interactive workshops, Capture The Flag arenas, and collaborative security research.
            </p>

            <div className="hero__actions">
              <Link to="/join" className="btn btn--primary">
                Join Cipher Club
              </Link>
              <Link to="/events" className="btn btn--ghost">
                Events Calendar
              </Link>
              <Link to="/ctf" className="btn btn--dark">
                Explore CTFs
              </Link>
            </div>
          </div>

          <div className="hero__media-card">
            <div className="hero__media-bar">
              <span className="hero__dot hero__dot--red" />
              <span className="hero__dot hero__dot--amber" />
              <span className="hero__dot hero__dot--muted" />
              <span className="hero__media-label">CIPHER_CLUB // UCEOU.MEDIA</span>
            </div>
            <div className="hero__video-wrap">
              <video
                className="hero__video"
                src="/media/cipher-logo-motion.mp4"
                poster="/media/cipher-logo.jpg"
                preload="metadata"
                autoPlay
                loop
                muted
                playsInline
                aria-label="Cipher Club animated logo motion"
              />
            </div>
            <div className="hero__media-footer">
              <div>
                <div className="hero__media-title">CIPHER · UCEOU</div>
                <div className="hero__media-sub">
                  Centre for Information Protection, Hacking &amp; Ethical Research
                </div>
              </div>
              <Link to="/about" className="tag-pill tag-pill--crimson">
                About Club →
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="stats-strip" aria-label="Club highlights">
        <div className="container stats-strip__grid">
          <div className="stat-box">
            <span className="stat-box__value">06</span>
            <span className="stat-box__label">Security Tracks</span>
          </div>
          <div className="stat-box">
            <span className="stat-box__value">
              {overview?.stats?.upcomingEvents ?? 7}
            </span>
            <span className="stat-box__label">Monthly Plan Events</span>
          </div>
          <div className="stat-box">
            <span className="stat-box__value">
              {overview?.stats?.practiceChallenges ?? 4}
            </span>
            <span className="stat-box__label">Live Warmup CTFs</span>
          </div>
          <div className="stat-box">
            <span className="stat-box__value">UCEOU</span>
            <span className="stat-box__label">Osmania University Campus</span>
          </div>
        </div>
      </section>

      <section className="section section--bordered">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="eyebrow">
                <span className="eyebrow__dot" aria-hidden="true" />
                CLUB METHODOLOGY
              </div>
              <h2 className="section-title">Learn · Practice · Compete</h2>
            </div>
            <Link to="/resources" className="btn btn--ghost">
              View Study Roadmap →
            </Link>
          </div>

          <div className="grid-3">
            {METHODOLOGY_PILLARS.map((item) => (
              <article key={item.code} className="card card--accent-top">
                <span className="card__mono-tag">{item.code}</span>
                <h3 className="card__title">{item.title}</h3>
                <p className="card__text">{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--white section--bordered">
        <div className="container">
          <div className="section-head">
            <div>
              <div className="eyebrow">
                <span className="eyebrow__dot" aria-hidden="true" />
                CORE FOCUS AREAS
              </div>
              <h2 className="section-title">Security Wings at Cipher Club</h2>
            </div>
            <Link to="/about" className="btn btn--ghost">
              Explore All Tracks →
            </Link>
          </div>

          <div className="grid-3">
            {SECURITY_TRACKS.map((track) => (
              <article key={track.name} className="track-tile">
                <span className="tag-pill tag-pill--crimson">{track.tag}</span>
                <h3 className="track-tile__title">{track.name}</h3>
                <p className="track-tile__tools">{track.tools}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--bordered">
        <div className="container live-grid">
          <div>
            <div className="section-head">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow__dot" aria-hidden="true" />
                  UPCOMING EVENTS
                </div>
                <h2 className="section-title">Workshops &amp; CTFs</h2>
              </div>
              <Link to="/events" className="btn btn--ghost">
                All Events →
              </Link>
            </div>

            {loading ? (
              <div className="card">Loading upcoming Cipher Club events…</div>
            ) : events.length === 0 ? (
              <div className="card">
                No upcoming events loaded. Visit the Events page to check full schedule.
              </div>
            ) : (
              <div className="stack-list">
                {events.map((ev) => (
                  <article key={ev.slug} className="card event-preview">
                    <div className="event-preview__top">
                      <span className="tag-pill tag-pill--crimson">{ev.category}</span>
                      <span className="event-preview__date">{ev.dateLabel}</span>
                    </div>
                    <h3 className="card__title">{ev.title}</h3>
                    <p className="card__text">{ev.summary}</p>
                    <div className="event-preview__meta">
                      <span>{ev.venue}</span>
                      <Link to="/events" className="event-preview__link">
                        Register / Details →
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="section-head">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow__dot" aria-hidden="true" />
                  BULLETIN BOARD
                </div>
                <h2 className="section-title">Club Notices</h2>
              </div>
            </div>

            <div className="stack-list">
              {announcements.map((item) => (
                <article key={item.title} className="card notice-card">
                  <div className="event-preview__top">
                    <span className="tag-pill">{item.badge}</span>
                    <span className="event-preview__date">{item.dateLabel}</span>
                  </div>
                  <h3 className="notice-card__title">{item.title}</h3>
                  <p className="card__text">{item.summary}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <PatronageSection patronage={patronage} />

      <section className="cta-band">
        <div className="container cta-band__inner">
          <div>
            <span className="cta-band__kicker">RECRUITING UCEOU BUILDERS &amp; DEFENDERS</span>
            <h2 className="cta-band__title">Ready to crack your first challenge?</h2>
            <p className="cta-band__text">
              Open to all UCEOU branches and years — no prior hacking experience required.
            </p>
          </div>
          <div className="cta-band__actions">
            <Link to="/join" className="btn btn--primary">
              Apply for Membership
            </Link>
            <Link to="/team" className="btn btn--ghost">
              Meet the Team
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

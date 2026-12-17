import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, DEFAULT_SITE_SETTINGS, getSiteSettingsCached } from '../lib/api';
import './JoinPage.css';

const INITIAL_APPLICATION = {
  fullName: '',
  rollNumber: '',
  branch: 'CSE',
  yearOfStudy: '2nd Year',
  email: '',
  password: '',
  phone: '',
  githubOrHandle: '',
  preferredTrack: 'Web & API Exploitation',
  experienceLevel: 'Beginner',
  motivation: '',
};

const INITIAL_CONTACT = {
  name: '',
  email: '',
  subject: '',
  message: '',
};

export default function JoinPage() {
  const [contactForm, setContactForm] = useState(INITIAL_CONTACT);
  const [contactStatus, setContactStatus] = useState({ type: '', text: '' });
  const [contactBusy, setContactBusy] = useState(false);
  const [siteSettings, setSiteSettings] = useState(DEFAULT_SITE_SETTINGS);

  useEffect(() => {
    let active = true;
    getSiteSettingsCached().then((data) => {
      if (active) setSiteSettings(data);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    setContactBusy(true);
    setContactStatus({ type: '', text: '' });

    try {
      const res = await apiRequest('/contact', {
        method: 'POST',
        body: JSON.stringify(contactForm),
      });
      setContactStatus({ type: 'success', text: res.message });
      setContactForm(INITIAL_CONTACT);
    } catch (err) {
      setContactStatus({ type: 'error', text: err.message });
    } finally {
      setContactBusy(false);
    }
  };

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            MEMBERSHIP &amp; CONTACT
          </div>
          <h1 className="page-title">
            JOIN{' '}
            <span className="page-title__accent">CIPHER CLUB UCEOU.</span>
          </h1>
          <p className="page-lead">
            Apply to join our campus security wings or reach out to the UCEOU student coordinators
            regarding workshops, collaborations, or sponsorships.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container join-grid">
          <div className="card card--accent-top">
            <span className="card__mono-tag">MEMBERSHIP APPLICATIONS · UPCOMING</span>
            <h2 className="join-card-title">Student Membership Opening Soon</h2>
            <p className="card__text">
              New student membership recruitment for Cipher Club UCEOU is currently{' '}
              <strong>closed / upcoming</strong>. Our next induction cycle will be announced on the
              Events Calendar and official club channels soon.
            </p>
            <p className="card__text" style={{ marginTop: '0.85rem' }}>
              In the meantime, everyone is welcome to explore our upcoming open workshops, CTFs,
              and post-event reports, or reach out directly via the coordinator contact form.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1.35rem' }}>
              <Link to="/events" className="btn btn--primary">
                View Events Calendar →
              </Link>
              <Link to="/blog" className="btn btn--ghost">
                Read Blog &amp; Reports
              </Link>
            </div>
          </div>

          <div className="join-sidebar">
            <div className="card">
              <span className="card__mono-tag">DIRECT DISPATCH</span>
              <h2 className="join-card-title">Contact Coordinators</h2>

              {contactStatus.text && (
                <div className={`status-banner status-banner--${contactStatus.type}`}>
                  {contactStatus.text}
                </div>
              )}

              <form className="join-form" onSubmit={handleContactSubmit}>
                <label className="form-field">
                  <span>Your Name *</span>
                  <input
                    type="text"
                    required
                    value={contactForm.name}
                    onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  />
                </label>

                <label className="form-field">
                  <span>Email *</span>
                  <input
                    type="email"
                    required
                    value={contactForm.email}
                    onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  />
                </label>

                <label className="form-field">
                  <span>Subject *</span>
                  <input
                    type="text"
                    required
                    value={contactForm.subject}
                    onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                    placeholder="Workshop collaboration / Query"
                  />
                </label>

                <label className="form-field">
                  <span>Message *</span>
                  <textarea
                    rows={3}
                    required
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                  />
                </label>

                <button type="submit" className="btn btn--dark" disabled={contactBusy}>
                  {contactBusy ? 'Sending…' : 'Send Message'}
                </button>
              </form>
            </div>

            <div className="card campus-box">
              <span className="card__mono-tag">CAMPUS CHAPTER &amp; CONTACT</span>
              <h3 className="card__title">UCEOU · Osmania University</h3>
              <p className="card__text">
                University College of Engineering (Autonomous), Osmania University Campus,
                Amberpet / Tarnaka, Hyderabad, Telangana.
              </p>
              <p className="card__text" style={{ marginTop: '0.65rem' }}>
                <strong>Email:</strong>{' '}
                <a
                  href={`mailto:${siteSettings.contactEmail}`}
                  style={{ textDecoration: 'underline' }}
                >
                  {siteSettings.contactEmail}
                </a>
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
                {siteSettings.instagramUrl ? (
                  <a
                    href={siteSettings.instagramUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="tag-pill tag-pill--crimson"
                  >
                    Instagram ↗
                  </a>
                ) : (
                  <span className="tag-pill" title="Instagram link coming soon">
                    Instagram · Coming Soon
                  </span>
                )}
                {siteSettings.linkedinUrl ? (
                  <a
                    href={siteSettings.linkedinUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="tag-pill tag-pill--crimson"
                  >
                    LinkedIn ↗
                  </a>
                ) : (
                  <span className="tag-pill" title="LinkedIn link coming soon">
                    LinkedIn · Coming Soon
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

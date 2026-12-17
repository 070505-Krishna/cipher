import { useEffect, useState } from 'react';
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
  const [appForm, setAppForm] = useState(INITIAL_APPLICATION);
  const [appStatus, setAppStatus] = useState({ type: '', text: '' });
  const [appBusy, setAppBusy] = useState(false);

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

  const handleApplicationSubmit = async (e) => {
    e.preventDefault();
    setAppBusy(true);
    setAppStatus({ type: '', text: '' });

    try {
      const res = await apiRequest('/members/apply', {
        method: 'POST',
        body: JSON.stringify(appForm),
      });
      setAppStatus({ type: 'success', text: res.message });
      setAppForm(INITIAL_APPLICATION);
    } catch (err) {
      setAppStatus({ type: 'error', text: err.message });
    } finally {
      setAppBusy(false);
    }
  };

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
            <span className="card__mono-tag">MEMBER ONBOARDING</span>
            <h2 className="join-card-title">Student Membership Application</h2>

            {appStatus.text && (
              <div className={`status-banner status-banner--${appStatus.type}`}>
                {appStatus.text}
              </div>
            )}

            <form className="join-form" onSubmit={handleApplicationSubmit}>
              <div className="join-row">
                <label className="form-field">
                  <span>Full Name *</span>
                  <input
                    type="text"
                    required
                    value={appForm.fullName}
                    onChange={(e) => setAppForm({ ...appForm, fullName: e.target.value })}
                    placeholder="Your full name"
                  />
                </label>

                <label className="form-field">
                  <span>UCEOU Roll Number *</span>
                  <input
                    type="text"
                    required
                    value={appForm.rollNumber}
                    onChange={(e) => setAppForm({ ...appForm, rollNumber: e.target.value })}
                    placeholder="e.g. 1005-23-733-001"
                  />
                </label>
              </div>

              <div className="join-row">
                <label className="form-field">
                  <span>Branch *</span>
                  <select
                    value={appForm.branch}
                    onChange={(e) => setAppForm({ ...appForm, branch: e.target.value })}
                  >
                    <option value="CSE">CSE</option>
                    <option value="CSE (AI&ML)">CSE (AI&amp;ML)</option>
                    <option value="ECE">ECE</option>
                    <option value="EEE">EEE</option>
                    <option value="Mechanical">Mechanical</option>
                    <option value="Civil">Civil</option>
                    <option value="Other">Other</option>
                  </select>
                </label>

                <label className="form-field">
                  <span>Year of Study *</span>
                  <select
                    value={appForm.yearOfStudy}
                    onChange={(e) => setAppForm({ ...appForm, yearOfStudy: e.target.value })}
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                  </select>
                </label>
              </div>

              <div className="join-row">
                <label className="form-field">
                  <span>Email Address *</span>
                  <input
                    type="email"
                    required
                    value={appForm.email}
                    onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                    placeholder="you@example.com"
                  />
                </label>

                <label className="form-field">
                  <span>Account Password * (min 6 chars)</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={appForm.password}
                    onChange={(e) => setAppForm({ ...appForm, password: e.target.value })}
                    placeholder="Create account password"
                  />
                </label>
              </div>

              <div className="join-row">
                <label className="form-field">
                  <span>Phone / WhatsApp (Optional)</span>
                  <input
                    type="tel"
                    value={appForm.phone}
                    onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })}
                    placeholder="+91 ..."
                  />
                </label>

                <label className="form-field">
                  <span>Preferred Security Wing *</span>
                  <select
                    value={appForm.preferredTrack}
                    onChange={(e) => setAppForm({ ...appForm, preferredTrack: e.target.value })}
                  >
                    <option value="Web & API Exploitation">Web &amp; API Exploitation</option>
                    <option value="Cryptography & Steganography">
                      Cryptography &amp; Steganography
                    </option>
                    <option value="Reverse Engineering & Pwn">Reverse Engineering &amp; Pwn</option>
                    <option value="Digital Forensics & OSINT">Digital Forensics &amp; OSINT</option>
                    <option value="Blue Team & Network Defense">
                      Blue Team &amp; Network Defense
                    </option>
                    <option value="Cloud & AI Security">Cloud &amp; AI Security</option>
                  </select>
                </label>
              </div>

              <div className="join-row">
                <label className="form-field">
                  <span>Current Experience *</span>
                  <select
                    value={appForm.experienceLevel}
                    onChange={(e) => setAppForm({ ...appForm, experienceLevel: e.target.value })}
                  >
                    <option value="Beginner">Beginner (Starting Fresh)</option>
                    <option value="Intermediate">Intermediate (Played Labs/CTFs)</option>
                    <option value="Competitive">Competitive (Regular CTF Player)</option>
                  </select>
                </label>

                <label className="form-field">
                  <span>GitHub / TryHackMe / CTFtime Handle (Optional)</span>
                  <input
                    type="text"
                    value={appForm.githubOrHandle}
                    onChange={(e) => setAppForm({ ...appForm, githubOrHandle: e.target.value })}
                    placeholder="https://github.com/username"
                  />
                </label>
              </div>

              <label className="form-field">
                <span>Why do you want to join Cipher Club? *</span>
                <textarea
                  rows={4}
                  required
                  value={appForm.motivation}
                  onChange={(e) => setAppForm({ ...appForm, motivation: e.target.value })}
                  placeholder="Tell us what excites you about cybersecurity or what you want to build..."
                />
              </label>

              <button type="submit" className="btn btn--primary" disabled={appBusy}>
                {appBusy ? 'Submitting Application…' : 'Submit Membership Application'}
              </button>
            </form>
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

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { DEFAULT_SITE_SETTINGS, getSiteSettingsCached } from '../../lib/api';
import './Footer.css';

export default function Footer() {
  const [settings, setSettings] = useState(DEFAULT_SITE_SETTINGS);

  useEffect(() => {
    let active = true;
    getSiteSettingsCached().then((data) => {
      if (active) setSettings(data);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__brand">
          <div className="site-footer__logo-row">
            <img
              src="/media/cipher-logo.jpg"
              alt="Cipher Club UCEOU Logo"
              className="site-footer__emblem"
              loading="lazy"
              decoding="async"
            />
            <div>
              <div className="site-footer__name">
                <span>CIPHER</span>
                <span className="site-footer__name-red">CLUB</span>
              </div>
              <div className="site-footer__college">
                University College of Engineering, Osmania University (UCEOU)
              </div>
            </div>
          </div>
          <p className="site-footer__desc">
            Student-led cybersecurity &amp; ethical hacking collective at UCEOU, Hyderabad.
            Building offensive, defensive, and cryptographic fluency through hands-on labs and
            Capture The Flag competitions.
          </p>
        </div>

        <div>
          <h3 className="site-footer__heading">Explore</h3>
          <ul className="site-footer__list">
            <li><Link to="/">Home</Link></li>
            <li><Link to="/about">About &amp; Tracks</Link></li>
            <li><Link to="/events">Events &amp; Calendar</Link></li>
            <li><Link to="/ctf">CTFs</Link></li>
            <li><Link to="/blog">Blog &amp; Reports</Link></li>
            <li><Link to="/gallery">Gallery</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="site-footer__heading">Community</h3>
          <ul className="site-footer__list">
            <li><Link to="/team">Leadership &amp; Team</Link></li>
            <li><Link to="/resources">Learning Roadmap</Link></li>
            <li><Link to="/join">Join Cipher Club</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="site-footer__heading">Contact &amp; Campus</h3>
          <p className="site-footer__meta">
            Department of CSE / Student Clubs Wing
            <br />
            UCEOU, Osmania University Campus
            <br />
            Hyderabad, Telangana
          </p>
          <a
            href={`mailto:${settings.contactEmail}`}
            className="site-footer__contact-link"
          >
            {settings.contactEmail}
          </a>
          <div className="site-footer__socials">
            {settings.instagramUrl ? (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="site-footer__social-chip"
              >
                Instagram ↗
              </a>
            ) : (
              <span
                className="site-footer__social-chip site-footer__social-chip--placeholder"
                title="Instagram link coming soon"
              >
                Instagram · Soon
              </span>
            )}
            {settings.linkedinUrl ? (
              <a
                href={settings.linkedinUrl}
                target="_blank"
                rel="noreferrer"
                className="site-footer__social-chip"
              >
                LinkedIn ↗
              </a>
            ) : (
              <span
                className="site-footer__social-chip site-footer__social-chip--placeholder"
                title="LinkedIn link coming soon"
              >
                LinkedIn · Soon
              </span>
            )}
          </div>
          <span className="tag-pill tag-pill--crimson">ETHICAL · RESPONSIBLE · STUDENT-RUN</span>
        </div>
      </div>

      <div className="container site-footer__bottom">
        <span>© {new Date().getFullYear()} Cipher Club · UCEOU.</span>
        <span className="site-footer__motto">LEARN · PRACTICE · COMPETE</span>
      </div>
    </footer>
  );
}

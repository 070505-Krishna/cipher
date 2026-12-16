import { Link } from 'react-router-dom';
import './Footer.css';

export default function Footer() {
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
          <h3 className="site-footer__heading">Portal Pages</h3>
          <ul className="site-footer__list">
            <li><Link to="/">Home</Link></li>
            <li><Link to="/about">About &amp; Tracks</Link></li>
            <li><Link to="/events">Events &amp; Calendar</Link></li>
            <li><Link to="/ctf">CTFs</Link></li>
            <li><Link to="/gallery">Gallery</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="site-footer__heading">Community</h3>
          <ul className="site-footer__list">
            <li><Link to="/team">Leadership &amp; Faculty</Link></li>
            <li><Link to="/resources">Learning Roadmap</Link></li>
            <li><Link to="/portal">Committee &amp; Member Portals</Link></li>
            <li><Link to="/join">Join Cipher Club</Link></li>
          </ul>
        </div>

        <div>
          <h3 className="site-footer__heading">Campus Base</h3>
          <p className="site-footer__meta">
            Department of CSE / Student Clubs Wing
            <br />
            UCEOU, Osmania University Campus
            <br />
            Hyderabad, Telangana
          </p>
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

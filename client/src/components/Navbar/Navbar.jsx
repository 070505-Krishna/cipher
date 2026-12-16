import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import './Navbar.css';

const PRIMARY_NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/events', label: 'Events' },
  { to: '/ctf', label: 'CTFs' },
  { to: '/team', label: 'Team' },
];

const DRAWER_NAV_ITEMS = [
  { to: '/about', label: 'About & Tracks', desc: 'Club mission, 6 wings & ethical charter' },
  { to: '/gallery', label: 'Gallery', desc: 'Event posters, campus labs & highlights' },
  { to: '/resources', label: 'Learning Resources', desc: 'Study roadmap & practice platforms' },
  { to: '/portal', label: 'Executive & Member Portals', desc: 'Manage events, CTF, gallery & RSVPs' },
];

export default function Navbar({ theme = 'light', onToggleTheme }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const headerRef = useRef(null);

  const closeDrawer = () => setDrawerOpen(false);

  useEffect(() => {
    if (!drawerOpen) return undefined;

    const handleKey = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    const handleClickOutside = (e) => {
      if (headerRef.current && !headerRef.current.contains(e.target)) {
        setDrawerOpen(false);
      }
    };

    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [drawerOpen]);

  return (
    <header className="site-header" ref={headerRef}>
      <div className="site-header__inner">
        <Link to="/" className="brand-mark" aria-label="Cipher Club OUCE Home" onClick={closeDrawer}>
          <img
            src="/media/cipher-logo.jpg"
            alt="Cipher Club Shield Logo"
            className="brand-mark__emblem"
          />
          <span className="brand-mark__text">
            <span className="brand-mark__name">
              <span className="brand-mark__cipher">CIPHER</span>
              <span className="brand-mark__club">CLUB</span>
            </span>
            <span className="brand-mark__sub">OUCE</span>
          </span>
        </Link>

        <nav className="site-nav" aria-label="Primary navigation">
          <div className="site-nav__links">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={closeDrawer}
                className={({ isActive }) =>
                  `site-nav__link ${isActive ? 'site-nav__link--active' : ''}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="site-header__right">
          {onToggleTheme && (
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
              <span className="theme-toggle-btn__label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          )}

          <Link to="/join" className="site-nav__cta" onClick={closeDrawer}>
            Join Club
          </Link>

          <button
            type="button"
            className={`drawer-toggle ${drawerOpen ? 'drawer-toggle--open' : ''}`}
            aria-expanded={drawerOpen}
            aria-label="Open more pages menu"
            onClick={() => setDrawerOpen((prev) => !prev)}
          >
            <span className="drawer-toggle__bar" />
            <span className="drawer-toggle__bar" />
            <span className="drawer-toggle__bar" />
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div className="nav-drawer" role="region" aria-label="More pages navigation">
          <div className="container nav-drawer__inner">
            <div className="nav-drawer__mobile-primary">
              <span className="nav-drawer__heading">Main Pages</span>
              <div className="nav-drawer__grid">
                {PRIMARY_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={closeDrawer}
                    className={({ isActive }) =>
                      `nav-drawer__item ${isActive ? 'nav-drawer__item--active' : ''}`
                    }
                  >
                    <strong>{item.label}</strong>
                  </NavLink>
                ))}
              </div>
            </div>

            <div>
              <span className="nav-drawer__heading">Explore &amp; Portals</span>
              <div className="nav-drawer__grid">
                {DRAWER_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={closeDrawer}
                    className={({ isActive }) =>
                      `nav-drawer__item ${isActive ? 'nav-drawer__item--active' : ''}`
                    }
                  >
                    <strong>{item.label}</strong>
                    <span>{item.desc}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

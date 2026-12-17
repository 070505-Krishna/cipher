import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import PatronageSection from '../components/PatronageSection/PatronageSection';
import './TeamPage.css';

const TEAM_SECTIONS = [
  {
    key: 'faculty',
    kicker: 'FACULTY MENTORSHIP',
    title: 'Faculty Coordinators',
    subtitle: 'Faculty advisors overseeing Cipher Club governance and academic integration at OUCE.',
  },
  {
    key: 'executive',
    kicker: 'EXECUTIVE COMMITTEE',
    title: 'Executive Committee',
    subtitle:
      'President, Vice Presidents, General Secretary, Technical Secretary, Treasurer, and Student Coordinator leading club operations.',
  },
  {
    key: 'steering',
    kicker: 'ADVISORY & STRATEGY',
    title: 'Steering Committee',
    subtitle:
      'Senior student strategists guiding flagship events, mentorship, and inter-wing alignment.',
  },
  {
    key: 'operations',
    kicker: 'OPERATIONS & CREATIVE WINGS',
    title: 'PR, Organizing & Design Teams',
    subtitle:
      'Public relations, event logistics, and visual design teams driving outreach and campus fests.',
  },
  {
    key: 'tech',
    kicker: 'TECHNICAL WINGS',
    title: 'Technical Leads',
    subtitle:
      'Security wing leads guiding labs, workshops, CTF challenge authoring, and peer training.',
  },
];

const GROUP_FILTERS = [
  { key: 'all', label: 'All Teams' },
  { key: 'faculty', label: 'Faculty Coordinators' },
  { key: 'executive', label: 'Executive Committee' },
  { key: 'steering', label: 'Steering Committee' },
  { key: 'operations', label: 'PR, Org & Design' },
  { key: 'tech', label: 'Tech Leads' },
];

function TeamCard({ member }) {
  const [imgFailed, setImgFailed] = useState(false);

  const initials = member.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  const hasPhoto = Boolean(member.photoUrl) && !imgFailed;

  return (
    <article className="card team-card">
      <div className="team-card__header">
        {hasPhoto ? (
          <div className="team-card__photo-ring">
            <img
              src={member.photoUrl}
              alt={`${member.name} — ${member.role}`}
              className="team-card__photo"
              loading="lazy"
              decoding="async"
              onError={() => setImgFailed(true)}
            />
          </div>
        ) : (
          <div className="team-card__avatar" aria-hidden="true">
            {initials}
          </div>
        )}
        <div>
          <span className="tag-pill tag-pill--crimson">{member.role}</span>
          <h3 className="team-card__name">{member.name}</h3>
        </div>
      </div>

      <div className="team-card__meta">
        {member.track && <span>{member.track}</span>}
        {member.track && member.department && <span>·</span>}
        {member.department && <span>{member.department}</span>}
      </div>

      {member.bio && <p className="card__text">{member.bio}</p>}

      {(member.github || member.linkedin) && (
        <div className="team-card__links">
          {member.github && (
            <a href={member.github} target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
          )}
          {member.linkedin && (
            <a href={member.linkedin} target="_blank" rel="noreferrer">
              LinkedIn ↗
            </a>
          )}
        </div>
      )}
    </article>
  );
}

export default function TeamPage() {
  const [members, setMembers] = useState([]);
  const [patronage, setPatronage] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest('/team')
      .then((data) => {
        if (active) {
          setMembers(data.members || []);
          setPatronage(data.patronage || []);
        }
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

  const activeSections =
    filter === 'all'
      ? TEAM_SECTIONS
      : TEAM_SECTIONS.filter((sec) => sec.key === filter);

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container">
          <div className="eyebrow">
            <span className="eyebrow__dot" aria-hidden="true" />
            LEADERSHIP &amp; TEAMS
          </div>
          <h1 className="page-title">
            THE PEOPLE BEHIND{' '}
            <span className="page-title__accent">CIPHER CLUB.</span>
          </h1>
          <p className="page-lead">
            Institutional patronage, Faculty Coordinators, Executive Committee, Steering Committee,
            PR, Organizing, Design, and Technical Leads driving Cipher Club at OUCE.
          </p>
        </div>
      </section>

      <PatronageSection patronage={patronage} />

      <section className="section">
        <div className="container">
          <div className="filter-bar" role="tablist" aria-label="Filter team by group">
            {GROUP_FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`filter-chip ${filter === item.key ? 'filter-chip--active' : ''}`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {error && <div className="status-banner status-banner--error">{error}</div>}

          {loading ? (
            <div className="card">Loading Cipher Club team directory…</div>
          ) : (
            <div className="team-sections-stack">
              {activeSections.map((sec) => {
                const groupMembers = members.filter((m) => m.group === sec.key);
                if (groupMembers.length === 0) return null;

                return (
                  <div key={sec.key} className="team-group-block">
                    <div className="team-group-head">
                      <div>
                        <span className="card__mono-tag">{sec.kicker}</span>
                        <h2 className="team-group-title">{sec.title}</h2>
                        <p className="team-group-sub">{sec.subtitle}</p>
                      </div>
                      <span className="tag-pill">{groupMembers.length} Members</span>
                    </div>

                    <div className="team-grid">
                      {groupMembers.map((member) => (
                        <TeamCard
                          key={`${member.order}-${member.role}-${member.name}`}
                          member={member}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="card team-recruit-banner">
            <div>
              <h3 className="card__title">Want to join PR, Organizing, Design, or Tech Wings?</h3>
              <p className="card__text">
                Submit your OUCE membership application and choose your preferred wing.
              </p>
            </div>
            <Link to="/join" className="btn btn--primary">
              Apply Now
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

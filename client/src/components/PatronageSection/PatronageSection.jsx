import './PatronageSection.css';

function PatronCard({ person, isRoot = false }) {
  if (!person) return null;

  return (
    <article className={`card patron-card ${isRoot ? 'patron-card--root' : ''}`}>
      <div className="patron-card__stage">
        <div className={`patron-card__frame ${isRoot ? 'patron-card__frame--root' : ''}`}>
          <img
            src={person.photoUrl}
            alt={`${person.name} — ${person.role}`}
            className="patron-card__photo"
            loading="lazy"
            decoding="async"
          />
        </div>
      </div>
      <div className="patron-card__body">
        <span className="tag-pill patron-card__role">{person.role}</span>
        <h3 className="patron-card__name">{person.name}</h3>
        <div className="patron-card__inst">{person.institution}</div>
        <p className="card__text">{person.bio}</p>
      </div>
    </article>
  );
}

export default function PatronageSection({ patronage = [] }) {
  if (!patronage || patronage.length === 0) return null;

  const vc = patronage.find((p) => p.id === 'vc') || patronage[0];
  const branchPatrons = patronage.filter((p) => p.id !== vc?.id);

  return (
    <section className="section section--white section--bordered">
      <div className="container">
        <div className="patronage-head">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              INSTITUTIONAL PATRONAGE TREE
            </div>
            <h2 className="section-title">
              University College of Engineering, Osmania University
            </h2>
          </div>

          <div className="college-logos-group">
            <div className="college-badge-card">
              <div className="college-crest-wrap college-crest-wrap--dark">
                <img
                  src="/media/college-logo.png"
                  alt="OUCE College Logo"
                  className="college-crest-img"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div>
                <div className="college-badge-card__title">OUCE</div>
                <div className="college-badge-card__sub">Engineering College</div>
              </div>
            </div>

            <div className="college-badge-card">
              <div className="college-crest-wrap college-crest-wrap--light">
                <img
                  src="/media/ou-logo.jpg"
                  alt="Osmania University Logo"
                  className="college-crest-img"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <div>
                <div className="college-badge-card__title">Osmania Univ.</div>
                <div className="college-badge-card__sub">Hyderabad · Est. 1918</div>
              </div>
            </div>
          </div>
        </div>

        <div className="patron-tree" aria-label="University and College Leadership Hierarchy">
          <div className="patron-tree__root">
            <PatronCard person={vc} isRoot />
          </div>

          {branchPatrons.length > 0 && (
            <div
              className={`patron-tree__children ${
                branchPatrons.length === 1 ? 'patron-tree__children--single' : ''
              }`}
            >
              {branchPatrons.map((person) => (
                <PatronCard key={person.id} person={person} />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

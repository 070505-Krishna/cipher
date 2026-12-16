import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import './CtfPage.css';

export default function CtfPage() {
  const [challenges, setChallenges] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [flagInputs, setFlagInputs] = useState({});
  const [feedback, setFeedback] = useState({});
  const [solvedIds, setSolvedIds] = useState([]);
  const [openHints, setOpenHints] = useState({});

  useEffect(() => {
    let active = true;
    apiRequest('/ctf')
      .then((data) => {
        if (active) {
          setChallenges(data.challenges || []);
          setLeaderboard(data.leaderboard || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const totalScore = challenges
    .filter((c) => solvedIds.includes(c.id))
    .reduce((acc, c) => acc + c.points, 0);

  const handleSubmitFlag = async (e, challengeId) => {
    e.preventDefault();
    const flag = flagInputs[challengeId] || '';
    if (!flag.trim()) return;

    try {
      const res = await apiRequest('/ctf/verify', {
        method: 'POST',
        body: JSON.stringify({ challengeId, flag }),
      });
      if (res.correct) {
        setFeedback((prev) => ({
          ...prev,
          [challengeId]: {
            type: 'success',
            text: `Correct flag! +${res.points} pts captured.`,
          },
        }));
        setSolvedIds((prev) => (prev.includes(challengeId) ? prev : [...prev, challengeId]));
      } else {
        setFeedback((prev) => ({
          ...prev,
          [challengeId]: {
            type: 'error',
            text: 'Incorrect flag — check formatting CIPHER{...} and try again.',
          },
        }));
      }
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [challengeId]: { type: 'error', text: err.message },
      }));
    }
  };

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container ctf-header__row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              CAPTURE THE FLAG ARENA
            </div>
            <h1 className="page-title">
              CTFS &amp;{' '}
              <span className="page-title__accent">SCOREBOARD.</span>
            </h1>
            <p className="page-lead">
              Test your decoding and enumeration instincts on Cipher Club UCEOU warmup challenges.
              Submit flags in <code>CIPHER&#123;...&#125;</code> format directly below.
            </p>
          </div>

          <div className="ctf-score-pill">
            <span className="ctf-score-pill__label">YOUR SESSION SCORE</span>
            <span className="ctf-score-pill__value">{totalScore} PTS</span>
            <span className="ctf-score-pill__sub">
              {solvedIds.length} / {challenges.length} solved
            </span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container ctf-layout">
          <div>
            <h2 className="ctf-section-heading">Practice Challenges</h2>

            {loading ? (
              <div className="card">Loading CTF challenges…</div>
            ) : (
              <div className="ctf-challenges">
                {challenges.map((ch) => {
                  const isSolved = solvedIds.includes(ch.id);
                  const hintOpen = Boolean(openHints[ch.id]);
                  const msg = feedback[ch.id];

                  return (
                    <article
                      key={ch.id}
                      className={`card ctf-card ${isSolved ? 'ctf-card--solved' : ''}`}
                    >
                      <div className="ctf-card__top">
                        <div className="ctf-card__badges">
                          <span className="tag-pill tag-pill--crimson">{ch.category}</span>
                          <span className="tag-pill">{ch.difficulty}</span>
                        </div>
                        <span className="ctf-card__points">{ch.points} pts</span>
                      </div>

                      <h3 className="ctf-card__title">
                        {ch.title} {isSolved && <span className="ctf-solved-badge">SOLVED</span>}
                      </h3>

                      <p className="ctf-card__prompt">{ch.prompt}</p>

                      <div className="ctf-card__hint-row">
                        <button
                          type="button"
                          className="ctf-hint-btn"
                          onClick={() =>
                            setOpenHints((prev) => ({ ...prev, [ch.id]: !prev[ch.id] }))
                          }
                        >
                          {hintOpen ? 'Hide Hint' : 'Show Hint'}
                        </button>
                      </div>

                      {hintOpen && <div className="ctf-hint-box">{ch.hint}</div>}

                      <form
                        className="ctf-flag-form"
                        onSubmit={(e) => handleSubmitFlag(e, ch.id)}
                      >
                        <input
                          type="text"
                          value={flagInputs[ch.id] || ''}
                          onChange={(e) =>
                            setFlagInputs((prev) => ({ ...prev, [ch.id]: e.target.value }))
                          }
                          placeholder="CIPHER{enter_flag_here}"
                          aria-label={`Flag input for ${ch.title}`}
                        />
                        <button type="submit" className="btn btn--primary">
                          Verify
                        </button>
                      </form>

                      {msg && (
                        <div className={`status-banner status-banner--${msg.type}`}>
                          {msg.text}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <aside>
            <h2 className="ctf-section-heading">Club Scoreboard</h2>
            <div className="card ctf-board-card">
              <table className="ctf-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Handle</th>
                    <th>Solved</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row) => (
                    <tr key={row.handle}>
                      <td className="ctf-table__rank">{row.rank}</td>
                      <td>
                        <div className="ctf-table__handle">{row.handle}</div>
                        <div className="ctf-table__branch">{row.branch}</div>
                      </td>
                      <td>{row.solved}</td>
                      <td className="ctf-table__pts">{row.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

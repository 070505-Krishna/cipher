import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import './EventsPage.css';

const CATEGORY_FILTERS = [
  'All',
  'Inauguration',
  'Guest Session',
  'Hackathon',
  'Workshop',
  'College Fest',
  'SOC Simulation',
  'CTF',
  'Project Showcase',
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function buildMonthCells(monthKey) {
  const [yearStr, monthStr] = (monthKey || '2026-12').split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const totalDays = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < firstDay; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= totalDays; d += 1) {
    cells.push(d);
  }
  return cells;
}

function getPinnedDayNumber(ev) {
  if (!ev?.scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(ev.scheduledDate)) return null;
  if (ev.scheduledDate.slice(0, 7) !== ev.monthKey) return null;
  return Number(ev.scheduledDate.slice(8, 10));
}

function formatScheduledDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'Date TBD';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function ScopeBadges({ ev }) {
  return (
    <div className="scope-badges">
      <span className="tag-pill tag-pill--crimson">{ev.category}</span>
      <span className="tag-pill">
        {ev.membershipScope === 'club_only' ? 'Club Members Only' : 'Open to Non-Members'}
      </span>
      <span className="tag-pill">
        {ev.audienceScope === 'uceou_only' ? 'UCEOU Only' : 'All Colleges'}
      </span>
    </div>
  );
}

export default function EventsPage() {
  const [events, setEvents] = useState([]);
  const [viewMode, setViewMode] = useState('calendar');
  const [selectedMonthKey, setSelectedMonthKey] = useState('2026-12');
  const [selectedEventSlug, setSelectedEventSlug] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedEvent, setSelectedEvent] = useState(null);
  const [stickyNotes, setStickyNotes] = useState(() => {
    try {
      const saved = localStorage.getItem('cipher_calendar_sticky_notes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [editingSticky, setEditingSticky] = useState(false);
  const [stickyDraft, setStickyDraft] = useState('');
  const [regForm, setRegForm] = useState({
    fullName: '',
    institutionType: 'uceou',
    collegeName: '',
    rollNumber: '',
    email: '',
    branch: 'CSE',
    yearOfStudy: '2nd Year',
    customResponses: {},
  });
  const [regStatus, setRegStatus] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest('/events')
      .then((data) => {
        if (active) {
          const list = data.events || [];
          setEvents(list);
          if (list.length > 0 && list[0].monthKey) {
            setSelectedMonthKey(list[0].monthKey);
          }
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

  const filteredEvents = events.filter((ev) => {
    if (category !== 'All' && ev.category !== category) return false;
    if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
    return true;
  });

  // Unique month tabs (supports multiple events in the same month, e.g. Dec 17 & Dec 22)
  const monthTabs = [];
  const seenMonths = new Set();
  for (const ev of events) {
    if (!seenMonths.has(ev.monthKey)) {
      seenMonths.add(ev.monthKey);
      const group = events.filter((item) => item.monthKey === ev.monthKey);
      monthTabs.push({
        monthKey: ev.monthKey,
        dateLabel: ev.dateLabel,
        events: group,
        pinDays: group.map(getPinnedDayNumber).filter(Boolean),
      });
    }
  }

  const monthEvents = events.filter((ev) => ev.monthKey === selectedMonthKey);
  const activeCalendarEvent =
    monthEvents.find((ev) => ev.slug === selectedEventSlug) ||
    monthEvents[0] ||
    events[0] ||
    null;

  const calendarCells = buildMonthCells(activeCalendarEvent?.monthKey || '2026-12');
  const pinnedDay = getPinnedDayNumber(activeCalendarEvent);
  const totalCalendarRows = Math.max(1, Math.ceil(calendarCells.length / 7));

  const pinnedTargets = monthEvents
    .map((ev) => {
      const dayNum = getPinnedDayNumber(ev);
      if (!dayNum) return null;
      const cellIdx = calendarCells.findIndex((d) => d === dayNum);
      if (cellIdx < 0) return null;
      return {
        slug: ev.slug,
        isActive: ev.slug === activeCalendarEvent?.slug,
        x: ((cellIdx % 7 + 0.5) / 7) * 100,
        y: ((Math.floor(cellIdx / 7) + 0.5) / totalCalendarRows) * 100,
      };
    })
    .filter(Boolean);

  const openModal = (ev) => {
    setSelectedEvent(ev);
    setRegStatus({ type: '', text: '' });
    setRegForm({
      fullName: '',
      institutionType: 'uceou',
      collegeName: '',
      rollNumber: '',
      email: '',
      branch: 'CSE',
      yearOfStudy: '2nd Year',
      customResponses: {},
    });
  };

  const closeModal = () => {
    setSelectedEvent(null);
    setRegStatus({ type: '', text: '' });
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;

    setSubmitting(true);
    setRegStatus({ type: '', text: '' });

    try {
      const res = await apiRequest('/registrations', {
        method: 'POST',
        body: JSON.stringify({
          eventSlug: selectedEvent.slug,
          ...regForm,
        }),
      });
      setRegStatus({ type: 'success', text: res.message });
      setEvents((prev) =>
        prev.map((ev) =>
          ev.slug === selectedEvent.slug
            ? { ...ev, seatsTaken: ev.seatsTaken + 1 }
            : ev
        )
      );
      setRegForm({
        fullName: '',
        institutionType: 'uceou',
        collegeName: '',
        rollNumber: '',
        email: '',
        branch: 'CSE',
        yearOfStudy: '2nd Year',
        customResponses: {},
      });
    } catch (err) {
      setRegStatus({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const activeCollectFields = (selectedEvent?.collectFields || []).filter(
    (f) => f.enabled !== false
  );

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container events-head-row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              MONTHLY ACTIVITY PLAN · DEC 2026 – JUN 2027
            </div>
            <h1 className="page-title">
              EVENTS &amp;{' '}
              <span className="page-title__accent">ACTIVITY CALENDAR.</span>
            </h1>
            <p className="page-lead">
              Explore Cipher Club UCEOU&apos;s academic schedule. Whenever the Technical Secretary or
              President pins an exact date, a crimson pin and floating cloud sticky note mark that
              day on the calendar.
            </p>
          </div>

          <div className="events-head-actions">
            <div className="view-switch" role="group" aria-label="Switch events view">
              <button
                type="button"
                className={`view-switch__btn ${
                  viewMode === 'calendar' ? 'view-switch__btn--active' : ''
                }`}
                onClick={() => setViewMode('calendar')}
              >
                Calendar View
              </button>
              <button
                type="button"
                className={`view-switch__btn ${
                  viewMode === 'grid' ? 'view-switch__btn--active' : ''
                }`}
                onClick={() => setViewMode('grid')}
              >
                All Cards
              </button>
            </div>
            <Link to="/portal" className="btn btn--ghost">
              Committee Edit →
            </Link>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {error && <div className="status-banner status-banner--error">{error}</div>}

          {loading ? (
            <div className="card">Loading Cipher Club activity calendar…</div>
          ) : viewMode === 'calendar' ? (
            <div className="calendar-workspace">
              <div className="month-strip" role="tablist" aria-label="Select month">
                {monthTabs.map((tab) => {
                  const isSelected = tab.monthKey === selectedMonthKey;
                  return (
                    <button
                      key={tab.monthKey}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className={`month-pill ${isSelected ? 'month-pill--active' : ''}`}
                      onClick={() => {
                        setSelectedMonthKey(tab.monthKey);
                        if (tab.events[0]) setSelectedEventSlug(tab.events[0].slug);
                      }}
                    >
                      <div className="month-pill__top">
                        <span className="month-pill__date">{tab.dateLabel}</span>
                        {tab.pinDays.length > 0 && (
                          <span className="month-pill__pin" title="Pinned dates">
                            ● {tab.pinDays.join(', ')}
                          </span>
                        )}
                      </div>
                      <span className="month-pill__cat">
                        {tab.events.length > 1
                          ? `${tab.events.length} Events`
                          : tab.events[0]?.category}
                      </span>
                    </button>
                  );
                })}
              </div>

              {monthEvents.length > 1 && (
                <div className="month-subevents-bar">
                  <span className="month-subevents-bar__label">
                    {activeCalendarEvent?.dateLabel} Schedule:
                  </span>
                  {monthEvents.map((ev) => (
                    <button
                      key={ev.slug}
                      type="button"
                      className={`filter-chip ${
                        ev.slug === activeCalendarEvent?.slug ? 'filter-chip--active' : ''
                      }`}
                      onClick={() => setSelectedEventSlug(ev.slug)}
                    >
                      {formatScheduledDate(ev.scheduledDate)} · {ev.title}
                    </button>
                  ))}
                </div>
              )}

              {activeCalendarEvent && (
                <div className="calendar-detail-grid">
                  <div className="card calendar-sheet">
                    <div className="calendar-sheet__header-wrap">
                      <div className="calendar-sticky-note">
                        <span className="calendar-sticky-note__tape" aria-hidden="true" />
                        <div className="calendar-sticky-note__top">
                          <span className="calendar-sticky-note__tag">
                            {pinnedDay
                              ? `PINNED · ${formatScheduledDate(
                                  activeCalendarEvent.scheduledDate
                                )}`
                              : activeCalendarEvent.dateLabel}
                          </span>
                          <button
                            type="button"
                            className="calendar-sticky-note__edit-btn"
                            aria-label="Edit sticky note text"
                            onClick={() => {
                              if (editingSticky) {
                                const next = {
                                  ...stickyNotes,
                                  [activeCalendarEvent.slug]: stickyDraft.trim(),
                                };
                                setStickyNotes(next);
                                try {
                                  localStorage.setItem(
                                    'cipher_calendar_sticky_notes',
                                    JSON.stringify(next)
                                  );
                                } catch {
                                  // Ignore storage errors
                                }
                                setEditingSticky(false);
                              } else {
                                setStickyDraft(
                                  stickyNotes[activeCalendarEvent.slug] ||
                                    activeCalendarEvent.title
                                );
                                setEditingSticky(true);
                              }
                            }}
                          >
                            {editingSticky ? 'Save' : 'Edit'}
                          </button>
                        </div>

                        {editingSticky ? (
                          <textarea
                            className="calendar-sticky-note__input"
                            rows={2}
                            value={stickyDraft}
                            onChange={(e) => setStickyDraft(e.target.value)}
                            aria-label="Sticky note text"
                          />
                        ) : (
                          <button
                            type="button"
                            className="calendar-sticky-note__body"
                            onClick={() => openModal(activeCalendarEvent)}
                            title="Click to register for this event"
                          >
                            <span className="calendar-sticky-note__title">
                              {stickyNotes[activeCalendarEvent.slug] ||
                                activeCalendarEvent.title}
                            </span>
                            <span className="calendar-sticky-note__meta">
                              {activeCalendarEvent.venue}
                            </span>
                          </button>
                        )}
                        <span className="calendar-sticky-note__fold" aria-hidden="true" />
                      </div>

                      <div className="calendar-sheet__head">
                        <div>
                          <span className="card__mono-tag">{activeCalendarEvent.monthKey}</span>
                          <h2 className="calendar-sheet__month">
                            {activeCalendarEvent.dateLabel}
                          </h2>
                        </div>
                        <span className="tag-pill tag-pill--crimson">
                          {pinnedDay
                            ? formatScheduledDate(activeCalendarEvent.scheduledDate)
                            : 'Date TBD'}
                        </span>
                      </div>
                    </div>

                    <div className="calendar-weekdays">
                      {WEEKDAYS.map((day) => (
                        <div key={day} className="calendar-weekday">
                          {day}
                        </div>
                      ))}
                    </div>

                    <div className="calendar-grid-stage">
                      {pinnedTargets.length > 0 && (
                        <svg
                          className="calendar-connector-svg"
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          aria-hidden="true"
                        >
                          <defs>
                            <filter id="cipher-thread-shadow" x="-20%" y="-20%" width="140%" height="140%">
                              <feDropShadow dx="0.5" dy="1.4" stdDeviation="0.8" floodColor="#111111" floodOpacity="0.32" />
                            </filter>
                          </defs>
                          {pinnedTargets.map((target) => {
                            const sagY1 = Math.min(98, target.y + 38);
                            const sagY2 = Math.min(98, target.y + 34);
                            return (
                              <path
                                key={target.slug}
                                className={`calendar-loose-thread ${
                                  target.isActive ? 'calendar-loose-thread--active' : ''
                                }`}
                                d={`M 13 -5 C ${Math.max(4, target.x * 0.14)} ${sagY1}, ${Math.max(
                                  18,
                                  target.x * 0.58
                                )} ${sagY2}, ${target.x} ${Math.max(2, target.y - 5)}`}
                                fill="none"
                                stroke={target.isActive ? '#b91c1c' : 'rgba(185, 28, 28, 0.45)'}
                                strokeWidth={target.isActive ? '1.15' : '0.75'}
                                strokeLinecap="round"
                                filter="url(#cipher-thread-shadow)"
                              />
                            );
                          })}
                        </svg>
                      )}

                      <div className="calendar-days">
                        {calendarCells.map((day, idx) => {
                          const dayEvent =
                            day !== null
                              ? monthEvents.find((ev) => getPinnedDayNumber(ev) === day)
                              : null;
                          const isPinned = Boolean(dayEvent);
                          const isFocused = dayEvent?.slug === activeCalendarEvent?.slug;
                          const colIndex = idx % 7;
                          const calloutAlign =
                            colIndex <= 1
                              ? 'pin-callout--left'
                              : colIndex >= 5
                              ? 'pin-callout--right'
                              : 'pin-callout--center';

                          if (isPinned && dayEvent) {
                            return (
                              <button
                                key={`${activeCalendarEvent.monthKey}-${idx}`}
                                type="button"
                                className={`calendar-day calendar-day--active calendar-day--pinned ${
                                  isFocused ? 'calendar-day--pinned-active' : 'calendar-day--pinned-secondary'
                                }`}
                                onClick={() => {
                                  if (isFocused) {
                                    openModal(dayEvent);
                                  } else {
                                    setSelectedEventSlug(dayEvent.slug);
                                  }
                                }}
                                aria-label={`Pinned event on ${formatScheduledDate(
                                  dayEvent.scheduledDate
                                )}: ${dayEvent.title}.`}
                              >
                                <span className="calendar-day__num">{day}</span>
                                <span className="pushpin-3d" aria-hidden="true">
                                  <span className="pushpin-3d__shadow" />
                                  <span className="pushpin-3d__hole" />
                                  <span className="pushpin-3d__needle" />
                                  <span className="pushpin-3d__base" />
                                  <span className="pushpin-3d__neck" />
                                  <span className="pushpin-3d__cap" />
                                </span>
                                <span className={`pin-callout ${calloutAlign}`}>
                                  <span className="pin-callout__dot" aria-hidden="true" />
                                  <span className="pin-callout__text">
                                    {dayEvent.category} · {day}
                                  </span>
                                </span>
                              </button>
                            );
                          }

                          return (
                            <div
                              key={`${activeCalendarEvent.monthKey}-${idx}`}
                              className={`calendar-day ${
                                day ? 'calendar-day--active' : 'calendar-day--empty'
                              }`}
                            >
                              {day && <span className="calendar-day__num">{day}</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <p className="calendar-sheet__note">
                      {pinnedDay
                        ? `3D pin marks ${formatScheduledDate(
                            activeCalendarEvent.scheduledDate
                          )}. Click the sticky note or pinned date to register.`
                        : 'An exact date pin will appear here once scheduled by the committee.'}
                    </p>
                  </div>

                  <article className="card card--accent-top calendar-event-panel">
                    <div className="event-card__top">
                      <ScopeBadges ev={activeCalendarEvent} />
                      <span className="tag-pill">
                        {Math.max(
                          0,
                          activeCalendarEvent.seatsTotal - activeCalendarEvent.seatsTaken
                        )}{' '}
                        / {activeCalendarEvent.seatsTotal} left
                      </span>
                    </div>

                    <h2 className="calendar-event-panel__title">{activeCalendarEvent.title}</h2>

                    <div className="event-card__details">
                      <div>
                        <strong>Pinned Date:</strong>{' '}
                        {formatScheduledDate(activeCalendarEvent.scheduledDate)}
                        {activeCalendarEvent.timeLabel
                          ? ` · ${activeCalendarEvent.timeLabel}`
                          : ''}
                      </div>
                      <div>
                        <strong>Venue:</strong> {activeCalendarEvent.venue}
                      </div>
                      <div>
                        <strong>Eligibility:</strong>{' '}
                        {activeCalendarEvent.membershipScope === 'club_only'
                          ? 'Cipher Club Members Only'
                          : 'Open to Members & Non-Members'}{' '}
                        ·{' '}
                        {activeCalendarEvent.audienceScope === 'uceou_only'
                          ? 'UCEOU Students Only'
                          : 'UCEOU & Other Colleges Welcome'}
                      </div>
                    </div>

                    <h3 className="calendar-subhead">Key Activities &amp; Plan</h3>
                    <ul className="activity-bullets">
                      {(activeCalendarEvent.activities || [activeCalendarEvent.summary]).map(
                        (bullet) => (
                          <li key={bullet}>{bullet}</li>
                        )
                      )}
                    </ul>

                    <div className="event-card__tags">
                      {activeCalendarEvent.tags?.map((tag) => (
                        <span key={tag} className="tag-pill">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="event-card__footer">
                      <span className="event-card__seats">
                        Strength: {activeCalendarEvent.seatsTaken} /{' '}
                        {activeCalendarEvent.seatsTotal}
                      </span>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => openModal(activeCalendarEvent)}
                        disabled={
                          activeCalendarEvent.seatsTaken >= activeCalendarEvent.seatsTotal
                        }
                      >
                        {activeCalendarEvent.seatsTaken >= activeCalendarEvent.seatsTotal
                          ? 'Event Full'
                          : 'Register Seat'}
                      </button>
                    </div>
                  </article>
                </div>
              )}

              <div className="card calendar-roadmap-table-card">
                <div className="calendar-roadmap-head">
                  <div>
                    <span className="card__mono-tag">FULL ACADEMIC CYCLE</span>
                    <h2 className="calendar-sheet__month">Monthly Activity Plan Overview</h2>
                  </div>
                </div>
                <div className="table-scroll">
                  <table className="activity-table">
                    <thead>
                      <tr>
                        <th>Month / Date</th>
                        <th>Proposed Event</th>
                        <th>Eligibility &amp; Strength</th>
                        <th>Key Activities</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {events.map((ev) => (
                        <tr
                          key={ev.slug}
                          className={
                            ev.monthKey === selectedMonthKey ? 'activity-table__row--active' : ''
                          }
                        >
                          <td className="activity-table__month">
                            <div>{ev.dateLabel}</div>
                            {ev.scheduledDate && (
                              <span className="activity-table__pinned-date">
                                {formatScheduledDate(ev.scheduledDate)}
                              </span>
                            )}
                          </td>
                          <td>
                            <div className="activity-table__title">{ev.title}</div>
                            <span className="tag-pill tag-pill--crimson">{ev.category}</span>
                          </td>
                          <td className="activity-table__scope">
                            <div>
                              {ev.membershipScope === 'club_only'
                                ? 'Club Members Only'
                                : 'Open to All'}
                            </div>
                            <div>
                              {ev.audienceScope === 'uceou_only'
                                ? 'UCEOU Only'
                                : 'All Colleges'}
                            </div>
                            <div className="activity-table__strength">
                              {ev.seatsTaken}/{ev.seatsTotal} seats
                            </div>
                          </td>
                          <td>
                            <ul className="activity-table__list">
                              {(ev.activities || [ev.summary]).map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn--ghost activity-table__btn"
                              onClick={() => openModal(ev)}
                            >
                              Register
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="events-controls">
                <div className="filter-bar" role="tablist" aria-label="Filter events by category">
                  {CATEGORY_FILTERS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`filter-chip ${category === cat ? 'filter-chip--active' : ''}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="events-status-tabs">
                  {['all', 'upcoming', 'past'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      className={`filter-chip ${statusFilter === st ? 'filter-chip--active' : ''}`}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st === 'all' ? 'All Status' : st === 'upcoming' ? 'Upcoming' : 'Past'}
                    </button>
                  ))}
                </div>
              </div>

              {filteredEvents.length === 0 ? (
                <div className="card">No events match the selected filter.</div>
              ) : (
                <div className="events-grid">
                  {filteredEvents.map((ev) => {
                    const isPast = ev.status === 'past';
                    const remaining = Math.max(0, ev.seatsTotal - ev.seatsTaken);

                    return (
                      <article key={ev.slug} className="card card--accent-top event-card">
                        <div className="event-card__top">
                          <ScopeBadges ev={ev} />
                          <span className={`tag-pill ${isPast ? '' : 'tag-pill--crimson'}`}>
                            {isPast ? 'Completed' : `${remaining} left`}
                          </span>
                        </div>

                        <h2 className="event-card__title">{ev.title}</h2>
                        <p className="card__text">{ev.summary}</p>

                        <ul className="activity-bullets">
                          {(ev.activities || []).map((bullet) => (
                            <li key={bullet}>{bullet}</li>
                          ))}
                        </ul>

                        <div className="event-card__details">
                          <div>
                            <strong>Date:</strong> {formatScheduledDate(ev.scheduledDate)} (
                            {ev.dateLabel})
                            {ev.timeLabel ? ` · ${ev.timeLabel}` : ''}
                          </div>
                          <div>
                            <strong>Venue:</strong> {ev.venue}
                          </div>
                        </div>

                        <div className="event-card__footer">
                          <span className="event-card__seats">
                            Strength: {ev.seatsTaken} / {ev.seatsTotal}
                          </span>
                          {!isPast ? (
                            <button
                              type="button"
                              className="btn btn--primary"
                              onClick={() => openModal(ev)}
                              disabled={remaining === 0}
                            >
                              {remaining === 0 ? 'Full' : 'Register Seat'}
                            </button>
                          ) : (
                            <span className="tag-pill">Archived</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {selectedEvent && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reg-modal-title"
          onClick={closeModal}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-card__head">
              <div>
                <ScopeBadges ev={selectedEvent} />
                <h2 id="reg-modal-title" className="modal-card__title">
                  Register: {selectedEvent.title}
                </h2>
              </div>
              <button
                type="button"
                className="modal-card__close"
                aria-label="Close registration modal"
                onClick={closeModal}
              >
                ×
              </button>
            </div>

            {selectedEvent.membershipScope === 'club_only' && (
              <div className="status-banner status-banner--error">
                <strong>Club Members Only:</strong> Please use the email from your Cipher Club
                membership application (or <Link to="/join">join the club first</Link>).
              </div>
            )}

            {regStatus.text && (
              <div className={`status-banner status-banner--${regStatus.type}`}>
                {regStatus.text}
              </div>
            )}

            <form className="modal-form" onSubmit={handleRegisterSubmit}>
              <div className="inst-toggle" role="group" aria-label="Student institution">
                <button
                  type="button"
                  className={`inst-toggle__btn ${
                    regForm.institutionType === 'uceou' ? 'inst-toggle__btn--active' : ''
                  }`}
                  onClick={() =>
                    setRegForm({ ...regForm, institutionType: 'uceou', collegeName: '' })
                  }
                >
                  UCEOU Student
                </button>
                <button
                  type="button"
                  disabled={selectedEvent.audienceScope === 'uceou_only'}
                  className={`inst-toggle__btn ${
                    regForm.institutionType === 'other_college'
                      ? 'inst-toggle__btn--active'
                      : ''
                  }`}
                  onClick={() =>
                    setRegForm({ ...regForm, institutionType: 'other_college' })
                  }
                >
                  {selectedEvent.audienceScope === 'uceou_only'
                    ? 'Other College (UCEOU Only)'
                    : 'Other College Student'}
                </button>
              </div>

              {regForm.institutionType === 'other_college' && (
                <label className="form-field">
                  <span>College / University Name *</span>
                  <input
                    type="text"
                    required
                    value={regForm.collegeName}
                    onChange={(e) => setRegForm({ ...regForm, collegeName: e.target.value })}
                    placeholder="Enter your college or university name"
                  />
                </label>
              )}

              <label className="form-field">
                <span>Full Name *</span>
                <input
                  type="text"
                  required
                  value={regForm.fullName}
                  onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                  placeholder="Your full name"
                />
              </label>

              <div className="form-row">
                <label className="form-field">
                  <span>
                    {regForm.institutionType === 'uceou'
                      ? 'UCEOU Roll Number *'
                      : 'College Roll / ID Number *'}
                  </span>
                  <input
                    type="text"
                    required
                    value={regForm.rollNumber}
                    onChange={(e) => setRegForm({ ...regForm, rollNumber: e.target.value })}
                    placeholder={
                      regForm.institutionType === 'uceou' ? 'e.g. 1005-23-733-001' : 'Student ID'
                    }
                  />
                </label>

                <label className="form-field">
                  <span>Email *</span>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="you@example.com"
                  />
                </label>
              </div>

              <div className="form-row">
                <label className="form-field">
                  <span>Branch / Department *</span>
                  <input
                    type="text"
                    required
                    value={regForm.branch}
                    onChange={(e) => setRegForm({ ...regForm, branch: e.target.value })}
                    placeholder="e.g. CSE / ECE / IT"
                  />
                </label>

                <label className="form-field">
                  <span>Year of Study *</span>
                  <select
                    value={regForm.yearOfStudy}
                    onChange={(e) => setRegForm({ ...regForm, yearOfStudy: e.target.value })}
                  >
                    <option value="1st Year">1st Year</option>
                    <option value="2nd Year">2nd Year</option>
                    <option value="3rd Year">3rd Year</option>
                    <option value="4th Year">4th Year</option>
                    <option value="PG / Other">PG / Other</option>
                  </select>
                </label>
              </div>

              {activeCollectFields.length > 0 && (
                <div className="custom-fields-box">
                  <div className="custom-fields-box__title">
                    Additional Details (Configured by Tech Sec)
                  </div>
                  {activeCollectFields.map((field) => {
                    const val = regForm.customResponses?.[field.key] || '';
                    const setCustomVal = (nextVal) =>
                      setRegForm((prev) => ({
                        ...prev,
                        customResponses: { ...prev.customResponses, [field.key]: nextVal },
                      }));

                    if (field.type === 'select' && field.options?.length > 0) {
                      return (
                        <label key={field.key} className="form-field">
                          <span>
                            {field.label} {field.required ? '*' : ''}
                          </span>
                          <select
                            required={field.required}
                            value={val}
                            onChange={(e) => setCustomVal(e.target.value)}
                          >
                            <option value="">Select…</option>
                            {field.options.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </label>
                      );
                    }

                    return (
                      <label key={field.key} className="form-field">
                        <span>
                          {field.label} {field.required ? '*' : ''}
                        </span>
                        <input
                          type={field.type || 'text'}
                          required={field.required}
                          value={val}
                          onChange={(e) => setCustomVal(e.target.value)}
                        />
                      </label>
                    );
                  })}
                </div>
              )}

              <div className="modal-form__actions">
                <button type="button" className="btn btn--ghost" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn btn--primary" disabled={submitting}>
                  {submitting ? 'Submitting…' : 'Confirm Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

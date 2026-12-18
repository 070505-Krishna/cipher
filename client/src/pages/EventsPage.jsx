import { useEffect, useState } from 'react';
import { apiRequest, DEFAULT_SITE_SETTINGS, getSiteSettingsCached } from '../lib/api';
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
  const [siteSettings, setSiteSettings] = useState(DEFAULT_SITE_SETTINGS);
  const [pendingNoticeSlug, setPendingNoticeSlug] = useState('');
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
  const [activeFormEvent, setActiveFormEvent] = useState(null);
  const [regFormValues, setRegFormValues] = useState({
    institutionType: 'uceou',
    collegeName: '',
    customResponses: {},
  });
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regStatus, setRegStatus] = useState({ type: '', text: '' });

  useEffect(() => {
    let active = true;

    const loadData = (isInitial = false) => {
      Promise.all([apiRequest('/events'), getSiteSettingsCached()])
        .then(([data, settingsData]) => {
          if (!active) return;
          const list = data.events || [];
          setEvents(list);
          setSiteSettings(settingsData);
          if (isInitial && list.length > 0) {
            const firstUpcoming = list.find((ev) => ev.status !== 'past');
            setSelectedMonthKey(firstUpcoming?.monthKey || list[0].monthKey || '2026-12');
          }
        })
        .catch((err) => {
          if (active && isInitial) setError(err.message);
        })
        .finally(() => {
          if (active && isInitial) setLoading(false);
        });
    };

    loadData(true);
    const onFocus = () => loadData(false);
    window.addEventListener('focus', onFocus);

    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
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
    monthEvents.find((ev) => ev.status !== 'past') ||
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

  const getEventFormUrl = (ev) => {
    if (!ev || ev.status === 'past' || ev.registrationMode === 'website_form') return '';
    return ev.registrationUrl || siteSettings.defaultRegistrationFormUrl || '';
  };

  const getRegistrationState = (ev) => {
    if (!ev) return 'soon';
    if (ev.status === 'past') return 'past';
    if (ev.registrationMode === 'website_form') {
      return ev.registrationOpen ? 'website_open' : 'website_closed';
    }
    return getEventFormUrl(ev) ? 'google_form' : 'soon';
  };

  const openWebsiteForm = (ev) => {
    setActiveFormEvent(ev);
    setRegFormValues({
      institutionType: 'uceou',
      collegeName: '',
      customResponses: {},
    });
    setRegStatus({ type: '', text: '' });
  };

  const handleRegisterClick = (ev) => {
    const state = getRegistrationState(ev);
    if (state === 'google_form') {
      window.open(getEventFormUrl(ev), '_blank', 'noopener,noreferrer');
      return;
    }
    if (state === 'website_open') {
      openWebsiteForm(ev);
      return;
    }
    setPendingNoticeSlug(ev?.slug || '');
  };

  const handleRegFieldChange = (key, value) => {
    setRegFormValues((prev) => ({
      ...prev,
      customResponses: {
        ...prev.customResponses,
        [key]: value,
      },
    }));
  };

  const handleRegCheckboxToggle = (key, option) => {
    setRegFormValues((prev) => {
      const current = Array.isArray(prev.customResponses[key]) ? prev.customResponses[key] : [];
      const next = current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option];
      return {
        ...prev,
        customResponses: { ...prev.customResponses, [key]: next },
      };
    });
  };

  const handleRegImageSelect = (key, file) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setRegStatus({ type: 'error', text: 'Please upload an image under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleRegFieldChange(key, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitWebsiteForm = async (e) => {
    e.preventDefault();
    if (!activeFormEvent) return;
    setRegSubmitting(true);
    setRegStatus({ type: '', text: '' });
    try {
      const resp = regFormValues.customResponses || {};
      const payload = {
        eventSlug: activeFormEvent.slug,
        institutionType: regFormValues.institutionType,
        collegeName:
          regFormValues.institutionType === 'other_college' ? regFormValues.collegeName : '',
        fullName: resp.fullName || '',
        email: resp.email || '',
        rollNumber: resp.rollNumber || '',
        branch: resp.branch || '',
        yearOfStudy: resp.yearOfStudy || '',
        customResponses: resp,
      };
      const res = await apiRequest('/registrations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setEvents((prev) =>
        prev.map((ev) =>
          ev.slug === activeFormEvent.slug
            ? { ...ev, seatsTaken: (ev.seatsTaken || 0) + 1 }
            : ev
        )
      );
      setRegStatus({
        type: 'success',
        text: res.message || 'Registration confirmed!',
      });
    } catch (err) {
      setRegStatus({ type: 'error', text: err.message });
    } finally {
      setRegSubmitting(false);
    }
  };

  const renderRegistrationAction = (ev, btnClass = 'btn btn--primary') => {
    const state = getRegistrationState(ev);
    if (state === 'past') {
      return <span className="tag-pill">Completed</span>;
    }
    if (state === 'google_form') {
      return (
        <a
          href={getEventFormUrl(ev)}
          target="_blank"
          rel="noopener noreferrer"
          className={btnClass}
        >
          Register ↗
        </a>
      );
    }
    if (state === 'website_open') {
      return (
        <button type="button" className={btnClass} onClick={() => openWebsiteForm(ev)}>
          Register
        </button>
      );
    }
    if (state === 'website_closed') {
      return <span className="tag-pill">Registration Closed</span>;
    }
    return (
      <button
        type="button"
        className={btnClass}
        onClick={() => handleRegisterClick(ev)}
        title={pendingNoticeSlug === ev.slug ? 'Registration link coming soon' : 'Register'}
      >
        {pendingNoticeSlug === ev.slug ? 'Link Soon' : 'Register'}
      </button>
    );
  };

  const getRegistrationStatusLabel = (ev) => {
    const state = getRegistrationState(ev);
    if (state === 'past') return 'Completed Event';
    if (state === 'google_form' || state === 'website_open') return 'Registration Open';
    if (state === 'website_closed') return 'Registration Closed';
    if (pendingNoticeSlug === ev.slug) return 'Registration link coming soon';
    return 'Event Registration';
  };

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
              Explore Cipher Club UCEOU&apos;s academic schedule. Whenever an exact event date is
              scheduled, a crimson pin and floating cloud sticky note mark that day on the calendar.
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
                            onClick={() => handleRegisterClick(activeCalendarEvent)}
                            title={
                              getEventFormUrl(activeCalendarEvent)
                                ? 'Click to open registration Google Form'
                                : activeCalendarEvent.title
                            }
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
                                    handleRegisterClick(dayEvent);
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
                          )}.`
                        : 'An exact date pin will appear here once scheduled by the committee.'}
                    </p>
                  </div>

                  <article className="card card--accent-top calendar-event-panel">
                    <div className="event-card__top">
                      <ScopeBadges ev={activeCalendarEvent} />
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
                        {getRegistrationStatusLabel(activeCalendarEvent)}
                      </span>
                      {renderRegistrationAction(activeCalendarEvent, 'btn btn--primary')}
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
                        <th>Eligibility</th>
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
                          </td>
                          <td>
                            <ul className="activity-table__list">
                              {(ev.activities || [ev.summary]).map((item) => (
                                <li key={item}>{item}</li>
                              ))}
                            </ul>
                          </td>
                          <td>
                            {renderRegistrationAction(ev, 'btn btn--ghost activity-table__btn')}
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

                    return (
                      <article key={ev.slug} className="card card--accent-top event-card">
                        <div className="event-card__top">
                          <ScopeBadges ev={ev} />
                          <span className={`tag-pill ${isPast ? '' : 'tag-pill--crimson'}`}>
                            {isPast ? 'Completed' : ev.dateLabel}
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
                            {getRegistrationStatusLabel(ev)}
                          </span>
                          {renderRegistrationAction(ev, 'btn btn--primary')}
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

      {activeFormEvent && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="website-reg-modal-title"
          onClick={() => setActiveFormEvent(null)}
        >
          <div className="modal-card modal-card--wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-card__head">
              <div>
                <span className="card__mono-tag">
                  EVENT REGISTRATION · {activeFormEvent.dateLabel}
                </span>
                <h2 id="website-reg-modal-title" className="modal-card__title">
                  {activeFormEvent.formTitle || activeFormEvent.title}
                </h2>
                <p className="field-helper-text" style={{ marginTop: '0.35rem' }}>
                  {activeFormEvent.formDescription || activeFormEvent.summary}
                </p>
              </div>
              <button
                type="button"
                className="modal-card__close"
                aria-label="Close registration form"
                onClick={() => setActiveFormEvent(null)}
              >
                ×
              </button>
            </div>

            {regStatus.text && (
              <div className={`status-banner status-banner--${regStatus.type}`}>
                {regStatus.text}
              </div>
            )}

            {regStatus.type === 'success' ? (
              <div className="modal-form__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => setActiveFormEvent(null)}
                >
                  Done
                </button>
              </div>
            ) : (
              <form className="modal-form" onSubmit={handleSubmitWebsiteForm}>
                {activeFormEvent.paymentEnabled && (
                  <div className="payment-qr-box">
                    <div className="payment-qr-box__info">
                      <span className="tag-pill tag-pill--crimson">
                        FEE {activeFormEvent.paymentAmount || 'PAYMENT REQUIRED'}
                      </span>
                      <h4>Scan &amp; Pay Before Submitting</h4>
                      <p className="field-helper-text">
                        {activeFormEvent.paymentInstructions ||
                          'Scan the QR code, complete payment, and upload your payment success screenshot below.'}
                      </p>
                    </div>
                    {activeFormEvent.paymentQrUrl && (
                      <img
                        src={activeFormEvent.paymentQrUrl}
                        alt="Event Payment QR"
                        className="payment-qr-box__img"
                      />
                    )}
                  </div>
                )}

                {(activeFormEvent.collectFields || [])
                  .filter((f) => f.enabled !== false)
                  .map((field) => {
                    const val = regFormValues.customResponses[field.key];
                    if (field.key === 'collegeName') {
                      const uceouOnly = activeFormEvent.audienceScope === 'uceou_only';
                      return (
                        <div key={field.key} className="form-field">
                          <span>
                            {field.label} {field.required ? '*' : ''}
                          </span>
                          {field.description && (
                            <span className="field-helper-text">{field.description}</span>
                          )}
                          <div className="inst-toggle">
                            <button
                              type="button"
                              className={`inst-toggle__btn ${
                                regFormValues.institutionType === 'uceou'
                                  ? 'inst-toggle__btn--active'
                                  : ''
                              }`}
                              onClick={() =>
                                setRegFormValues((prev) => ({ ...prev, institutionType: 'uceou' }))
                              }
                            >
                              OUCE (Osmania Univ.)
                            </button>
                            <button
                              type="button"
                              disabled={uceouOnly}
                              className={`inst-toggle__btn ${
                                regFormValues.institutionType === 'other_college'
                                  ? 'inst-toggle__btn--active'
                                  : ''
                              }`}
                              onClick={() =>
                                setRegFormValues((prev) => ({
                                  ...prev,
                                  institutionType: 'other_college',
                                }))
                              }
                            >
                              {uceouOnly ? 'OUCE Only Event' : 'Other College'}
                            </button>
                          </div>
                          {regFormValues.institutionType === 'other_college' && (
                            <input
                              type="text"
                              required={Boolean(field.required)}
                              value={regFormValues.collegeName}
                              onChange={(e) =>
                                setRegFormValues((prev) => ({
                                  ...prev,
                                  collegeName: e.target.value,
                                }))
                              }
                              placeholder="Enter your college / university name"
                              style={{ marginTop: '0.45rem' }}
                            />
                          )}
                        </div>
                      );
                    }

                    return (
                      <div key={field.key} className="form-field">
                        <label htmlFor={`reg-field-${field.key}`}>
                          {field.label} {field.required ? '*' : ''}
                        </label>
                        {field.description && (
                          <span className="field-helper-text">{field.description}</span>
                        )}

                        {field.type === 'textarea' ? (
                          <textarea
                            id={`reg-field-${field.key}`}
                            rows={3}
                            required={Boolean(field.required)}
                            value={val || ''}
                            onChange={(e) => handleRegFieldChange(field.key, e.target.value)}
                          />
                        ) : field.type === 'select' ? (
                          <select
                            id={`reg-field-${field.key}`}
                            required={Boolean(field.required)}
                            value={val || ''}
                            onChange={(e) => handleRegFieldChange(field.key, e.target.value)}
                          >
                            <option value="">Select an option…</option>
                            {(field.options || []).map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.type === 'radio' ? (
                          <div className="reg-choice-list">
                            {(field.options || []).map((opt) => (
                              <label key={opt} className="reg-choice-item">
                                <input
                                  type="radio"
                                  name={`reg-radio-${field.key}`}
                                  required={Boolean(field.required)}
                                  checked={val === opt}
                                  onChange={() => handleRegFieldChange(field.key, opt)}
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        ) : field.type === 'checkbox' ? (
                          <div className="reg-choice-list">
                            {(field.options || []).map((opt) => {
                              const selected = Array.isArray(val) && val.includes(opt);
                              return (
                                <label key={opt} className="reg-choice-item">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => handleRegCheckboxToggle(field.key, opt)}
                                  />
                                  <span>{opt}</span>
                                </label>
                              );
                            })}
                          </div>
                        ) : field.type === 'image' ? (
                          <div className="reg-image-upload">
                            <input
                              id={`reg-field-${field.key}`}
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              required={Boolean(field.required) && !val}
                              onChange={(e) =>
                                handleRegImageSelect(field.key, e.target.files?.[0])
                              }
                            />
                            {val && (
                              <img
                                src={val}
                                alt={`${field.label} preview`}
                                className="reg-upload-preview"
                              />
                            )}
                          </div>
                        ) : (
                          <input
                            id={`reg-field-${field.key}`}
                            type={
                              ['number', 'email', 'tel', 'date', 'url'].includes(field.type)
                                ? field.type
                                : 'text'
                            }
                            required={Boolean(field.required)}
                            value={val || ''}
                            onChange={(e) => handleRegFieldChange(field.key, e.target.value)}
                          />
                        )}
                      </div>
                    );
                  })}

                <div className="modal-form__actions">
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => setActiveFormEvent(null)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn--primary" disabled={regSubmitting}>
                    {regSubmitting ? 'Submitting…' : 'Submit Registration'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

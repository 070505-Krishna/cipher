import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import './PortalPage.css';

const MEMBER_TOKEN_KEY = 'cipher_member_token_v2';
const COMMITTEE_TOKEN_KEY = 'cipher_committee_token_v2';

const OFFICER_ROLES = [
  'President',
  'Vice President',
  'General Secretary',
  'Technical Secretary',
  'Treasurer',
  'Faculty Coordinator',
];

const EVENT_CATEGORIES = [
  'Inauguration',
  'Guest Session',
  'Hackathon',
  'Workshop',
  'College Fest',
  'SOC Simulation',
  'CTF',
  'Project Showcase',
];

const SECURITY_TRACKS = [
  'Web & API Exploitation',
  'Cryptography & Steganography',
  'Reverse Engineering & Pwn',
  'Digital Forensics & OSINT',
  'Blue Team & Network Defense',
  'Cloud & AI Security',
];

const EMPTY_NEW_EVENT = {
  title: '',
  category: 'Workshop',
  status: 'upcoming',
  scheduledDate: '2027-02-20',
  monthKey: '2027-02',
  dateLabel: 'February 2027',
  timeLabel: '2:00 PM – 5:00 PM IST',
  venue: 'AV Lab, Main Building, OUCE',
  summary: '',
  activitiesText: '',
  membershipScope: 'open',
  audienceScope: 'all_colleges',
  seatsTotal: 100,
  collectFields: [
    { key: 'phone', label: 'Phone / WhatsApp Number', type: 'tel', required: true, enabled: true, options: [] },
    { key: 'github', label: 'GitHub / Handle', type: 'text', required: false, enabled: true, options: [] },
  ],
};

function toEditableEvent(ev) {
  return {
    slug: ev.slug,
    title: ev.title || '',
    category: ev.category || 'Workshop',
    status: ev.status || 'upcoming',
    scheduledDate: ev.scheduledDate || '',
    monthKey: ev.monthKey || '2026-12',
    dateLabel: ev.dateLabel || '',
    timeLabel: ev.timeLabel || '',
    venue: ev.venue || '',
    summary: ev.summary || '',
    activitiesText: (ev.activities || []).join('\n'),
    membershipScope: ev.membershipScope || 'open',
    audienceScope: ev.audienceScope || 'all_colleges',
    seatsTotal: ev.seatsTotal || 100,
    collectFields: structuredClone(ev.collectFields || []),
  };
}

export default function PortalPage() {
  const [portalMode, setPortalMode] = useState('committee');

  // Member Portal state
  const [memberCreds, setMemberCreds] = useState({ identifier: '', password: '' });
  const [memberToken, setMemberToken] = useState('');
  const [memberSession, setMemberSession] = useState(null);
  const [memberErr, setMemberErr] = useState('');
  const [memberMsg, setMemberMsg] = useState({ type: '', text: '' });
  const [memberBusy, setMemberBusy] = useState(false);
  const [profileDraft, setProfileDraft] = useState({
    phone: '',
    githubOrHandle: '',
    preferredTrack: 'Web & API Exploitation',
    experienceLevel: 'Beginner',
    newPassword: '',
  });

  // Committee Portal state
  const [committeeAuth, setCommitteeAuth] = useState({ userId: '', password: '' });
  const [committeeToken, setCommitteeToken] = useState('');
  const [officer, setOfficer] = useState(null);
  const [committeeErr, setCommitteeErr] = useState('');
  const [committeeTab, setCommitteeTab] = useState('events');

  const [events, setEvents] = useState([]);
  const [editingSlug, setEditingSlug] = useState('');
  const [eventDraft, setEventDraft] = useState(EMPTY_NEW_EVENT);
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [eventSaveMsg, setEventSaveMsg] = useState({ type: '', text: '' });
  const [newFieldDraft, setNewFieldDraft] = useState({
    label: '',
    type: 'text',
    required: false,
    optionsText: '',
  });

  const [registrations, setRegistrations] = useState([]);
  const [regFilterSlug, setRegFilterSlug] = useState('all');
  const [regSearch, setRegSearch] = useState('');
  const [applications, setApplications] = useState([]);
  const [appStatusFilter, setAppStatusFilter] = useState('all');
  const [announcements, setAnnouncements] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [galleryItems, setGalleryItems] = useState([]);
  const [ctfChallenges, setCtfChallenges] = useState([]);
  const [execAccounts, setExecAccounts] = useState([]);
  const [auditLog, setAuditLog] = useState([]);

  const [ctfDraft, setCtfDraft] = useState({
    title: '',
    category: 'Cryptography',
    difficulty: 'Easy',
    points: 100,
    prompt: '',
    hint: '',
    flag: '',
  });
  const [ctfMsg, setCtfMsg] = useState({ type: '', text: '' });
  const [galleryDraft, setGalleryDraft] = useState({
    title: '',
    category: 'Events & Talks',
    dateLabel: '',
    caption: '',
    imageUrl: '',
  });
  const [noticeDraft, setNoticeDraft] = useState({
    title: '',
    badge: 'NOTICE',
    dateLabel: 'Active Notice',
    summary: '',
    pinned: true,
  });
  const [newTeamMember, setNewTeamMember] = useState({
    name: '',
    role: '',
    group: 'operations',
    track: '',
    department: 'OUCE',
    bio: '',
  });
  const [newExecDraft, setNewExecDraft] = useState({
    userId: '',
    name: '',
    role: 'Vice President',
    password: '',
  });
  const [ownPassDraft, setOwnPassDraft] = useState({
    currentPassword: '',
    newPassword: '',
  });
  const [accountMsg, setAccountMsg] = useState({ type: '', text: '' });
  const [communityMsg, setCommunityMsg] = useState('');

  const refreshEvents = useCallback(async () => {
    const d = await apiRequest('/events');
    const list = d.events || [];
    setEvents(list);
    if (list.length > 0 && !editingSlug) {
      setEditingSlug(list[0].slug);
      setEventDraft(toEditableEvent(list[0]));
    }
  }, [editingSlug]);

  useEffect(() => {
    refreshEvents().catch(() => {});
  }, [refreshEvents]);

  const loadCommitteeData = useCallback(async (tokenVal) => {
    const headers = { Authorization: `Bearer ${tokenVal}` };
    const [meRes, regsRes, appsRes, teamRes, annRes, galRes, ctfRes, accRes] =
      await Promise.all([
        apiRequest('/committee/me', { headers }),
        apiRequest('/committee/registrations', { headers }),
        apiRequest('/committee/applications', { headers }),
        apiRequest('/team'),
        apiRequest('/announcements'),
        apiRequest('/gallery'),
        apiRequest('/committee/ctf', { headers }),
        apiRequest('/committee/accounts', { headers }),
      ]);
    setOfficer(meRes.officer);
    setRegistrations(regsRes.registrations || []);
    setApplications(appsRes.applications || []);
    setTeamMembers(teamRes.members || []);
    setAnnouncements(annRes.announcements || []);
    setGalleryItems(galRes.items || []);
    setCtfChallenges(ctfRes.challenges || []);
    setExecAccounts(accRes.accounts || []);
    setAuditLog(accRes.auditLog || []);
  }, []);

  // Restore saved Bearer sessions
  useEffect(() => {
    try {
      const savedMemberToken = sessionStorage.getItem(MEMBER_TOKEN_KEY);
      if (savedMemberToken) {
        apiRequest('/member/me', {
          headers: { Authorization: `Bearer ${savedMemberToken}` },
        })
          .then((data) => {
            setMemberToken(savedMemberToken);
            setMemberSession(data);
            setProfileDraft({
              phone: data.member.phone || '',
              githubOrHandle: data.member.githubOrHandle || '',
              preferredTrack: data.member.preferredTrack || SECURITY_TRACKS[0],
              experienceLevel: data.member.experienceLevel || 'Beginner',
              newPassword: '',
            });
          })
          .catch(() => sessionStorage.removeItem(MEMBER_TOKEN_KEY));
      }

      const savedCommitteeToken = sessionStorage.getItem(COMMITTEE_TOKEN_KEY);
      if (savedCommitteeToken) {
        setCommitteeToken(savedCommitteeToken);
        loadCommitteeData(savedCommitteeToken).catch(() => {
          sessionStorage.removeItem(COMMITTEE_TOKEN_KEY);
          setCommitteeToken('');
          setOfficer(null);
        });
      }
    } catch {
      // Ignore storage access errors
    }
  }, [loadCommitteeData]);

  const committeeHeaders = () => ({
    Authorization: `Bearer ${committeeToken}`,
  });

  const memberHeaders = () => ({
    Authorization: `Bearer ${memberToken}`,
  });

  const handleMemberLogin = async (e) => {
    e.preventDefault();
    setMemberBusy(true);
    setMemberErr('');
    setMemberMsg({ type: '', text: '' });
    try {
      const data = await apiRequest('/member/login', {
        method: 'POST',
        body: JSON.stringify(memberCreds),
      });
      setMemberToken(data.token);
      setMemberSession({ member: data.member, registrations: data.registrations });
      setProfileDraft({
        phone: data.member.phone || '',
        githubOrHandle: data.member.githubOrHandle || '',
        preferredTrack: data.member.preferredTrack || SECURITY_TRACKS[0],
        experienceLevel: data.member.experienceLevel || 'Beginner',
        newPassword: '',
      });
      sessionStorage.setItem(MEMBER_TOKEN_KEY, data.token);
    } catch (err) {
      setMemberErr(err.message);
    } finally {
      setMemberBusy(false);
    }
  };

  const handleMemberLogout = () => {
    setMemberSession(null);
    setMemberToken('');
    sessionStorage.removeItem(MEMBER_TOKEN_KEY);
  };

  const handleSaveMemberProfile = async (e) => {
    e.preventDefault();
    if (!memberSession?.member) return;
    setMemberMsg({ type: '', text: '' });
    try {
      const payload = {
        phone: profileDraft.phone,
        githubOrHandle: profileDraft.githubOrHandle,
        preferredTrack: profileDraft.preferredTrack,
        experienceLevel: profileDraft.experienceLevel,
      };
      if (profileDraft.newPassword.trim()) {
        payload.newPassword = profileDraft.newPassword.trim();
      }
      const res = await apiRequest('/member/profile', {
        method: 'PATCH',
        headers: memberHeaders(),
        body: JSON.stringify(payload),
      });
      setMemberSession((prev) => ({ ...prev, member: res.member }));
      setProfileDraft((prev) => ({ ...prev, newPassword: '' }));
      setMemberMsg({ type: 'success', text: res.message });
    } catch (err) {
      setMemberMsg({ type: 'error', text: err.message });
    }
  };

  const handleMemberQuickRsvp = async (ev) => {
    if (!memberSession?.member) return;
    setMemberMsg({ type: '', text: '' });
    const m = memberSession.member;
    try {
      const res = await apiRequest('/registrations', {
        method: 'POST',
        body: JSON.stringify({
          eventSlug: ev.slug,
          fullName: m.fullName,
          institutionType: 'uceou',
          rollNumber: m.rollNumber,
          email: m.email,
          branch: m.branch,
          yearOfStudy: m.yearOfStudy,
          customResponses: {
            phone: m.phone || '',
            github: m.githubOrHandle || '',
          },
        }),
      });
      setMemberSession((prev) => ({
        ...prev,
        registrations: [res.registration, ...prev.registrations],
      }));
      await refreshEvents();
      setMemberMsg({ type: 'success', text: `RSVP confirmed for ${ev.title}.` });
    } catch (err) {
      setMemberMsg({ type: 'error', text: err.message });
    }
  };

  const handleCancelMemberRsvp = async (eventSlug) => {
    if (!memberSession?.member) return;
    setMemberMsg({ type: '', text: '' });
    try {
      await apiRequest(`/member/registrations/${eventSlug}`, {
        method: 'DELETE',
        headers: memberHeaders(),
      });
      setMemberSession((prev) => ({
        ...prev,
        registrations: prev.registrations.filter((r) => r.eventSlug !== eventSlug),
      }));
      await refreshEvents();
      setMemberMsg({ type: 'success', text: 'Event registration cancelled.' });
    } catch (err) {
      setMemberMsg({ type: 'error', text: err.message });
    }
  };

  const handleCommitteeLogin = async (e) => {
    e.preventDefault();
    setCommitteeErr('');
    try {
      const res = await apiRequest('/committee/login', {
        method: 'POST',
        body: JSON.stringify(committeeAuth),
      });
      setCommitteeToken(res.token);
      setOfficer(res.officer);
      sessionStorage.setItem(COMMITTEE_TOKEN_KEY, res.token);
      await loadCommitteeData(res.token);
    } catch (err) {
      setCommitteeErr(err.message);
    }
  };

  const handleCommitteeLogout = () => {
    setOfficer(null);
    setCommitteeToken('');
    sessionStorage.removeItem(COMMITTEE_TOKEN_KEY);
  };

  const selectEventForEdit = (slug) => {
    const found = events.find((e) => e.slug === slug);
    if (!found) return;
    setIsCreatingEvent(false);
    setEditingSlug(slug);
    setEventDraft(toEditableEvent(found));
    setEventSaveMsg({ type: '', text: '' });
  };

  const startNewEvent = () => {
    setIsCreatingEvent(true);
    setEditingSlug('');
    setEventDraft(structuredClone(EMPTY_NEW_EVENT));
    setEventSaveMsg({ type: '', text: '' });
  };

  const toggleCollectField = (idx, prop) => {
    setEventDraft((prev) => {
      const next = structuredClone(prev.collectFields);
      next[idx][prop] = !next[idx][prop];
      return { ...prev, collectFields: next };
    });
  };

  const removeCollectField = (idx) => {
    setEventDraft((prev) => ({
      ...prev,
      collectFields: prev.collectFields.filter((_, i) => i !== idx),
    }));
  };

  const addCustomCollectField = () => {
    if (!newFieldDraft.label.trim()) return;
    const key = newFieldDraft.label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    const options =
      newFieldDraft.type === 'select'
        ? newFieldDraft.optionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
    setEventDraft((prev) => ({
      ...prev,
      collectFields: [
        ...prev.collectFields,
        {
          key,
          label: newFieldDraft.label.trim(),
          type: newFieldDraft.type,
          required: newFieldDraft.required,
          enabled: true,
          options,
        },
      ],
    }));
    setNewFieldDraft({ label: '', type: 'text', required: false, optionsText: '' });
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setEventSaveMsg({ type: '', text: '' });

    const payload = {
      title: eventDraft.title,
      category: eventDraft.category,
      status: eventDraft.status,
      scheduledDate: eventDraft.scheduledDate,
      monthKey: eventDraft.scheduledDate
        ? eventDraft.scheduledDate.slice(0, 7)
        : eventDraft.monthKey,
      dateLabel: eventDraft.dateLabel,
      timeLabel: eventDraft.timeLabel,
      venue: eventDraft.venue,
      summary: eventDraft.summary,
      activities: eventDraft.activitiesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      membershipScope: eventDraft.membershipScope,
      audienceScope: eventDraft.audienceScope,
      seatsTotal: Number(eventDraft.seatsTotal),
      collectFields: eventDraft.collectFields,
    };

    try {
      if (isCreatingEvent) {
        const res = await apiRequest('/committee/events', {
          method: 'POST',
          headers: committeeHeaders(),
          body: JSON.stringify(payload),
        });
        setEvents((prev) => [...prev, res.event]);
        setIsCreatingEvent(false);
        setEditingSlug(res.event.slug);
        setEventDraft(toEditableEvent(res.event));
        setEventSaveMsg({
          type: 'success',
          text: 'New event created & pinned on the Events Calendar.',
        });
      } else {
        const res = await apiRequest(`/committee/events/${editingSlug}`, {
          method: 'PATCH',
          headers: committeeHeaders(),
          body: JSON.stringify(payload),
        });
        setEvents((prev) =>
          prev.map((ev) => (ev.slug === editingSlug ? res.event : ev))
        );
        setEventDraft(toEditableEvent(res.event));
        setEventSaveMsg({
          type: 'success',
          text: 'Event updated! Pinned date, eligibility, strength, and registration fields are live.',
        });
      }
    } catch (err) {
      setEventSaveMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteEvent = async (slug) => {
    if (!slug) return;
    setEventSaveMsg({ type: '', text: '' });
    try {
      await apiRequest(`/committee/events/${slug}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      const remaining = events.filter((e) => e.slug !== slug);
      setEvents(remaining);
      if (remaining.length > 0) {
        setEditingSlug(remaining[0].slug);
        setEventDraft(toEditableEvent(remaining[0]));
      } else {
        startNewEvent();
      }
      setEventSaveMsg({ type: 'success', text: 'Event removed from calendar.' });
    } catch (err) {
      setEventSaveMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleCheckin = async (reg) => {
    try {
      const res = await apiRequest(`/committee/registrations/${reg._id}/checkin`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({ checkedIn: !reg.checkedIn }),
      });
      setRegistrations((prev) =>
        prev.map((r) => (r._id === reg._id ? res.registration : r))
      );
    } catch {
      // Ignore transient errors
    }
  };

  const handleUpdateApplicationStatus = async (id, status) => {
    try {
      const res = await apiRequest(`/committee/applications/${id}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({ status }),
      });
      setApplications((prev) =>
        prev.map((a) => (a._id === id ? res.application : a))
      );
    } catch {
      // Ignore transient errors
    }
  };

  const handlePostAnnouncement = async (e) => {
    e.preventDefault();
    setCommunityMsg('');
    try {
      const res = await apiRequest('/committee/announcements', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(noticeDraft),
      });
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setNoticeDraft({
        title: '',
        badge: 'NOTICE',
        dateLabel: 'Active Notice',
        summary: '',
        pinned: true,
      });
      setCommunityMsg('Bulletin notice published.');
    } catch (err) {
      setCommunityMsg(err.message);
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    try {
      await apiRequest(`/committee/announcements/${id}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setAnnouncements((prev) => prev.filter((a) => a._id !== id));
    } catch {
      // Ignore
    }
  };

  const handleUpdateTeamSlot = async (member) => {
    setCommunityMsg('');
    try {
      const res = await apiRequest(`/committee/team/${member.order}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({
          name: member.name,
          role: member.role,
          group: member.group,
          department: member.department,
          track: member.track,
          bio: member.bio,
          github: member.github,
          linkedin: member.linkedin,
        }),
      });
      setTeamMembers((prev) =>
        prev.map((m) => (m.order === member.order ? res.member : m))
      );
      setCommunityMsg(`Updated ${res.member.role} on Team directory.`);
    } catch (err) {
      setCommunityMsg(err.message);
    }
  };

  const handleAddTeamMember = async (e) => {
    e.preventDefault();
    setCommunityMsg('');
    try {
      const res = await apiRequest('/committee/team', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(newTeamMember),
      });
      setTeamMembers((prev) => [...prev, res.member]);
      setNewTeamMember({
        name: '',
        role: '',
        group: 'operations',
        track: '',
        department: 'OUCE',
        bio: '',
      });
      setCommunityMsg(`Added ${res.member.name} (${res.member.role}) to Team directory.`);
    } catch (err) {
      setCommunityMsg(err.message);
    }
  };

  const handleDeleteTeamMember = async (order) => {
    setCommunityMsg('');
    try {
      await apiRequest(`/committee/team/${order}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setTeamMembers((prev) => prev.filter((m) => m.order !== order));
      setCommunityMsg('Removed member from Team directory.');
    } catch (err) {
      setCommunityMsg(err.message);
    }
  };

  const handleCreateCtfChallenge = async (e) => {
    e.preventDefault();
    setCtfMsg({ type: '', text: '' });
    try {
      const res = await apiRequest('/committee/ctf', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(ctfDraft),
      });
      setCtfChallenges((prev) => [...prev, res.challenge]);
      setCtfDraft({
        title: '',
        category: 'Cryptography',
        difficulty: 'Easy',
        points: 100,
        prompt: '',
        hint: '',
        flag: '',
      });
      setCtfMsg({ type: 'success', text: res.message });
    } catch (err) {
      setCtfMsg({ type: 'error', text: err.message });
    }
  };

  const handleDeleteCtfChallenge = async (id) => {
    setCtfMsg({ type: '', text: '' });
    try {
      await apiRequest(`/committee/ctf/${id}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setCtfChallenges((prev) => prev.filter((c) => c.id !== id));
      setCtfMsg({ type: 'success', text: 'CTF challenge removed.' });
    } catch (err) {
      setCtfMsg({ type: 'error', text: err.message });
    }
  };

  const handleGalleryFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setGalleryDraft((prev) => ({ ...prev, imageUrl: reader.result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddGalleryItem = async (e) => {
    e.preventDefault();
    setCommunityMsg('');
    try {
      const res = await apiRequest('/committee/gallery', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(galleryDraft),
      });
      setGalleryItems((prev) => [res.item, ...prev]);
      setGalleryDraft({
        title: '',
        category: 'Events & Talks',
        dateLabel: '',
        caption: '',
        imageUrl: '',
      });
      setCommunityMsg('Photo added to Gallery page.');
    } catch (err) {
      setCommunityMsg(err.message);
    }
  };

  const handleDeleteGalleryItem = async (id) => {
    try {
      await apiRequest(`/committee/gallery/${id}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setGalleryItems((prev) => prev.filter((g) => g._id !== id));
    } catch {
      // Ignore
    }
  };

  const handleCreateExecutiveAccount = async (e) => {
    e.preventDefault();
    setAccountMsg({ type: '', text: '' });
    try {
      const res = await apiRequest('/committee/accounts', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(newExecDraft),
      });
      setExecAccounts((prev) => [...prev, res.account]);
      setNewExecDraft({ userId: '', name: '', role: 'Technical Head', password: '' });
      setAccountMsg({ type: 'success', text: res.message });
    } catch (err) {
      setAccountMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleExecActive = async (acc) => {
    setAccountMsg({ type: '', text: '' });
    try {
      const res = await apiRequest(`/committee/accounts/${encodeURIComponent(acc.userId)}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({ active: !acc.active }),
      });
      setExecAccounts((prev) =>
        prev.map((a) => (a.userId === acc.userId ? res.account : a))
      );
    } catch (err) {
      setAccountMsg({ type: 'error', text: err.message });
    }
  };

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setAccountMsg({ type: '', text: '' });
    try {
      const res = await apiRequest('/committee/change-password', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(ownPassDraft),
      });
      setOwnPassDraft({ currentPassword: '', newPassword: '' });
      setAccountMsg({ type: 'success', text: res.message });
    } catch (err) {
      setAccountMsg({ type: 'error', text: err.message });
    }
  };

  const visibleRegistrations = registrations.filter((r) => {
    if (regFilterSlug !== 'all' && r.eventSlug !== regFilterSlug) return false;
    if (regSearch.trim()) {
      const q = regSearch.toLowerCase();
      return (
        r.fullName?.toLowerCase().includes(q) ||
        r.email?.toLowerCase().includes(q) ||
        r.collegeName?.toLowerCase().includes(q) ||
        r.rollNumber?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visibleApplications =
    appStatusFilter === 'all'
      ? applications
      : applications.filter((a) => a.status === appStatusFilter);

  const exportRegistrationsCsv = () => {
    const header = [
      'Event',
      'Full Name',
      'Institution',
      'College Name',
      'Roll Number',
      'Email',
      'Branch',
      'Year',
      'Checked In',
      'Custom Responses',
    ];
    const rows = visibleRegistrations.map((r) => [
      r.eventTitle,
      r.fullName,
      r.institutionType,
      r.collegeName,
      r.rollNumber,
      r.email,
      r.branch,
      r.yearOfStudy,
      r.checkedIn ? 'Yes' : 'No',
      JSON.stringify(r.customResponses || {}),
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cipher-club-registrations.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const registeredEventSlugs = new Set(
    (memberSession?.registrations || []).map((r) => r.eventSlug)
  );

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container portal-head-row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              CIPHER CLUB PORTALS · OUCE
            </div>
            <h1 className="page-title">
              EXECUTIVE &amp;{' '}
              <span className="page-title__accent">MEMBER PORTALS.</span>
            </h1>
            <p className="page-lead">
              Authenticated ID &amp; password portals for club executives and members to manage
              events, calendar pins, CTF challenges, gallery uploads, attendance check-ins, and
              applications.
            </p>
          </div>

          <div className="view-switch" role="tablist" aria-label="Switch portal">
            <button
              type="button"
              className={`view-switch__btn ${
                portalMode === 'committee' ? 'view-switch__btn--active' : ''
              }`}
              onClick={() => setPortalMode('committee')}
            >
              Executive Portal
            </button>
            <button
              type="button"
              className={`view-switch__btn ${
                portalMode === 'member' ? 'view-switch__btn--active' : ''
              }`}
              onClick={() => setPortalMode('member')}
            >
              Member Portal
            </button>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {portalMode === 'member' ? (
            !memberSession ? (
              <div className="portal-auth-grid">
                <div className="card card--accent-top">
                  <span className="card__mono-tag">MEMBER SIGN IN</span>
                  <h2 className="portal-card-title">Member Portal Login</h2>
                  <p className="card__text portal-auth-sub">
                    Applied via <Link to="/join">Join Club</Link>? Sign in using your registered
                    Email (or Roll Number) and your portal password.
                  </p>

                  {memberErr && (
                    <div className="status-banner status-banner--error">{memberErr}</div>
                  )}

                  <form className="portal-form" onSubmit={handleMemberLogin}>
                    <label className="form-field">
                      <span>Email or Roll Number *</span>
                      <input
                        type="text"
                        required
                        value={memberCreds.identifier}
                        onChange={(e) =>
                          setMemberCreds({ ...memberCreds, identifier: e.target.value })
                        }
                        placeholder="you@example.com or Roll No."
                      />
                    </label>
                    <label className="form-field">
                      <span>Password *</span>
                      <input
                        type="password"
                        required
                        value={memberCreds.password}
                        onChange={(e) =>
                          setMemberCreds({ ...memberCreds, password: e.target.value })
                        }
                        placeholder="Enter your password"
                      />
                    </label>
                    <div className="portal-auth-actions">
                      <button type="submit" className="btn btn--primary" disabled={memberBusy}>
                        {memberBusy ? 'Signing In…' : 'Sign In to Member Portal'}
                      </button>
                    </div>
                  </form>
                </div>

                <div className="card">
                  <span className="card__mono-tag">NEW TO CIPHER CLUB?</span>
                  <h2 className="portal-card-title">Join OUCE Cyber Wings</h2>
                  <p className="card__text">
                    Create your membership account on the Join page with your Roll Number,
                    preferred security track, and portal password to unlock Club-Only labs and
                    one-click event RSVPs.
                  </p>
                  <div className="portal-auth-actions">
                    <Link to="/join" className="btn btn--dark">
                      Create Membership Account →
                    </Link>
                  </div>
                </div>
              </div>
            ) : (
              <div className="portal-dashboard">
                <div className="card portal-welcome-bar">
                  <div>
                    <span className="tag-pill tag-pill--crimson">
                      MEMBERSHIP: {memberSession.member.status.toUpperCase()}
                    </span>
                    <h2 className="portal-card-title">
                      Welcome, {memberSession.member.fullName}
                    </h2>
                    <p className="card__text">
                      {memberSession.member.rollNumber} · {memberSession.member.branch} (
                      {memberSession.member.yearOfStudy}) · Wing:{' '}
                      <strong>{memberSession.member.preferredTrack}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={handleMemberLogout}
                  >
                    Sign Out
                  </button>
                </div>

                {memberMsg.text && (
                  <div className={`status-banner status-banner--${memberMsg.type}`}>
                    {memberMsg.text}
                  </div>
                )}

                <div className="portal-two-col">
                  <div className="card">
                    <span className="card__mono-tag">MY EVENT REGISTRATIONS</span>
                    <h3 className="portal-sub-title">
                      Registered Sessions ({memberSession.registrations.length})
                    </h3>
                    {memberSession.registrations.length === 0 ? (
                      <p className="card__text">
                        You haven&apos;t registered for any events yet. Use Quick RSVP below or
                        visit <Link to="/events" className="portal-link">Events Calendar</Link>.
                      </p>
                    ) : (
                      <div className="portal-list">
                        {memberSession.registrations.map((reg) => (
                          <div key={reg._id} className="portal-list-item">
                            <div>
                              <strong>{reg.eventTitle}</strong>
                              <div className="portal-mini-meta">
                                {reg.collegeName} · {reg.branch}{' '}
                                {reg.checkedIn ? '· Checked In' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleCancelMemberRsvp(reg.eventSlug)}
                            >
                              Cancel RSVP
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <form className="card" onSubmit={handleSaveMemberProfile}>
                    <span className="card__mono-tag">MEMBER PROFILE &amp; SECURITY</span>
                    <h3 className="portal-sub-title">Update Wing, Contact &amp; Password</h3>
                    <div className="portal-form">
                      <label className="form-field">
                        <span>Preferred Security Wing</span>
                        <select
                          value={profileDraft.preferredTrack}
                          onChange={(e) =>
                            setProfileDraft({ ...profileDraft, preferredTrack: e.target.value })
                          }
                        >
                          {SECURITY_TRACKS.map((tr) => (
                            <option key={tr} value={tr}>
                              {tr}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="portal-two-col">
                        <label className="form-field">
                          <span>Phone / WhatsApp</span>
                          <input
                            type="tel"
                            value={profileDraft.phone}
                            onChange={(e) =>
                              setProfileDraft({ ...profileDraft, phone: e.target.value })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>Experience Level</span>
                          <select
                            value={profileDraft.experienceLevel}
                            onChange={(e) =>
                              setProfileDraft({
                                ...profileDraft,
                                experienceLevel: e.target.value,
                              })
                            }
                          >
                            <option value="Beginner">Beginner</option>
                            <option value="Intermediate">Intermediate</option>
                            <option value="Competitive">Competitive</option>
                          </select>
                        </label>
                      </div>
                      <div className="portal-two-col">
                        <label className="form-field">
                          <span>GitHub / CTFtime Handle</span>
                          <input
                            type="text"
                            value={profileDraft.githubOrHandle}
                            onChange={(e) =>
                              setProfileDraft({ ...profileDraft, githubOrHandle: e.target.value })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>New Password (Optional)</span>
                          <input
                            type="password"
                            minLength={6}
                            value={profileDraft.newPassword}
                            onChange={(e) =>
                              setProfileDraft({ ...profileDraft, newPassword: e.target.value })
                            }
                            placeholder="Leave blank to keep current"
                          />
                        </label>
                      </div>
                      <button type="submit" className="btn btn--primary">
                        Save Profile Changes
                      </button>
                    </div>
                  </form>
                </div>

                <div className="card">
                  <span className="card__mono-tag">QUICK RSVP</span>
                  <h3 className="portal-sub-title">Upcoming Club &amp; Campus Events</h3>
                  <div className="portal-list">
                    {events.map((ev) => {
                      const alreadyIn = registeredEventSlugs.has(ev.slug);
                      const full = ev.seatsTaken >= ev.seatsTotal;
                      return (
                        <div key={ev.slug} className="portal-list-item">
                          <div>
                            <strong>{ev.title}</strong>
                            <div className="portal-mini-meta">
                              {ev.scheduledDate || ev.dateLabel} · {ev.venue} ·{' '}
                              {ev.membershipScope === 'club_only' ? 'Club Only' : 'Open'} ·{' '}
                              {ev.seatsTaken}/{ev.seatsTotal} seats
                            </div>
                          </div>
                          {alreadyIn ? (
                            <span className="tag-pill tag-pill--crimson">Registered</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn--dark"
                              disabled={full}
                              onClick={() => handleMemberQuickRsvp(ev)}
                            >
                              {full ? 'Full' : 'Quick RSVP'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )
          ) : !officer ? (
            <div className="portal-auth-grid">
              <div className="card card--accent-top">
                <span className="card__mono-tag">EXECUTIVE AUTHENTICATION</span>
                <h2 className="portal-card-title">Executive ID &amp; Password Login</h2>
                <p className="card__text portal-auth-sub">
                  Sign in with your assigned Executive User ID (President, Vice Presidents, General
                  Secretary, Technical Secretary, Treasurer, or Faculty Coordinator) and password.
                </p>

                {committeeErr && (
                  <div className="status-banner status-banner--error">{committeeErr}</div>
                )}

                <form className="portal-form" onSubmit={handleCommitteeLogin}>
                  <label className="form-field">
                    <span>Executive User ID *</span>
                    <input
                      type="text"
                      required
                      value={committeeAuth.userId}
                      onChange={(e) =>
                        setCommitteeAuth({ ...committeeAuth, userId: e.target.value })
                      }
                      placeholder="e.g. president@ouce or techsec@ouce"
                    />
                  </label>

                  <label className="form-field">
                    <span>Password *</span>
                    <input
                      type="password"
                      required
                      value={committeeAuth.password}
                      onChange={(e) =>
                        setCommitteeAuth({ ...committeeAuth, password: e.target.value })
                      }
                      placeholder="Enter your executive password"
                    />
                  </label>

                  <div className="portal-auth-actions">
                    <button type="submit" className="btn btn--primary">
                      Sign In to Executive Portal
                    </button>
                  </div>
                </form>
              </div>

              <div className="card">
                <span className="card__mono-tag">EXECUTIVE CONTROL CENTER</span>
                <h2 className="portal-card-title">Live Dynamic Operations</h2>
                <ul className="portal-checklist">
                  <li>
                    <strong>Individual Executive IDs:</strong> Every office bearer signs in with
                    their own User ID and hashed password, with full audit logging.
                  </li>
                  <li>
                    <strong>Events, Calendar Pins &amp; Custom Forms:</strong> Update dates,
                    eligibility, seat strength, and attendee intake fields.
                  </li>
                  <li>
                    <strong>CTFs &amp; Gallery:</strong> Publish CTF challenges/flags and upload
                    event photos dynamically.
                  </li>
                  <li>
                    <strong>Live Check-In &amp; Rosters:</strong> Mark attendees checked in during
                    events and export CSV rosters.
                  </li>
                </ul>
              </div>
            </div>
          ) : (
            <div className="portal-dashboard">
              <div className="card portal-welcome-bar">
                <div className="portal-welcome-left">
                  {officer.photoUrl ? (
                    <img
                      src={officer.photoUrl}
                      alt={officer.name}
                      className="portal-round-avatar portal-round-avatar--lg"
                    />
                  ) : (
                    <div className="portal-round-initials portal-round-avatar--lg" aria-hidden="true">
                      {officer.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((w) => w[0])
                        .join('')
                        .toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="portal-welcome-badges">
                      <span className="tag-pill tag-pill--crimson">{officer.role}</span>
                      <span className="tag-pill">{officer.userId}</span>
                    </div>
                    <h2 className="portal-card-title">
                      Executive Control Center · {officer.name}
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleCommitteeLogout}
                >
                  Sign Out
                </button>
              </div>

              <div className="kpi-strip">
                <div className="card kpi-card">
                  <span className="kpi-card__val">{events.length}</span>
                  <span className="kpi-card__label">Calendar Events</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-card__val">{registrations.length}</span>
                  <span className="kpi-card__label">Live Registrations</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-card__val">{ctfChallenges.length}</span>
                  <span className="kpi-card__label">CTF Challenges</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-card__val">{galleryItems.length}</span>
                  <span className="kpi-card__label">Gallery Photos</span>
                </div>
              </div>

              <div className="filter-bar" role="tablist" aria-label="Executive sections">
                {[
                  { id: 'events', label: 'Event & Calendar Editor' },
                  { id: 'ctf', label: `CTFs (${ctfChallenges.length})` },
                  { id: 'gallery', label: `Gallery (${galleryItems.length})` },
                  { id: 'registrations', label: `Registrations & Check-In (${registrations.length})` },
                  { id: 'applications', label: `Applications (${applications.length})` },
                  { id: 'community', label: 'Notices & Team' },
                  { id: 'accounts', label: 'IDs, Passwords & Audit' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`filter-chip ${
                      committeeTab === tab.id ? 'filter-chip--active' : ''
                    }`}
                    onClick={() => setCommitteeTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {committeeTab === 'events' && (
                <div className="committee-events-grid">
                  <aside className="card committee-event-list">
                    <div className="committee-list-head">
                      <h3>Events</h3>
                      <button
                        type="button"
                        className="btn btn--primary committee-new-btn"
                        onClick={startNewEvent}
                      >
                        + New
                      </button>
                    </div>
                    <div className="committee-items">
                      {events.map((ev) => (
                        <button
                          key={ev.slug}
                          type="button"
                          className={`committee-item-btn ${
                            !isCreatingEvent && editingSlug === ev.slug
                              ? 'committee-item-btn--active'
                              : ''
                          }`}
                          onClick={() => selectEventForEdit(ev.slug)}
                        >
                          <span className="committee-item-btn__title">{ev.title}</span>
                          <span className="committee-item-btn__meta">
                            {ev.scheduledDate || ev.dateLabel} · {ev.seatsTaken}/{ev.seatsTotal}
                          </span>
                        </button>
                      ))}
                    </div>
                  </aside>

                  <form className="card card--accent-top committee-editor" onSubmit={handleSaveEvent}>
                    <div className="committee-editor__head">
                      <div>
                        <span className="card__mono-tag">
                          {isCreatingEvent ? 'CREATE EVENT' : 'EVENT & CALENDAR EDITOR'}
                        </span>
                        <h3 className="portal-sub-title">
                          {isCreatingEvent ? 'New Club Event' : eventDraft.title}
                        </h3>
                      </div>
                      <div className="committee-editor__head-btns">
                        <Link to="/events" className="btn btn--ghost">
                          View Calendar →
                        </Link>
                        {!isCreatingEvent && editingSlug && (
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleDeleteEvent(editingSlug)}
                          >
                            Delete Event
                          </button>
                        )}
                      </div>
                    </div>

                    {eventSaveMsg.text && (
                      <div className={`status-banner status-banner--${eventSaveMsg.type}`}>
                        {eventSaveMsg.text}
                      </div>
                    )}

                    <div className="portal-two-col">
                      <label className="form-field">
                        <span>Event Title *</span>
                        <input
                          type="text"
                          required
                          value={eventDraft.title}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, title: e.target.value })
                          }
                        />
                      </label>

                      <label className="form-field">
                        <span>Category *</span>
                        <select
                          value={eventDraft.category}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, category: e.target.value })
                          }
                        >
                          {EVENT_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="portal-three-col">
                      <label className="form-field">
                        <span>Pinned Calendar Date (YYYY-MM-DD)</span>
                        <input
                          type="date"
                          value={eventDraft.scheduledDate}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEventDraft({
                              ...eventDraft,
                              scheduledDate: val,
                              monthKey: val ? val.slice(0, 7) : eventDraft.monthKey,
                            });
                          }}
                        />
                      </label>

                      <label className="form-field">
                        <span>Display Month Label *</span>
                        <input
                          type="text"
                          required
                          value={eventDraft.dateLabel}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, dateLabel: e.target.value })
                          }
                          placeholder="e.g. December 2026"
                        />
                      </label>

                      <label className="form-field">
                        <span>Time / Schedule</span>
                        <input
                          type="text"
                          value={eventDraft.timeLabel}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, timeLabel: e.target.value })
                          }
                        />
                      </label>
                    </div>

                    <div className="portal-three-col">
                      <label className="form-field">
                        <span>Membership Scope</span>
                        <select
                          value={eventDraft.membershipScope}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, membershipScope: e.target.value })
                          }
                        >
                          <option value="open">Open to Non-Members</option>
                          <option value="club_only">Only Club Members</option>
                        </select>
                      </label>

                      <label className="form-field">
                        <span>College Eligibility</span>
                        <select
                          value={eventDraft.audienceScope}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, audienceScope: e.target.value })
                          }
                        >
                          <option value="all_colleges">All Colleges / Open Event</option>
                          <option value="uceou_only">OUCE Students Only</option>
                        </select>
                      </label>

                      <label className="form-field">
                        <span>Strength (Max Seats) *</span>
                        <input
                          type="number"
                          min="1"
                          required
                          value={eventDraft.seatsTotal}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, seatsTotal: e.target.value })
                          }
                        />
                      </label>
                    </div>

                    <div className="portal-two-col">
                      <label className="form-field">
                        <span>Venue *</span>
                        <input
                          type="text"
                          required
                          value={eventDraft.venue}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, venue: e.target.value })
                          }
                        />
                      </label>

                      <label className="form-field">
                        <span>Status</span>
                        <select
                          value={eventDraft.status}
                          onChange={(e) =>
                            setEventDraft({ ...eventDraft, status: e.target.value })
                          }
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="past">Past / Completed</option>
                        </select>
                      </label>
                    </div>

                    <label className="form-field">
                      <span>Summary *</span>
                      <textarea
                        rows={2}
                        required
                        value={eventDraft.summary}
                        onChange={(e) =>
                          setEventDraft({ ...eventDraft, summary: e.target.value })
                        }
                      />
                    </label>

                    <label className="form-field">
                      <span>Key Activities (one bullet per line)</span>
                      <textarea
                        rows={4}
                        value={eventDraft.activitiesText}
                        onChange={(e) =>
                          setEventDraft({ ...eventDraft, activitiesText: e.target.value })
                        }
                      />
                    </label>

                    <div className="collect-config-box">
                      <div className="collect-config-box__head">
                        <span className="card__mono-tag">
                          REGISTRATION DETAILS TO COLLECT
                        </span>
                      </div>

                      <div className="collect-field-list">
                        {eventDraft.collectFields.map((field, idx) => (
                          <div key={`${field.key}-${idx}`} className="collect-field-row">
                            <div className="collect-field-row__info">
                              <strong>{field.label}</strong>
                              <span>
                                {field.type}
                                {field.options?.length ? ` (${field.options.join(', ')})` : ''}
                              </span>
                            </div>
                            <div className="collect-field-row__toggles">
                              <label className="checkbox-pill">
                                <input
                                  type="checkbox"
                                  checked={field.enabled !== false}
                                  onChange={() => toggleCollectField(idx, 'enabled')}
                                />
                                Collect
                              </label>
                              <label className="checkbox-pill">
                                <input
                                  type="checkbox"
                                  checked={Boolean(field.required)}
                                  onChange={() => toggleCollectField(idx, 'required')}
                                />
                                Required
                              </label>
                              <button
                                type="button"
                                className="remove-field-btn"
                                onClick={() => removeCollectField(idx)}
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="add-field-bar">
                        <input
                          type="text"
                          placeholder="New field label (e.g. Team Size / Laptop OS)"
                          value={newFieldDraft.label}
                          onChange={(e) =>
                            setNewFieldDraft({ ...newFieldDraft, label: e.target.value })
                          }
                        />
                        <select
                          value={newFieldDraft.type}
                          onChange={(e) =>
                            setNewFieldDraft({ ...newFieldDraft, type: e.target.value })
                          }
                        >
                          <option value="text">Text</option>
                          <option value="tel">Phone</option>
                          <option value="email">Email</option>
                          <option value="select">Dropdown</option>
                        </select>
                        {newFieldDraft.type === 'select' && (
                          <input
                            type="text"
                            placeholder="Options (comma-separated)"
                            value={newFieldDraft.optionsText}
                            onChange={(e) =>
                              setNewFieldDraft({
                                ...newFieldDraft,
                                optionsText: e.target.value,
                              })
                            }
                          />
                        )}
                        <label className="checkbox-pill">
                          <input
                            type="checkbox"
                            checked={newFieldDraft.required}
                            onChange={(e) =>
                              setNewFieldDraft({
                                ...newFieldDraft,
                                required: e.target.checked,
                              })
                            }
                          />
                          Req
                        </label>
                        <button
                          type="button"
                          className="btn btn--dark"
                          onClick={addCustomCollectField}
                        >
                          + Add Field
                        </button>
                      </div>
                    </div>

                    <button type="submit" className="btn btn--primary">
                      {isCreatingEvent ? 'Create Event & Pin Date' : 'Save Event & Update Calendar'}
                    </button>
                  </form>
                </div>
              )}

              {committeeTab === 'ctf' && (
                <div className="portal-two-col">
                  <form className="card card--accent-top" onSubmit={handleCreateCtfChallenge}>
                    <span className="card__mono-tag">PUBLISH CHALLENGE</span>
                    <h3 className="portal-sub-title">Add CTF Challenge</h3>
                    {ctfMsg.text && (
                      <div className={`status-banner status-banner--${ctfMsg.type}`}>
                        {ctfMsg.text}
                      </div>
                    )}
                    <div className="portal-form">
                      <label className="form-field">
                        <span>Challenge Title *</span>
                        <input
                          type="text"
                          required
                          value={ctfDraft.title}
                          onChange={(e) => setCtfDraft({ ...ctfDraft, title: e.target.value })}
                          placeholder="e.g. Quantum Beacon"
                        />
                      </label>
                      <div className="portal-three-col">
                        <label className="form-field">
                          <span>Category *</span>
                          <select
                            value={ctfDraft.category}
                            onChange={(e) =>
                              setCtfDraft({ ...ctfDraft, category: e.target.value })
                            }
                          >
                            <option value="Cryptography">Cryptography</option>
                            <option value="Web">Web</option>
                            <option value="Forensics">Forensics</option>
                            <option value="OSINT">OSINT</option>
                            <option value="Reverse">Reverse</option>
                            <option value="Pwn">Pwn</option>
                            <option value="Misc">Misc</option>
                          </select>
                        </label>
                        <label className="form-field">
                          <span>Difficulty</span>
                          <select
                            value={ctfDraft.difficulty}
                            onChange={(e) =>
                              setCtfDraft({ ...ctfDraft, difficulty: e.target.value })
                            }
                          >
                            <option value="Easy">Easy</option>
                            <option value="Medium">Medium</option>
                            <option value="Hard">Hard</option>
                          </select>
                        </label>
                        <label className="form-field">
                          <span>Points *</span>
                          <input
                            type="number"
                            min="10"
                            step="10"
                            required
                            value={ctfDraft.points}
                            onChange={(e) =>
                              setCtfDraft({ ...ctfDraft, points: e.target.value })
                            }
                          />
                        </label>
                      </div>
                      <label className="form-field">
                        <span>Challenge Prompt *</span>
                        <textarea
                          rows={3}
                          required
                          value={ctfDraft.prompt}
                          onChange={(e) => setCtfDraft({ ...ctfDraft, prompt: e.target.value })}
                          placeholder="Paste challenge description, ciphertext, or clue..."
                        />
                      </label>
                      <label className="form-field">
                        <span>Hint (Optional)</span>
                        <input
                          type="text"
                          value={ctfDraft.hint}
                          onChange={(e) => setCtfDraft({ ...ctfDraft, hint: e.target.value })}
                        />
                      </label>
                      <label className="form-field">
                        <span>Exact Flag *</span>
                        <input
                          type="text"
                          required
                          value={ctfDraft.flag}
                          onChange={(e) => setCtfDraft({ ...ctfDraft, flag: e.target.value })}
                          placeholder="CIPHER{example_flag}"
                        />
                      </label>
                      <button type="submit" className="btn btn--primary">
                        Publish CTF Challenge
                      </button>
                    </div>
                  </form>

                  <div className="card">
                    <span className="card__mono-tag">ACTIVE ARENA CHALLENGES</span>
                    <h3 className="portal-sub-title">
                      Live CTF Challenges ({ctfChallenges.length})
                    </h3>
                    <div className="portal-list">
                      {ctfChallenges.map((ch) => (
                        <div key={ch.id} className="portal-list-item">
                          <div>
                            <strong>{ch.title}</strong>
                            <div className="portal-mini-meta">
                              {ch.category} · {ch.difficulty} · {ch.points} pts · Flag:{' '}
                              <code>{ch.flag}</code>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleDeleteCtfChallenge(ch.id)}
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {committeeTab === 'gallery' && (
                <div className="portal-two-col">
                  <form className="card card--accent-top" onSubmit={handleAddGalleryItem}>
                    <span className="card__mono-tag">PUBLISH PHOTO</span>
                    <h3 className="portal-sub-title">Add Photo to Gallery</h3>
                    {communityMsg && (
                      <div className="status-banner status-banner--success">{communityMsg}</div>
                    )}
                    <div className="portal-form">
                      <label className="form-field">
                        <span>Photo Title *</span>
                        <input
                          type="text"
                          required
                          value={galleryDraft.title}
                          onChange={(e) =>
                            setGalleryDraft({ ...galleryDraft, title: e.target.value })
                          }
                          placeholder="e.g. Network Security Wireshark Lab"
                        />
                      </label>
                      <div className="portal-two-col">
                        <label className="form-field">
                          <span>Category *</span>
                          <select
                            value={galleryDraft.category}
                            onChange={(e) =>
                              setGalleryDraft({ ...galleryDraft, category: e.target.value })
                            }
                          >
                            <option value="Events & Talks">Events &amp; Talks</option>
                            <option value="CTF & Labs">CTF &amp; Labs</option>
                            <option value="College Fest">College Fest</option>
                            <option value="Campus">Campus</option>
                          </select>
                        </label>
                        <label className="form-field">
                          <span>Date Label</span>
                          <input
                            type="text"
                            value={galleryDraft.dateLabel}
                            onChange={(e) =>
                              setGalleryDraft({ ...galleryDraft, dateLabel: e.target.value })
                            }
                            placeholder="e.g. December 2026"
                          />
                        </label>
                      </div>
                      <label className="form-field">
                        <span>Upload Image File</span>
                        <input type="file" accept="image/*" onChange={handleGalleryFileSelect} />
                      </label>
                      <label className="form-field">
                        <span>Or Image URL *</span>
                        <input
                          type="text"
                          required
                          value={galleryDraft.imageUrl}
                          onChange={(e) =>
                            setGalleryDraft({ ...galleryDraft, imageUrl: e.target.value })
                          }
                          placeholder="https://... or /media/..."
                        />
                      </label>
                      <label className="form-field">
                        <span>Caption</span>
                        <textarea
                          rows={2}
                          value={galleryDraft.caption}
                          onChange={(e) =>
                            setGalleryDraft({ ...galleryDraft, caption: e.target.value })
                          }
                        />
                      </label>
                      <button type="submit" className="btn btn--primary">
                        Publish to Gallery
                      </button>
                    </div>
                  </form>

                  <div className="card">
                    <span className="card__mono-tag">CURRENT GALLERY ITEMS</span>
                    <h3 className="portal-sub-title">Published Photos ({galleryItems.length})</h3>
                    <div className="portal-list">
                      {galleryItems.map((item) => (
                        <div key={item._id} className="portal-list-item">
                          <div className="gallery-mini-row">
                            <img
                              src={item.imageUrl}
                              alt={item.title}
                              className="gallery-mini-thumb"
                            />
                            <div>
                              <strong>{item.title}</strong>
                              <div className="portal-mini-meta">
                                {item.category} · {item.dateLabel}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleDeleteGalleryItem(item._id)}
                          >
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {committeeTab === 'registrations' && (
                <div className="card">
                  <div className="committee-roster-head">
                    <div className="committee-roster-filters">
                      <div className="form-field committee-roster-filter">
                        <span>Filter by Event</span>
                        <select
                          value={regFilterSlug}
                          onChange={(e) => setRegFilterSlug(e.target.value)}
                        >
                          <option value="all">All Events</option>
                          {events.map((ev) => (
                            <option key={ev.slug} value={ev.slug}>
                              {ev.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field committee-roster-filter">
                        <span>Search Student / College</span>
                        <input
                          type="text"
                          value={regSearch}
                          onChange={(e) => setRegSearch(e.target.value)}
                          placeholder="Name, Roll No., Email, College..."
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn--dark"
                      onClick={exportRegistrationsCsv}
                    >
                      Export CSV
                    </button>
                  </div>

                  {visibleRegistrations.length === 0 ? (
                    <p className="card__text">No student registrations match this filter.</p>
                  ) : (
                    <div className="table-scroll">
                      <table className="activity-table">
                        <thead>
                          <tr>
                            <th>Student</th>
                            <th>College</th>
                            <th>Roll / Branch</th>
                            <th>Event</th>
                            <th>Collected Details</th>
                            <th>Check-In</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRegistrations.map((r) => (
                            <tr key={r._id}>
                              <td>
                                <strong>{r.fullName}</strong>
                                <div className="portal-mini-meta">{r.email}</div>
                              </td>
                              <td>{r.collegeName}</td>
                              <td>
                                {r.rollNumber} · {r.branch} ({r.yearOfStudy})
                              </td>
                              <td>{r.eventTitle}</td>
                              <td>
                                {Object.entries(r.customResponses || {}).length === 0 ? (
                                  <span className="portal-mini-meta">—</span>
                                ) : (
                                  Object.entries(r.customResponses).map(([k, v]) => (
                                    <div key={k} className="portal-mini-meta">
                                      <strong>{k}:</strong> {String(v)}
                                    </div>
                                  ))
                                )}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className={`checkin-btn ${
                                    r.checkedIn ? 'checkin-btn--done' : ''
                                  }`}
                                  onClick={() => handleToggleCheckin(r)}
                                >
                                  {r.checkedIn ? 'Checked In' : 'Mark Present'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {committeeTab === 'applications' && (
                <div className="card">
                  <div className="committee-roster-head">
                    <div>
                      <span className="card__mono-tag">JOINING MEMBERS QUEUE</span>
                      <h3 className="portal-sub-title">Membership Applications</h3>
                    </div>
                    <div className="filter-bar">
                      {['all', 'pending', 'reviewed', 'accepted'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`filter-chip ${
                            appStatusFilter === st ? 'filter-chip--active' : ''
                          }`}
                          onClick={() => setAppStatusFilter(st)}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  {visibleApplications.length === 0 ? (
                    <p className="card__text">No membership applications in this queue.</p>
                  ) : (
                    <div className="table-scroll">
                      <table className="activity-table">
                        <thead>
                          <tr>
                            <th>Applicant</th>
                            <th>Roll / Branch</th>
                            <th>Wing &amp; Level</th>
                            <th>Status</th>
                            <th>Update</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleApplications.map((app) => (
                            <tr key={app._id}>
                              <td>
                                <strong>{app.fullName}</strong>
                                <div className="portal-mini-meta">{app.email}</div>
                              </td>
                              <td>
                                {app.rollNumber} · {app.branch} ({app.yearOfStudy})
                              </td>
                              <td>
                                {app.preferredTrack}
                                <div className="portal-mini-meta">{app.experienceLevel}</div>
                              </td>
                              <td>
                                <span className="tag-pill tag-pill--crimson">{app.status}</span>
                              </td>
                              <td>
                                <select
                                  value={app.status}
                                  onChange={(e) =>
                                    handleUpdateApplicationStatus(app._id, e.target.value)
                                  }
                                >
                                  <option value="pending">pending</option>
                                  <option value="reviewed">reviewed</option>
                                  <option value="accepted">accepted</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {committeeTab === 'community' && (
                <div className="portal-two-col">
                  <div className="card">
                    <form onSubmit={handlePostAnnouncement}>
                      <span className="card__mono-tag">BULLETIN BOARD</span>
                      <h3 className="portal-sub-title">Post New Announcement</h3>
                      {communityMsg && (
                        <div className="status-banner status-banner--success">{communityMsg}</div>
                      )}
                      <div className="portal-form">
                        <label className="form-field">
                          <span>Title *</span>
                          <input
                            type="text"
                            required
                            value={noticeDraft.title}
                            onChange={(e) =>
                              setNoticeDraft({ ...noticeDraft, title: e.target.value })
                            }
                          />
                        </label>
                        <div className="portal-two-col">
                          <label className="form-field">
                            <span>Badge</span>
                            <input
                              type="text"
                              value={noticeDraft.badge}
                              onChange={(e) =>
                                setNoticeDraft({ ...noticeDraft, badge: e.target.value })
                              }
                            />
                          </label>
                          <label className="form-field">
                            <span>Date Label</span>
                            <input
                              type="text"
                              value={noticeDraft.dateLabel}
                              onChange={(e) =>
                                setNoticeDraft({ ...noticeDraft, dateLabel: e.target.value })
                              }
                            />
                          </label>
                        </div>
                        <label className="form-field">
                          <span>Summary *</span>
                          <textarea
                            rows={3}
                            required
                            value={noticeDraft.summary}
                            onChange={(e) =>
                              setNoticeDraft({ ...noticeDraft, summary: e.target.value })
                            }
                          />
                        </label>
                        <button type="submit" className="btn btn--primary">
                          Publish Notice
                        </button>
                      </div>
                    </form>

                    <div className="portal-list notices-manage-list">
                      {announcements.map((a) => (
                        <div key={a._id || a.title} className="portal-list-item">
                          <div>
                            <strong>{a.title}</strong>
                            <div className="portal-mini-meta">
                              {a.badge} · {a.dateLabel}
                            </div>
                          </div>
                          {a._id && (
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleDeleteAnnouncement(a._id)}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="card">
                    <span className="card__mono-tag">TEAM DIRECTORY</span>
                    <h3 className="portal-sub-title">
                      Manage Faculty, Exec, PR/Org/Design &amp; Tech Leads
                    </h3>

                    <form className="team-add-form" onSubmit={handleAddTeamMember}>
                      <div className="portal-two-col">
                        <input
                          type="text"
                          required
                          placeholder="Full Name *"
                          value={newTeamMember.name}
                          onChange={(e) =>
                            setNewTeamMember({ ...newTeamMember, name: e.target.value })
                          }
                        />
                        <input
                          type="text"
                          required
                          placeholder="Role (e.g. PR Lead / Faculty Coord.) *"
                          value={newTeamMember.role}
                          onChange={(e) =>
                            setNewTeamMember({ ...newTeamMember, role: e.target.value })
                          }
                        />
                      </div>
                      <div className="portal-two-col">
                        <select
                          value={newTeamMember.group}
                          onChange={(e) =>
                            setNewTeamMember({ ...newTeamMember, group: e.target.value })
                          }
                        >
                          <option value="faculty">Faculty Coordinator</option>
                          <option value="executive">Executive Council</option>
                          <option value="steering">Steering Committee</option>
                          <option value="operations">PR, Organizing &amp; Design</option>
                          <option value="tech">Technical Lead</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Track / Department"
                          value={newTeamMember.track}
                          onChange={(e) =>
                            setNewTeamMember({ ...newTeamMember, track: e.target.value })
                          }
                        />
                      </div>
                      <button type="submit" className="btn btn--primary">
                        + Add Team Member
                      </button>
                    </form>

                    <div className="team-slot-editor-list">
                      {teamMembers.map((member) => (
                        <div key={member.order} className="team-slot-card">
                          <div className="team-slot-row">
                            <input
                              type="text"
                              placeholder="Name"
                              value={member.name}
                              onChange={(e) =>
                                setTeamMembers((prev) =>
                                  prev.map((m) =>
                                    m.order === member.order ? { ...m, name: e.target.value } : m
                                  )
                                )
                              }
                            />
                            <input
                              type="text"
                              placeholder="Role"
                              value={member.role}
                              onChange={(e) =>
                                setTeamMembers((prev) =>
                                  prev.map((m) =>
                                    m.order === member.order ? { ...m, role: e.target.value } : m
                                  )
                                )
                              }
                            />
                            <div className="team-slot-actions">
                              <button
                                type="button"
                                className="btn btn--dark team-slot-save"
                                onClick={() => handleUpdateTeamSlot(member)}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                className="remove-field-btn"
                                onClick={() => handleDeleteTeamMember(member.order)}
                              >
                                Del
                              </button>
                            </div>
                          </div>
                          <div className="team-slot-links-row">
                            <select
                              value={member.group}
                              onChange={(e) =>
                                setTeamMembers((prev) =>
                                  prev.map((m) =>
                                    m.order === member.order ? { ...m, group: e.target.value } : m
                                  )
                                )
                              }
                            >
                              <option value="faculty">Faculty Coordinator</option>
                              <option value="executive">Executive Council</option>
                              <option value="steering">Steering Committee</option>
                              <option value="operations">PR, Organizing &amp; Design</option>
                              <option value="tech">Technical Lead</option>
                            </select>
                            <input
                              type="text"
                              placeholder="LinkedIn URL"
                              value={member.linkedin || ''}
                              onChange={(e) =>
                                setTeamMembers((prev) =>
                                  prev.map((m) =>
                                    m.order === member.order
                                      ? { ...m, linkedin: e.target.value }
                                      : m
                                  )
                                )
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {committeeTab === 'accounts' && (
                <div className="portal-two-col">
                  <div className="portal-stack">
                    <form className="card card--accent-top" onSubmit={handleCreateExecutiveAccount}>
                      <span className="card__mono-tag">EXECUTIVE ACCOUNTS</span>
                      <h3 className="portal-sub-title">Create Executive ID &amp; Password</h3>
                      {accountMsg.text && (
                        <div className={`status-banner status-banner--${accountMsg.type}`}>
                          {accountMsg.text}
                        </div>
                      )}
                      <div className="portal-form">
                        <div className="portal-two-col">
                          <label className="form-field">
                            <span>User ID *</span>
                            <input
                              type="text"
                              required
                              value={newExecDraft.userId}
                              onChange={(e) =>
                                setNewExecDraft({ ...newExecDraft, userId: e.target.value })
                              }
                              placeholder="e.g. ctflead@ouce"
                            />
                          </label>
                          <label className="form-field">
                            <span>Full Name *</span>
                            <input
                              type="text"
                              required
                              value={newExecDraft.name}
                              onChange={(e) =>
                                setNewExecDraft({ ...newExecDraft, name: e.target.value })
                              }
                            />
                          </label>
                        </div>
                        <div className="portal-two-col">
                          <label className="form-field">
                            <span>Role *</span>
                            <select
                              value={newExecDraft.role}
                              onChange={(e) =>
                                setNewExecDraft({ ...newExecDraft, role: e.target.value })
                              }
                            >
                              {OFFICER_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="form-field">
                            <span>Password * (min 6 chars)</span>
                            <input
                              type="password"
                              required
                              minLength={6}
                              value={newExecDraft.password}
                              onChange={(e) =>
                                setNewExecDraft({ ...newExecDraft, password: e.target.value })
                              }
                            />
                          </label>
                        </div>
                        <button type="submit" className="btn btn--primary">
                          Create Executive Account
                        </button>
                      </div>
                    </form>

                    <form className="card" onSubmit={handleChangeOwnPassword}>
                      <span className="card__mono-tag">MY CREDENTIALS</span>
                      <h3 className="portal-sub-title">Change My Password ({officer.userId})</h3>
                      <div className="portal-form">
                        <label className="form-field">
                          <span>Current Password *</span>
                          <input
                            type="password"
                            required
                            value={ownPassDraft.currentPassword}
                            onChange={(e) =>
                              setOwnPassDraft({
                                ...ownPassDraft,
                                currentPassword: e.target.value,
                              })
                            }
                          />
                        </label>
                        <label className="form-field">
                          <span>New Password * (min 6 chars)</span>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={ownPassDraft.newPassword}
                            onChange={(e) =>
                              setOwnPassDraft({ ...ownPassDraft, newPassword: e.target.value })
                            }
                          />
                        </label>
                        <button type="submit" className="btn btn--dark">
                          Update Password
                        </button>
                      </div>
                    </form>
                  </div>

                  <div className="portal-stack">
                    <div className="card">
                      <span className="card__mono-tag">ACTIVE EXECUTIVE ROSTER</span>
                      <h3 className="portal-sub-title">
                        All Executive IDs ({execAccounts.length})
                      </h3>
                      <div className="portal-list">
                        {execAccounts.map((acc) => (
                          <div key={acc.userId} className="portal-list-item">
                            <div className="portal-exec-row">
                              {acc.photoUrl ? (
                                <img
                                  src={acc.photoUrl}
                                  alt={acc.name}
                                  className="portal-round-avatar"
                                />
                              ) : (
                                <div className="portal-round-initials" aria-hidden="true">
                                  {acc.name
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((w) => w[0])
                                    .join('')
                                    .toUpperCase()}
                                </div>
                              )}
                              <div>
                                <strong>{acc.name}</strong> ·{' '}
                                <span className="tag-pill tag-pill--crimson">{acc.role}</span>
                                <div className="portal-mini-meta">
                                  ID: <code>{acc.userId}</code> ·{' '}
                                  {acc.active ? 'Active' : 'Disabled'}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleToggleExecActive(acc)}
                            >
                              {acc.active ? 'Disable' : 'Enable'}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="card">
                      <span className="card__mono-tag">ACTIVITY TRAIL</span>
                      <h3 className="portal-sub-title">Executive Audit Log</h3>
                      {auditLog.length === 0 ? (
                        <p className="card__text">No executive changes recorded yet.</p>
                      ) : (
                        <div className="portal-list">
                          {auditLog.slice(0, 12).map((entry) => (
                            <div key={entry.id} className="portal-list-item">
                              <div>
                                <strong>{entry.action}</strong>: {entry.target}
                                <div className="portal-mini-meta">
                                  {entry.actor} ·{' '}
                                  {new Date(entry.timestamp).toLocaleString('en-IN')}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

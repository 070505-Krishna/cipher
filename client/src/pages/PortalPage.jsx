import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, DEFAULT_SITE_SETTINGS, getSiteSettingsCached } from '../lib/api';
import './PortalPage.css';

const COMMITTEE_TOKEN_KEY = 'cipher_committee_token_v2';

const OFFICER_ROLES = [
  'President',
  'Vice President',
  'General Secretary',
  'Technical Secretary',
  'Treasurer',
  'Technical Head',
  'Student Coordinator',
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

const FIELD_TYPE_OPTIONS = [
  { value: 'text', label: 'Short Text' },
  { value: 'textarea', label: 'Paragraph / Long Text' },
  { value: 'number', label: 'Number' },
  { value: 'email', label: 'Email' },
  { value: 'tel', label: 'Phone / WhatsApp' },
  { value: 'select', label: 'Dropdown' },
  { value: 'radio', label: 'Multiple Choice (Radio)' },
  { value: 'checkbox', label: 'Checkboxes (Multi-select)' },
  { value: 'date', label: 'Date' },
  { value: 'url', label: 'URL / Link' },
  { value: 'image', label: 'Image / Screenshot Upload' },
];

const CORE_DEFAULT_FIELDS = [
  {
    key: 'fullName',
    label: 'Full Name',
    description: 'Enter your full name as per college ID / certificate.',
    type: 'text',
    required: true,
    enabled: true,
    isCore: true,
    options: [],
  },
  {
    key: 'email',
    label: 'Email Address',
    description: 'Active email for event confirmation & updates.',
    type: 'email',
    required: true,
    enabled: true,
    isCore: true,
    options: [],
  },
  {
    key: 'rollNumber',
    label: 'Roll Number / Hall Ticket No.',
    description: 'e.g. 160122733001 (OUCE) or your college roll number.',
    type: 'text',
    required: true,
    enabled: true,
    isCore: true,
    options: [],
  },
  {
    key: 'collegeName',
    label: 'College / Institution',
    description: 'Select OUCE or enter your college / university name.',
    type: 'text',
    required: true,
    enabled: true,
    isCore: true,
    options: [],
  },
  {
    key: 'branch',
    label: 'Branch / Department',
    description: 'e.g. CSE, AI&ML, ECE, IT, Mech.',
    type: 'text',
    required: true,
    enabled: true,
    isCore: true,
    options: [],
  },
  {
    key: 'yearOfStudy',
    label: 'Year of Study',
    description: 'Select your current academic year.',
    type: 'select',
    required: true,
    enabled: true,
    isCore: true,
    options: ['1st Year', '2nd Year', '3rd Year', '4th Year', 'PG / Research', 'Other'],
  },
];

function mergeEventFormFields(existingFields = []) {
  const list = Array.isArray(existingFields) ? structuredClone(existingFields) : [];
  const existingKeys = new Set(list.map((f) => f.key));
  const missingCore = CORE_DEFAULT_FIELDS.filter((cf) => !existingKeys.has(cf.key)).map((cf) => ({
    ...cf,
  }));
  return [...missingCore, ...list].map((f) => ({
    description: '',
    isCore: CORE_DEFAULT_FIELDS.some((cf) => cf.key === f.key),
    options: [],
    enabled: true,
    required: false,
    ...f,
  }));
}

const EMPTY_NEW_EVENT = {
  title: '',
  category: 'Workshop',
  status: 'upcoming',
  scheduledDate: '2027-02-20',
  monthKey: '2027-02',
  dateLabel: 'February 2027',
  timeLabel: '2:00 PM – 5:00 PM IST',
  venue: 'AV Lab, Main Building, OUCE',
  registrationMode: 'google_form',
  registrationUrl: '',
  summary: '',
  activitiesText: '',
  membershipScope: 'open',
  audienceScope: 'all_colleges',
  collectFields: structuredClone(CORE_DEFAULT_FIELDS),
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
    registrationMode: ev.registrationMode === 'website_form' ? 'website_form' : 'google_form',
    registrationOpen: Boolean(ev.registrationOpen),
    registrationUrl: ev.registrationUrl || '',
    formTitle: ev.formTitle || '',
    formDescription: ev.formDescription || '',
    paymentEnabled: Boolean(ev.paymentEnabled),
    paymentAmount: ev.paymentAmount || '',
    paymentInstructions: ev.paymentInstructions || '',
    paymentQrUrl: ev.paymentQrUrl || '',
    summary: ev.summary || '',
    activitiesText: (ev.activities || []).join('\n'),
    membershipScope: ev.membershipScope || 'open',
    audienceScope: ev.audienceScope || 'all_colleges',
    collectFields: mergeEventFormFields(ev.collectFields || []),
  };
}

const BLOG_CATEGORIES = ['Event Report', 'Technical Writeup', 'Research'];

const EMPTY_BLOG_POST = {
  title: '',
  category: 'Event Report',
  dateLabel: '',
  coverImage: '',
  summary: '',
  content: '',
  tagsText: '',
  published: true,
  featured: false,
};

export default function PortalPage() {
  // Executive Admin state
  const [committeeAuth, setCommitteeAuth] = useState({ userId: '', password: '' });
  const [committeeToken, setCommitteeToken] = useState('');
  const [officer, setOfficer] = useState(null);
  const [committeeErr, setCommitteeErr] = useState('');
  const [committeeTab, setCommitteeTab] = useState('events');

  const [events, setEvents] = useState([]);
  const [editingSlug, setEditingSlug] = useState('');
  const [eventDraft, setEventDraft] = useState(EMPTY_NEW_EVENT);
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [savingEvent, setSavingEvent] = useState(false);
  const [eventSaveMsg, setEventSaveMsg] = useState({ type: '', text: '' });
  const [newFieldDraft, setNewFieldDraft] = useState({
    label: '',
    description: '',
    type: 'text',
    required: false,
    optionsText: '',
  });
  const [formEventSlug, setFormEventSlug] = useState('');
  const [formDraft, setFormDraft] = useState(null);
  const [savingFormConfig, setSavingFormConfig] = useState(false);
  const [formConfigMsg, setFormConfigMsg] = useState({ type: '', text: '' });
  const [previewProofImage, setPreviewProofImage] = useState(null);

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
  const [ownUserIdDraft, setOwnUserIdDraft] = useState({
    currentPassword: '',
    newUserId: '',
  });
  const [accountMsg, setAccountMsg] = useState({ type: '', text: '' });
  const [communityMsg, setCommunityMsg] = useState('');
  const [blogPosts, setBlogPosts] = useState([]);
  const [blogDraft, setBlogDraft] = useState(EMPTY_BLOG_POST);
  const [editingBlogSlug, setEditingBlogSlug] = useState('');
  const [blogMsg, setBlogMsg] = useState({ type: '', text: '' });
  const [siteSettings, setSiteSettings] = useState(DEFAULT_SITE_SETTINGS);
  const [settingsMsg, setSettingsMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    apiRequest('/events')
      .then((d) => {
        const list = d.events || [];
        setEvents(list);
        if (list.length > 0) {
          const defaultEv = list.find((ev) => ev.status !== 'past') || list[0];
          setEditingSlug((prev) => prev || defaultEv.slug);
          setEventDraft((prev) => (prev.title ? prev : toEditableEvent(defaultEv)));

          const defaultFormEv =
            list.find((ev) => ev.registrationMode === 'website_form') || defaultEv;
          setFormEventSlug((prev) => prev || defaultFormEv.slug);
          setFormDraft((prev) => prev || toEditableEvent(defaultFormEv));
        }
      })
      .catch(() => {});
  }, []);

  const loadCommitteeData = useCallback(async (tokenVal) => {
    const headers = { Authorization: `Bearer ${tokenVal}` };
    const meRes = await apiRequest('/committee/me', { headers });
    const currentOfficer = meRes.officer;
    setOfficer(currentOfficer);

    if (currentOfficer?.mustChangePassword) {
      return;
    }

    const role = currentOfficer?.role || '';
    const isSuperAdmin = ['President', 'Technical Secretary'].includes(role);
    const canEvents = ['President', 'Technical Secretary', 'Vice President', 'General Secretary'].includes(role);
    const canApps = ['President', 'Technical Secretary', 'Vice President', 'General Secretary'].includes(role);
    const canCtf = ['President', 'Technical Secretary', 'Vice President', 'General Secretary', 'Technical Head'].includes(role);
    const canBlogs = ['President', 'Technical Secretary', 'Vice President', 'General Secretary'].includes(role);

    const [regsRes, appsRes, teamRes, annRes, galRes, ctfRes, accRes, blogRes, settingsRes] =
      await Promise.all([
        canEvents ? apiRequest('/committee/registrations', { headers }) : Promise.resolve({ registrations: [] }),
        canApps ? apiRequest('/committee/applications', { headers }) : Promise.resolve({ applications: [] }),
        apiRequest('/team'),
        apiRequest('/announcements'),
        apiRequest('/gallery'),
        canCtf ? apiRequest('/committee/ctf', { headers }) : Promise.resolve({ challenges: [] }),
        isSuperAdmin ? apiRequest('/committee/accounts', { headers }) : Promise.resolve({ accounts: [], auditLog: [] }),
        canBlogs ? apiRequest('/committee/blogs', { headers }) : Promise.resolve({ posts: [] }),
        apiRequest('/settings'),
      ]);
    setRegistrations(regsRes.registrations || []);
    setApplications(appsRes.applications || []);
    setTeamMembers(teamRes.members || []);
    setAnnouncements(annRes.announcements || []);
    setGalleryItems(galRes.items || []);
    setCtfChallenges(ctfRes.challenges || []);
    setExecAccounts(accRes.accounts || []);
    setAuditLog(accRes.auditLog || []);
    setBlogPosts(blogRes.posts || []);
    setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...(settingsRes.settings || {}) });
    if (!canEvents) {
      if (canCtf) setCommitteeTab('ctf');
      else if (role === 'Student Coordinator') setCommitteeTab('gallery');
      else setCommitteeTab('accounts');
    }
  }, []);

  // Restore saved Executive Bearer session
  useEffect(() => {
    try {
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
      if (!res.officer?.mustChangePassword) {
        await loadCommitteeData(res.token);
      }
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

  const selectFormEvent = (slug) => {
    const found = events.find((e) => e.slug === slug);
    if (!found) return;
    setFormEventSlug(slug);
    setFormDraft(toEditableEvent(found));
    setFormConfigMsg({ type: '', text: '' });
  };

  const toggleFormFieldFlag = (idx, prop) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev.collectFields);
      next[idx][prop] = !next[idx][prop];
      if (prop === 'enabled' && !next[idx].enabled) {
        next[idx].required = false;
      }
      if (prop === 'required' && next[idx].required) {
        next[idx].enabled = true;
      }
      return { ...prev, collectFields: next };
    });
  };

  const updateFormFieldProp = (idx, prop, value) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev.collectFields);
      next[idx][prop] = value;
      return { ...prev, collectFields: next };
    });
  };

  const moveFormField = (idx, dir) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.collectFields.length) return prev;
      const next = structuredClone(prev.collectFields);
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, collectFields: next };
    });
  };

  const removeFormField = (idx) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        collectFields: prev.collectFields.filter((_, i) => i !== idx),
      };
    });
  };

  const addCustomFormField = () => {
    if (!newFieldDraft.label.trim() || !formDraft) return;
    const baseKey = newFieldDraft.label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const key =
      baseKey && !formDraft.collectFields.some((f) => f.key === baseKey)
        ? baseKey
        : `${baseKey || 'field'}_${Date.now().toString().slice(-3)}`;
    const needsOptions = ['select', 'radio', 'checkbox'].includes(newFieldDraft.type);
    const options = needsOptions
      ? newFieldDraft.optionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    setFormDraft((prev) => ({
      ...prev,
      collectFields: [
        ...prev.collectFields,
        {
          key,
          label: newFieldDraft.label.trim(),
          description: newFieldDraft.description.trim(),
          type: newFieldDraft.type,
          required: newFieldDraft.required,
          enabled: true,
          isCore: false,
          options,
        },
      ],
    }));
    setNewFieldDraft({ label: '', description: '', type: 'text', required: false, optionsText: '' });
  };

  const handlePaymentQrFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setFormConfigMsg({ type: 'error', text: 'Please choose a QR image under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFormDraft((prev) => (prev ? { ...prev, paymentQrUrl: reader.result } : prev));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTogglePaymentEnabled = (checked) => {
    setFormDraft((prev) => {
      if (!prev) return prev;
      let nextFields = structuredClone(prev.collectFields);
      if (checked && !nextFields.some((f) => f.key === 'payment_screenshot' || f.type === 'image')) {
        nextFields.push({
          key: 'payment_screenshot',
          label: 'Payment Success Screenshot',
          description: 'Upload a clear screenshot showing transaction ID / UTR and paid amount.',
          type: 'image',
          required: true,
          enabled: true,
          isCore: false,
          options: [],
        });
      }
      return { ...prev, paymentEnabled: checked, collectFields: nextFields };
    });
  };

  const syncUpdatedEvent = (updatedEv) => {
    setEvents((prev) => prev.map((ev) => (ev.slug === updatedEv.slug ? updatedEv : ev)));
    if (editingSlug === updatedEv.slug) {
      setEventDraft(toEditableEvent(updatedEv));
    }
    if (formEventSlug === updatedEv.slug) {
      setFormDraft(toEditableEvent(updatedEv));
    }
  };

  const handleSaveFormConfig = async (e) => {
    e.preventDefault();
    if (!formDraft || !formEventSlug) return;
    setFormConfigMsg({ type: '', text: '' });
    setSavingFormConfig(true);
    try {
      const res = await apiRequest(`/committee/events/${formEventSlug}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({
          registrationMode: formDraft.registrationMode,
          registrationOpen: formDraft.registrationOpen,
          formTitle: formDraft.formTitle,
          formDescription: formDraft.formDescription,
          paymentEnabled: formDraft.paymentEnabled,
          paymentAmount: formDraft.paymentAmount,
          paymentInstructions: formDraft.paymentInstructions,
          paymentQrUrl: formDraft.paymentQrUrl,
          collectFields: formDraft.collectFields,
        }),
      });
      syncUpdatedEvent(res.event);
      setFormConfigMsg({
        type: 'success',
        text: `Website form saved for "${res.event.title}" (${
          res.event.registrationOpen ? 'Collecting Data ON' : 'Collecting Stopped'
        }).`,
      });
    } catch (err) {
      setFormConfigMsg({ type: 'error', text: err.message });
    } finally {
      setSavingFormConfig(false);
    }
  };

  const handleToggleCollectingData = async () => {
    if (!formDraft || !formEventSlug) return;
    setFormConfigMsg({ type: '', text: '' });
    const nextOpen = !formDraft.registrationOpen;
    try {
      const res = await apiRequest(`/committee/events/${formEventSlug}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({
          registrationMode: 'website_form',
          registrationOpen: nextOpen,
        }),
      });
      syncUpdatedEvent(res.event);
      setFormConfigMsg({
        type: 'success',
        text: nextOpen
          ? `Started collecting registrations for "${res.event.title}".`
          : `Stopped collecting registrations for "${res.event.title}".`,
      });
    } catch (err) {
      setFormConfigMsg({ type: 'error', text: err.message });
    }
  };

  const handleUpdatePaymentStatus = async (reg, paymentStatus) => {
    try {
      const res = await apiRequest(`/committee/registrations/${reg._id}/payment`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({ paymentStatus }),
      });
      setRegistrations((prev) =>
        prev.map((r) => (r._id === reg._id ? res.registration : r))
      );
    } catch {
      // Ignore transient errors
    }
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    setEventSaveMsg({ type: '', text: '' });
    setSavingEvent(true);

    const domRegUrl = e.currentTarget.elements?.registrationUrl?.value;
    const finalRegUrl = domRegUrl !== undefined ? domRegUrl : eventDraft.registrationUrl;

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
      registrationMode: eventDraft.registrationMode,
      registrationUrl: eventDraft.registrationMode === 'google_form' ? finalRegUrl : eventDraft.registrationUrl,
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
        setFormEventSlug(res.event.slug);
        setFormDraft(toEditableEvent(res.event));
        setEventSaveMsg({
          type: 'success',
          text:
            res.event.registrationMode === 'website_form'
              ? 'Event created with Website Form enabled! Configure fields & Start Collecting in the Registrations & Forms tab.'
              : `Event created! Google Form URL in DB: ${res.event.registrationUrl || 'None (Link Soon)'}`,
        });
      } else {
        const res = await apiRequest(`/committee/events/${editingSlug}`, {
          method: 'PATCH',
          headers: committeeHeaders(),
          body: JSON.stringify(payload),
        });
        syncUpdatedEvent(res.event);
        setEventSaveMsg({
          type: 'success',
          text:
            res.event.registrationMode === 'website_form'
              ? 'Event saved with Website Form mode! Configure fields & Start Collecting in the Registrations & Forms tab.'
              : `Event saved! Google Form URL in DB: ${res.event.registrationUrl || 'None (Link Soon)'}`,
        });
      }
    } catch (err) {
      if (String(err.message || '').toLowerCase().includes('sign-in')) {
        handleCommitteeLogout();
        setCommitteeErr('Your session expired. Please sign in again to save changes.');
        return;
      }
      setEventSaveMsg({ type: 'error', text: err.message });
    } finally {
      setSavingEvent(false);
    }
  };

  const handleToggleEventDone = async (ev) => {
    const nextStatus = ev.status === 'past' ? 'upcoming' : 'past';
    try {
      const res = await apiRequest(`/committee/events/${ev.slug}`, {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      setEvents((prev) => prev.map((item) => (item.slug === ev.slug ? res.event : item)));
      if (editingSlug === ev.slug) {
        setEventDraft(toEditableEvent(res.event));
      }
      setEventSaveMsg({
        type: 'success',
        text: `Marked "${ev.title}" as ${nextStatus === 'past' ? 'Done / Past' : 'Upcoming'}.`,
      });
    } catch (err) {
      if (String(err.message || '').toLowerCase().includes('sign-in')) {
        handleCommitteeLogout();
        setCommitteeErr('Your session expired. Please sign in again to save changes.');
        return;
      }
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
      if (String(err.message || '').toLowerCase().includes('sign-in')) {
        handleCommitteeLogout();
        setCommitteeErr('Your session expired. Please sign in again to save changes.');
        return;
      }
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
    setCommunityMsg('');
    try {
      await apiRequest(`/committee/gallery/${id}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setGalleryItems((prev) => prev.filter((g) => g._id !== id));
      setCommunityMsg('Photo removed from Gallery.');
    } catch (err) {
      setCommunityMsg(err.message);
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
      setNewExecDraft({ userId: '', name: '', role: 'Vice President', password: '' });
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
      const wasForced = Boolean(officer?.mustChangePassword);
      const res = await apiRequest('/committee/change-password', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(ownPassDraft),
      });
      if (res.token) {
        setCommitteeToken(res.token);
        sessionStorage.setItem(COMMITTEE_TOKEN_KEY, res.token);
      }
      if (res.officer) {
        setOfficer(res.officer);
      }
      setOwnPassDraft({ currentPassword: '', newPassword: '' });
      setAccountMsg({ type: 'success', text: res.message });
      if (wasForced && res.token) {
        await loadCommitteeData(res.token);
      }
    } catch (err) {
      setAccountMsg({ type: 'error', text: err.message });
    }
  };

  const handleChangeOwnUserId = async (e) => {
    e.preventDefault();
    setAccountMsg({ type: '', text: '' });
    try {
      const res = await apiRequest('/committee/change-userid', {
        method: 'POST',
        headers: committeeHeaders(),
        body: JSON.stringify(ownUserIdDraft),
      });
      if (res.token) {
        setCommitteeToken(res.token);
        sessionStorage.setItem(COMMITTEE_TOKEN_KEY, res.token);
      }
      if (res.officer) {
        setOfficer(res.officer);
      }
      setOwnUserIdDraft({ currentPassword: '', newUserId: '' });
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
      'Payment Status',
      'Verified By',
      'Checked In',
      'Custom Responses',
    ];
    const rows = visibleRegistrations.map((r) => {
      const cleanResponses = {};
      for (const [k, v] of Object.entries(r.customResponses || {})) {
        cleanResponses[k] =
          typeof v === 'string' && v.startsWith('data:image/') ? '[Image Uploaded]' : v;
      }
      return [
        r.eventTitle,
        r.fullName,
        r.institutionType,
        r.collegeName,
        r.rollNumber,
        r.email,
        r.branch,
        r.yearOfStudy,
        r.paymentStatus || 'not_required',
        r.verifiedBy || '',
        r.checkedIn ? 'Yes' : 'No',
        JSON.stringify(cleanResponses),
      ];
    });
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

  const handleSaveBlogPost = async (e) => {
    e.preventDefault();
    setBlogMsg({ type: '', text: '' });
    const payload = {
      title: blogDraft.title,
      category: blogDraft.category,
      dateLabel: blogDraft.dateLabel,
      coverImage: blogDraft.coverImage,
      summary: blogDraft.summary,
      content: blogDraft.content,
      tags: blogDraft.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      published: blogDraft.published,
      featured: blogDraft.featured,
    };

    try {
      if (editingBlogSlug) {
        const res = await apiRequest(`/committee/blogs/${editingBlogSlug}`, {
          method: 'PATCH',
          headers: committeeHeaders(),
          body: JSON.stringify(payload),
        });
        setBlogPosts((prev) => prev.map((b) => (b.slug === editingBlogSlug ? res.post : b)));
        setBlogMsg({ type: 'success', text: res.message });
      } else {
        const res = await apiRequest('/committee/blogs', {
          method: 'POST',
          headers: committeeHeaders(),
          body: JSON.stringify(payload),
        });
        setBlogPosts((prev) => [res.post, ...prev]);
        setBlogMsg({ type: 'success', text: res.message });
      }
      setEditingBlogSlug('');
      setBlogDraft(EMPTY_BLOG_POST);
    } catch (err) {
      setBlogMsg({ type: 'error', text: err.message });
    }
  };

  const handleBlogCoverFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBlogMsg({ type: 'error', text: 'Please choose an image under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setBlogDraft((prev) => ({ ...prev, coverImage: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteBlogPost = async (slug) => {
    setBlogMsg({ type: '', text: '' });
    try {
      await apiRequest(`/committee/blogs/${slug}`, {
        method: 'DELETE',
        headers: committeeHeaders(),
      });
      setBlogPosts((prev) => prev.filter((b) => b.slug !== slug));
      if (editingBlogSlug === slug) {
        setEditingBlogSlug('');
        setBlogDraft(EMPTY_BLOG_POST);
      }
      setBlogMsg({ type: 'success', text: 'Blog post deleted.' });
    } catch (err) {
      setBlogMsg({ type: 'error', text: err.message });
    }
  };

  const handleSaveSiteSettings = async (e) => {
    e.preventDefault();
    setSettingsMsg({ type: '', text: '' });
    try {
      const res = await apiRequest('/committee/settings', {
        method: 'PATCH',
        headers: committeeHeaders(),
        body: JSON.stringify(siteSettings),
      });
      setSiteSettings(res.settings);
      setSettingsMsg({ type: 'success', text: res.message });
    } catch (err) {
      if (String(err.message || '').toLowerCase().includes('sign-in')) {
        handleCommitteeLogout();
        setCommitteeErr('Your session expired. Please sign in again to save changes.');
        return;
      }
      setSettingsMsg({ type: 'error', text: err.message });
    }
  };

  return (
    <main className="page-shell">
      <section className="page-header">
        <div className="container portal-head-row">
          <div>
            <div className="eyebrow">
              <span className="eyebrow__dot" aria-hidden="true" />
              CIPHER ADMIN · OUCE
            </div>
            <h1 className="page-title">
              EXECUTIVE{' '}
              <span className="page-title__accent">CONTROL CENTER.</span>
            </h1>
            <p className="page-lead">
              Private operations console for club executives to manage events, Google Form links,
              blog &amp; event reports, gallery uploads, CTF challenges, and social links.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {!officer ? (
            <div className="portal-auth-grid">
              <div className="card card--accent-top">
                <span className="card__mono-tag">EXECUTIVE AUTHENTICATION</span>
                <h2 className="portal-card-title">Executive ID &amp; Password Login</h2>
                <p className="card__text portal-auth-sub">
                  Sign in with your assigned Executive User ID and password.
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
                      autoComplete="username"
                      value={committeeAuth.userId}
                      onChange={(e) =>
                        setCommitteeAuth({ ...committeeAuth, userId: e.target.value })
                      }
                      placeholder="Enter your assigned Executive ID"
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

              {officer.mustChangePassword ? (
                <form className="card card--accent-top" onSubmit={handleChangeOwnPassword}>
                  <span className="card__mono-tag">SECURITY ACTION REQUIRED</span>
                  <h3 className="portal-sub-title">
                    Change Your Temporary Password to Unlock Portal Access
                  </h3>
                  <p className="card__text" style={{ marginBottom: '1rem' }}>
                    For account security, all portal operations are blocked until you replace your
                    initial password with a strong personal password (min 10 characters, using at
                    least 3 of uppercase, lowercase, numbers, or symbols).
                  </p>
                  {accountMsg.text && (
                    <div className={`status-banner status-banner--${accountMsg.type}`}>
                      {accountMsg.text}
                    </div>
                  )}
                  <div className="portal-form">
                    <label className="form-field">
                      <span>Current Temporary Password *</span>
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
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
                      <span>New Personal Password * (min 10 chars)</span>
                      <input
                        type="password"
                        required
                        minLength={10}
                        autoComplete="new-password"
                        value={ownPassDraft.newPassword}
                        onChange={(e) =>
                          setOwnPassDraft({ ...ownPassDraft, newPassword: e.target.value })
                        }
                      />
                    </label>
                    <button type="submit" className="btn btn--primary">
                      Set New Password &amp; Continue
                    </button>
                  </div>
                </form>
              ) : (
                <>
              <div className="kpi-strip">
                <div className="card kpi-card">
                  <span className="kpi-card__val">{events.length}</span>
                  <span className="kpi-card__label">Calendar Events</span>
                </div>
                <div className="card kpi-card">
                  <span className="kpi-card__val">{blogPosts.length}</span>
                  <span className="kpi-card__label">Blog &amp; Reports</span>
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
                  {
                    id: 'events',
                    label: 'Events & Calendar',
                    allowed: ['President', 'Vice President', 'General Secretary', 'Technical Secretary'].includes(officer.role),
                  },
                  {
                    id: 'registrations',
                    label: `Registrations & Forms (${registrations.length})`,
                    allowed: ['President', 'Vice President', 'General Secretary', 'Technical Secretary'].includes(officer.role),
                  },
                  {
                    id: 'blog',
                    label: `Blog & Reports (${blogPosts.length})`,
                    allowed: ['President', 'Vice President', 'General Secretary', 'Technical Secretary'].includes(officer.role),
                  },
                  {
                    id: 'gallery',
                    label: `Gallery (${galleryItems.length})`,
                    allowed: ['President', 'Vice President', 'General Secretary', 'Technical Secretary', 'Student Coordinator'].includes(officer.role),
                  },
                  {
                    id: 'ctf',
                    label: `CTFs (${ctfChallenges.length})`,
                    allowed: ['President', 'Technical Secretary', 'Vice President', 'General Secretary', 'Technical Head'].includes(officer.role),
                  },
                  {
                    id: 'applications',
                    label: `Applications (${applications.length})`,
                    allowed: ['President', 'Technical Secretary', 'Vice President', 'General Secretary'].includes(officer.role),
                  },
                  {
                    id: 'community',
                    label: 'Notices & Team',
                    allowed: ['President', 'Technical Secretary', 'Vice President', 'General Secretary'].includes(officer.role),
                  },
                  {
                    id: 'settings',
                    label: 'Site & Social Links',
                    allowed: ['President', 'Technical Secretary'].includes(officer.role),
                  },
                  {
                    id: 'accounts',
                    label: ['President', 'Technical Secretary'].includes(officer.role)
                      ? 'IDs, Passwords & Audit'
                      : 'My Account & Security',
                    allowed: true,
                  },
                ]
                  .filter((tab) => tab.allowed)
                  .map((tab) => (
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
                            {ev.scheduledDate || ev.dateLabel} ·{' '}
                            {ev.status === 'past' ? 'Done' : 'Upcoming'}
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
                          <>
                            <button
                              type="button"
                              className="btn btn--dark"
                              onClick={() =>
                                handleToggleEventDone({
                                  slug: editingSlug,
                                  title: eventDraft.title,
                                  status: eventDraft.status,
                                })
                              }
                            >
                              {eventDraft.status === 'past' ? 'Reopen Upcoming' : 'Mark Done ✓'}
                            </button>
                            {['President', 'Technical Secretary'].includes(officer.role) && (
                              <button
                                type="button"
                                className="remove-field-btn"
                                onClick={() => handleDeleteEvent(editingSlug)}
                              >
                                Delete Event
                              </button>
                            )}
                          </>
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

                      <div className="form-field">
                        <span>Registration Mode *</span>
                        <div className="reg-mode-toggle">
                          <label className="checkbox-pill">
                            <input
                              type="checkbox"
                              checked={eventDraft.registrationMode !== 'website_form'}
                              onChange={() =>
                                setEventDraft((prev) => ({
                                  ...prev,
                                  registrationMode: 'google_form',
                                }))
                              }
                            />
                            Google Form / Link
                          </label>
                          <label className="checkbox-pill">
                            <input
                              type="checkbox"
                              checked={eventDraft.registrationMode === 'website_form'}
                              onChange={() =>
                                setEventDraft((prev) => ({
                                  ...prev,
                                  registrationMode: 'website_form',
                                }))
                              }
                            />
                            Website Form
                          </label>
                        </div>
                      </div>
                    </div>

                    {eventDraft.registrationMode !== 'website_form' ? (
                      <div className="form-field">
                        <label htmlFor="event-reg-url">Google Form Registration URL</label>
                        <input
                          id="event-reg-url"
                          name="registrationUrl"
                          type="text"
                          value={eventDraft.registrationUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEventDraft((prev) => ({ ...prev, registrationUrl: val }));
                          }}
                          placeholder="https://docs.google.com/forms/... or forms.gle/..."
                        />
                        {eventDraft.status === 'past' && (
                          <span className="portal-mini-meta">
                            Status is Past/Done — set Status to Upcoming for Register button to appear.
                          </span>
                        )}
                        {!isCreatingEvent &&
                          (() => {
                            const savedUrl = events.find((e) => e.slug === editingSlug)?.registrationUrl;
                            return savedUrl ? (
                              <span className="portal-mini-meta">
                                Live in DB:{' '}
                                <a href={savedUrl} target="_blank" rel="noreferrer" className="portal-link">
                                  {savedUrl} ↗
                                </a>
                              </span>
                            ) : null;
                          })()}
                      </div>
                    ) : (
                      <div className="collect-config-box">
                        <div className="committee-editor__head">
                          <div>
                            <span className="card__mono-tag">WEBSITE FORM MODE ENABLED</span>
                            <p className="card__text" style={{ margin: '0.25rem 0 0' }}>
                              Configure form fields, field notes/examples, Payment QR, Start/Stop
                              Collecting, and view submitted responses in the{' '}
                              <strong>Registrations &amp; Forms</strong> tab.
                            </p>
                          </div>
                          {!isCreatingEvent && editingSlug && (
                            <button
                              type="button"
                              className="btn btn--dark"
                              onClick={() => {
                                selectFormEvent(editingSlug);
                                setCommitteeTab('registrations');
                              }}
                            >
                              Configure Form &amp; Responses →
                            </button>
                          )}
                        </div>
                      </div>
                    )}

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

                    {eventSaveMsg.text && (
                      <div className={`status-banner status-banner--${eventSaveMsg.type}`}>
                        {eventSaveMsg.text}
                      </div>
                    )}

                    <button type="submit" className="btn btn--primary" disabled={savingEvent}>
                      {savingEvent
                        ? 'Saving to Database…'
                        : isCreatingEvent
                        ? 'Create Event & Pin Date'
                        : 'Save Event & Update Calendar'}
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
                          {['President', 'Technical Secretary'].includes(officer.role) && (
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleDeleteCtfChallenge(ch.id)}
                            >
                              Delete
                            </button>
                          )}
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
                <div className="portal-stack">
                  <div className="card card--accent-top">
                    <div className="committee-editor__head">
                      <div>
                        <span className="card__mono-tag">WEBSITE REGISTRATION FORM BUILDER</span>
                        <h3 className="portal-sub-title">
                          Configure Form Fields, Payment QR &amp; Data Collection
                        </h3>
                      </div>
                      <div className="form-field" style={{ minWidth: '280px' }}>
                        <span>Select Event to Configure</span>
                        <select
                          value={formEventSlug}
                          onChange={(e) => selectFormEvent(e.target.value)}
                        >
                          {events.map((ev) => (
                            <option key={ev.slug} value={ev.slug}>
                              {ev.title} ·{' '}
                              {ev.registrationMode === 'website_form'
                                ? ev.registrationOpen
                                  ? '[Website Form · Collecting ON]'
                                  : '[Website Form · Stopped]'
                                : '[Google Form Mode]'}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {formConfigMsg.text && (
                      <div
                        className={`status-banner status-banner--${formConfigMsg.type}`}
                        style={{ marginTop: '0.85rem' }}
                      >
                        {formConfigMsg.text}
                      </div>
                    )}

                    {formDraft && (
                      formDraft.registrationMode !== 'website_form' ? (
                        <div className="collect-config-box" style={{ marginTop: '1rem' }}>
                          <div className="committee-editor__head">
                            <div>
                              <span className="card__mono-tag">GOOGLE FORM MODE ACTIVE</span>
                              <p className="card__text" style={{ margin: '0.35rem 0 0' }}>
                                <strong>{formDraft.title}</strong> is currently using an external
                                Google Form / link (
                                {formDraft.registrationUrl || 'no URL added yet'}). Switch it to{' '}
                                <strong>Website Form</strong> in Events &amp; Calendar (or click
                                below) to build and open a custom form here.
                              </p>
                            </div>
                            <button
                              type="button"
                              className="btn btn--primary"
                              onClick={() =>
                                setFormDraft((prev) =>
                                  prev ? { ...prev, registrationMode: 'website_form' } : prev
                                )
                              }
                            >
                              Switch to Website Form
                            </button>
                          </div>
                        </div>
                      ) : (
                        <form
                          className="portal-form"
                          style={{ marginTop: '1rem' }}
                          onSubmit={handleSaveFormConfig}
                        >
                          <div className="collect-status-bar">
                            <div>
                              <span className="card__mono-tag">COLLECTION STATUS</span>
                              <div className="collect-status-row">
                                <span
                                  className={`tag-pill ${
                                    formDraft.registrationOpen ? 'tag-pill--crimson' : ''
                                  }`}
                                >
                                  {formDraft.registrationOpen
                                    ? 'START · COLLECTING DATA LIVE'
                                    : 'STOPPED · NOT COLLECTING'}
                                </span>
                                <span className="portal-mini-meta">
                                  Toggle live submissions on the public Events page without
                                  losing your form fields.
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className={`btn ${
                                formDraft.registrationOpen ? 'btn--dark' : 'btn--primary'
                              }`}
                              onClick={handleToggleCollectingData}
                            >
                              {formDraft.registrationOpen
                                ? 'Stop Collecting Data'
                                : 'Start Collecting Data'}
                            </button>
                          </div>

                          <div className="portal-two-col">
                            <label className="form-field">
                              <span>Form Title (Shown to Students)</span>
                              <input
                                type="text"
                                value={formDraft.formTitle}
                                onChange={(e) =>
                                  setFormDraft({ ...formDraft, formTitle: e.target.value })
                                }
                                placeholder={formDraft.title}
                              />
                            </label>
                            <label className="form-field">
                              <span>Form Description / Filling Instructions</span>
                              <textarea
                                rows={2}
                                value={formDraft.formDescription}
                                onChange={(e) =>
                                  setFormDraft({ ...formDraft, formDescription: e.target.value })
                                }
                                placeholder="e.g. Fill details carefully as certificates use your Full Name. Pay via QR below if applicable."
                              />
                            </label>
                          </div>

                          <div className="collect-config-box">
                            <div className="committee-editor__head">
                              <label className="checkbox-pill">
                                <input
                                  type="checkbox"
                                  checked={Boolean(formDraft.paymentEnabled)}
                                  onChange={(e) => handleTogglePaymentEnabled(e.target.checked)}
                                />
                                Enable Payment QR &amp; Screenshot Upload
                              </label>
                              <span className="portal-mini-meta">
                                Students scan QR, pay, and upload payment proof pic for your
                                physical statement check.
                              </span>
                            </div>

                            {formDraft.paymentEnabled && (
                              <div className="payment-config-grid">
                                <div className="portal-form">
                                  <div className="portal-two-col">
                                    <label className="form-field">
                                      <span>Fee / Amount Label</span>
                                      <input
                                        type="text"
                                        value={formDraft.paymentAmount}
                                        onChange={(e) =>
                                          setFormDraft({
                                            ...formDraft,
                                            paymentAmount: e.target.value,
                                          })
                                        }
                                        placeholder="e.g. ₹150 per participant"
                                      />
                                    </label>
                                    <label className="form-field">
                                      <span>Upload Payment QR Image (under 2 MB)</span>
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp,image/gif"
                                        onChange={handlePaymentQrFile}
                                      />
                                    </label>
                                  </div>
                                  <label className="form-field">
                                    <span>Or Payment QR Image URL</span>
                                    <input
                                      type="text"
                                      value={formDraft.paymentQrUrl}
                                      onChange={(e) =>
                                        setFormDraft({
                                          ...formDraft,
                                          paymentQrUrl: e.target.value,
                                        })
                                      }
                                      placeholder="https://... or /media/..."
                                    />
                                  </label>
                                  <label className="form-field">
                                    <span>Payment Instructions / UPI Note</span>
                                    <textarea
                                      rows={2}
                                      value={formDraft.paymentInstructions}
                                      onChange={(e) =>
                                        setFormDraft({
                                          ...formDraft,
                                          paymentInstructions: e.target.value,
                                        })
                                      }
                                      placeholder="e.g. Scan QR, pay via GPay/PhonePe, and upload screenshot showing UTR / Transaction ID."
                                    />
                                  </label>
                                </div>
                                {formDraft.paymentQrUrl && (
                                  <div className="payment-qr-preview">
                                    <span className="card__mono-tag">QR PREVIEW</span>
                                    <img src={formDraft.paymentQrUrl} alt="Event Payment QR" />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="collect-config-box">
                            <div className="collect-config-box__head">
                              <span className="card__mono-tag">
                                REGISTRATION DETAILS TO COLLECT (ENABLE, MANDATORY &amp; FIELD NOTES)
                              </span>
                            </div>

                            <div className="collect-field-list">
                              {formDraft.collectFields.map((field, idx) => (
                                <div
                                  key={`${field.key}-${idx}`}
                                  className="collect-field-card"
                                >
                                  <div className="collect-field-card__top">
                                    <div className="collect-field-card__meta">
                                      <input
                                        type="text"
                                        className="collect-field-label-input"
                                        value={field.label}
                                        onChange={(e) =>
                                          updateFormFieldProp(idx, 'label', e.target.value)
                                        }
                                        placeholder="Field Label"
                                      />
                                      <select
                                        value={field.type}
                                        disabled={field.isCore && field.key !== 'yearOfStudy'}
                                        onChange={(e) =>
                                          updateFormFieldProp(idx, 'type', e.target.value)
                                        }
                                      >
                                        {FIELD_TYPE_OPTIONS.map((opt) => (
                                          <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <div className="collect-field-row__toggles">
                                      <label className="checkbox-pill">
                                        <input
                                          type="checkbox"
                                          checked={field.enabled !== false}
                                          onChange={() => toggleFormFieldFlag(idx, 'enabled')}
                                        />
                                        Enable in Form
                                      </label>
                                      <label className="checkbox-pill">
                                        <input
                                          type="checkbox"
                                          checked={Boolean(field.required)}
                                          onChange={() => toggleFormFieldFlag(idx, 'required')}
                                        />
                                        Mandatory
                                      </label>
                                      <button
                                        type="button"
                                        className="checkin-btn"
                                        onClick={() => moveFormField(idx, -1)}
                                        disabled={idx === 0}
                                        title="Move up"
                                      >
                                        ↑
                                      </button>
                                      <button
                                        type="button"
                                        className="checkin-btn"
                                        onClick={() => moveFormField(idx, 1)}
                                        disabled={idx === formDraft.collectFields.length - 1}
                                        title="Move down"
                                      >
                                        ↓
                                      </button>
                                      {!field.isCore && (
                                        <button
                                          type="button"
                                          className="remove-field-btn"
                                          onClick={() => removeFormField(idx)}
                                        >
                                          Remove
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="collect-field-card__sub">
                                    <input
                                      type="text"
                                      value={field.description || ''}
                                      onChange={(e) =>
                                        updateFormFieldProp(idx, 'description', e.target.value)
                                      }
                                      placeholder="Description / example note to help students fill correctly (optional)"
                                    />
                                    {['select', 'radio', 'checkbox'].includes(field.type) && (
                                      <input
                                        type="text"
                                        value={(field.options || []).join(', ')}
                                        onChange={(e) =>
                                          updateFormFieldProp(
                                            idx,
                                            'options',
                                            e.target.value
                                              .split(',')
                                              .map((s) => s.trim())
                                              .filter(Boolean)
                                          )
                                        }
                                        placeholder="Options (comma-separated, e.g. Option A, Option B)"
                                      />
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>

                            <div className="add-field-grid">
                              <input
                                type="text"
                                placeholder="New field label (e.g. UTR Number / T-Shirt Size)"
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
                                {FIELD_TYPE_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                placeholder="Description / helper example (optional)"
                                value={newFieldDraft.description}
                                onChange={(e) =>
                                  setNewFieldDraft({
                                    ...newFieldDraft,
                                    description: e.target.value,
                                  })
                                }
                              />
                              {['select', 'radio', 'checkbox'].includes(newFieldDraft.type) && (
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
                              <div className="add-field-grid__actions">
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
                                  Mandatory
                                </label>
                                <button
                                  type="button"
                                  className="btn btn--dark"
                                  onClick={addCustomFormField}
                                >
                                  + Add Field
                                </button>
                              </div>
                            </div>
                          </div>

                          <div>
                            <button
                              type="submit"
                              className="btn btn--primary"
                              disabled={savingFormConfig}
                            >
                              {savingFormConfig ? 'Saving Form…' : 'Save Website Form Settings'}
                            </button>
                          </div>
                        </form>
                      )
                    )}
                  </div>

                  <div className="card">
                    <div className="committee-roster-head">
                      <div>
                        <span className="card__mono-tag">RESPONSES &amp; PAYMENT VERIFICATION</span>
                        <h3 className="portal-sub-title">
                          Submitted Registrations ({visibleRegistrations.length})
                        </h3>
                      </div>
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
                              <th>Collected Details &amp; Proof Pics</th>
                              <th>Payment</th>
                              <th>Check-In</th>
                            </tr>
                          </thead>
                          <tbody>
                            {visibleRegistrations.map((r) => (
                              <tr key={r._id}>
                                <td>
                                  <strong>{r.fullName || '—'}</strong>
                                  <div className="portal-mini-meta">{r.email || '—'}</div>
                                </td>
                                <td>{r.collegeName || '—'}</td>
                                <td>
                                  {[r.rollNumber, r.branch, r.yearOfStudy]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </td>
                                <td>{r.eventTitle}</td>
                                <td>
                                  {Object.entries(r.customResponses || {}).length === 0 ? (
                                    <span className="portal-mini-meta">—</span>
                                  ) : (
                                    Object.entries(r.customResponses).map(([k, v]) => {
                                      const isImg =
                                        typeof v === 'string' &&
                                        (v.startsWith('data:image/') ||
                                          /\.(png|jpe?g|webp|gif)(\?|$)/i.test(v));
                                      return (
                                        <div key={k} className="portal-mini-meta">
                                          <strong>{k}:</strong>{' '}
                                          {isImg ? (
                                            <button
                                              type="button"
                                              className="proof-thumb-btn"
                                              onClick={() =>
                                                setPreviewProofImage({
                                                  src: v,
                                                  title: `${r.fullName || r.email} · ${k}`,
                                                  sub: `${r.eventTitle} (${r.rollNumber || r.email})`,
                                                })
                                              }
                                            >
                                              View Screenshot ↗
                                            </button>
                                          ) : Array.isArray(v) ? (
                                            v.join(', ')
                                          ) : (
                                            String(v)
                                          )}
                                        </div>
                                      );
                                    })
                                  )}
                                </td>
                                <td>
                                  {r.paymentStatus && r.paymentStatus !== 'not_required' ? (
                                    <div className="payment-verify-cell">
                                      <span
                                        className={`tag-pill ${
                                          r.paymentStatus === 'verified'
                                            ? 'tag-pill--verified'
                                            : r.paymentStatus === 'rejected'
                                            ? 'tag-pill--crimson'
                                            : ''
                                        }`}
                                      >
                                        {r.paymentStatus}
                                      </span>
                                      <div className="payment-verify-btns">
                                        <button
                                          type="button"
                                          className="checkin-btn checkin-btn--done"
                                          onClick={() =>
                                            handleUpdatePaymentStatus(r, 'verified')
                                          }
                                        >
                                          Verify
                                        </button>
                                        <button
                                          type="button"
                                          className="remove-field-btn"
                                          onClick={() =>
                                            handleUpdatePaymentStatus(r, 'rejected')
                                          }
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="portal-mini-meta">Free / N/A</span>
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

                  {previewProofImage && (
                    <div
                      className="modal-backdrop"
                      role="dialog"
                      aria-modal="true"
                      onClick={() => setPreviewProofImage(null)}
                    >
                      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-card__head">
                          <div>
                            <span className="card__mono-tag">PAYMENT / IMAGE PROOF</span>
                            <h3 className="modal-card__title">{previewProofImage.title}</h3>
                            <p className="portal-mini-meta">{previewProofImage.sub}</p>
                          </div>
                          <button
                            type="button"
                            className="modal-card__close"
                            aria-label="Close preview"
                            onClick={() => setPreviewProofImage(null)}
                          >
                            ×
                          </button>
                        </div>
                        <img
                          src={previewProofImage.src}
                          alt={previewProofImage.title}
                          className="proof-modal-img"
                        />
                      </div>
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

              {committeeTab === 'blog' && (
                <div className="portal-two-col">
                  <form className="card card--accent-top" onSubmit={handleSaveBlogPost}>
                    <span className="card__mono-tag">
                      {editingBlogSlug ? 'EDIT BLOG POST' : 'PUBLISH NEW POST'}
                    </span>
                    <h3 className="portal-sub-title">
                      {editingBlogSlug ? 'Edit Article / Event Report' : 'Write Blog / Event Report'}
                    </h3>
                    {blogMsg.text && (
                      <div className={`status-banner status-banner--${blogMsg.type}`}>
                        {blogMsg.text}
                      </div>
                    )}
                    <div className="portal-form">
                      <label className="form-field">
                        <span>Title *</span>
                        <input
                          type="text"
                          required
                          value={blogDraft.title}
                          onChange={(e) => setBlogDraft({ ...blogDraft, title: e.target.value })}
                          placeholder="e.g. Cipher Club Inauguration Recap"
                        />
                      </label>
                      <div className="portal-two-col">
                        <label className="form-field">
                          <span>Category *</span>
                          <select
                            value={blogDraft.category}
                            onChange={(e) =>
                              setBlogDraft({ ...blogDraft, category: e.target.value })
                            }
                          >
                            {BLOG_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="form-field">
                          <span>Date Label</span>
                          <input
                            type="text"
                            value={blogDraft.dateLabel}
                            onChange={(e) =>
                              setBlogDraft({ ...blogDraft, dateLabel: e.target.value })
                            }
                            placeholder="e.g. 17 December 2026"
                          />
                        </label>
                      </div>
                      <div className="portal-two-col">
                        <label className="form-field">
                          <span>Upload Cover Image (under 2 MB)</span>
                          <input type="file" accept="image/*" onChange={handleBlogCoverFile} />
                        </label>
                        <label className="form-field">
                          <span>Or Cover Image URL</span>
                          <input
                            type="text"
                            value={blogDraft.coverImage}
                            onChange={(e) =>
                              setBlogDraft({ ...blogDraft, coverImage: e.target.value })
                            }
                            placeholder="/media/inauguration-poster.jpg or https://..."
                          />
                        </label>
                      </div>
                      <label className="form-field">
                        <span>Summary *</span>
                        <textarea
                          rows={2}
                          required
                          value={blogDraft.summary}
                          onChange={(e) => setBlogDraft({ ...blogDraft, summary: e.target.value })}
                          placeholder="Short summary shown on the Blog card"
                        />
                      </label>
                      <label className="form-field">
                        <span>Full Article Content * (blank line separates paragraphs)</span>
                        <textarea
                          rows={6}
                          required
                          value={blogDraft.content}
                          onChange={(e) => setBlogDraft({ ...blogDraft, content: e.target.value })}
                          placeholder="Write your full event report, workshop notes, or writeup..."
                        />
                      </label>
                      <label className="form-field">
                        <span>Tags (comma-separated)</span>
                        <input
                          type="text"
                          value={blogDraft.tagsText}
                          onChange={(e) => setBlogDraft({ ...blogDraft, tagsText: e.target.value })}
                          placeholder="Inauguration, OUCE, CTF"
                        />
                      </label>
                      <div className="portal-auth-actions">
                        <button type="submit" className="btn btn--primary">
                          {editingBlogSlug ? 'Save Article Changes' : 'Publish Blog Post'}
                        </button>
                        {editingBlogSlug && (
                          <button
                            type="button"
                            className="btn btn--ghost"
                            onClick={() => {
                              setEditingBlogSlug('');
                              setBlogDraft(EMPTY_BLOG_POST);
                            }}
                          >
                            Cancel Edit
                          </button>
                        )}
                      </div>
                    </div>
                  </form>

                  <div className="card">
                    <span className="card__mono-tag">PUBLISHED &amp; DRAFTS</span>
                    <h3 className="portal-sub-title">Manage Blog Posts ({blogPosts.length})</h3>
                    <div className="portal-list">
                      {blogPosts.map((post) => (
                        <div key={post.slug} className="portal-list-item">
                          <div>
                            <strong>{post.title}</strong>
                            <div className="portal-mini-meta">
                              {post.category} · {post.dateLabel} ·{' '}
                              {post.published ? 'Published' : 'Draft'}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '0.4rem' }}>
                            <button
                              type="button"
                              className="btn btn--ghost"
                              onClick={() => {
                                setEditingBlogSlug(post.slug);
                                setBlogDraft({
                                  title: post.title || '',
                                  category: post.category || 'Event Report',
                                  dateLabel: post.dateLabel || '',
                                  coverImage: post.coverImage || '',
                                  summary: post.summary || '',
                                  content: post.content || '',
                                  tagsText: (post.tags || []).join(', '),
                                  published: post.published !== false,
                                  featured: Boolean(post.featured),
                                });
                              }}
                            >
                              Edit
                            </button>
                            {['President', 'Technical Secretary'].includes(officer.role) && (
                              <button
                                type="button"
                                className="remove-field-btn"
                                onClick={() => handleDeleteBlogPost(post.slug)}
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {committeeTab === 'settings' && (
                <form className="card card--accent-top" onSubmit={handleSaveSiteSettings}>
                  <span className="card__mono-tag">LIVE SITE CONFIGURATION</span>
                  <h3 className="portal-sub-title">Contact Email, Socials &amp; Default Google Form</h3>
                  <p className="card__text" style={{ marginBottom: '1rem' }}>
                    Changes here update the Footer, Contact page, and Events Register buttons live
                    without redeploying code.
                  </p>
                  {settingsMsg.text && (
                    <div className={`status-banner status-banner--${settingsMsg.type}`}>
                      {settingsMsg.text}
                    </div>
                  )}
                  <div className="portal-form">
                    <div className="portal-two-col">
                      <label className="form-field">
                        <span>Club Contact Email *</span>
                        <input
                          type="email"
                          required
                          value={siteSettings.contactEmail}
                          onChange={(e) =>
                            setSiteSettings({ ...siteSettings, contactEmail: e.target.value })
                          }
                        />
                      </label>
                      <label className="form-field">
                        <span>Default Event Registration Google Form URL</span>
                        <input
                          type="text"
                          value={siteSettings.defaultRegistrationFormUrl}
                          onChange={(e) =>
                            setSiteSettings({
                              ...siteSettings,
                              defaultRegistrationFormUrl: e.target.value,
                            })
                          }
                          placeholder="https://docs.google.com/forms/... or forms.gle/..."
                        />
                      </label>
                    </div>
                    <div className="portal-two-col">
                      <label className="form-field">
                        <span>Instagram Profile URL</span>
                        <input
                          type="text"
                          value={siteSettings.instagramUrl}
                          onChange={(e) =>
                            setSiteSettings({ ...siteSettings, instagramUrl: e.target.value })
                          }
                          placeholder="https://instagram.com/..."
                        />
                      </label>
                      <label className="form-field">
                        <span>LinkedIn Page URL</span>
                        <input
                          type="text"
                          value={siteSettings.linkedinUrl}
                          onChange={(e) =>
                            setSiteSettings({ ...siteSettings, linkedinUrl: e.target.value })
                          }
                          placeholder="https://linkedin.com/company/..."
                        />
                      </label>
                    </div>
                    <div>
                      <button type="submit" className="btn btn--primary">
                        Save Site Settings
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {committeeTab === 'accounts' && (
                <div className="portal-two-col">
                  <div className="portal-stack">
                    {['President', 'Technical Secretary'].includes(officer.role) && (
                    <form className="card card--accent-top" onSubmit={handleCreateExecutiveAccount}>
                      <span className="card__mono-tag">EXECUTIVE ACCOUNTS (ADMIN ONLY)</span>
                      <h3 className="portal-sub-title">Create Executive ID &amp; Password</h3>
                      {accountMsg.text && (
                        <div className={`status-banner status-banner--${accountMsg.type}`}>
                          {accountMsg.text}
                        </div>
                      )}
                      <div className="portal-form">
                        <div className="portal-two-col">
                          <label className="form-field">
                            <span>User ID * (non-guessable)</span>
                            <input
                              type="text"
                              required
                              value={newExecDraft.userId}
                              onChange={(e) =>
                                setNewExecDraft({ ...newExecDraft, userId: e.target.value })
                              }
                              placeholder="e.g. handle.x9k2@ouce"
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
                            <span>Temporary Password * (min 10 chars)</span>
                            <input
                              type="password"
                              required
                              minLength={10}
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
                    )}

                    <form className="card" onSubmit={handleChangeOwnPassword}>
                      <span className="card__mono-tag">MY CREDENTIALS</span>
                      <h3 className="portal-sub-title">Change My Password ({officer.userId})</h3>
                      {!['President', 'Technical Secretary'].includes(officer.role) && accountMsg.text && (
                        <div className={`status-banner status-banner--${accountMsg.type}`}>
                          {accountMsg.text}
                        </div>
                      )}
                      <div className="portal-form">
                        <label className="form-field">
                          <span>Current Password *</span>
                          <input
                            type="password"
                            required
                            autoComplete="current-password"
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
                          <span>New Password * (min 10 chars, mixed case + digit/symbol)</span>
                          <input
                            type="password"
                            required
                            minLength={10}
                            autoComplete="new-password"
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

                    <form className="card" onSubmit={handleChangeOwnUserId}>
                      <span className="card__mono-tag">USERNAME PRIVACY</span>
                      <h3 className="portal-sub-title">Change My Executive User ID</h3>
                      <div className="portal-form">
                        <label className="form-field">
                          <span>New Non-Guessable User ID *</span>
                          <input
                            type="text"
                            required
                            minLength={3}
                            value={ownUserIdDraft.newUserId}
                            onChange={(e) =>
                              setOwnUserIdDraft({ ...ownUserIdDraft, newUserId: e.target.value })
                            }
                            placeholder="e.g. cipher.k9m4@ouce"
                          />
                        </label>
                        <label className="form-field">
                          <span>Current Password *</span>
                          <input
                            type="password"
                            required
                            autoComplete="current-password"
                            value={ownUserIdDraft.currentPassword}
                            onChange={(e) =>
                              setOwnUserIdDraft({
                                ...ownUserIdDraft,
                                currentPassword: e.target.value,
                              })
                            }
                          />
                        </label>
                        <button type="submit" className="btn btn--dark">
                          Update User ID
                        </button>
                      </div>
                    </form>
                  </div>

                  {['President', 'Technical Secretary'].includes(officer.role) && (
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
                                  {acc.mustChangePassword ? ' · Password Reset Pending' : ''}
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
                      <span className="card__mono-tag">PERSISTENT SECURITY TRAIL</span>
                      <h3 className="portal-sub-title">Executive &amp; Auth Audit Log</h3>
                      {auditLog.length === 0 ? (
                        <p className="card__text">No security or audit events recorded yet.</p>
                      ) : (
                        <div className="portal-list">
                          {auditLog.slice(0, 25).map((entry) => (
                            <div key={entry.id} className="portal-list-item">
                              <div>
                                <strong>{entry.action}</strong>
                                {entry.target ? `: ${entry.target}` : ''}
                                <div className="portal-mini-meta">
                                  {entry.actor} · {entry.outcome || 'success'} · IP:{' '}
                                  <code>{entry.ip || 'unknown'}</code> ·{' '}
                                  {new Date(entry.timestamp).toLocaleString('en-IN')}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  )}
                </div>
              )}
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

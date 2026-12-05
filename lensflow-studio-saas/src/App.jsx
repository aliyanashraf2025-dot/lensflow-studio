import React, { useState, useEffect, useMemo } from 'react';
import {
  Camera, Layers, BellRing, Calendar as CalendarIcon, Users, Plus, LogOut,
  Search, Clock, MapPin, Phone, Pencil, Trash2, CheckCircle2, AlertCircle,
  AlertTriangle, MessageCircle, Check, UserPlus, Banknote, ChevronLeft, ChevronRight, Lock
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import AuthPage from './components/AuthPage';
import EventModal from './components/EventModal';
import CrewModal from './components/CrewModal';

function formatDateNice(dateStr) {
  if (!dateStr) return 'No Date';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  });
}

function formatMoney(n) {
  return 'Rs. ' + (Number(n) || 0).toLocaleString('en-PK');
}

function getEventReadiness(ev) {
  const slots = ev.event_slots || [];
  if (slots.length === 0) return 'unassigned';
  if (slots.some((s) => !s.crew_id || s.status === 'unassigned' || s.status === 'declined')) return 'unassigned';
  if (slots.some((s) => s.status === 'pending')) return 'pending';
  return 'confirmed';
}

function buildWhatsAppUrl(crew, ev, slot) {
  const cleanPhone = (crew?.phone || '').replace(/[^\d]/g, '');
  if (cleanPhone.length < 10) return null;
  const msg = `Salam ${crew.name}, checking in regarding ${ev.client_name}'s ${ev.event_type} on ${formatDateNice(ev.event_date)} at ${ev.reporting_time || 'TBD'} (${ev.venue}). Role: ${slot.role}. Please confirm if you are OK for this booking!`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [events, setEvents] = useState([]);
  const [crew, setCrew] = useState([]);
  const [activeTab, setActiveTab] = useState('events');
  const [eventFilter, setEventFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [followupFilter, setFollowupFilter] = useState('all');

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedCalDate, setSelectedCalDate] = useState(now.toISOString().slice(0, 10));

  const [eventModal, setEventModal] = useState({ open: false, item: null, prefillDate: null });
  const [crewModal, setCrewModal] = useState({ open: false, item: null });
  const [toast, setToast] = useState('');

  function showToast(msg) {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setProfile(null);
      setEvents([]);
      setCrew([]);
      return;
    }
    loadWorkspaceData();
  }, [session]);

  async function loadWorkspaceData() {
    const [profRes, crewRes, evRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', session.user.id).single(),
      supabase.from('crew_members').select('*').order('name'),
      supabase.from('events').select('*, event_slots(*)').order('event_date', { ascending: true }),
    ]);
    if (profRes.data) setProfile(profRes.data);
    if (crewRes.data) setCrew(crewRes.data);
    if (evRes.data) setEvents(evRes.data);
  }

  const crewMap = useMemo(() => {
    const map = {};
    crew.forEach((c) => { map[c.id] = c; });
    return map;
  }, [crew]);

  function getCrewClashesOnDate(crewId, dateStr, excludeEventId) {
    if (!crewId || !dateStr) return [];
    return events.filter(
      (ev) => ev.id !== excludeEventId &&
        ev.event_date === dateStr &&
        (ev.event_slots || []).some((s) => s.crew_id === crewId && s.status !== 'declined')
    );
  }

  // ==================== MUTATIONS ====================
  async function handleSaveEvent(payload) {
    const { id, slots, ...eventFields } = payload;
    let eventId = id;
    if (id) {
      const { error } = await supabase.from('events').update(eventFields).eq('id', id);
      if (error) return showToast(error.message);
      await supabase.from('event_slots').delete().eq('event_id', id);
    } else {
      const { data, error } = await supabase
        .from('events')
        .insert({ ...eventFields, user_id: session.user.id })
        .select()
        .single();
      if (error) return showToast(error.message);
      eventId = data.id;
    }

    if (slots.length > 0) {
      const rows = slots.map((s) => ({
        user_id: session.user.id,
        event_id: eventId,
        role: s.role,
        crew_id: s.crew_id || null,
        status: s.status || 'unassigned',
        note: s.note || '',
      }));
      await supabase.from('event_slots').insert(rows);
    }
    await loadWorkspaceData();
    showToast(id ? 'Event updated!' : 'New event saved!');
  }

  async function handleDeleteEvent(ev) {
    if (!window.confirm(`Delete "${ev.client_name}" and all its crew assignments?`)) return;
    await supabase.from('events').delete().eq('id', ev.id);
    await loadWorkspaceData();
    showToast('Event deleted');
  }

  async function handleSlotChange(ev, slot, patch) {
    const nextCrewId = 'crew_id' in patch ? (patch.crew_id || null) : slot.crew_id;
    let nextStatus = patch.status || slot.status;
    if ('crew_id' in patch) {
      if (!nextCrewId) nextStatus = 'unassigned';
      else if (slot.status === 'unassigned' || slot.status === 'declined') nextStatus = 'pending';
    }
    await supabase.from('event_slots').update({ crew_id: nextCrewId, status: nextStatus }).eq('id', slot.id);
    await loadWorkspaceData();
    if ('crew_id' in patch && nextCrewId) {
      const clashes = getCrewClashesOnDate(nextCrewId, ev.event_date, ev.id);
      if (clashes.length > 0) {
        showToast(`Warning: ${crewMap[nextCrewId]?.name} is already booked on ${formatDateNice(ev.event_date)}!`);
        return;
      }
    }
    showToast('Crew slot updated');
  }

  async function handleQuickAddSlot(eventId) {
    await supabase.from('event_slots').insert({
      user_id: session.user.id,
      event_id: eventId,
      role: 'Photographer',
      crew_id: null,
      status: 'unassigned',
    });
    await loadWorkspaceData();
    showToast('Added role slot');
  }

  async function handleSaveCrew(payload) {
    const { id, ...fields } = payload;
    if (id) {
      await supabase.from('crew_members').update(fields).eq('id', id);
      showToast('Crew member updated');
    } else {
      await supabase.from('crew_members').insert({ ...fields, user_id: session.user.id });
      showToast('Crew member added');
    }
    await loadWorkspaceData();
  }

  async function handleDeleteCrew(c) {
    if (!window.confirm(`Remove "${c.name}" from your crew roster?`)) return;
    await supabase.from('crew_members').delete().eq('id', c.id);
    await loadWorkspaceData();
    showToast('Crew member removed');
  }

  // ==================== ENV SETUP GUARD ====================
  if (!isSupabaseConfigured) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-950 text-white">
        <div className="max-w-lg bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-3">
          <h1 className="text-lg font-bold">Connect Supabase to Launch LensFlow Studio</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Copy <code className="bg-slate-800 px-1.5 py-0.5 rounded">.env.example</code> to <code className="bg-slate-800 px-1.5 py-0.5 rounded">.env</code> and add your <code className="bg-slate-800 px-1.5 py-0.5 rounded">VITE_SUPABASE_URL</code> and <code className="bg-slate-800 px-1.5 py-0.5 rounded">VITE_SUPABASE_ANON_KEY</code>, then restart <code className="bg-slate-800 px-1.5 py-0.5 rounded">npm run dev</code>. See <strong>README.md</strong> for the 3-step setup guide.
          </p>
        </div>
      </div>
    );
  }

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading workspace...</div>;
  }

  if (!session) return <AuthPage />;

  // Optional SaaS Approval Gate (triggers only if you set profiles.is_approved default to false in schema.sql)
  if (profile && profile.is_approved === false) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <Lock className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">Account Pending Activation</h2>
          <p className="text-xs text-slate-600">
            Your studio account (<strong>{session.user.email}</strong>) is waiting for admin approval. Contact the administrator to activate your license.
          </p>
          <button onClick={() => supabase.auth.signOut()} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // ==================== METRICS & FILTERING ====================
  const dateCountsAll = {};
  let unassignedSlots = 0;
  let pendingSlots = 0;
  let fullyConfirmed = 0;

  events.forEach((ev) => {
    dateCountsAll[ev.event_date] = (dateCountsAll[ev.event_date] || 0) + 1;
    if (getEventReadiness(ev) === 'confirmed') fullyConfirmed++;
    (ev.event_slots || []).forEach((s) => {
      if (!s.crew_id || s.status === 'unassigned' || s.status === 'declined') unassignedSlots++;
      else if (s.status === 'pending') pendingSlots++;
    });
  });

  const multiDatesCount = Object.values(dateCountsAll).filter((c) => c >= 2).length;
  const totalFollowUps = unassignedSlots + pendingSlots;

  const filteredEvents = events.filter((ev) => {
    if (eventFilter === 'multi' && (dateCountsAll[ev.event_date] || 0) < 2) return false;
    if (eventFilter === 'action' && getEventReadiness(ev) === 'confirmed') return false;
    if (eventFilter === 'confirmed' && getEventReadiness(ev) !== 'confirmed') return false;
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const crewNames = (ev.event_slots || []).map((s) => crewMap[s.crew_id]?.name || '').join(' ');
      const hay = `${ev.client_name} ${ev.event_type} ${ev.venue} ${ev.requirements} ${ev.event_date} ${crewNames}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const groupedByDate = {};
  filteredEvents.forEach((ev) => {
    if (!groupedByDate[ev.event_date]) groupedByDate[ev.event_date] = [];
    groupedByDate[ev.event_date].push(ev);
  });
  const sortedDates = Object.keys(groupedByDate).sort();

  const followUpItems = [];
  events.forEach((ev) => {
    (ev.event_slots || []).forEach((slot) => {
      if (slot.status === 'confirmed' && slot.crew_id) return;
      const type = (!slot.crew_id || slot.status === 'unassigned') ? 'unassigned' : slot.status;
      if (followupFilter !== 'all' && followupFilter !== type) return;
      followUpItems.push({ ev, slot, type });
    });
  });

  // Calendar Grid Helpers
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const calLabel = new Date(calYear, calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const selectedDayEvents = events.filter((e) => e.event_date === selectedCalDate);

  function renderEventCard(ev) {
    const readiness = getEventReadiness(ev);
    const balance = Math.max(0, (ev.total_price || 0) - (ev.advance_paid || 0));
    const slots = ev.event_slots || [];

    return (
      <article key={ev.id} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base font-bold text-slate-900">{ev.client_name}</h4>
              <span className="px-2 py-0.5 rounded-md bg-brand-50 text-brand-700 text-[11px] font-semibold">{ev.event_type}</span>
              {readiness === 'confirmed' && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">Crew Ready</span>}
              {readiness === 'pending' && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">Follow-Up Needed</span>}
              {readiness === 'unassigned' && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">Unassigned Crew</span>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {ev.reporting_time || 'TBD'}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {ev.venue}</span>
              {ev.client_phone && <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {ev.client_phone}</span>}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setEventModal({ open: true, item: ev, prefillDate: null })} className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600 hover:bg-brand-50"><Pencil className="w-4 h-4" /></button>
            <button onClick={() => handleDeleteEvent(ev)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></button>
          </div>
        </div>

        {ev.requirements && (
          <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl px-3.5 py-2.5 text-xs text-slate-700">
            <strong className="text-indigo-900">Client Requirements:</strong> {ev.requirements}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase text-slate-500">
              Crew Status ({slots.filter((s) => s.status === 'confirmed').length}/{slots.length} OK)
            </span>
            <button onClick={() => handleQuickAddSlot(ev.id)} className="text-[11px] font-semibold text-brand-600 hover:text-brand-800">+ Add Role</button>
          </div>

          {slots.map((slot) => {
            const assigned = crewMap[slot.crew_id];
            const clashes = slot.crew_id && slot.status !== 'declined' ? getCrewClashesOnDate(slot.crew_id, ev.event_date, ev.id) : [];
            const waUrl = assigned ? buildWhatsAppUrl(assigned, ev, slot) : null;
            return (
              <div key={slot.id} className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${clashes.length > 0 ? 'border-rose-300 bg-rose-50/50' : 'border-slate-200 bg-slate-50'}`}>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
                  <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">{slot.role}</span>
                  <select
                    value={slot.crew_id || ''}
                    onChange={(e) => handleSlotChange(ev, slot, { crew_id: e.target.value })}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium outline-none"
                  >
                    <option value="">-- Select Freelancer --</option>
                    {crew.map((c) => {
                      const busy = getCrewClashesOnDate(c.id, ev.event_date, ev.id);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.role}){busy.length > 0 ? ` ⚠ Booked (${busy[0].client_name})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {clashes.length > 0 && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold">
                      <AlertTriangle className="w-3 h-3" /> Double-Booked!
                    </span>
                  )}
                  <select
                    value={slot.status}
                    onChange={(e) => handleSlotChange(ev, slot, { status: e.target.value })}
                    className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold outline-none"
                  >
                    <option value="unassigned">Not Assigned</option>
                    <option value="pending">Spoken To (Follow-Up)</option>
                    <option value="confirmed">Confirmed (OK)</option>
                    <option value="declined">Declined / Replace</option>
                  </select>
                  {waUrl && (
                    <a href={waUrl} target="_blank" rel="noopener noreferrer" title="WhatsApp Follow-Up" className="p-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white">
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3 text-xs">
          <span className="text-slate-500">Package: <strong className="text-slate-900">{formatMoney(ev.total_price)}</strong></span>
          <span className="text-slate-500">Advance: <strong className="text-emerald-700">{formatMoney(ev.advance_paid)}</strong></span>
          <span className="text-slate-500">Balance: <strong className={balance > 0 ? 'text-amber-700' : 'text-emerald-700'}>{balance > 0 ? formatMoney(balance) : 'Paid in Full'}</strong></span>
        </div>
      </article>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="font-bold text-slate-900 text-sm sm:text-base truncate block">{profile?.studio_name || 'LensFlow Studio'}</span>
              <span className="text-[11px] text-slate-500 truncate block">{session.user.email}</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'events', label: 'Events by Date', icon: Layers },
              { id: 'followups', label: 'Follow-Ups', icon: BellRing, badge: totalFollowUps },
              { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
              { id: 'crew', label: 'Crew Roster', icon: Users },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 ${activeTab === t.id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                  {t.badge > 0 && <span className="px-1.5 rounded-full text-[11px] font-bold bg-amber-500 text-white">{t.badge}</span>}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button onClick={() => setEventModal({ open: true, item: null, prefillDate: null })} className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold rounded-xl flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> New Event
            </button>
            <button onClick={() => supabase.auth.signOut()} title="Sign Out" className="p-2 rounded-xl border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-600">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* KPIs */}
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {[
            { label: 'Total Events', val: events.length, icon: CalendarIcon, color: 'text-brand-600 bg-brand-50' },
            { label: 'Same-Date Clashes', val: multiDatesCount, icon: Layers, color: 'text-violet-600 bg-violet-50' },
            { label: 'Unassigned Slots', val: unassignedSlots, icon: AlertCircle, color: 'text-rose-600 bg-rose-50' },
            { label: 'Awaiting OK', val: pendingSlots, icon: Clock, color: 'text-amber-600 bg-amber-50' },
            { label: 'Fully Confirmed', val: fullyConfirmed, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">{k.label}</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{k.val}</p>
                </div>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${k.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
            );
          })}
        </section>

        {/* TAB: EVENTS */}
        {activeTab === 'events' && (
          <section className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  ['all', 'All Events'],
                  ['multi', 'Same-Date Multi-Events'],
                  ['action', 'Needs Crew / Follow-Up'],
                  ['confirmed', 'Fully Confirmed'],
                ].map(([val, lbl]) => (
                  <button key={val} onClick={() => setEventFilter(val)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${eventFilter === val ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search client, venue, crew..." className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none focus:bg-white focus:ring-2 focus:ring-brand-500" />
              </div>
            </div>

            {sortedDates.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
                <p className="text-sm font-bold text-slate-800">No events yet</p>
                <p className="text-xs text-slate-500 mt-1">Click "New Event" to add your first booking.</p>
              </div>
            ) : (
              sortedDates.map((dateStr) => {
                const evs = groupedByDate[dateStr];
                return (
                  <div key={dateStr} className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900">{formatDateNice(dateStr)}</h3>
                        {evs.length >= 2 && (
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-violet-100 text-violet-800">
                            {evs.length} Events on Same Date
                          </span>
                        )}
                      </div>
                      <button onClick={() => setEventModal({ open: true, item: null, prefillDate: dateStr })} className="text-xs font-semibold text-brand-600 hover:text-brand-800">
                        + Add event on this date
                      </button>
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {evs.map(renderEventCard)}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB: FOLLOW-UPS */}
        {activeTab === 'followups' && (
          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Crew Follow-Up Queue</h2>
              <select value={followupFilter} onChange={(e) => setFollowupFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-slate-50">
                <option value="all">All Pending</option>
                <option value="unassigned">Unassigned Only</option>
                <option value="pending">Spoken To / Awaiting OK</option>
                <option value="declined">Declined</option>
              </select>
            </div>
            {followUpItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-emerald-200 p-8 text-center text-sm font-semibold text-emerald-700">All crew slots confirmed!</div>
            ) : (
              followUpItems.map(({ ev, slot }) => {
                const assigned = crewMap[slot.crew_id];
                const waUrl = assigned ? buildWhatsAppUrl(assigned, ev, slot) : null;
                return (
                  <div key={slot.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-brand-700 bg-brand-50 px-2.5 py-0.5 rounded-lg">{formatDateNice(ev.event_date)}</span>
                        <span className="text-sm font-bold text-slate-900">{ev.client_name} ({ev.event_type})</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">Role: <strong className="text-slate-800">{slot.role}</strong> • {ev.venue}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={slot.crew_id || ''} onChange={(e) => handleSlotChange(ev, slot, { crew_id: e.target.value })} className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
                        <option value="">-- Assign Freelancer --</option>
                        {crew.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.role})</option>)}
                      </select>
                      {assigned && (
                        <>
                          <button onClick={() => handleSlotChange(ev, slot, { status: 'confirmed' })} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Mark OK
                          </button>
                          {waUrl && (
                            <a href={waUrl} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center gap-1">
                              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB: CALENDAR */}
        {activeTab === 'calendar' && (
          <section className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-slate-900">{calLabel}</h2>
                <div className="flex items-center gap-1.5">
                  <button onClick={() => { if (calMonth === 0) { setCalMonth(11); setCalYear((y) => y - 1); } else setCalMonth((m) => m - 1); }} className="p-2 rounded-xl border border-slate-200"><ChevronLeft className="w-4 h-4" /></button>
                  <button onClick={() => { if (calMonth === 11) { setCalMonth(0); setCalYear((y) => y + 1); } else setCalMonth((m) => m + 1); }} className="p-2 rounded-xl border border-slate-200"><ChevronRight className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 pb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d}>{d}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstDay }).map((_, i) => <div key={`e-${i}`} className="min-h-[80px] rounded-xl bg-slate-50" />)}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const d = idx + 1;
                  const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const dayEvs = events.filter((e) => e.event_date === dateStr);
                  return (
                    <button key={dateStr} onClick={() => setSelectedCalDate(dateStr)} className={`text-left min-h-[80px] p-2 rounded-xl border flex flex-col gap-1 ${selectedCalDate === dateStr ? 'border-brand-600 ring-2 ring-brand-200 bg-brand-50/30' : 'border-slate-200 bg-white'}`}>
                      <div className="flex items-center justify-between w-full">
                        <span className="text-xs font-bold">{d}</span>
                        {dayEvs.length >= 2 && <span className="px-1.5 rounded-full bg-violet-600 text-white text-[9px] font-bold">{dayEvs.length}</span>}
                      </div>
                      {dayEvs.slice(0, 2).map((ev) => (
                        <div key={ev.id} className="truncate px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-800">{ev.client_name}</div>
                      ))}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900">Events on {formatDateNice(selectedCalDate)} ({selectedDayEvents.length})</h3>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {selectedDayEvents.map(renderEventCard)}
              </div>
            </div>
          </section>
        )}

        {/* TAB: CREW ROSTER */}
        {activeTab === 'crew' && (
          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Freelance Crew Roster</h2>
              <button onClick={() => setCrewModal({ open: true, item: null })} className="px-4 py-2 bg-brand-600 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" /> Add Crew Member
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {crew.map((c) => (
                <div key={c.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{c.name}</h4>
                      <span className="text-xs font-medium text-brand-600">{c.role}</span>
                    </div>
                    <div className="flex gap-1">
                      <button onClick={() => setCrewModal({ open: true, item: c })} className="p-1.5 rounded-lg text-slate-400 hover:text-brand-600"><Pencil className="w-4 h-4" /></button>
                      <button onClick={() => handleDeleteCrew(c)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 text-slate-400" /> {c.phone || 'No phone'}</p>
                    <p className="flex items-center gap-1.5"><Banknote className="w-3.5 h-3.5 text-slate-400" /> {formatMoney(c.day_rate)} / day</p>
                    {c.notes && <p className="text-slate-500 pt-1">{c.notes}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <EventModal
        open={eventModal.open}
        initialEvent={eventModal.item}
        prefillDate={eventModal.prefillDate}
        crew={crew}
        onClose={() => setEventModal({ open: false, item: null, prefillDate: null })}
        onSave={handleSaveEvent}
      />
      <CrewModal
        open={crewModal.open}
        initialCrew={crewModal.item}
        onClose={() => setCrewModal({ open: false, item: null })}
        onSave={handleSaveCrew}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-xl shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

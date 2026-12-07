import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, BellRing, CalendarClock, CalendarDays, Camera, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock,
  Layers, Lock, LogOut, MapPin, MessageCircle, Pencil, Phone, Plus, Search, Trash2, UserPlus, Users, UserX, Wallet,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from './lib/supabase';
import {
  ROLES, STATUS, READY, pad, todayStr, parseDate, fmtDate, relDay, daysUntil, fmtTime, money, balance, initials,
  slotType, isOpen, readiness, waLink, crewMsg, clientMsg, uuid, friendly,
} from './lib/utils';
import AuthPage, { NewPassword } from './components/AuthPage';
import EventModal from './components/EventModal';
import CrewModal from './components/CrewModal';
import { Badge, Empty, Shell, Spinner } from './components/ui';

const TABS = [['events', 'Bookings', Layers], ['followups', 'Follow-ups', BellRing], ['calendar', 'Calendar', CalendarDays], ['crew', 'Crew', Users]];
const FILTERS = [['upcoming', 'Upcoming'], ['action', 'Needs action'], ['clash', 'Double-booked'], ['multi', 'Same-date'], ['past', 'Past'], ['all', 'All']];
const chipCls = (on) => `chip ${on ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'}`;

export default function App() {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [recovery, setRecovery] = useState(false);
  const [profile, setProfile] = useState(null);
  const [crew, setCrew] = useState([]);
  const [events, setEvents] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [dbError, setDbError] = useState('');
  const [tab, setTab] = useState('events');
  const [filter, setFilter] = useState('upcoming');
  const [fuFilter, setFuFilter] = useState('all');
  const [q, setQ] = useState('');
  const [cal, setCal] = useState(() => ({ y: new Date().getFullYear(), m: new Date().getMonth(), sel: todayStr() }));
  const [eventModal, setEventModal] = useState(null); // { item?, date? }
  const [crewModal, setCrewModal] = useState(null); // { item? }
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const uid = session?.user?.id;
  const today = todayStr();

  const notify = (text, type = 'ok') => { setToast({ text, type }); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 3200); };
  const fail = (error) => { notify(friendly(error), 'error'); return false; };

  // ---------- auth ----------
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((evt, s) => { setSession(s); if (evt === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  // ---------- data ----------
  const load = useCallback(async () => {
    if (!uid) { setProfile(null); setCrew([]); setEvents([]); return; }
    const [p, c, e] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
      supabase.from('crew_members').select('*').order('name'),
      supabase.from('events').select('*, event_slots(*)').order('event_date').order('reporting_time').order('created_at', { referencedTable: 'event_slots' }),
    ]);
    const err = p.error || c.error || e.error;
    setDbError(err ? friendly(err) : '');
    setProfile(p.data); setCrew(c.data || []); setEvents(e.data || []); setLoaded(true);
  }, [uid]);
  useEffect(() => { setLoaded(false); load(); }, [load]);

  const crewMap = useMemo(() => Object.fromEntries(crew.map((c) => [c.id, c])), [crew]);
  const busy = useMemo(() => { // "date|crewId" -> events that crew member is booked on
    const m = {};
    events.forEach((ev) => (ev.event_slots || []).forEach((s) => {
      if (!s.crew_id || s.status === 'declined') return;
      const list = (m[`${ev.event_date}|${s.crew_id}`] ||= []);
      if (!list.includes(ev)) list.push(ev);
    }));
    return m;
  }, [events]);
  const clashes = useCallback((crewId, date, exceptId) => (busy[`${date}|${crewId}`] || []).filter((e) => e.id !== exceptId), [busy]);
  const hasClash = (ev) => (ev.event_slots || []).some((s) => s.crew_id && s.status !== 'declined' && clashes(s.crew_id, ev.event_date, ev.id).length);

  const stats = useMemo(() => {
    const st = { upcoming: 0, open: 0, pending: 0, clashes: 0, due: 0, byDate: {} };
    events.forEach((ev) => {
      (st.byDate[ev.event_date] ||= []).push(ev);
      st.due += balance(ev);
      if (ev.event_date < today) return;
      st.upcoming++;
      (ev.event_slots || []).forEach((s) => {
        if (isOpen(s)) st.open++; else if (s.status === 'pending') st.pending++;
        if (s.crew_id && s.status !== 'declined' && clashes(s.crew_id, ev.event_date, ev.id).length) st.clashes++;
      });
    });
    return st;
  }, [events, clashes, today]);

  // ---------- mutations ----------
  async function saveEvent({ id, slots, ...fields }) {
    const res = await (id ? supabase.from('events').update(fields).eq('id', id) : supabase.from('events').insert(fields)).select('id').single();
    if (res.error) return fail(res.error);
    const eventId = res.data.id;
    const rows = slots.map((s) => ({
      id: s.id || uuid(), event_id: eventId, role: s.role.trim() || 'Crew', crew_id: s.crew_id || null, note: s.note || '',
      status: !s.crew_id ? 'unassigned' : s.status === 'unassigned' ? 'pending' : s.status,
    }));
    let del = supabase.from('event_slots').delete().eq('event_id', eventId);
    if (rows.length) del = del.not('id', 'in', `(${rows.map((r) => r.id).join(',')})`);
    const [d, u] = await Promise.all([del, rows.length ? supabase.from('event_slots').upsert(rows) : {}]);
    if (d.error || u.error) return fail(d.error || u.error);
    await load();
    notify(id ? 'Booking updated' : 'Booking saved');
    return true;
  }

  async function deleteEvent(ev) {
    if (!confirm(`Delete "${ev.client_name}" on ${fmtDate(ev.event_date)} and its crew slots?`)) return;
    const { error } = await supabase.from('events').delete().eq('id', ev.id);
    if (error) return fail(error);
    setEvents((es) => es.filter((e) => e.id !== ev.id));
    notify('Booking deleted');
  }

  async function updateSlot(ev, slot, patch) { // optimistic: UI changes instantly
    const next = { ...slot, ...patch };
    if ('crew_id' in patch) {
      next.crew_id = patch.crew_id || null;
      next.status = !next.crew_id ? 'unassigned' : next.crew_id !== slot.crew_id ? 'pending' : slot.status;
    }
    setEvents((es) => es.map((e) => (e.id !== ev.id ? e : { ...e, event_slots: e.event_slots.map((s) => (s.id === slot.id ? next : s)) })));
    const { error } = await supabase.from('event_slots').update({ crew_id: next.crew_id, status: next.status }).eq('id', slot.id);
    if (error) { fail(error); return load(); }
    const c = 'crew_id' in patch && next.crew_id ? clashes(next.crew_id, ev.event_date, ev.id) : [];
    if (c.length) notify(`⚠ ${crewMap[next.crew_id]?.name} is also booked for ${c[0].client_name} that day`, 'warn');
    else notify(next.status === 'confirmed' ? 'Marked as confirmed' : 'Crew updated');
  }

  async function addSlot(ev, role) {
    const { error } = await supabase.from('event_slots').insert({ event_id: ev.id, role });
    if (error) return fail(error);
    await load(); notify(`${role} slot added`);
  }

  async function saveCrew({ id, ...fields }) {
    const { error } = await (id ? supabase.from('crew_members').update(fields).eq('id', id) : supabase.from('crew_members').insert(fields));
    if (error) return fail(error);
    await load(); notify(id ? 'Crew member updated' : 'Crew member added');
    return true;
  }

  const crewBookings = (id) => events.filter((e) => e.event_date >= today && e.event_slots?.some((s) => s.crew_id === id && s.status !== 'declined'));
  async function deleteCrew(c) {
    const n = crewBookings(c.id).length;
    if (!confirm(`Remove ${c.name} from your crew?${n ? `\nThey will be unassigned from ${n} upcoming booking(s).` : ''}`)) return;
    const { error } = await supabase.from('crew_members').delete().eq('id', c.id);
    if (error) return fail(error);
    await load(); notify('Crew member removed');
  }

  async function renameStudio() {
    const name = prompt('Studio name', profile?.studio_name || '')?.trim();
    if (!name) return;
    const { error } = await supabase.from('profiles').update({ studio_name: name }).eq('id', uid);
    if (error) return fail(error);
    setProfile((p) => ({ ...p, studio_name: name })); notify('Studio renamed');
  }

  // ---------- gates ----------
  if (!isSupabaseConfigured) return (
    <Shell icon={AlertTriangle} title="Connect Supabase">
      <p>Add <b>VITE_SUPABASE_URL</b> (like <code>https://xxxx.supabase.co</code>) and <b>VITE_SUPABASE_ANON_KEY</b> to <code>.env</code> locally, or to Vercel → Settings → Environment Variables, then redeploy.</p>
    </Shell>
  );
  if (session === undefined) return <Spinner />;
  if (recovery) return <NewPassword onDone={() => { setRecovery(false); notify('Password updated'); }} />;
  if (!session) return <AuthPage />;
  if (profile?.is_approved === false) return (
    <Shell icon={Lock} title="Account pending activation">
      <p className="text-center">Your studio account (<b>{session.user.email}</b>) is waiting for approval. Contact the administrator to activate it.</p>
      <button onClick={() => supabase.auth.signOut()} className="btn-ghost w-full">Sign out</button>
    </Shell>
  );

  // ---------- derived view data ----------
  const ql = q.trim().toLowerCase();
  const f = ql && ['upcoming', 'past'].includes(filter) ? 'all' : filter; // searching looks across all dates
  const shown = events.filter((ev) => {
    const past = ev.event_date < today;
    if (f === 'past' ? !past : f !== 'all' && past) return false;
    if (f === 'action' && readiness(ev) === 'ready') return false;
    if (f === 'clash' && !hasClash(ev)) return false;
    if (f === 'multi' && stats.byDate[ev.event_date].length < 2) return false;
    return !ql || [ev.client_name, ev.event_type, ev.venue, ev.requirements, ev.client_phone, fmtDate(ev.event_date), ...(ev.event_slots || []).map((s) => crewMap[s.crew_id]?.name)]
      .join(' ').toLowerCase().includes(ql);
  });
  const groups = Object.entries(shown.reduce((g, ev) => ((g[ev.event_date] ||= []).push(ev), g), {}));
  if (f === 'past') groups.reverse();

  const fuAll = events.filter((e) => e.event_date >= today)
    .flatMap((ev) => (ev.event_slots || []).filter((s) => slotType(s) !== 'confirmed').map((slot) => ({ ev, slot, type: isOpen(slot) ? 'open' : 'pending' })));
  const fuCount = { all: fuAll.length, open: fuAll.filter((x) => x.type === 'open').length, pending: fuAll.filter((x) => x.type === 'pending').length };
  const fuItems = fuFilter === 'all' ? fuAll : fuAll.filter((x) => x.type === fuFilter);

  const firstDay = new Date(cal.y, cal.m, 1).getDay();
  const monthDays = new Date(cal.y, cal.m + 1, 0).getDate();
  const moveMonth = (d) => setCal((c) => { const n = new Date(c.y, c.m + d, 1); return { ...c, y: n.getFullYear(), m: n.getMonth() }; });
  const selEvents = stats.byDate[cal.sel] || [];

  const crewOptions = (ev, cur) => [
    <option key="" value="">{crew.length ? 'Select freelancer…' : 'Add crew in the Crew tab first'}</option>,
    ...crew.map((c) => { const b = c.id === cur ? [] : clashes(c.id, ev.event_date, ev.id); return <option key={c.id} value={c.id}>{c.name} · {c.role}{b.length ? ` (⚠ booked: ${b[0].client_name})` : ''}</option>; }),
  ];

  // ---------- pieces ----------
  const slotRow = (ev, s) => {
    const c = crewMap[s.crew_id], t = slotType(s);
    const clash = s.crew_id && s.status !== 'declined' ? clashes(s.crew_id, ev.event_date, ev.id) : [];
    const wa = c && waLink(c.phone, crewMsg(c, ev, s));
    return (
      <div key={s.id} className={`rounded-xl border p-2 flex flex-wrap items-center gap-2 ${clash.length ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-50/70'}`}>
        <span className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">{s.role}</span>
        <select value={s.crew_id || ''} onChange={(e) => updateSlot(ev, s, { crew_id: e.target.value })} className="input-sm flex-1 basis-40 min-w-0">{crewOptions(ev, s.crew_id)}</select>
        {c && (
          <select value={t === 'unassigned' ? 'pending' : t} onChange={(e) => updateSlot(ev, s, { status: e.target.value })} className={`input-sm font-semibold ${STATUS[t]?.[1] || ''}`}>
            {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
          </select>
        )}
        {wa && <a href={wa} target="_blank" rel="noreferrer" title="WhatsApp" className="p-2 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white"><MessageCircle className="w-3.5 h-3.5" /></a>}
        {clash.length > 0 && <p className="w-full text-[11px] font-semibold text-rose-700 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />Double-booked — also at {clash.map((x) => x.client_name).join(', ')}</p>}
      </div>
    );
  };

  const card = (ev) => {
    const r = readiness(ev), slots = ev.event_slots || [], bal = balance(ev);
    const done = slots.filter((s) => slotType(s) === 'confirmed').length;
    const clientWa = bal > 0 && waLink(ev.client_phone, clientMsg(ev, bal));
    return (
      <article key={ev.id} className={`card border-l-4 ${READY[r][3]} p-4 sm:p-5 space-y-4`}>
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-bold text-base">{ev.client_name}</h4>
              <Badge cls="bg-brand-50 text-brand-700 border-brand-100">{ev.event_type}</Badge>
              <Badge cls={READY[r][1]}>{READY[r][0]}</Badge>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1.5 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" />{fmtTime(ev.reporting_time)}</span>
              <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{ev.venue || 'Venue TBD'}</span>
              {ev.client_phone && <a href={`tel:${ev.client_phone}`} className="inline-flex items-center gap-1 hover:text-brand-600"><Phone className="w-3.5 h-3.5" />{ev.client_phone}</a>}
            </div>
          </div>
          <button onClick={() => setEventModal({ item: ev })} className="icon-btn" title="Edit"><Pencil className="w-4 h-4" /></button>
          <button onClick={() => deleteEvent(ev)} className="icon-btn hover:!text-rose-600" title="Delete"><Trash2 className="w-4 h-4" /></button>
        </div>
        {ev.requirements && <p className="text-xs bg-indigo-50/60 border border-indigo-100 rounded-xl px-3 py-2 text-slate-700"><b className="text-indigo-900">Requirements:</b> {ev.requirements}</p>}
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 whitespace-nowrap">Crew {done}/{slots.length} confirmed</span>
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-emerald-500 transition-all" style={{ width: `${slots.length ? (done / slots.length) * 100 : 0}%` }} /></div>
            <select value="" onChange={(e) => e.target.value && addSlot(ev, e.target.value)} className="appearance-none text-[11px] font-semibold text-brand-600 bg-transparent outline-none cursor-pointer" aria-label="Add role">
              <option value="">+ Add role</option>{ROLES.map((x) => <option key={x}>{x}</option>)}
            </select>
          </div>
          {slots.length === 0 && <p className="text-xs text-slate-400">No crew roles yet — add one.</p>}
          {slots.map((s) => slotRow(ev, s))}
        </div>
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>Package <b className="text-slate-900">{money(ev.total_price)}</b></span>
          <span>Advance <b className="text-emerald-700">{money(ev.advance_paid)}</b></span>
          <span>Balance <b className={bal ? 'text-amber-700' : 'text-emerald-700'}>{bal ? money(bal) : 'Paid ✓'}</b></span>
          {clientWa && <a href={clientWa} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"><MessageCircle className="w-3.5 h-3.5" />Payment reminder</a>}
        </div>
      </article>
    );
  };

  const kpis = [
    ['Upcoming', stats.upcoming, CalendarClock, 'text-brand-600 bg-brand-50', () => { setTab('events'); setFilter('upcoming'); }],
    ['Crew needed', stats.open, UserX, 'text-rose-600 bg-rose-50', () => { setTab('followups'); setFuFilter('open'); }],
    ['Awaiting OK', stats.pending, Clock, 'text-amber-600 bg-amber-50', () => { setTab('followups'); setFuFilter('pending'); }],
    ['Double-booked', stats.clashes, AlertTriangle, 'text-violet-600 bg-violet-50', () => { setTab('events'); setFilter('clash'); }],
    ['Balance due', money(stats.due), Wallet, 'text-emerald-600 bg-emerald-50', () => { setTab('events'); setFilter('all'); }],
  ];
  const badge = fuAll.length > 0 && fuAll.length;

  return (
    <div className="min-h-screen pb-24 md:pb-10">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-2 sm:gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white grid place-items-center shrink-0"><Camera className="w-5 h-5" /></div>
          <button onClick={renameStudio} title="Rename studio" className="min-w-0 text-left mr-auto">
            <div className="font-bold text-sm sm:text-base truncate">{profile?.studio_name || 'LensFlow Studio'}</div>
            <div className="text-[11px] text-slate-500 truncate">{session.user.email}</div>
          </button>
          <nav className="hidden md:flex gap-1 bg-slate-100 p-1 rounded-xl">
            {TABS.map(([id, label, Icon]) => (
              <button key={id} onClick={() => setTab(id)} className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold flex items-center gap-1.5 transition ${tab === id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                <Icon className="w-4 h-4" />{label}
                {id === 'followups' && badge && <span className="px-1.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">{badge}</span>}
              </button>
            ))}
          </nav>
          <button onClick={() => setEventModal({})} className="btn-primary !px-3 sm:!px-4"><Plus className="w-4 h-4" /><span className="hidden sm:inline">New booking</span></button>
          <button onClick={() => supabase.auth.signOut()} title="Sign out" className="icon-btn"><LogOut className="w-5 h-5" /></button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {dbError && <div className="card border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex gap-2"><AlertTriangle className="w-5 h-5 shrink-0" />{dbError}</div>}

        {!loaded ? <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">{kpis.map(([l]) => <div key={l} className="card h-[88px] animate-pulse bg-slate-100" />)}</div> : (
          <section className={`grid-cols-2 lg:grid-cols-5 gap-3 ${tab === 'events' ? 'grid' : 'hidden md:grid'}`}>
            {kpis.map(([label, val, Icon, cls, go], i) => (
              <button key={label} onClick={go} className={`card p-3 sm:p-4 text-left hover:border-brand-200 hover:shadow-md transition ${i === 4 ? 'col-span-2 lg:col-span-1' : ''}`}>
                <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</span><span className={`w-8 h-8 rounded-lg grid place-items-center ${cls}`}><Icon className="w-4 h-4" /></span></div>
                <div className="text-xl sm:text-2xl font-extrabold mt-1 truncate">{val}</div>
              </button>
            ))}
          </section>
        )}

        {loaded && tab === 'events' && (
          <section className="space-y-5">
            <div className="flex flex-col md:flex-row gap-3 md:items-center">
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0">
                {FILTERS.map(([id, label]) => <button key={id} onClick={() => setFilter(id)} className={chipCls(filter === id)}>{label}</button>)}
              </div>
              <div className="relative md:ml-auto md:w-72 shrink-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, venue, crew…" className="input pl-9" />
              </div>
            </div>
            {groups.length === 0 ? (
              <Empty icon={Layers} title={events.length ? 'Nothing here' : 'No bookings yet'} text={events.length ? 'Try another filter or search.' : 'Add your first booking, then assign crew to it.'}
                action={!events.length && <button onClick={() => setEventModal({})} className="btn-primary"><Plus className="w-4 h-4" />New booking</button>} />
            ) : groups.map(([date, evs]) => (
              <div key={date} className="space-y-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-extrabold">{fmtDate(date)}</h3>
                  <span className="text-xs font-semibold text-slate-500">{relDay(date)}</span>
                  {stats.byDate[date].length > 1 && <Badge cls="bg-violet-50 text-violet-700 border-violet-200">{stats.byDate[date].length} events same day</Badge>}
                  <button onClick={() => setEventModal({ date })} className="ml-auto text-xs font-semibold text-brand-600 hover:text-brand-800">+ Add on this date</button>
                </div>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{evs.map(card)}</div>
              </div>
            ))}
          </section>
        )}

        {loaded && tab === 'followups' && (
          <section className="space-y-4">
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {[['all', 'All'], ['open', 'Crew needed'], ['pending', 'Awaiting OK']].map(([id, label]) => (
                <button key={id} onClick={() => setFuFilter(id)} className={chipCls(fuFilter === id)}>{label} <span className="opacity-60 ml-0.5">{fuCount[id]}</span></button>
              ))}
            </div>
            {fuItems.length === 0 ? <Empty icon={CheckCircle2} title="All caught up" text="Every upcoming crew slot is confirmed." /> : (
              <div className="card divide-y divide-slate-100 overflow-hidden">
                {fuItems.map(({ ev, slot }) => {
                  const c = crewMap[slot.crew_id], d = parseDate(ev.event_date), wa = c && waLink(c.phone, crewMsg(c, ev, slot));
                  return (
                    <div key={slot.id} className="p-4 flex flex-wrap items-center gap-3">
                      <div className={`w-14 shrink-0 rounded-xl text-center py-1.5 ${daysUntil(ev.event_date) <= 3 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
                        <div className="text-[10px] font-bold uppercase">{d.toLocaleDateString('en-GB', { month: 'short' })}</div>
                        <div className="text-lg font-extrabold leading-none">{d.getDate()}</div>
                      </div>
                      <div className="flex-1 min-w-[180px]">
                        <div className="font-bold text-sm">{ev.client_name} <span className="font-medium text-slate-500">· {ev.event_type}</span></div>
                        <div className="text-xs text-slate-500 mt-0.5"><b className="text-slate-700">{slot.role}</b> · {relDay(ev.event_date)} · {fmtTime(ev.reporting_time)} · {ev.venue}</div>
                        {slot.status === 'declined' && c && <div className="text-xs font-semibold text-rose-600 mt-1">{c.name} declined — pick a replacement</div>}
                      </div>
                      <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                        <select value={slot.crew_id || ''} onChange={(e) => updateSlot(ev, slot, { crew_id: e.target.value })} className="input-sm flex-1 basis-40 min-w-0 sm:flex-none sm:w-52">{crewOptions(ev, slot.crew_id)}</select>
                        {c && slot.status !== 'declined' && <button onClick={() => updateSlot(ev, slot, { status: 'confirmed' })} className="btn !py-1.5 !px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"><Check className="w-3.5 h-3.5" />Mark OK</button>}
                        {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost !py-1.5 !px-3 text-xs !text-emerald-700"><MessageCircle className="w-3.5 h-3.5" />WhatsApp</a>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {loaded && tab === 'calendar' && (
          <section className="space-y-5">
            <div className="card p-3 sm:p-5">
              <div className="flex items-center gap-2 mb-4">
                <h2 className="font-bold text-base mr-auto">{new Date(cal.y, cal.m).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
                <button onClick={() => setCal({ y: new Date().getFullYear(), m: new Date().getMonth(), sel: today })} className="btn-ghost !py-1.5 !px-3 text-xs">Today</button>
                <button onClick={() => moveMonth(-1)} className="btn-ghost !p-2" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
                <button onClick={() => moveMonth(1)} className="btn-ghost !p-2" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="text-center text-[11px] font-semibold text-slate-500 pb-1"><span className="sm:hidden">{d[0]}</span><span className="hidden sm:inline">{d}</span></div>)}
                {Array.from({ length: firstDay }, (_, i) => <div key={`b${i}`} />)}
                {Array.from({ length: monthDays }, (_, i) => {
                  const ds = `${cal.y}-${pad(cal.m + 1)}-${pad(i + 1)}`, evs = stats.byDate[ds] || [];
                  return (
                    <button key={ds} onClick={() => setCal((c) => ({ ...c, sel: ds }))} className={`min-h-[54px] sm:min-h-[92px] p-1 sm:p-1.5 rounded-xl border text-left flex flex-col gap-1 transition ${cal.sel === ds ? 'border-brand-500 ring-2 ring-brand-200 bg-brand-50/40' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <span className={`text-xs font-bold w-6 h-6 grid place-items-center rounded-full ${ds === today ? 'bg-brand-600 text-white' : ds < today ? 'text-slate-400' : ''}`}>{i + 1}</span>
                      <div className="flex flex-wrap gap-0.5 px-1 sm:hidden">{evs.map((e) => <span key={e.id} className={`w-1.5 h-1.5 rounded-full ${READY[readiness(e)][2]}`} />)}</div>
                      <div className="hidden sm:flex flex-col gap-0.5 w-full">
                        {evs.slice(0, 2).map((e) => <span key={e.id} className={`truncate px-1.5 py-0.5 rounded bg-slate-50 border-l-2 ${READY[readiness(e)][3]} text-[10px] font-semibold text-slate-700`}>{e.client_name}</span>)}
                        {evs.length > 2 && <span className="text-[10px] font-semibold text-slate-500 px-1">+{evs.length - 2} more</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="font-bold mr-auto">{fmtDate(cal.sel)} <span className="text-slate-500 font-medium text-sm">· {selEvents.length} booking{selEvents.length === 1 ? '' : 's'}</span></h3>
                <button onClick={() => setEventModal({ date: cal.sel })} className="btn-ghost !py-1.5 !px-3 text-xs"><Plus className="w-3.5 h-3.5" />Add</button>
              </div>
              {selEvents.length ? <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">{selEvents.map(card)}</div> : <Empty icon={CalendarDays} title="Free day" text="No bookings on this date." />}
            </div>
          </section>
        )}

        {loaded && tab === 'crew' && (
          <section className="space-y-4">
            <div className="flex items-center gap-3">
              <h2 className="font-bold text-base mr-auto">Freelance crew <span className="text-slate-500 font-medium">({crew.length})</span></h2>
              <button onClick={() => setCrewModal({})} className="btn-primary"><UserPlus className="w-4 h-4" />Add crew</button>
            </div>
            {crew.length === 0 ? <Empty icon={Users} title="No crew yet" text="Add your photographers and videographers so you can assign them to bookings." /> : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {crew.map((c) => {
                  const up = crewBookings(c.id), wa = waLink(c.phone, `Salam ${c.name}, `);
                  return (
                    <div key={c.id} className="card p-5 space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-full bg-brand-100 text-brand-700 grid place-items-center font-bold shrink-0">{initials(c.name)}</div>
                        <div className="min-w-0 flex-1"><div className="font-bold truncate">{c.name}</div><div className="text-xs font-medium text-brand-600">{c.role}</div></div>
                        <button onClick={() => setCrewModal({ item: c })} className="icon-btn" title="Edit"><Pencil className="w-4 h-4" /></button>
                        <button onClick={() => deleteCrew(c)} className="icon-btn hover:!text-rose-600" title="Remove"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <div className="text-xs text-slate-600 space-y-1.5">
                        <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-slate-400" />{c.phone ? <a href={`tel:${c.phone}`} className="hover:text-brand-600">{c.phone}</a> : 'No phone'}</div>
                        <div className="flex items-center gap-2"><Wallet className="w-3.5 h-3.5 text-slate-400" />{money(c.day_rate)} / day</div>
                        {c.notes && <div className="text-slate-500">{c.notes}</div>}
                      </div>
                      <div className="pt-3 border-t border-slate-100 flex items-center gap-2 text-xs">
                        <span className={up.length ? 'font-semibold text-slate-700' : 'text-slate-400'}>{up.length ? `${up.length} upcoming · next ${fmtDate(up[0].event_date, { day: 'numeric', month: 'short' })}` : 'No upcoming bookings'}</span>
                        {wa && <a href={wa} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"><MessageCircle className="w-3.5 h-3.5" />WhatsApp</a>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* mobile tab bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 grid grid-cols-4 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} className={`relative py-2.5 flex flex-col items-center gap-0.5 text-[11px] font-semibold ${tab === id ? 'text-brand-600' : 'text-slate-500'}`}>
            <Icon className="w-5 h-5" />{label}
            {id === 'followups' && badge && <span className="absolute top-1 left-1/2 ml-1.5 min-w-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] leading-[18px]">{badge}</span>}
          </button>
        ))}
      </nav>

      {eventModal && <EventModal event={eventModal.item} date={eventModal.date} crew={crew} clashes={clashes} onClose={() => setEventModal(null)} onSave={saveEvent} />}
      {crewModal && <CrewModal member={crewModal.item} onClose={() => setCrewModal(null)} onSave={saveCrew} />}
      {toast && (
        <div className="fixed z-[60] inset-x-0 bottom-20 md:bottom-6 flex justify-center px-4 pointer-events-none">
          <div className={`px-4 py-3 rounded-xl shadow-xl text-sm font-medium text-white animate-up ${{ ok: 'bg-slate-900', warn: 'bg-amber-600', error: 'bg-rose-600' }[toast.type]}`}>{toast.text}</div>
        </div>
      )}
    </div>
  );
}

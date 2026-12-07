import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Modal, ModalForm, Field } from './ui';
import { EVENT_TYPES, ROLES, STATUS, money, todayStr, uuid } from '../lib/utils';

const newSlot = (role) => ({ id: uuid(), role, crew_id: '', status: 'unassigned' });

export default function EventModal({ event, date, crew, clashes, onClose, onSave }) {
  const [f, setF] = useState(() => event
    ? { ...event, slots: (event.event_slots || []).map((s) => ({ ...s, crew_id: s.crew_id || '' })) }
    : { client_name: '', client_phone: '', event_type: 'Barat', event_date: date || todayStr(), reporting_time: '19:00', venue: '', requirements: '',
        total_price: 85000, advance_paid: 30000, slots: [newSlot('Photographer'), newSlot('Videographer')] });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const setSlots = (fn) => setF((p) => ({ ...p, slots: fn(p.slots) }));
  const editSlot = (i, patch) => setSlots((ss) => ss.map((s, j) => {
    if (j !== i) return s;
    const n = { ...s, ...patch };
    if ('crew_id' in patch) n.status = !n.crew_id ? 'unassigned' : n.crew_id !== s.crew_id ? 'pending' : s.status;
    return n;
  }));
  const bal = (Number(f.total_price) || 0) - (Number(f.advance_paid) || 0);

  async function submit(e) {
    e.preventDefault(); setSaving(true);
    const ok = await onSave({
      id: event?.id, client_name: f.client_name.trim(), client_phone: (f.client_phone || '').trim(), event_type: f.event_type,
      event_date: f.event_date, reporting_time: f.reporting_time, venue: f.venue.trim(), requirements: (f.requirements || '').trim(),
      total_price: Number(f.total_price) || 0, advance_paid: Number(f.advance_paid) || 0, slots: f.slots,
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal title={event ? 'Edit booking' : 'New booking'} onClose={onClose} wide>
      <ModalForm onSubmit={submit} onClose={onClose} saving={saving} label="Save booking">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Client name *"><input className="input" required autoFocus={!event} value={f.client_name} onChange={set('client_name')} placeholder="e.g. Salman & Ayesha" /></Field>
          <Field label="Client WhatsApp"><input className="input" type="tel" value={f.client_phone || ''} onChange={set('client_phone')} placeholder="0300 1234567" /></Field>
          <Field label="Event type"><select className="input" value={f.event_type} onChange={set('event_type')}>{EVENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date *"><input className="input" type="date" required value={f.event_date} onChange={set('event_date')} /></Field>
            <Field label="Reporting time"><input className="input" type="time" value={f.reporting_time || ''} onChange={set('reporting_time')} /></Field>
          </div>
          <Field label="Venue *" className="sm:col-span-2"><input className="input" required value={f.venue} onChange={set('venue')} placeholder="e.g. Royal Palm Marquee, Hall A" /></Field>
          <Field label="Requirements & deliverables" className="sm:col-span-2"><textarea className="input" rows={2} value={f.requirements || ''} onChange={set('requirements')} placeholder="e.g. 1 photographer + 1 videographer + drone, 2 albums, highlight reel" /></Field>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
          <Field label="Package (Rs.)"><input className="input" type="number" min="0" step="1000" value={f.total_price} onChange={set('total_price')} /></Field>
          <Field label="Advance received (Rs.)"><input className="input" type="number" min="0" step="1000" value={f.advance_paid} onChange={set('advance_paid')} /></Field>
          <div className="col-span-2 sm:col-span-1 pb-2.5 text-sm">
            <span className="text-slate-500">Balance </span>
            <b className={bal < 0 ? 'text-rose-600' : bal ? 'text-amber-700' : 'text-emerald-700'}>{bal < 0 ? 'Advance > package!' : bal ? money(bal) : 'Paid in full ✓'}</b>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600 mr-auto">Crew slots</h4>
            {ROLES.filter((r) => r !== 'Photo & Video').map((r) => (
              <button key={r} type="button" onClick={() => setSlots((ss) => [...ss, newSlot(r)])} className="chip bg-brand-50 text-brand-700 hover:bg-brand-100">+ {r.split(' ')[0]}</button>
            ))}
          </div>
          {f.slots.length === 0 && <p className="text-sm text-slate-400">No crew slots — add the roles this event needs.</p>}
          {f.slots.map((s, i) => {
            const busy = s.crew_id ? clashes(s.crew_id, f.event_date, event?.id) : [];
            return (
              <div key={s.id} className={`rounded-xl border p-2 flex flex-wrap items-center gap-2 ${busy.length ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-slate-50'}`}>
                <input className="input-sm w-32" value={s.role} onChange={(e) => editSlot(i, { role: e.target.value })} list="role-list" aria-label="Role" />
                <select className="input-sm flex-1 basis-40 min-w-0" value={s.crew_id} onChange={(e) => editSlot(i, { crew_id: e.target.value })}>
                  <option value="">{crew.length ? 'Unassigned' : 'Add crew in the Crew tab first'}</option>
                  {crew.map((c) => { const b = c.id === s.crew_id ? [] : clashes(c.id, f.event_date, event?.id); return <option key={c.id} value={c.id}>{c.name} · {c.role}{b.length ? ` (⚠ booked: ${b[0].client_name})` : ''}</option>; })}
                </select>
                <select className="input-sm" value={s.crew_id ? (s.status === 'unassigned' ? 'pending' : s.status) : ''} disabled={!s.crew_id} onChange={(e) => editSlot(i, { status: e.target.value })}>
                  {!s.crew_id && <option value="">—</option>}
                  {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
                </select>
                <button type="button" onClick={() => setSlots((ss) => ss.filter((_, j) => j !== i))} className="icon-btn hover:!text-rose-600" aria-label="Remove slot"><X className="w-4 h-4" /></button>
                {busy.length > 0 && <p className="w-full text-[11px] font-semibold text-rose-700 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />Already booked that day for {busy.map((x) => x.client_name).join(', ')}</p>}
              </div>
            );
          })}
          <datalist id="role-list">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
        </div>
      </ModalForm>
    </Modal>
  );
}

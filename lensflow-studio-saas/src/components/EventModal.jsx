import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

const EVENT_TYPES = [
  'Barat', 'Walima', 'Mehndi / Mayun', 'Nikkah',
  'Engagement', 'Corporate / Brand', 'Portrait / Commercial', 'Other Event',
];

const QUICK_ROLES = ['Photographer', 'Videographer', 'Drone Operator', 'Assistant / Lighting'];

export default function EventModal({ open, initialEvent, prefillDate, crew, onClose, onSave }) {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [eventType, setEventType] = useState('Barat');
  const [eventDate, setEventDate] = useState('');
  const [reportingTime, setReportingTime] = useState('19:00');
  const [venue, setVenue] = useState('');
  const [requirements, setRequirements] = useState('');
  const [totalPrice, setTotalPrice] = useState(85000);
  const [advancePaid, setAdvancePaid] = useState(30000);
  const [slots, setSlots] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialEvent) {
      setClientName(initialEvent.client_name || '');
      setClientPhone(initialEvent.client_phone || '');
      setEventType(initialEvent.event_type || 'Barat');
      setEventDate(initialEvent.event_date || '');
      setReportingTime(initialEvent.reporting_time || '19:00');
      setVenue(initialEvent.venue || '');
      setRequirements(initialEvent.requirements || '');
      setTotalPrice(initialEvent.total_price || 0);
      setAdvancePaid(initialEvent.advance_paid || 0);
      setSlots((initialEvent.event_slots || []).map((s) => ({
        id: s.id,
        role: s.role,
        crew_id: s.crew_id || '',
        status: s.status || 'unassigned',
        note: s.note || '',
      })));
    } else {
      setClientName('');
      setClientPhone('');
      setEventType('Barat');
      setEventDate(prefillDate || new Date().toISOString().slice(0, 10));
      setReportingTime('19:00');
      setVenue('');
      setRequirements('');
      setTotalPrice(85000);
      setAdvancePaid(30000);
      setSlots([
        { role: 'Photographer', crew_id: '', status: 'unassigned', note: '' },
        { role: 'Videographer', crew_id: '', status: 'unassigned', note: '' },
      ]);
    }
  }, [open, initialEvent, prefillDate]);

  if (!open) return null;

  function addRole(role) {
    setSlots((prev) => [...prev, { role, crew_id: '', status: 'unassigned', note: '' }]);
  }

  function updateSlot(idx, field, value) {
    setSlots((prev) => prev.map((s, i) => {
      if (i !== idx) return s;
      const next = { ...s, [field]: value };
      if (field === 'crew_id' && value && next.status === 'unassigned') {
        next.status = 'pending';
      }
      if (field === 'crew_id' && !value) {
        next.status = 'unassigned';
      }
      return next;
    }));
  }

  function removeSlot(idx) {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        id: initialEvent?.id || null,
        client_name: clientName.trim(),
        client_phone: clientPhone.trim(),
        event_type: eventType,
        event_date: eventDate,
        reporting_time: reportingTime,
        venue: venue.trim(),
        requirements: requirements.trim(),
        total_price: Number(totalPrice) || 0,
        advance_paid: Number(advancePaid) || 0,
        slots,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{initialEvent ? 'Edit Event' : 'Add New Event'}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client Name *</label>
              <input required value={clientName} onChange={(e) => setClientName(e.target.value)} placeholder="e.g., Salman & Ayesha" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client Phone / WhatsApp</label>
              <input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} placeholder="e.g., 923001234567" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Event Type *</label>
              <select value={eventType} onChange={(e) => setEventType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:ring-2 focus:ring-brand-500">
                {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Event Date *</label>
                <input type="date" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Time</label>
                <input type="time" value={reportingTime} onChange={(e) => setReportingTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Venue / Location *</label>
              <input required value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g., Royal Palm Marquee, Hall A" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Client Requirements & Deliverables</label>
              <textarea rows={2} value={requirements} onChange={(e) => setRequirements(e.target.value)} placeholder="e.g., 1 Photographer + 1 Videographer + Drone, 2 albums, highlight reel" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Total Package (Rs.)</label>
              <input type="number" min="0" step="1000" value={totalPrice} onChange={(e) => setTotalPrice(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Advance Received (Rs.)</label>
              <input type="number" min="0" step="1000" value={advancePaid} onChange={(e) => setAdvancePaid(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase">Required Crew Slots</h4>
                <p className="text-[11px] text-slate-500">Define each photographer/videographer slot needed.</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ROLES.map((r) => (
                  <button key={r} type="button" onClick={() => addRole(r)} className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold">
                    + {r.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              {slots.map((s, idx) => (
                <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2">
                  <input value={s.role} onChange={(e) => updateSlot(idx, 'role', e.target.value)} className="w-36 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold outline-none" />
                  <select value={s.crew_id} onChange={(e) => updateSlot(idx, 'crew_id', e.target.value)} className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none">
                    <option value="">-- Unassigned --</option>
                    {crew.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.role})</option>)}
                  </select>
                  <select value={s.status} onChange={(e) => updateSlot(idx, 'status', e.target.value)} className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs outline-none">
                    <option value="unassigned">Not Assigned</option>
                    <option value="pending">Spoken To</option>
                    <option value="confirmed">Confirmed OK</option>
                    <option value="declined">Declined</option>
                  </select>
                  <button type="button" onClick={() => removeSlot(idx)} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-semibold">
              {saving ? 'Saving...' : 'Save Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

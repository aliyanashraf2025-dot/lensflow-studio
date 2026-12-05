import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

const ROLES = ['Photographer', 'Videographer', 'Drone Operator', 'Photo & Video', 'Assistant / Lighting'];

export default function CrewModal({ open, initialCrew, onClose, onSave }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Photographer');
  const [phone, setPhone] = useState('');
  const [dayRate, setDayRate] = useState(15000);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialCrew) {
      setName(initialCrew.name || '');
      setRole(initialCrew.role || 'Photographer');
      setPhone(initialCrew.phone || '');
      setDayRate(initialCrew.day_rate || 0);
      setNotes(initialCrew.notes || '');
    } else {
      setName('');
      setRole('Photographer');
      setPhone('');
      setDayRate(15000);
      setNotes('');
    }
  }, [open, initialCrew]);

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        id: initialCrew?.id || null,
        name: name.trim(),
        role,
        phone: phone.trim(),
        day_rate: Number(dayRate) || 0,
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">{initialCrew ? 'Edit Crew Member' : 'Add Crew Member'}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Bilal Ahmed" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Specialty *</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white outline-none focus:ring-2 focus:ring-brand-500">
              {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp Number *</label>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="923001234567" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Day Rate (Rs.)</label>
              <input type="number" min="0" step="500" value={dayRate} onChange={(e) => setDayRate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Gear / Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g., Sony A7IV + 85mm f/1.4" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-semibold">
              {saving ? 'Saving...' : 'Save Crew'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

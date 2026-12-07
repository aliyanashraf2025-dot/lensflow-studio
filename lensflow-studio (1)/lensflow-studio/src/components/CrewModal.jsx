import React, { useState } from 'react';
import { Modal, ModalForm, Field } from './ui';
import { ROLES } from '../lib/utils';

export default function CrewModal({ member, onClose, onSave }) {
  const [f, setF] = useState(() => ({ name: '', role: 'Photographer', phone: '', day_rate: 15000, notes: '', ...member }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setSaving(true);
    const ok = await onSave({ id: member?.id, name: f.name.trim(), role: f.role, phone: (f.phone || '').trim(), day_rate: Number(f.day_rate) || 0, notes: (f.notes || '').trim() });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Modal title={member ? 'Edit crew member' : 'Add crew member'} onClose={onClose}>
      <ModalForm onSubmit={submit} onClose={onClose} saving={saving} label="Save crew">
        <Field label="Full name *"><input className="input" required autoFocus value={f.name} onChange={set('name')} placeholder="e.g. Bilal Ahmed" /></Field>
        <Field label="Specialty">
          <select className="input" value={f.role} onChange={set('role')}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="WhatsApp number"><input className="input" type="tel" value={f.phone || ''} onChange={set('phone')} placeholder="0300 1234567" /></Field>
          <Field label="Day rate (Rs.)"><input className="input" type="number" min="0" step="500" value={f.day_rate} onChange={set('day_rate')} /></Field>
        </div>
        <Field label="Gear / notes"><input className="input" value={f.notes || ''} onChange={set('notes')} placeholder="e.g. Sony A7 IV + 85mm f/1.4" /></Field>
      </ModalForm>
    </Modal>
  );
}

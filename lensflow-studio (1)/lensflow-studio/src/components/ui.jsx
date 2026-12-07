import React, { useEffect, useRef } from 'react';
import { Camera, Loader2, X } from 'lucide-react';

export function Modal({ title, onClose, wide, children }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && close.current();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-fade" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`bg-white w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} max-h-[94vh] flex flex-col rounded-t-3xl sm:rounded-2xl shadow-2xl animate-up`}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-bold">{title}</h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Form body + sticky footer used inside <Modal>
export const ModalForm = ({ onSubmit, onClose, saving, label, children }) => (
  <form onSubmit={onSubmit} className="flex flex-col min-h-0">
    <div className="p-5 space-y-4 overflow-y-auto">{children}</div>
    <div className="px-5 py-4 border-t border-slate-100 flex justify-end gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
      <button disabled={saving} className="btn-primary min-w-[120px]">{saving && <Loader2 className="w-4 h-4 animate-spin" />}{saving ? 'Saving…' : label}</button>
    </div>
  </form>
);

export const Field = ({ label, className = '', children }) => (
  <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>
);

export const Badge = ({ cls, children }) => (
  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${cls}`}>{children}</span>
);

export const Empty = ({ icon: Icon, title, text, action }) => (
  <div className="card border-dashed p-10 text-center space-y-2">
    <Icon className="w-9 h-9 mx-auto text-slate-300" />
    <p className="font-bold text-slate-800">{title}</p>
    <p className="text-sm text-slate-500">{text}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);

export const Spinner = () => <div className="min-h-screen grid place-items-center"><Loader2 className="w-7 h-7 animate-spin text-brand-600" /></div>;

// Centred card on a dark background (setup / approval / new-password screens)
export const Shell = ({ icon: Icon = Camera, title, children }) => (
  <div className="min-h-screen grid place-items-center p-4 bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
    <div className="w-full max-w-md card p-6 sm:p-8 space-y-4 animate-up">
      <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-600 text-white grid place-items-center shadow-lg"><Icon className="w-6 h-6" /></div>
      {title && <h1 className="text-lg font-bold text-center">{title}</h1>}
      <div className="text-sm text-slate-600 space-y-3">{children}</div>
    </div>
  </div>
);

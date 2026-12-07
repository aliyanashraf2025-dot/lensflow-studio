import React, { useState } from 'react';
import { Camera, Check, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { friendly } from '../lib/utils';
import { Field, Shell } from './ui';

const FEATURES = [
  'See every same-date booking at a glance',
  'Catch double-booked crew before the event',
  'One-tap WhatsApp follow-ups to crew and clients',
  'Track package, advance and balance per booking',
];
const COPY = {
  login: ['Welcome back', 'Sign in to your studio workspace', 'Sign in'],
  register: ['Create your studio', 'Your private workspace, ready in a minute', 'Create account'],
  reset: ['Reset password', "We'll email you a link to set a new one", 'Send reset link'],
};

export default function AuthPage() {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ studio: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const go = (m) => { setMode(m); setMsg(null); };

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const email = f.email.trim();
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: f.password });
        if (error) throw error;
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email, password: f.password,
          options: { data: { studio_name: f.studio.trim() || 'My Photo Studio' }, emailRedirectTo: location.origin },
        });
        if (error) throw error;
        if (data.user && !data.user.identities?.length) throw new Error('already registered');
        if (!data.session) setMsg({ ok: true, text: `Almost done! Open the confirmation link we sent to ${email}, then sign in.` });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
        if (error) throw error;
        setMsg({ ok: true, text: `Reset link sent to ${email}. Check your inbox.` });
      }
    } catch (err) {
      setMsg({ ok: false, text: friendly(err) });
    } finally {
      setBusy(false);
    }
  }

  const link = 'font-semibold text-brand-600 hover:underline';
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <aside className="hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-slate-900 via-indigo-950 to-brand-900 text-white">
        <div className="flex items-center gap-3"><div className="w-10 h-10 rounded-xl bg-white/10 grid place-items-center"><Camera className="w-5 h-5" /></div><span className="font-bold text-lg">LensFlow Studio</span></div>
        <div className="space-y-7 max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight">Every booking and every crew member, <span className="text-brand-200">on one screen.</span></h2>
          <ul className="space-y-3 text-indigo-100">{FEATURES.map((t) => <li key={t} className="flex gap-2.5"><Check className="w-5 h-5 text-emerald-400 shrink-0" />{t}</li>)}</ul>
        </div>
        <p className="text-xs text-indigo-300">Private by design — each studio only sees its own data.</p>
      </aside>

      <main className="grid place-items-center p-5 sm:p-10 bg-white lg:bg-slate-50">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5 animate-up">
          <div className="lg:hidden flex items-center gap-2.5"><div className="w-10 h-10 rounded-xl bg-brand-600 text-white grid place-items-center shadow-lg"><Camera className="w-5 h-5" /></div><span className="font-bold text-lg">LensFlow Studio</span></div>
          <div><h1 className="text-2xl font-extrabold">{COPY[mode][0]}</h1><p className="text-sm text-slate-500 mt-1">{COPY[mode][1]}</p></div>

          {mode === 'register' && <Field label="Studio / business name"><input className="input" required value={f.studio} onChange={set('studio')} placeholder="e.g. TF Films" autoComplete="organization" /></Field>}
          <Field label="Email"><input className="input" type="email" required value={f.email} onChange={set('email')} placeholder="you@studio.com" autoComplete="email" /></Field>
          {mode !== 'reset' && (
            <div>
              <div className="flex justify-between items-baseline">
                <span className="label">Password</span>
                {mode === 'login' && <button type="button" onClick={() => go('reset')} className={`text-xs ${link}`}>Forgot password?</button>}
              </div>
              <div className="relative">
                <input className="input pr-11" type={show ? 'text' : 'password'} required minLength={6} value={f.password} onChange={set('password')}
                  placeholder={mode === 'register' ? 'At least 6 characters' : '••••••••'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                <button type="button" onClick={() => setShow(!show)} className="icon-btn absolute right-1.5 top-1/2 -translate-y-1/2" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {msg && <p className={`text-sm rounded-xl px-3.5 py-2.5 border ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>{msg.text}</p>}
          <button disabled={busy} className="btn-primary w-full py-3">{busy && <Loader2 className="w-4 h-4 animate-spin" />}{COPY[mode][2]}</button>

          <p className="text-sm text-center text-slate-500">
            {mode === 'login'
              ? <>New here? <button type="button" onClick={() => go('register')} className={link}>Create an account</button></>
              : <>Already have an account? <button type="button" onClick={() => go('login')} className={link}>Sign in</button></>}
          </p>
        </form>
      </main>
    </div>
  );
}

// Shown after the user opens a password-reset email link
export function NewPassword({ onDone }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    error ? setErr(friendly(error)) : onDone();
  }
  return (
    <Shell icon={KeyRound} title="Set a new password">
      <form onSubmit={submit} className="space-y-4">
        <input className="input" type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (6+ characters)" autoComplete="new-password" autoFocus />
        {err && <p className="text-rose-600 text-sm">{err}</p>}
        <button disabled={busy} className="btn-primary w-full">{busy && <Loader2 className="w-4 h-4 animate-spin" />}Save password</button>
      </form>
    </Shell>
  );
}

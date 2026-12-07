export const EVENT_TYPES = ['Barat', 'Walima', 'Mehndi / Mayun', 'Nikkah', 'Engagement', 'Corporate / Brand', 'Portrait / Commercial', 'Other Event'];
export const ROLES = ['Photographer', 'Videographer', 'Drone Operator', 'Photo & Video', 'Assistant / Lighting'];

// slot status -> [label, colour classes]
export const STATUS = {
  pending: ['Asked · waiting', 'bg-amber-50 text-amber-800 border-amber-200'],
  confirmed: ['Confirmed ✓', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
  declined: ['Declined', 'bg-rose-50 text-rose-700 border-rose-200'],
};
// event readiness -> [label, badge, dot, left border]
export const READY = {
  open: ['Crew needed', 'bg-rose-50 text-rose-700 border-rose-200', 'bg-rose-500', 'border-l-rose-500'],
  pending: ['Awaiting OK', 'bg-amber-50 text-amber-800 border-amber-200', 'bg-amber-500', 'border-l-amber-500'],
  ready: ['Crew ready', 'bg-emerald-50 text-emerald-700 border-emerald-200', 'bg-emerald-500', 'border-l-emerald-500'],
};

export const pad = (n) => String(n).padStart(2, '0');
export const todayStr = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local, not UTC
export const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtDate = (s, o = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) => (s ? parseDate(s).toLocaleDateString('en-GB', o) : 'No date');
export const daysUntil = (s) => Math.round((parseDate(s) - parseDate(todayStr())) / 864e5);
export const relDay = (s) => { const n = daysUntil(s); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${n} days` : `${-n} days ago`; };
export const fmtTime = (t) => { const [h, m] = (t || '').split(':').map(Number); return isNaN(h) ? t || 'Time TBD' : `${h % 12 || 12}:${pad(m || 0)} ${h < 12 ? 'AM' : 'PM'}`; };
export const money = (n) => 'Rs. ' + (Number(n) || 0).toLocaleString('en-PK');
export const balance = (ev) => Math.max(0, (ev.total_price || 0) - (ev.advance_paid || 0));
export const initials = (name = '') => name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

export const slotType = (s) => (!s.crew_id || s.status === 'unassigned' ? 'unassigned' : s.status);
export const isOpen = (s) => ['unassigned', 'declined'].includes(slotType(s));
export const readiness = (ev) => {
  const s = ev.event_slots || [];
  if (!s.length || s.some(isOpen)) return 'open';
  return s.some((x) => x.status === 'pending') ? 'pending' : 'ready';
};

// "0300 1234567" -> "923001234567" so wa.me links work with local Pakistani numbers
export const waPhone = (p) => {
  let d = (p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = '92' + d.slice(1);
  return d.length >= 10 ? d : null;
};
export const waLink = (phone, text) => { const p = waPhone(phone); return p ? `https://wa.me/${p}?text=${encodeURIComponent(text)}` : null; };
export const crewMsg = (c, ev, s) =>
  `Salam ${c.name}, ${s.status === 'confirmed' ? 'reminder for' : 'are you available for'} ${ev.client_name}'s ${ev.event_type} on ${fmtDate(ev.event_date)} at ${fmtTime(ev.reporting_time)} (${ev.venue}). Role: ${s.role}.${s.status === 'confirmed' ? '' : ' Please confirm 🙏'}`;
export const clientMsg = (ev, bal) =>
  `Salam ${ev.client_name}, a friendly reminder for your ${ev.event_type} on ${fmtDate(ev.event_date)}. Remaining balance: ${money(bal)}. Thank you!`;

export const uuid = () =>
  crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

const ERRORS = [
  [/invalid path/i, 'Server URL is wrong. Set VITE_SUPABASE_URL to https://YOUR-REF.supabase.co (no /rest/v1) and redeploy.'],
  [/invalid login/i, 'Wrong email or password.'],
  [/email not confirmed/i, 'Please confirm your email first — check your inbox and spam folder.'],
  [/already (been )?registered/i, 'This email already has an account. Sign in instead.'],
  [/rate limit|too many/i, 'Too many attempts. Wait a minute and try again.'],
  [/invalid api key|no api key/i, 'API key is wrong. Check VITE_SUPABASE_ANON_KEY and redeploy.'],
  [/could not find the (table|relation)|relation .* does not exist/i, 'Database tables are missing. Run supabase/schema.sql in Supabase → SQL Editor.'],
  [/failed to fetch|network/i, "Can't reach the server. Check your internet connection."],
];
export const friendly = (e) => { const m = e?.message || String(e || 'Something went wrong'); return (ERRORS.find(([r]) => r.test(m)) || [0, m])[1]; };

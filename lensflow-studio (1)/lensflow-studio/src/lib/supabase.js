import { createClient } from '@supabase/supabase-js';

// Keep only "https://xxxx.supabase.co". A pasted "/rest/v1/" path was causing
// "Invalid path specified in request URL" on every sign-in / sign-up.
const origin = (u = '') => { try { return new URL(u.trim()).origin; } catch { return ''; } };

const url = origin(import.meta.env.VITE_SUPABASE_URL);
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();

export const isSupabaseConfigured = Boolean(url && key);
export const supabase = isSupabaseConfigured ? createClient(url, key) : null;

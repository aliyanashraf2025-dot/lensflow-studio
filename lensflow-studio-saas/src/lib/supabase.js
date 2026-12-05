import { createClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

let supabaseUrl = rawUrl;
try {
  if (rawUrl) {
    supabaseUrl = new URL(rawUrl).origin;
  }
} catch {
  supabaseUrl = rawUrl.replace(/\/rest\/v1\/?.*$/i, '').replace(/\/+$/, '');
}

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

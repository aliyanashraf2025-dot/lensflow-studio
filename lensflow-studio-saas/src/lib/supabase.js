import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://sidrjtakqvwzflkbukau.supabase.co';
const supabaseAnonKey = 'sb_publishable_b76YNNF2XCXPhZYox9dy7Q_Lr2Dk2vg';

export const isSupabaseConfigured = true;
export const supabase = createClient(supabaseUrl, supabaseAnonKey);

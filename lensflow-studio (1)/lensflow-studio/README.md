# LensFlow Studio — Photography & Videography Crew Manager

React + Vite + Tailwind + Supabase. Manage same-date bookings, assign freelance crew, catch double-bookings, send WhatsApp follow-ups and track payments.

## Fix for "Invalid path specified in request URL"

`VITE_SUPABASE_URL` must be the **project URL only**:

```
✅ https://your-ref.supabase.co
❌ https://your-ref.supabase.co/rest/v1/
```

(The app now strips any extra path automatically, but set it correctly anyway.)

## Setup (5 minutes)

1. **Supabase → SQL Editor** → paste all of `supabase/schema.sql` → **Run**. (Safe to re-run.)
2. **Supabase → Authentication → Sign In / Providers → Email** → turn **off "Confirm email"** for instant sign-in.
   *If you keep it on:* Authentication → URL Configuration → set **Site URL** to your Vercel URL, otherwise the email link opens localhost.
3. **Vercel → Project → Settings → Environment Variables**
   - `VITE_SUPABASE_URL` = `https://your-ref.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = your `sb_publishable_...` key
   - Tick **Production, Preview and Development**.
4. **Vercel → Deployments → ⋯ → Redeploy.** Vite bakes env vars in at build time, so changing them does nothing until you redeploy.

### Run locally
```bash
npm install
cp .env.example .env   # fill in the two values
npm run dev
```

## Private vs. selling to other studios
- **Only you:** after creating your account, turn off **Allow new users to sign up** (Authentication → Sign In / Providers).
- **Sell it:** in `schema.sql` change `alter column is_approved set default true` to `false` and re-run it. New sign-ups are locked (in the database, not just the UI) until you set `is_approved = true` for them in Table Editor → profiles.

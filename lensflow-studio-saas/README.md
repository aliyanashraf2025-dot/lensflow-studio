# LensFlow Studio — Private & Sellable Photography/Videography Crew Manager

A production-ready React + Vite + Tailwind CSS + Supabase web app for managing overlapping same-date events, freelance crew assignments, confirmation follow-ups, double-booking alerts, WhatsApp reminders, and client payments.

## Quick 3-Step Live Deployment (Free Tier)

### Step 1: Set Up Your Private Database (Supabase)
1. Create a free account at [supabase.com](https://supabase.com) and click **New Project**.
2. Open **SQL Editor** in your Supabase dashboard, paste the entire contents of `supabase/schema.sql`, and click **Run**.
   - This creates the `profiles`, `crew_members`, `events`, and `event_slots` tables with **Row-Level Security (RLS)** so every studio account is 100% private and isolated.
3. Go to **Project Settings -> API** and copy your **Project URL** and **anon public key**.

### Step 2: Run Locally
```bash
npm install
cp .env.example .env
# Paste your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY into .env
npm run dev
```

### Step 3: Deploy Live Online (Vercel)
1. Push this folder to a private GitHub repository.
2. Go to [vercel.com](https://vercel.com), click **Add New Project**, and import your repository.
3. Under **Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Click **Deploy**. You now have a live HTTPS link accessible from your phone and laptop!

## How to Keep It Private vs. Sell It to Other Studios
- **Private only to you:** After creating your own account, go to **Supabase -> Authentication -> Providers -> Email** and turn off **Allow new users to sign up**. Nobody else can register.
- **Sell to other photographers (SaaS):** Keep sign-ups enabled. If you want to manually approve paying customers before they can use the dashboard, change `is_approved boolean not null default true` to `default false` in `supabase/schema.sql` — then toggle `is_approved = true` in Supabase's Table Editor whenever a buyer pays.

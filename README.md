# Gym Tracker

Shared workout tracker for Nimish and his brother. Strong-style logging, auto progressive overload, smart progress charts, a head-to-head leaderboard, and an iPhone Shortcut check-in.

**Stack:** Next.js 16 · Postgres (Supabase) · Recharts · Tailwind · deployed on Vercel.

## Deploy (about 10 minutes, all free)

### 1. Supabase (database)
1. Go to [supabase.com](https://supabase.com) → **New project**. Name it `gym-tracker`, region **Sydney (ap-southeast-2)**, and set a database password (save it).
2. When it's ready, click **Connect** (top of the project page).
3. Copy the **Transaction pooler** connection string (port **6543**). Replace `[YOUR-PASSWORD]` with your database password.

You don't need to create any tables. The app creates them and loads your templates on first visit.

### 2. Vercel (website)
1. Go to [vercel.com](https://vercel.com) → sign in with GitHub → **Add New → Project** → import `gym-tracker`.
2. Open **Environment Variables** and add:
   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Supabase transaction pooler string from step 1 |
   | `SESSION_SECRET` | any long random string (e.g. mash the keyboard for 40 characters) |
3. Click **Deploy**. You'll get a link like `gym-tracker-xxxx.vercel.app`.

### 3. Phones
1. Open the link in **Safari** → Share → **Add to Home Screen**.
2. Tap **Log in** → pick your name → choose a PIN (first login sets it).
3. Send the link to your brother. He picks "Brother", sets his PIN, then renames himself in **Me → Profile**.
4. Auto check-in: **Me → Auto check-in** has the exact URL and header for your Shortcuts "Arrive" automation, plus a Test button.
5. Import history: in Strong, **Settings → Export Strong Data**, save to Files, then **Me → Import Strong CSV**.

## Features
- **Logging:** templates, Previous column, warm-up / failure / drop sets (tap the set number), rest timer, notes, energy rating, edit past workouts, repeat last workout.
- **Auto progressive overload** (on by default, per-exercise override): double progression in a rep range (default 8 to 12). All working sets at the top of the range → +increment. Otherwise +1 rep. Below range two sessions running → hold. No est. 1RM gain for 3 sessions → 10% deload. Tap the ↑ badge for the reason.
- **Progress charts** per exercise: 1M/3M/6M/1Y/All, est. 1RM (Epley), top set, best set volume, session volume, total reps, trend line, rate per month, plateau shading, PR stars, 8-week projection, goal line + ETA, compare with the other person, relative to bodyweight.
- **Overview:** month vs last month, biggest improvers, plateaued lifts, PRs this month, weekly volume by muscle group, bodyweight trend.
- **Competition:** leaderboard (week/month/year/all), streaks (up to 2 rest days allowed), weekly wins, challenges with progress bars, achievements, activity feed, attendance heatmaps.
- **Data:** cardio, bodyweight, Strong CSV import, CSV export.

## Security
- Anyone with the link can **view**. Only the logged-in owner can **edit** their own data (PIN login, hashed with scrypt, signed httpOnly cookie, lockout after 5 wrong tries).
- All database access is server-side. Row Level Security is enabled with no public policies, so Supabase's public API can't read the tables.
- Never commit `.env.local`. If your Shortcut key leaks, press **Me → New key**.

## Local development
```bash
cp .env.example .env.local   # fill in DATABASE_URL and SESSION_SECRET
npm install
npm run dev
```

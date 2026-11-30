# Wayweather

Wayweather compares up to three Google driving routes and places hourly Open-Meteo forecasts at five estimated points along each route. The user chooses what to do; the app does not score routes or label them safe. Signed-in users can save trip inputs and fetch current route and weather information again later.

`product-charter.md` is retained as a record of the earlier mock-data course prototype. The live service described in this README is the current project scope.

## What is live

- Google Routes API runs from a Next.js server endpoint. Its secret key is never sent to the browser.
- Google Maps JavaScript API draws the returned route lines in the browser with a separate referrer-restricted key.
- Open-Meteo is called by the server for hourly forecasts. Missing forecast values remain unknown.
- Supabase Auth uses email sign-in links. Supabase Postgres stores only the user's origin, destination, and departure time, protected by row-level security.
- A database-backed per-IP quota limits route comparisons to 12 requests per minute. The IP is HMAC-hashed before it is sent to Supabase.
- No AI service is used.

## 1. Local setup

Install Node.js 20.9 or newer and pnpm, then from this directory:

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Open `http://localhost:3000`. The comparison and map features will stay unavailable until the provider keys and Supabase project are configured below. Keep `.env.local` private; it is excluded from Git.

## 2. Google Maps Platform

In [Google Cloud Console](https://console.cloud.google.com/), create or choose a project and attach a billing account. Enable **Routes API** and **Maps JavaScript API**.

Create two distinct API keys:

1. **Server key:** restrict API usage to Routes API. Keep it on the server as `GOOGLE_MAPS_SERVER_API_KEY`.
2. **Browser key:** restrict API usage to Maps JavaScript API. Add HTTP referrer restrictions for `http://localhost:3000/*` and your final Vercel domains. Set it as `NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`. This key is visible in page source, so its website and API restrictions matter.

Set a small Routes API quota in Google Cloud and create billing alerts before inviting users. Google bills for route requests; budget alerts notify you but do not stop charges. Avoid leaving either key unrestricted. Add Vercel preview domains as referrers only if you intend to test maps in previews.

The map's route link opens Google Maps directions. This app does not provide turn-by-turn navigation.

## 3. Supabase

1. Create a Supabase project.
2. In **Project Settings → API**, copy the project URL and publishable key into `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Copy a **secret key** (beginning `sb_secret_`) into `SUPABASE_SECRET_KEY`. This key bypasses row-level security and must only be used by the server. Never prefix it with `NEXT_PUBLIC_` or put it in browser code. Supabase is deprecating its older `service_role` key in early 2027, so this project uses the newer secret key format.
4. Open **SQL Editor**, paste and run [`supabase/migrations/202611280001_init.sql`](supabase/migrations/202611280001_init.sql).
5. In **Authentication → URL Configuration**, set the Site URL to your local URL while developing and add `http://localhost:3000/api/auth/callback` to the redirect allow list. Later, add your Vercel production and preview callback URLs.
6. Set `RATE_LIMIT_SECRET` to a long random value. For example, generate one with `openssl rand -hex 32`; do not commit it.

The project enables email-link sign-in. Configure an email provider under Supabase Auth if you want production email delivery and custom sender settings; the built-in test sender is rate-limited.

## 4. Weather provider

The default endpoint is Open-Meteo's free API. Its terms limit this endpoint to non-commercial use, it has no uptime guarantee, and it may rate-limit traffic from Vercel. Keep this endpoint for non-commercial use only. For a commercial service, subscribe to an Open-Meteo API plan and set `OPEN_METEO_BASE_URL` to its customer endpoint and `OPEN_METEO_API_KEY` to its key. Review the provider's current [terms](https://open-meteo.com/en/terms) and [pricing](https://open-meteo.com/en/pricing) before launch.

## 5. GitHub and Vercel

The project folder is its own Git root and is connected to the existing public GitHub repository [`TLSJoeguy/trip-weather`](https://github.com/TLSJoeguy/trip-weather). After completing the initial commit, push it with:

```bash
git add .
git commit -m "Build Wayweather trip comparison app"
git push -u origin main
```

If you need to connect the remote again, run:

```bash
git remote add origin https://github.com/TLSJoeguy/trip-weather.git
```

In [Vercel](https://vercel.com/new), import that GitHub repository. Keep the detected Next.js settings, add the environment variables below under **Project → Settings → Environment Variables**, then deploy. Once connected, Vercel creates deployments when you push commits to GitHub. Set the production branch to `main`.

Add these variables to both **Preview** and **Production** in Vercel:

```text
GOOGLE_MAPS_SERVER_API_KEY
NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY
RATE_LIMIT_SECRET
OPEN_METEO_BASE_URL
OPEN_METEO_API_KEY
```

Use the same values as `.env.local`. For the free non-commercial Open-Meteo endpoint, leave `OPEN_METEO_API_KEY` empty and set `OPEN_METEO_BASE_URL=https://api.open-meteo.com/v1/forecast`. After adding or changing variables, redeploy so the new deployment receives them.

When you know the Vercel production domain, add it to Google's browser-key referrer restrictions and to Supabase Auth's Site URL and redirect allow list. Use the exact callback URL `https://YOUR_DOMAIN/api/auth/callback`.

## 6. Verify and operate

After configuring all services, try a short route with a departure within the next 15 days. Confirm the map loads, route alternatives appear in shortest-time order, arrival times are shown in each location's time zone, and forecasts display unknown when hourly data is unavailable. You can also compare a departure from up to five days ago. Open-Meteo's `past_days` option supplies recent archived forecast data; Google Routes does not recreate historical driving times, so past trips use a current traffic-aware duration to estimate the route's arrival times. Try email sign-in, save a trip, then compare it again to retrieve fresh data.

Monitor Google Cloud API quotas/billing, Vercel function logs, and Supabase Auth/database usage. The API quota table grows by one row per active IP-minute and is retained for basic diagnostics; if the service becomes busy, add a scheduled cleanup for old rows. The current 12-per-minute per-IP limit is a starting safeguard, not a complete defense against automated abuse. Consider a managed bot challenge and stronger edge controls before broad public promotion.

Forecasts and route estimates are informational. They can be incomplete or change, and this app is not a safety assessment or substitute for current road advisories. Weather is credited to Open-Meteo under CC BY 4.0; route results are provided by Google Maps Platform.

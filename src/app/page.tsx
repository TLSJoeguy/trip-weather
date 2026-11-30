"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import type { CompareResponse, SavedTrip, TripRoute } from "@/lib/trip-types";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";

const ROUTE_COLORS = ["#176b56", "#d08a3a", "#5579a8"];

function localDateTimeValue(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function minimumDepartureValue() {
  const fiveDaysAgo = Date.now() - 5 * 24 * 60 * 60_000;
  const firstSelectableMinute = Math.ceil(fiveDaysAgo / 60_000) * 60_000;
  return localDateTimeValue(new Date(firstSelectableMinute));
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return `${hours} hr${hours === 1 ? "" : "s"}${minutes ? ` ${minutes} min` : ""}`;
}

function formatArrival(value: string, timeZone?: string | null) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short", hour: "numeric", minute: "2-digit", ...(timeZone ? { timeZone } : {}),
  }).format(date);
}

function decodePolyline(encoded: string): google.maps.LatLngLiteral[] {
  const points: google.maps.LatLngLiteral[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 31) << shift; shift += 5; } while (byte >= 32 && index < encoded.length);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do { byte = encoded.charCodeAt(index++) - 63; result |= (byte & 31) << shift; shift += 5; } while (byte >= 32 && index < encoded.length);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

function RouteMap({ routes, apiKey }: { routes: TripRoute[]; apiKey?: string }) {
  const element = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const linesRef = useRef<google.maps.Polyline[]>([]);
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    if (!apiKey || !element.current || !routes.length) return;
    let cancelled = false;
    const draw = () => {
      if (cancelled || !element.current || !window.google?.maps) return;
      const map = mapRef.current ?? new google.maps.Map(element.current, {
        center: { lat: 39.5, lng: -98.35 }, zoom: 4, mapTypeControl: false,
        streetViewControl: false, fullscreenControl: true, clickableIcons: false,
      });
      mapRef.current = map;
      linesRef.current.forEach((line) => line.setMap(null));
      linesRef.current = [];
      const bounds = new google.maps.LatLngBounds();
      routes.forEach((route, index) => {
        const path = decodePolyline(route.encodedPolyline);
        path.forEach((point) => bounds.extend(point));
        const line = new google.maps.Polyline({
          path, map, strokeColor: ROUTE_COLORS[index % ROUTE_COLORS.length],
          strokeOpacity: index === 0 ? 0.92 : 0.68, strokeWeight: index === 0 ? 6 : 4,
          zIndex: routes.length - index,
        });
        linesRef.current.push(line);
      });
      if (!bounds.isEmpty()) map.fitBounds(bounds, 46);
      setMapError("");
    };
    if (window.google?.maps) draw();
    else {
      const existing = document.getElementById("google-maps-script") as HTMLScriptElement | null;
      const script = existing ?? document.createElement("script");
      if (!existing) {
        script.id = "google-maps-script";
        script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", draw, { once: true });
      script.addEventListener("error", () => setMapError("The Google map could not load. Check the Maps JavaScript API key and website restrictions."), { once: true });
      if (existing && window.google?.maps) draw();
    }
    return () => { cancelled = true; };
  }, [apiKey, routes]);

  if (!apiKey) return <div className="map-box"><div className="map-placeholder">Add a browser-restricted Google Maps key to display the route map.<br />The route and weather comparison still works without the map.</div></div>;
  return <div className="map-box"><div ref={element} title="Google Maps route comparison" />{mapError && <div className="map-placeholder">{mapError}</div>}</div>;
}

function SavedTrips({ current, onLoad, user, setUser }: {
  current: { origin: string; destination: string; departureTime: string } | null;
  onLoad: (trip: SavedTrip) => void;
  user: User | null;
  setUser: (user: User | null) => void;
}) {
  const supabase = createSupabaseBrowserClient();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [status, setStatus] = useState("");
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [busy, setBusy] = useState(false);

  const loadTrips = useCallback(async () => {
    if (!supabase || !user) return;
    const { data, error } = await supabase.from("saved_trips").select("id, origin, destination, departure_time, created_at").order("created_at", { ascending: false }).limit(20);
    if (error) setStatus("Could not load saved trips. Check the Supabase schema setup.");
    else setTrips((data ?? []) as SavedTrip[]);
  }, [supabase, user]);

  useEffect(() => { void loadTrips(); }, [loadTrips]);

  async function signIn(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/api/auth/callback?next=/` },
    });
    if (error) setStatus(error.message);
    else setSent(true);
    setBusy(false);
  }

  async function saveTrip() {
    if (!supabase || !user || !current) return;
    setBusy(true);
    setStatus("");
    const { error } = await supabase.from("saved_trips").insert({
      owner_id: user.id, origin: current.origin, destination: current.destination,
      departure_time: current.departureTime,
    });
    if (error) setStatus(error.message);
    else { setStatus("Trip saved. Route and forecast data are refreshed when you compare it again."); await loadTrips(); }
    setBusy(false);
  }

  async function removeTrip(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from("saved_trips").delete().eq("id", id);
    if (error) setStatus(error.message);
    else setTrips((items) => items.filter((trip) => trip.id !== id));
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setTrips([]);
    setUser(null);
  }

  if (!supabase) return <section className="saved-panel"><h3>Save a trip for later</h3><p>Add the Supabase URL and publishable key to enable sign-in and private saved trips.</p></section>;
  return <section className="saved-panel">
    <h3>Save a trip for later</h3>
    <p>Sign in with an email link to keep your trip details private. Route and forecast results are fetched fresh when you reopen a trip.</p>
    {!user ? sent ? <p>Check your inbox for a sign-in link. You can close this message and return after signing in.</p> : <form className="saved-controls" onSubmit={signIn}>
      <input type="email" required placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} aria-label="Email for sign-in link" />
      <button type="submit" disabled={busy}>{busy ? "Sending…" : "Email me a sign-in link"}</button>
    </form> : <>
      <div className="saved-controls">
        <button type="button" onClick={saveTrip} disabled={!current || busy}>{busy ? "Saving…" : "Save this trip"}</button>
        <span style={{ color: "var(--muted)", fontSize: 12 }}>{user.email}</span>
        <button type="button" className="text-button" onClick={signOut}>Sign out</button>
      </div>
      {trips.length > 0 && <div className="saved-list">{trips.map((trip) => <div className="saved-item" key={trip.id}>
        <span>{trip.origin} → {trip.destination}</span><button type="button" onClick={() => onLoad(trip)}>Compare again</button><button type="button" className="delete" onClick={() => void removeTrip(trip.id)}>Remove</button>
      </div>)}</div>}
    </>}
    {status && <p role="status" style={{ marginTop: 12, marginBottom: 0 }}>{status}</p>}
  </section>;
}

export default function Home() {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [departure, setDeparture] = useState("");
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    setDeparture(localDateTimeValue());
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    void supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);

  const compare = useCallback(async (event?: FormEvent, values?: { origin: string; destination: string; departureTime: string }) => {
    event?.preventDefault();
    setBusy(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/compare", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(values ?? { origin, destination }), departureTime: new Date((values?.departureTime ?? departure)).toISOString() }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not compare the route.");
      setResult(payload as CompareResponse);
      document.getElementById("results")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The comparison did not finish. Try again.");
    } finally { setBusy(false); }
  }, [origin, destination, departure]);

  const googleKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_BROWSER_KEY;
  const mapsLink = result ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(result.origin)}&destination=${encodeURIComponent(result.destination)}&travelmode=driving` : "#";
  const resultIsPast = result ? Date.parse(result.departureTime) < Date.now() : false;

  return <div className="site-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="Wayweather home"><span className="brand-mark"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 16.5 9 12l3 2.5 7-8M14.5 6.5H19V11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 20h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg></span>wayweather</a>
      <nav className="toplinks"><a href="#compare">Plan a trip</a><a href="#saved">Saved trips</a></nav>
    </header>

    <main id="top">
      <section className="hero">
        <div><div className="eyebrow"><span className="eyebrow-dot"/>A clearer view of the road ahead</div>
          <h1>Trip weather,<br/><span>along the way.</span></h1>
          <p className="hero-copy">Compare driving routes with the forecast at the places and times you’ll reach them. Make the call that feels right for your trip.</p>
        </div>
        <div className="hero-art" aria-hidden="true">
          <svg className="map-lines" viewBox="0 0 580 360" preserveAspectRatio="none"><path d="M-10 55c80 12 80 75 164 80 73 5 65-55 132-48 67 7 65 77 152 71 52-3 69-50 152-45"/><path d="M4 270c87-47 113-5 166-31 78-37 22-87 116-107 66-15 85 29 143 8 52-18 60-66 158-94"/><path d="M40 20c8 55 82 39 77 113-4 53-56 69-38 114 16 39 66 37 66 95"/><path d="M440 15c-38 55 13 77-17 125-34 55-90 47-80 109 6 40 49 54 26 115"/><path className="road-shadow" d="M55 303c94-6 92-149 205-169s130 104 238 43 47-128 108-153"/><path className="road" d="M55 303c94-6 92-149 205-169s130 104 238 43 47-128 108-153"/></svg>
          <span className="map-pin pin-a"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" fill="currentColor"/></svg></span><span className="map-pin pin-b"><svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" fill="currentColor"/></svg></span>
          <div className="route-label label-top"><strong>Along the way</strong>Forecasts at your ETA</div><div className="route-label label-bottom"><strong>Your route, your call</strong>Weather meets road time</div>
        </div>
      </section>

      <section className="search-wrap" id="compare">
        <form className="search-card" onSubmit={compare}>
          <div className="form-grid">
            <div className="field"><label htmlFor="origin">STARTING POINT</label><div className="input-wrap"><input id="origin" autoComplete="street-address" placeholder="City, address, or landmark" value={origin} onChange={(event) => setOrigin(event.target.value)} required maxLength={200}/></div></div>
            <div className="field"><label htmlFor="destination">DESTINATION</label><div className="input-wrap"><input id="destination" autoComplete="street-address" placeholder="Where are you headed?" value={destination} onChange={(event) => setDestination(event.target.value)} required maxLength={200}/></div></div>
            <div className="field"><label htmlFor="departure">DEPARTURE</label><div className="input-wrap"><input id="departure" type="datetime-local" min={minimumDepartureValue()} value={departure} onChange={(event) => setDeparture(event.target.value)} required/></div></div>
            <button className="primary-button" type="submit" disabled={busy}>{busy ? <><span className="spin"/>Finding routes</> : <>Compare routes <span className="button-arrow">↗</span></>}</button>
          </div>
          <p className="form-note">Choose a departure up to five days in the past or 15 days ahead. We’ll compare up to three routes and match hourly weather at five points on each; past trip times use current traffic estimates.</p>
        </form>
        {error && <div className="error-box" role="alert">{error}</div>}
      </section>

      {result && <section className="content" id="results">
        <div className="results-head"><div><h2>Routes &amp; weather</h2><p>{result.origin} → {result.destination} · Departing {formatArrival(result.departureTime)}</p></div><span className="sort-note">Sorted by estimated drive time</span></div>
        <RouteMap routes={result.routes} apiKey={googleKey}/>
        <div className="route-list">{result.routes.map((route, index) => <article className="route-card" key={route.id}>
          <div className="route-name" style={{ color: ROUTE_COLORS[index % ROUTE_COLORS.length] }}>Route {index + 1}<div className="route-sub">{index === 0 ? "Shortest estimated time" : "Alternative route"}</div></div>
          <div className="route-stat"><small>DISTANCE</small><strong>{Math.round(route.distanceMeters / 1609.344)} mi</strong></div>
          <div className="route-stat"><small>DRIVE TIME</small><strong>{formatDuration(route.durationSeconds)}</strong></div>
            <div className="route-stat"><small>ARRIVE</small><strong>{formatArrival(new Date(Date.parse(result.departureTime) + route.durationSeconds * 1000).toISOString(), route.stops.at(-1)?.forecast.timezone)}</strong></div>
          <a className="route-link" href={mapsLink} target="_blank" rel="noreferrer">Open in Google Maps ↗</a>
        </article>)}</div>
        <h3 className="weather-heading">{resultIsPast ? "Recent weather history as you go" : "Forecast as you go"}</h3>
        <div className="weather-grid">{result.routes.map((route, routeIndex) => <article className="weather-route" key={route.id}>
          <div className="weather-route-title"><strong style={{ color: ROUTE_COLORS[routeIndex % ROUTE_COLORS.length] }}>Route {routeIndex + 1}</strong><span>{Math.round(route.distanceMeters / 1000)} km · {formatDuration(route.durationSeconds)}</span></div>
          {route.stops.map((stop, stopIndex) => <div className="stop-row" key={`${route.id}-${stopIndex}`}>
            <div><div className="stop-place">{stop.name}</div><div className="stop-meta">{stopIndex === 0 ? "Start" : `${stop.distanceFromStartKm} km along`} · ETA {formatArrival(stop.estimatedArrival, stop.forecast.timezone)}</div></div>
            <div className={`weather ${stop.forecast.unavailable ? "unavailable" : ""}`}>
              {stop.forecast.unavailable ? <><strong>Unknown</strong><small>{stop.forecast.description}</small></> : <><strong>{stop.forecast.temperatureC == null ? "—" : `${Math.round(stop.forecast.temperatureC * 9 / 5 + 32)}°F`} · {stop.forecast.description}</strong><small>{stop.forecast.precipitationProbability == null ? "Precipitation unknown" : `${stop.forecast.precipitationProbability}% precip`} · {stop.forecast.windKmh == null ? "Wind unknown" : `${Math.round(stop.forecast.windKmh * .621371)} mph wind`}</small></>}
            </div>
          </div>)}
        </article>)}</div>
        <div className="notice">{result.warnings.join(" ")} No route is labeled safe or recommended. Weather forecasts are estimates and may change; check current road and weather advisories. Weather data: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</div>
      </section>}

      <div className="content" id="saved"><SavedTrips current={result ? { origin: result.origin, destination: result.destination, departureTime: result.departureTime } : null} onLoad={(trip) => { const values = { origin: trip.origin, destination: trip.destination, departureTime: trip.departure_time }; setOrigin(values.origin); setDestination(values.destination); setDeparture(localDateTimeValue(new Date(values.departureTime))); void compare(undefined, values); }} user={user} setUser={setUser}/></div>
    </main>
    <footer className="footer"><span>Wayweather · Weather along the way</span><span>Routes by Google · Weather by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0)</span></footer>
  </div>;
}

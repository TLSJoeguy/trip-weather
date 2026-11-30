import { NextRequest, NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describeWeather } from "@/lib/weather-codes";
import type { Forecast, RouteWeatherStop } from "@/lib/trip-types";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_PAST_DAYS = 5;
const MAX_FUTURE_DAYS = 15;
const DAY_MS = 24 * 60 * 60_000;

type Point = { latitude: number; longitude: number };
type GoogleRoute = {
  distanceMeters: number;
  duration: string;
  polyline?: { encodedPolyline?: string };
};
type ForecastLocation = {
  timezone?: string;
  utc_offset_seconds?: number;
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    wind_speed_10m?: number[];
    weather_code?: number[];
  };
};

function decodePolyline(value: string): Point[] {
  const coordinates: Point[] = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < value.length) {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = value.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index <= value.length);
    latitude += (result & 1) ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      byte = value.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index <= value.length);
    longitude += (result & 1) ? ~(result >> 1) : result >> 1;
    coordinates.push({ latitude: latitude / 1e5, longitude: longitude / 1e5 });
  }
  return coordinates;
}

function haversineKm(a: Point, b: Point): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLng = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const term = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(term), Math.sqrt(1 - term));
}

function sampleRoute(points: Point[], count = 5): Array<Point & { distanceFromStartKm: number; fraction: number }> {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + haversineKm(points[i - 1], points[i]));
  const total = lengths[lengths.length - 1] || 1;
  return Array.from({ length: count }, (_, position) => {
    const fraction = position / (count - 1);
    const distance = total * fraction;
    let segment = lengths.findIndex((length) => length >= distance);
    if (segment <= 0) return { ...points[0], distanceFromStartKm: distance, fraction };
    if (segment === -1) return { ...points[points.length - 1], distanceFromStartKm: distance, fraction };
    const from = lengths[segment - 1];
    const to = lengths[segment];
    const local = to === from ? 0 : (distance - from) / (to - from);
    return {
      latitude: points[segment - 1].latitude + (points[segment].latitude - points[segment - 1].latitude) * local,
      longitude: points[segment - 1].longitude + (points[segment].longitude - points[segment - 1].longitude) * local,
      distanceFromStartKm: distance,
      fraction,
    };
  });
}

function durationSeconds(value: string): number {
  const seconds = Number.parseFloat(value.replace(/s$/, ""));
  return Number.isFinite(seconds) ? seconds : 0;
}

function formatLocalHour(epochSeconds: number, timeZone: string | undefined, offsetSeconds: number): string {
  if (timeZone) {
    const values = new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(epochSeconds * 1000));
    const parts = Object.fromEntries(values.map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:00`;
  }
  return new Date((epochSeconds + offsetSeconds) * 1000).toISOString().slice(0, 13) + ":00";
}

function matchedForecast(location: ForecastLocation | undefined, expectedEpoch: number): Forecast {
  const hourly = location?.hourly;
  const timezone = location?.timezone ?? null;
  const offsetSeconds = location?.utc_offset_seconds ?? 0;
  if (!hourly?.time?.length) {
    return { temperatureC: null, precipitationProbability: null, windKmh: null, weatherCode: null, description: "Forecast unavailable", matchedTime: null, timezone, unavailable: true };
  }
  const localExpected = formatLocalHour(expectedEpoch, timezone ?? undefined, offsetSeconds);
  const index = hourly.time.findIndex((time) => time === localExpected);
  if (index < 0) {
    return { temperatureC: null, precipitationProbability: null, windKmh: null, weatherCode: null, description: "Forecast unavailable for this arrival time", matchedTime: null, timezone, unavailable: true };
  }
  const weatherCode = hourly.weather_code?.[index] ?? null;
  return {
    temperatureC: hourly.temperature_2m?.[index] ?? null,
    precipitationProbability: hourly.precipitation_probability?.[index] ?? null,
    windKmh: hourly.wind_speed_10m?.[index] ?? null,
    weatherCode,
    description: describeWeather(weatherCode),
    matchedTime: hourly.time[index],
    timezone,
  };
}

async function getForecasts(points: Point[], expectedEpochs: number[]): Promise<Forecast[]> {
  const base = process.env.OPEN_METEO_BASE_URL || "https://api.open-meteo.com/v1/forecast";
  const url = new URL(base);
  url.searchParams.set("latitude", points.map((point) => point.latitude.toFixed(4)).join(","));
  url.searchParams.set("longitude", points.map((point) => point.longitude.toFixed(4)).join(","));
  url.searchParams.set("hourly", "temperature_2m,precipitation_probability,wind_speed_10m,weather_code");
  url.searchParams.set("forecast_days", "16");
  url.searchParams.set("past_days", String(MAX_PAST_DAYS));
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("wind_speed_unit", "kmh");
  if (process.env.OPEN_METEO_API_KEY) url.searchParams.set("apikey", process.env.OPEN_METEO_API_KEY);
  const response = await fetch(url, { next: { revalidate: 900 } });
  if (!response.ok) throw new Error(`Weather provider returned ${response.status}.`);
  const body = await response.json() as ForecastLocation | ForecastLocation[];
  const locations = Array.isArray(body) ? body : [body];
  return points.map((_, index) => matchedForecast(locations[index], expectedEpochs[index]));
}

async function consumeRateLimit(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!supabaseUrl || !serviceKey || !secret) return null;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown-client";
  const subjectHash = createHmac("sha256", secret).update(forwarded).digest("hex");
  const supabase = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data, error } = await supabase.rpc("consume_trip_compare_quota", { subject_hash: subjectHash, request_limit: 12 });
  if (error) {
    console.error("Supabase trip quota RPC failed", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error("Trip request limit is not configured. Apply the Supabase database setup from README.md.");
  }
  return data === true;
}

export async function POST(request: NextRequest) {
  try {
    const { origin, destination, departureTime } = await request.json() as {
      origin?: string;
      destination?: string;
      departureTime?: string;
    };
    if (typeof origin !== "string" || typeof destination !== "string" || typeof departureTime !== "string") {
      return NextResponse.json({ error: "Enter an origin, destination, and departure time." }, { status: 400 });
    }
    const cleanOrigin = origin.trim().slice(0, 200);
    const cleanDestination = destination.trim().slice(0, 200);
    const departureEpoch = Date.parse(departureTime);
    if (!cleanOrigin || !cleanDestination || !Number.isFinite(departureEpoch)) {
      return NextResponse.json({ error: "Check the trip details and try again." }, { status: 400 });
    }
    const now = Date.now();
    if (departureEpoch < now - MAX_PAST_DAYS * DAY_MS) return NextResponse.json({ error: "Choose a departure time from the past five days or later." }, { status: 400 });
    if (departureEpoch > now + MAX_FUTURE_DAYS * DAY_MS) return NextResponse.json({ error: "Weather forecasts are available up to 15 days ahead." }, { status: 400 });
    const quotaAllowed = await consumeRateLimit(request);
    if (quotaAllowed === null) return NextResponse.json({ error: "Trip comparisons need the server rate limit configured. Check the deployment environment." }, { status: 503 });
    if (!quotaAllowed) return NextResponse.json({ error: "This network has reached its trip comparison limit. Try again in a minute." }, { status: 429 });
    const key = process.env.GOOGLE_MAPS_SERVER_API_KEY;
    if (!key) return NextResponse.json({ error: "Google Routes is not configured yet. Add GOOGLE_MAPS_SERVER_API_KEY to the server environment." }, { status: 503 });

    const pastDeparture = departureEpoch < Date.now();
    const mapsResponse = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline",
      },
      body: JSON.stringify({
        origin: { address: cleanOrigin },
        destination: { address: cleanDestination },
        travelMode: "DRIVE",
        routingPreference: "TRAFFIC_AWARE_OPTIMAL",
        ...(!pastDeparture ? { departureTime: new Date(departureEpoch).toISOString() } : {}),
        computeAlternativeRoutes: true,
        polylineQuality: "HIGH_QUALITY",
        units: "IMPERIAL",
      }),
      cache: "no-store",
    });
    if (!mapsResponse.ok) {
      const errorBody = await mapsResponse.json().catch(() => null) as { error?: { message?: string } } | null;
      return NextResponse.json({ error: errorBody?.error?.message || "Google Routes could not find a route for those places." }, { status: 502 });
    }
    const routesBody = await mapsResponse.json() as { routes?: GoogleRoute[] };
    const rawRoutes = (routesBody.routes ?? []).filter((route) => route.polyline?.encodedPolyline && route.distanceMeters > 0);
    if (!rawRoutes.length) return NextResponse.json({ error: "No driving routes were found. Try adding a city or region to each place." }, { status: 404 });

    const results = await Promise.all(rawRoutes.slice(0, 3).map(async (route, routeIndex) => {
      const encodedPolyline = route.polyline!.encodedPolyline!;
      const sampled = sampleRoute(decodePolyline(encodedPolyline));
      const totalSeconds = durationSeconds(route.duration);
      const expectedEpochs = sampled.map((point) => departureEpoch / 1000 + totalSeconds * point.fraction);
      let forecasts: Forecast[];
      try {
        forecasts = await getForecasts(sampled, expectedEpochs);
      } catch {
        forecasts = sampled.map(() => ({ temperatureC: null, precipitationProbability: null, windKmh: null, weatherCode: null, description: "Forecast unavailable", matchedTime: null, timezone: null, unavailable: true }));
      }
      const stops: RouteWeatherStop[] = sampled.map((point, index) => ({
        name: index === 0 ? cleanOrigin : index === sampled.length - 1 ? cleanDestination : `Along route · ${Math.round(point.distanceFromStartKm)} km`,
        latitude: point.latitude,
        longitude: point.longitude,
        distanceFromStartKm: Math.round(point.distanceFromStartKm),
        estimatedArrival: new Date(expectedEpochs[index] * 1000).toISOString(),
        forecast: forecasts[index],
      }));
      return {
        id: `route-${routeIndex + 1}`,
        distanceMeters: route.distanceMeters,
        durationSeconds: totalSeconds,
        encodedPolyline,
        stops,
      };
    }));
    results.sort((a, b) => a.durationSeconds - b.durationSeconds);
    const warnings = [
      pastDeparture
        ? "Google Routes cannot recreate historical driving times. For a past departure, this comparison uses a current traffic-aware route duration and estimates past arrival times from your selected departure time."
        : "Route timing uses Google's departure-time estimate.",
      "Interim points and their arrival times are estimated across the route; weather is matched to the estimated arrival hour at five sampled points.",
      pastDeparture
        ? "Recent past weather comes from Open-Meteo's archived forecast series. Times without a matching hourly value are shown as unavailable."
        : "Weather beyond the provider's forecast window or without a matching hourly value is shown as unavailable. Forecasts can change; check current official advisories before traveling.",
    ];
    return NextResponse.json({ origin: cleanOrigin, destination: cleanDestination, departureTime: new Date(departureEpoch).toISOString(), routes: results, warnings });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to compare this trip right now.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

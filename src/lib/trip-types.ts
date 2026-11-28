export type Forecast = {
  temperatureC: number | null;
  precipitationProbability: number | null;
  windKmh: number | null;
  weatherCode: number | null;
  description: string;
  matchedTime: string | null;
  timezone: string | null;
  unavailable?: boolean;
};

export type RouteWeatherStop = {
  name: string;
  latitude: number;
  longitude: number;
  distanceFromStartKm: number;
  estimatedArrival: string;
  forecast: Forecast;
};

export type TripRoute = {
  id: string;
  distanceMeters: number;
  durationSeconds: number;
  encodedPolyline: string;
  stops: RouteWeatherStop[];
};

export type CompareResponse = {
  origin: string;
  destination: string;
  departureTime: string;
  routes: TripRoute[];
  warnings: string[];
};

export type SavedTrip = {
  id: string;
  origin: string;
  destination: string;
  departure_time: string;
  created_at: string;
};

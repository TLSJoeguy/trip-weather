export function describeWeather(code: number | null | undefined): string {
  if (code == null) return "Forecast unavailable";
  if (code === 0) return "Clear sky";
  if (code <= 3) return ["", "Mainly clear", "Partly cloudy", "Overcast"][code] ?? "Cloudy";
  if (code <= 48) return "Fog or depositing rime fog";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snowfall";
  if (code <= 82) return "Rain showers";
  if (code <= 86) return "Snow showers";
  if (code <= 99) return "Thunderstorm";
  return "Unknown conditions";
}

import { Route, RoutePoint, WeatherForecast, AppSettings } from '@/types';
import { calculateBearing, getRelativeWind } from './format';

/**
 * Compute estimated route duration in hours.
 * When climbAdjusted is enabled, adds realistic gradient climbing penalty:
 * - Hiking / walking (<= 6 km/h): Naismith's rule (+1 hour per 600 m ascent)
 * - Trail running (6 - 11 km/h): +1 hour per 750 m ascent
 * - Cycling (> 11 km/h): +1 hour per 900 m ascent (approx. VAM penalty over flat cruising speed)
 */
export function calculateEstimatedDurationHours(
  distanceKm: number,
  averageSpeedKmh: number,
  elevationGainM: number = 0,
  climbAdjusted: boolean = false
): number {
  if (distanceKm <= 0 || averageSpeedKmh <= 0) return 0;
  const flatHours = distanceKm / averageSpeedKmh;
  if (!climbAdjusted || elevationGainM <= 0) {
    return flatHours;
  }

  const ascentMetersPerPenaltyHour =
    averageSpeedKmh <= 6 ? 600 : averageSpeedKmh <= 11 ? 750 : 900;

  return flatHours + elevationGainM / ascentMetersPerPenaltyHour;
}

/**
 * Attach estimated arrival timestamps to sampled route points.
 * Uses cumulative elevation gain up to each sampled waypoint when climbAdjusted is true.
 */
export function computeRoutePointTimestamps(
  route: Route,
  sampledPoints: RoutePoint[],
  settings: Pick<AppSettings, 'startTime' | 'averageSpeed' | 'climbAdjusted'>
): RoutePoint[] {
  const startMs = new Date(settings.startTime).getTime();
  const speed = Math.max(1, settings.averageSpeed);
  const climbAdjusted = Boolean(settings.climbAdjusted);

  if (!climbAdjusted || !route.points || route.points.length < 2) {
    return sampledPoints.map((point) => ({
      ...point,
      estimatedTime: new Date(startMs + (point.distance / speed) * 3600 * 1000),
    }));
  }

  // Precompute cumulative ascent along full route profile
  const fullPoints = route.points;
  const cumulativeAscent: number[] = new Array(fullPoints.length).fill(0);
  for (let i = 1; i < fullPoints.length; i++) {
    const prevEle = fullPoints[i - 1].elevation;
    const currEle = fullPoints[i].elevation;
    const delta =
      prevEle !== undefined && currEle !== undefined && currEle > prevEle
        ? currEle - prevEle
        : 0;
    cumulativeAscent[i] = cumulativeAscent[i - 1] + delta;
  }

  // Map each sampled point to cumulative ascent at its distance
  let cursor = 0;
  return sampledPoints.map((point) => {
    while (
      cursor < fullPoints.length - 1 &&
      fullPoints[cursor].distance < point.distance - 0.001
    ) {
      cursor++;
    }
    const ascentSoFar = cumulativeAscent[cursor] || 0;
    const hours = calculateEstimatedDurationHours(
      point.distance,
      speed,
      ascentSoFar,
      true
    );
    return {
      ...point,
      estimatedTime: new Date(startMs + hours * 3600 * 1000),
    };
  });
}

/**
 * Evenly downsample a point array to at most maxPoints while always preserving
 * the first and last waypoints (avoiding silent truncation of long ultra routes).
 */
export function downsamplePointsEvenly<T>(points: T[], maxPoints: number): T[] {
  if (points.length <= maxPoints || maxPoints < 2) {
    return points;
  }

  const sampled: T[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i++) {
    const idx = i === maxPoints - 1 ? points.length - 1 : Math.round(i * step);
    sampled.push(points[idx]);
  }
  return sampled;
}

export interface RideReadinessBrief {
  thermalRating: 'freezing' | 'cold' | 'cool' | 'mild' | 'warm' | 'hot';
  minFeelsLikeC: number;
  maxTempC: number;
  maxWindKmh: number;
  maxGustKmh: number;
  maxGustAtKm: number;
  totalRainMm: number;
  maxRainProbPct: number;
  maxUvi: number;
  headwindPct: number;
  tailwindPct: number;
  crosswindPct: number;
  kitRecommendations: string[];
  daylightWarning: string | null;
  sunrise?: string;
  sunset?: string;
  nightWaypointsCount: number;
}

/**
 * Derive practical, zero-fluff ride readiness, layering, wind, and daylight guidance
 * directly from synthesized route forecasts.
 */
export function buildRideReadinessBrief(
  forecasts: WeatherForecast[],
  route?: Route | null
): RideReadinessBrief | null {
  if (!forecasts || forecasts.length === 0) return null;

  const minFeelsLikeC = Math.min(...forecasts.map((f) => f.weather.feels_like));
  const maxTempC = Math.max(...forecasts.map((f) => f.weather.temp));
  const maxWindMs = Math.max(...forecasts.map((f) => f.weather.wind_speed));
  const maxWindKmh = Math.round(maxWindMs * 3.6);

  let maxGustMs = 0;
  let maxGustAtKm = 0;
  for (const f of forecasts) {
    const gust = f.weather.wind_gust ?? f.weather.wind_speed;
    if (gust > maxGustMs) {
      maxGustMs = gust;
      maxGustAtKm = f.routePoint.distance;
    }
  }
  const maxGustKmh = Math.round(maxGustMs * 3.6);

  const totalRainMm = Number(
    forecasts
      .reduce(
        (sum, f) =>
          sum + (f.weather.rain?.['1h'] || 0) + (f.weather.snow?.['1h'] || 0),
        0
      )
      .toFixed(1)
  );
  const maxRainProbPct = Math.round(
    Math.max(...forecasts.map((f) => (f.weather.pop ?? 0) * 100))
  );
  const maxUvi = Number(
    Math.max(...forecasts.map((f) => f.weather.uvi ?? 0)).toFixed(1)
  );

  // Relative wind split along track
  let headwindCount = 0;
  let tailwindCount = 0;
  const refPoints = route?.points && route.points.length >= 2 ? route.points : null;

  forecasts.forEach((f, idx) => {
    let heading = 0;
    if (refPoints) {
      // Find nearest route segment
      let closest = 0;
      let minDiff = Infinity;
      for (let i = 0; i < refPoints.length; i++) {
        const d = Math.abs(refPoints[i].distance - f.routePoint.distance);
        if (d < minDiff) {
          minDiff = d;
          closest = i;
        }
      }
      const p1 = refPoints[Math.max(0, closest - 1)];
      const p2 = refPoints[Math.min(refPoints.length - 1, closest + 1)];
      heading = calculateBearing(p1, p2);
    } else if (forecasts.length >= 2) {
      const p1 = forecasts[Math.max(0, idx - 1)].routePoint;
      const p2 = forecasts[Math.min(forecasts.length - 1, idx + 1)].routePoint;
      heading = calculateBearing(p1, p2);
    }

    const rel = getRelativeWind(heading, f.weather.wind_speed, f.weather.wind_deg);
    if (rel.type === 'Headwind') headwindCount++;
    else if (rel.type === 'Tailwind') tailwindCount++;
  });

  const headwindPct = Math.round((headwindCount / forecasts.length) * 100);
  const tailwindPct = Math.round((tailwindCount / forecasts.length) * 100);
  const crosswindPct = Math.max(0, 100 - headwindPct - tailwindPct);

  // Thermal rating based on coldest feels-like point (summits/descents!)
  let thermalRating: RideReadinessBrief['thermalRating'] = 'mild';
  if (minFeelsLikeC <= 0) thermalRating = 'freezing';
  else if (minFeelsLikeC <= 7) thermalRating = 'cold';
  else if (minFeelsLikeC <= 14) thermalRating = 'cool';
  else if (minFeelsLikeC <= 23) thermalRating = 'mild';
  else if (minFeelsLikeC <= 30) thermalRating = 'warm';
  else thermalRating = 'hot';

  const kitRecommendations: string[] = [];

  if (thermalRating === 'freezing') {
    kitRecommendations.push('Thermal jacket, insulated gloves, buff & overshoes (sub-zero wind chill)');
  } else if (thermalRating === 'cold') {
    kitRecommendations.push('Thermal base + windproof jacket, full-finger gloves & knee/leg warmers');
  } else if (thermalRating === 'cool') {
    kitRecommendations.push('Short/long jersey + windproof gilet & arm warmers for descents');
  } else if (thermalRating === 'mild') {
    if (maxTempC - minFeelsLikeC >= 8) {
      kitRecommendations.push('Packable wind vest — wide temperature swing along elevation');
    } else {
      kitRecommendations.push('Breathable summer kit; light gilet optional for early start');
    }
  } else if (thermalRating === 'warm') {
    kitRecommendations.push('Ultralight breathable kit + extra hydration & electrolytes');
  } else {
    kitRecommendations.push('High heat stress — high-flow ventilation, 750ml+/hr fluids & ice stops');
  }

  if (totalRainMm >= 2 || maxRainProbPct >= 60) {
    kitRecommendations.push('Waterproof rain shell + mud/spray protection (wet roads likely)');
  } else if (totalRainMm > 0 || maxRainProbPct >= 30) {
    kitRecommendations.push('Packable rain shell in pocket (passing showers possible)');
  }

  if (maxGustKmh >= 40) {
    kitRecommendations.push(`Strong ridge gusts (${maxGustKmh} km/h at km ${maxGustAtKm.toFixed(0)}) — watch exposed descents & deep rims`);
  }

  if (maxUvi >= 6) {
    kitRecommendations.push(`High UV index (${maxUvi}) — apply SPF sunscreen & sunglasses`);
  }

  // Daylight & sunset check
  const sunrise = forecasts.find((f) => f.weather.sunrise)?.weather.sunrise;
  const sunset = forecasts.find((f) => f.weather.sunset)?.weather.sunset;
  const nightWaypointsCount = forecasts.filter((f) => f.weather.is_day === false).length;

  let daylightWarning: string | null = null;
  if (nightWaypointsCount > 0) {
    const firstNight = forecasts.find((f) => f.weather.is_day === false);
    const lastNight = forecasts[forecasts.length - 1]?.weather.is_day === false;
    if (lastNight && firstNight) {
      daylightWarning = `Route extends past sunset (${nightWaypointsCount}/${forecasts.length} fixes in dark, from km ${firstNight.routePoint.distance.toFixed(0)}) — pack front & rear lights`;
    } else {
      daylightWarning = `Early/dark segments detected (${nightWaypointsCount} fixes before sunrise or after sunset) — pack lights`;
    }
    kitRecommendations.push('Front + rear lights required for low-light / dark segments');
  }

  return {
    thermalRating,
    minFeelsLikeC,
    maxTempC,
    maxWindKmh,
    maxGustKmh,
    maxGustAtKm,
    totalRainMm,
    maxRainProbPct,
    maxUvi,
    headwindPct,
    tailwindPct,
    crosswindPct,
    kitRecommendations,
    daylightWarning,
    sunrise,
    sunset,
    nightWaypointsCount,
  };
}

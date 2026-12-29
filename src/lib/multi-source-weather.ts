/**
 * Multi-Source & Multi-Model Weather Service
 * Fetches real time-aligned weather data across global meteorological models
 * (ECMWF, GFS, ICON, Météo-France, GEM, Best Match, plus optional external APIs)
 * using Open-Meteo's native multi-coordinate batching for sub-second route synthesis.
 */

import { RoutePoint, WeatherCondition } from '@/types';
import {
  SourcedWeatherData,
  MultiSourceWeatherData,
  MultiSourceWeatherForecast,
  WeatherProviderId,
  ConsensusWeatherData,
  ConsensusMetric,
  SourceComparisonData,
  ModelDivergenceAlert,
  WEATHER_PROVIDERS,
} from '@/types/weather-sources';
import { generateWeatherAlerts, parseOpenMeteoTimeMs } from './weather-service';

// Open-Meteo model identifiers
const OPEN_METEO_MODEL_MAP: Partial<Record<WeatherProviderId, string>> = {
  'open-meteo': 'best_match',
  'ecmwf': 'ecmwf_ifs025',
  'gfs': 'gfs_seamless',
  'icon': 'icon_seamless',
  'meteofrance': 'meteofrance_seamless',
  'gem': 'gem_seamless',
};

export interface CustomApiKeys {
  openweathermap?: string;
  weatherapi?: string;
  visualcrossing?: string;
}

/**
 * Weather code mapping for WMO codes (complete coverage including showers & freezing precip)
 */
function mapWmoWeatherCode(code: number, isDay?: boolean): WeatherCondition {
  const suffix = isDay === false ? 'n' : 'd';
  const weatherMap: Record<number, WeatherCondition> = {
    0: { id: 800, main: 'Clear', description: 'Clear sky', icon: `01${suffix}` },
    1: { id: 801, main: 'Clouds', description: 'Mainly clear', icon: `02${suffix}` },
    2: { id: 802, main: 'Clouds', description: 'Partly cloudy', icon: `03${suffix}` },
    3: { id: 803, main: 'Clouds', description: 'Overcast', icon: `04${suffix}` },
    45: { id: 741, main: 'Fog', description: 'Foggy', icon: `50${suffix}` },
    48: { id: 741, main: 'Fog', description: 'Depositing rime fog', icon: `50${suffix}` },
    51: { id: 300, main: 'Drizzle', description: 'Light drizzle', icon: `09${suffix}` },
    53: { id: 301, main: 'Drizzle', description: 'Moderate drizzle', icon: `09${suffix}` },
    55: { id: 302, main: 'Drizzle', description: 'Dense drizzle', icon: `09${suffix}` },
    56: { id: 311, main: 'Drizzle', description: 'Freezing drizzle', icon: `09${suffix}` },
    57: { id: 312, main: 'Drizzle', description: 'Dense freezing drizzle', icon: `09${suffix}` },
    61: { id: 500, main: 'Rain', description: 'Slight rain', icon: `10${suffix}` },
    63: { id: 501, main: 'Rain', description: 'Moderate rain', icon: `10${suffix}` },
    65: { id: 502, main: 'Rain', description: 'Heavy rain', icon: `10${suffix}` },
    66: { id: 511, main: 'Rain', description: 'Light freezing rain', icon: `13${suffix}` },
    67: { id: 511, main: 'Rain', description: 'Heavy freezing rain', icon: `13${suffix}` },
    71: { id: 600, main: 'Snow', description: 'Slight snow fall', icon: `13${suffix}` },
    73: { id: 601, main: 'Snow', description: 'Moderate snow fall', icon: `13${suffix}` },
    75: { id: 602, main: 'Snow', description: 'Heavy snow fall', icon: `13${suffix}` },
    77: { id: 611, main: 'Snow', description: 'Snow grains', icon: `13${suffix}` },
    80: { id: 520, main: 'Rain', description: 'Slight rain showers', icon: `09${suffix}` },
    81: { id: 521, main: 'Rain', description: 'Moderate rain showers', icon: `09${suffix}` },
    82: { id: 522, main: 'Rain', description: 'Violent rain showers', icon: `09${suffix}` },
    85: { id: 620, main: 'Snow', description: 'Slight snow showers', icon: `13${suffix}` },
    86: { id: 622, main: 'Snow', description: 'Heavy snow showers', icon: `13${suffix}` },
    95: { id: 200, main: 'Thunderstorm', description: 'Thunderstorm', icon: `11${suffix}` },
    96: { id: 201, main: 'Thunderstorm', description: 'Thunderstorm with slight hail', icon: `11${suffix}` },
    99: { id: 202, main: 'Thunderstorm', description: 'Thunderstorm with heavy hail', icon: `11${suffix}` },
  };

  return weatherMap[code] || { id: 800, main: 'Clear', description: 'Clear', icon: `01${suffix}` };
}

function calculateDewPoint(temp: number, humidity: number): number {
  const a = 17.27;
  const b = 237.7;
  const alpha = (a * temp) / (b + temp) + Math.log(Math.max(1, Math.min(100, humidity)) / 100);
  return (b * alpha) / (a - alpha);
}

function calculateFeelsLike(temp: number, windSpeed: number, humidity: number): number {
  if (temp <= 10 && windSpeed > 1.3) {
    const v = Math.pow(windSpeed * 3.6, 0.16);
    return 13.12 + 0.6215 * temp - 11.37 * v + 0.3965 * temp * v;
  }
  if (temp >= 26) {
    return (
      temp +
      0.33 * ((humidity / 100) * 6.105 * Math.exp((17.27 * temp) / (237.7 + temp))) -
      4
    );
  }
  return temp;
}

/**
 * Circular mean of compass angles in degrees (0-360°).
 * Correctly averages e.g. 350° and 10° -> 0° instead of 180°.
 */
export function calculateCircularMeanDeg(angles: number[]): number {
  if (angles.length === 0) return 0;
  let sinSum = 0;
  let cosSum = 0;
  for (const deg of angles) {
    const rad = (deg * Math.PI) / 180;
    sinSum += Math.sin(rad);
    cosSum += Math.cos(rad);
  }
  const meanRad = Math.atan2(sinSum / angles.length, cosSum / angles.length);
  return Math.round(((meanRad * 180) / Math.PI + 360) % 360);
}

function computeForecastDays(targetTimes: Array<Date | undefined>): number {
  const nowMs = Date.now();
  let maxMs = nowMs;
  for (const t of targetTimes) {
    if (t) {
      const ms = new Date(t).getTime();
      if (!isNaN(ms) && ms > maxMs) maxMs = ms;
    }
  }
  const days = Math.ceil((maxMs - nowMs) / (24 * 60 * 60 * 1000)) + 2;
  return Math.max(3, Math.min(14, days));
}

const MULTI_MODEL_HOURLY_PARAMS = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'precipitation',
  'precipitation_probability',
  'snowfall',
  'weather_code',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'pressure_msl',
  'cloud_cover',
  'visibility',
  'uv_index',
  'is_day',
].join(',');

/**
 * Parse a single Open-Meteo multi-model response block for a given target time
 */
function parseOpenMeteoModelsResponse(
  data: { hourly?: Record<string, Array<number | string | null>> },
  lat: number,
  lon: number,
  models: WeatherProviderId[],
  targetTime?: Date
): SourcedWeatherData[] {
  const times = (data.hourly?.time as string[] | undefined) || [];
  if (times.length === 0) return [];

  const targetMs = targetTime ? new Date(targetTime).getTime() : Date.now();
  let closestIndex = 0;
  let minDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const diff = Math.abs(parseOpenMeteoTimeMs(times[i]) - targetMs);
    if (diff < minDiff) {
      minDiff = diff;
      closestIndex = i;
    }
  }

  const results: SourcedWeatherData[] = [];
  const timestampSec = Math.floor(parseOpenMeteoTimeMs(times[closestIndex]) / 1000);

  const readField = (field: string, modelKey: string): number | null => {
    const suffixed = data.hourly?.[`${field}_${modelKey}`]?.[closestIndex];
    if (suffixed !== undefined && suffixed !== null) return Number(suffixed);
    // Open-Meteo omits the model suffix when only 1 model is requested
    if (models.length === 1) {
      const plain = data.hourly?.[field]?.[closestIndex];
      if (plain !== undefined && plain !== null) return Number(plain);
    }
    return null;
  };

  for (const providerId of models) {
    const modelKey = OPEN_METEO_MODEL_MAP[providerId];
    if (!modelKey) continue;

    const rawTemp = readField('temperature_2m', modelKey);
    if (rawTemp === null) continue;

    const temp = rawTemp;
    const humidity = readField('relative_humidity_2m', modelKey) ?? 60;
    const precipitation = Math.max(0, readField('precipitation', modelKey) ?? 0);
    const snowCm = Math.max(0, readField('snowfall', modelKey) ?? 0);
    const snowMm = Number((snowCm * 10).toFixed(2));
    const code = readField('weather_code', modelKey) ?? 0;
    const windSpeed = Math.max(0, readField('wind_speed_10m', modelKey) ?? 2.0);
    const windGustRaw = readField('wind_gusts_10m', modelKey);
    const windGust = windGustRaw !== null ? Math.max(windSpeed, windGustRaw) : undefined;
    const windDeg = readField('wind_direction_10m', modelKey) ?? 0;
    const pressure = readField('pressure_msl', modelKey) ?? 1013;
    const clouds = readField('cloud_cover', modelKey) ?? (code > 0 ? 50 : 10);
    const visibility = readField('visibility', modelKey) ?? 10000;
    const uvi = Math.max(0, readField('uv_index', modelKey) ?? 0);
    const isDayVal = readField('is_day', modelKey);
    const isDay = isDayVal !== null ? isDayVal === 1 : undefined;
    const apparentTemp = readField('apparent_temperature', modelKey);
    const feelsLike =
      apparentTemp !== null ? apparentTemp : calculateFeelsLike(temp, windSpeed, humidity);

    const rawPop = readField('precipitation_probability', modelKey);
    const pop =
      rawPop !== null
        ? Math.max(0, Math.min(1, rawPop / 100))
        : precipitation > 0
          ? Math.min(1, Math.max(0.2, 0.4 + precipitation * 0.2))
          : 0;

    const weatherCondition = mapWmoWeatherCode(code, isDay);
    const config = WEATHER_PROVIDERS[providerId];

    results.push({
      lat,
      lon,
      dt: timestampSec,
      temp,
      feels_like: Number(feelsLike.toFixed(1)),
      pressure,
      humidity,
      dew_point: Number(calculateDewPoint(temp, humidity).toFixed(1)),
      clouds,
      uvi: Number(uvi.toFixed(1)),
      visibility,
      wind_speed: windSpeed,
      wind_deg: windDeg,
      wind_gust: windGust,
      weather: [weatherCondition],
      pop,
      rain: precipitation > 0 && snowMm === 0 ? { '1h': precipitation } : undefined,
      snow: snowMm > 0 ? { '1h': snowMm } : undefined,
      is_day: isDay,
      source: providerId,
      sourceName: config?.name || providerId,
      fetchedAt: new Date(),
      confidence: 85,
    });
  }

  return results;
}

/**
 * Fetch meteorological models from Open-Meteo for one or many coordinates in a single HTTP request
 */
async function fetchOpenMeteoModelsBatch(
  points: Array<{ lat: number; lon: number; targetTime?: Date }>,
  models: WeatherProviderId[]
): Promise<SourcedWeatherData[][]> {
  const openMeteoModelNames = models
    .map((m) => OPEN_METEO_MODEL_MAP[m])
    .filter((name): name is string => Boolean(name));

  if (openMeteoModelNames.length === 0 || points.length === 0) {
    return points.map(() => []);
  }

  const lats = points.map((p) => p.lat.toFixed(4)).join(',');
  const lons = points.map((p) => p.lon.toFixed(4)).join(',');
  const forecastDays = computeForecastDays(points.map((p) => p.targetTime));

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&hourly=${MULTI_MODEL_HOURLY_PARAMS}&models=${openMeteoModelNames.join(',')}&wind_speed_unit=ms&timezone=GMT&forecast_days=${forecastDays}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.error(`Open-Meteo batch model query failed: ${response.status}`);
      return points.map(() => []);
    }

    const raw = await response.json();
    const items = Array.isArray(raw) ? raw : [raw];

    return points.map((pt, idx) => {
      const item = items[idx];
      if (!item) return [];
      return parseOpenMeteoModelsResponse(item, pt.lat, pt.lon, models, pt.targetTime);
    });
  } catch (error) {
    console.error('Error fetching Open-Meteo models batch:', error);
    return points.map(() => []);
  }
}

/**
 * Fetch from OpenWeatherMap (if API key available)
 */
async function fetchOpenWeatherMap(
  lat: number,
  lon: number,
  apiKey?: string
): Promise<SourcedWeatherData | null> {
  const key = apiKey || process.env.OPENWEATHER_API_KEY || process.env.NEXT_PUBLIC_OPENWEATHERMAP_KEY;
  if (!key) return null;

  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${key}&units=metric`;
    const response = await fetch(url);
    if (!response.ok) return null;

    const data = await response.json();
    return {
      lat: data.coord.lat,
      lon: data.coord.lon,
      dt: data.dt,
      temp: data.main.temp,
      feels_like: data.main.feels_like,
      pressure: data.main.pressure,
      humidity: data.main.humidity,
      dew_point: calculateDewPoint(data.main.temp, data.main.humidity),
      clouds: data.clouds?.all ?? 0,
      uvi: 0,
      visibility: data.visibility ?? 10000,
      wind_speed: data.wind?.speed ?? 0,
      wind_deg: data.wind?.deg ?? 0,
      wind_gust: data.wind?.gust,
      weather: data.weather || [{ id: 800, main: 'Clear', description: 'Clear sky', icon: '01d' }],
      rain: data.rain ? { '1h': data.rain['1h'] } : undefined,
      snow: data.snow ? { '1h': data.snow['1h'] } : undefined,
      source: 'openweathermap',
      sourceName: WEATHER_PROVIDERS['openweathermap'].name,
      fetchedAt: new Date(),
      confidence: 90,
    };
  } catch (err) {
    console.error('OpenWeatherMap fetch error:', err);
    return null;
  }
}

/**
 * Fetch from WeatherAPI.com (if API key available)
 */
async function fetchWeatherAPI(
  lat: number,
  lon: number,
  apiKey?: string
): Promise<SourcedWeatherData | null> {
  const key = apiKey || process.env.WEATHERAPI_KEY || process.env.NEXT_PUBLIC_WEATHERAPI_KEY;
  if (!key) return null;

  try {
    const url = `https://api.weatherapi.com/v1/current.json?key=${key}&q=${lat},${lon}&aqi=no`;
    const response = await fetch(url);
    if (!response.ok) return null;

    const data = await response.json();
    const current = data.current;
    return {
      lat,
      lon,
      dt: current.last_updated_epoch,
      temp: current.temp_c,
      feels_like: current.feelslike_c,
      pressure: current.pressure_mb,
      humidity: current.humidity,
      dew_point: calculateDewPoint(current.temp_c, current.humidity),
      clouds: current.cloud,
      uvi: current.uv ?? 0,
      visibility: current.vis_km * 1000,
      wind_speed: current.wind_kph / 3.6,
      wind_deg: current.wind_degree,
      wind_gust: current.gust_kph ? current.gust_kph / 3.6 : undefined,
      weather: [
        {
          id: current.condition.code,
          main: current.condition.text.includes('Rain')
            ? 'Rain'
            : current.condition.text.includes('Snow')
              ? 'Snow'
              : current.condition.text.includes('Cloud')
                ? 'Clouds'
                : 'Clear',
          description: current.condition.text,
          icon: current.is_day ? '01d' : '01n',
        },
      ],
      rain: current.precip_mm > 0 ? { '1h': current.precip_mm } : undefined,
      source: 'weatherapi',
      sourceName: WEATHER_PROVIDERS['weatherapi'].name,
      fetchedAt: new Date(),
      confidence: 90,
    };
  } catch (err) {
    console.error('WeatherAPI fetch error:', err);
    return null;
  }
}

/**
 * Calculate consensus ensemble from multiple sources/models (with true circular wind mean!)
 */
export function calculateConsensus(sources: SourcedWeatherData[]): ConsensusWeatherData {
  const sourceIds = sources.map((s) => s.source);

  const calcMetric = (getValue: (s: SourcedWeatherData) => number): ConsensusMetric => {
    const values = sources.map(getValue);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = Math.sqrt(
      values.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / values.length
    );
    return {
      value: Number(avg.toFixed(1)),
      min: Number(min.toFixed(1)),
      max: Number(max.toFixed(1)),
      variance: Number(variance.toFixed(2)),
      sources: sourceIds,
    };
  };

  // True circular mean for wind direction
  const windAngles = sources.map((s) => s.wind_deg);
  const meanWindDeg = calculateCircularMeanDeg(windAngles);
  const angularDiffs = windAngles.map((deg) =>
    Math.abs((((deg - meanWindDeg) % 360) + 540) % 360 - 180)
  );
  const windDirVariance = Math.sqrt(
    angularDiffs.reduce((sum, d) => sum + d * d, 0) / angularDiffs.length
  );

  // Weather condition consensus (mode)
  const conditions = sources.map((s) => s.weather[0]?.main || 'Clear');
  const counts: Record<string, number> = {};
  conditions.forEach((c) => {
    counts[c] = (counts[c] || 0) + 1;
  });
  const topCondition = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Clear';
  const topIcon = sources.find((s) => s.weather[0]?.main === topCondition)?.weather[0]?.icon || '01d';

  const tempSpread = Math.max(...sources.map((s) => s.temp)) - Math.min(...sources.map((s) => s.temp));
  const tempAgreement = Math.max(0, 100 - tempSpread * 15);
  const conditionUnanimity = ((counts[topCondition] || 1) / sources.length) * 100;
  const agreementScore = Math.round(tempAgreement * 0.6 + conditionUnanimity * 0.4);

  return {
    temp: calcMetric((s) => s.temp),
    humidity: calcMetric((s) => s.humidity),
    wind_speed: calcMetric((s) => s.wind_speed),
    wind_deg: {
      value: meanWindDeg,
      min: Math.min(...windAngles),
      max: Math.max(...windAngles),
      variance: Number(windDirVariance.toFixed(1)),
      sources: sourceIds,
    },
    pressure: calcMetric((s) => s.pressure),
    clouds: calcMetric((s) => s.clouds),
    precipitation: calcMetric((s) => s.rain?.['1h'] || s.snow?.['1h'] || 0),
    weather: { condition: topCondition, icon: topIcon },
    agreementScore,
  };
}

/**
 * Detect significant divergence among models at a given point
 */
function analyzeDivergence(
  sources: SourcedWeatherData[],
  distanceKm: number
): { comparisonData: SourceComparisonData; alerts: ModelDivergenceAlert[] } {
  const temps = sources.map((s) => s.temp);
  const winds = sources.map((s) => s.wind_speed);
  const precips = sources.map((s) => s.rain?.['1h'] || s.snow?.['1h'] || 0);
  const humidities = sources.map((s) => s.humidity);

  const tempMin = Math.min(...temps);
  const tempMax = Math.max(...temps);
  const tempDiff = Number((tempMax - tempMin).toFixed(1));

  const windMin = Math.min(...winds);
  const windMax = Math.max(...winds);
  const windDiff = Number((windMax - windMin).toFixed(1));

  const precipMin = Math.min(...precips);
  const precipMax = Math.max(...precips);
  const precipDiff = Number((precipMax - precipMin).toFixed(1));

  const humMin = Math.min(...humidities);
  const humMax = Math.max(...humidities);
  const humDiff = Number((humMax - humMin).toFixed(1));

  const alerts: ModelDivergenceAlert[] = [];
  const outlierSet = new Set<WeatherProviderId>();

  // 1. Rain disagreement
  const rainingModels = sources.filter((s) => (s.rain?.['1h'] || s.snow?.['1h'] || 0) > 0.1);
  const dryModels = sources.filter((s) => (s.rain?.['1h'] || s.snow?.['1h'] || 0) <= 0.05);

  if (rainingModels.length > 0 && dryModels.length > 0) {
    const maxPrecip = Math.max(...rainingModels.map((s) => s.rain?.['1h'] || s.snow?.['1h'] || 0));
    rainingModels.forEach((m) => outlierSet.add(m.source));
    alerts.push({
      type: 'rain_disagreement',
      severity: maxPrecip > 2 ? 'high' : 'medium',
      title: `Precipitation Disagreement at ${distanceKm.toFixed(1)}km`,
      description: `${rainingModels.map((m) => m.sourceName).join(', ')} predicts rain (${maxPrecip.toFixed(1)}mm), while ${dryModels.map((m) => m.sourceName).join(', ')} predicts dry conditions.`,
      distanceKm,
      spread: precipDiff,
      modelsInvolved: sources.map((s) => s.source),
    });
  }

  // 2. High temperature spread (> 3.5°C)
  if (tempDiff >= 3.5) {
    const highestModel = sources.find((s) => s.temp === tempMax);
    const lowestModel = sources.find((s) => s.temp === tempMin);
    if (highestModel) outlierSet.add(highestModel.source);
    alerts.push({
      type: 'temp_spread',
      severity: tempDiff >= 5 ? 'high' : 'medium',
      title: `Temperature Spread of ${tempDiff}°C at ${distanceKm.toFixed(1)}km`,
      description: `${highestModel?.sourceName} predicts ${tempMax}°C, whereas ${lowestModel?.sourceName} predicts ${tempMin}°C.`,
      distanceKm,
      spread: tempDiff,
      modelsInvolved: sources.map((s) => s.source),
    });
  }

  // 3. High wind variance (> 4 m/s spread)
  if (windDiff >= 4.0) {
    const gustiest = sources.find((s) => s.wind_speed === windMax);
    if (gustiest) outlierSet.add(gustiest.source);
    alerts.push({
      type: 'wind_variance',
      severity: windMax > 12 ? 'high' : 'medium',
      title: `Wind Discrepancy at ${distanceKm.toFixed(1)}km`,
      description: `${gustiest?.sourceName} forecasts strong wind (${(windMax * 3.6).toFixed(0)} km/h), while other models predict calmer air.`,
      distanceKm,
      spread: windDiff,
      modelsInvolved: sources.map((s) => s.source),
    });
  }

  const tempScore = Math.max(0, 100 - tempDiff * 12);
  const precipScore = alerts.some((a) => a.type === 'rain_disagreement') ? 40 : 100;
  const windScore = Math.max(40, 100 - windDiff * 8);
  const agreementScore = Math.round(tempScore * 0.45 + precipScore * 0.35 + windScore * 0.2);

  const comparisonData: SourceComparisonData = {
    tempRange: { min: tempMin, max: tempMax, diff: tempDiff },
    humidityRange: { min: humMin, max: humMax, diff: humDiff },
    windSpeedRange: { min: windMin, max: windMax, diff: windDiff },
    precipitationRange: { min: precipMin, max: precipMax, diff: precipDiff },
    agreementScore,
    outlierSources: Array.from(outlierSet),
    divergenceAlerts: alerts,
  };

  return { comparisonData, alerts };
}

/**
 * Fetch multi-source weather data for a single location point
 */
export async function fetchMultiSourceWeather(
  lat: number,
  lon: number,
  sources: WeatherProviderId[] = ['open-meteo', 'ecmwf', 'gfs', 'icon'],
  targetTime?: Date,
  customKeys?: CustomApiKeys
): Promise<MultiSourceWeatherData> {
  const openMeteoModels = sources.filter((s) => Boolean(OPEN_METEO_MODEL_MAP[s]));
  const externalSources = sources.filter((s) => !OPEN_METEO_MODEL_MAP[s]);

  const [omBatchResults, ...externalResults] = await Promise.all([
    fetchOpenMeteoModelsBatch([{ lat, lon, targetTime }], openMeteoModels),
    ...externalSources.map(async (src) => {
      if (src === 'openweathermap') return fetchOpenWeatherMap(lat, lon, customKeys?.openweathermap);
      if (src === 'weatherapi') return fetchWeatherAPI(lat, lon, customKeys?.weatherapi);
      return null;
    }),
  ]);

  const omResults = omBatchResults[0] || [];
  const allSourcedData: SourcedWeatherData[] = [
    ...omResults,
    ...externalResults.filter((r): r is SourcedWeatherData => r !== null),
  ];

  return {
    lat,
    lon,
    timestamp: targetTime || new Date(),
    sources: allSourcedData,
    consensus: allSourcedData.length > 1 ? calculateConsensus(allSourcedData) : undefined,
  };
}

/**
 * Fetch multi-source forecasts for all route points using fast native multi-coordinate batching
 */
export async function fetchMultiSourceForecasts(
  points: RoutePoint[],
  sources: WeatherProviderId[] = ['open-meteo', 'ecmwf', 'gfs', 'icon'],
  customKeys?: CustomApiKeys
): Promise<MultiSourceWeatherForecast[]> {
  if (!points || points.length === 0) return [];

  const openMeteoModels = sources.filter((s) => Boolean(OPEN_METEO_MODEL_MAP[s]));
  const externalSources = sources.filter((s) => !OPEN_METEO_MODEL_MAP[s]);

  const CHUNK_SIZE = 25;
  const results: MultiSourceWeatherForecast[] = [];

  for (let i = 0; i < points.length; i += CHUNK_SIZE) {
    const chunk = points.slice(i, i + CHUNK_SIZE);

    const omChunkResults = await fetchOpenMeteoModelsBatch(
      chunk.map((pt) => ({
        lat: pt.lat,
        lon: pt.lon,
        targetTime: pt.estimatedTime ? new Date(pt.estimatedTime) : undefined,
      })),
      openMeteoModels
    );

    const externalChunkResults: Array<SourcedWeatherData[]> =
      externalSources.length > 0
        ? await Promise.all(
            chunk.map(async (pt) => {
              const ext = await Promise.all(
                externalSources.map(async (src) => {
                  if (src === 'openweathermap')
                    return fetchOpenWeatherMap(pt.lat, pt.lon, customKeys?.openweathermap);
                  if (src === 'weatherapi')
                    return fetchWeatherAPI(pt.lat, pt.lon, customKeys?.weatherapi);
                  return null;
                })
              );
              return ext.filter((r): r is SourcedWeatherData => r !== null);
            })
          )
        : chunk.map(() => []);

    for (let j = 0; j < chunk.length; j++) {
      const point = chunk[j];
      const allSourcedData: SourcedWeatherData[] = [
        ...(omChunkResults[j] || []),
        ...(externalChunkResults[j] || []),
      ];

      if (allSourcedData.length === 0) continue;

      const multiSourceData: MultiSourceWeatherData = {
        lat: point.lat,
        lon: point.lon,
        timestamp: point.estimatedTime ? new Date(point.estimatedTime) : new Date(),
        sources: allSourcedData,
        consensus: allSourcedData.length > 1 ? calculateConsensus(allSourcedData) : undefined,
      };

      const primaryWeather =
        allSourcedData.find((s) => s.source === sources[0]) || allSourcedData[0];

      const { comparisonData } = analyzeDivergence(allSourcedData, point.distance);
      const alerts = generateWeatherAlerts(primaryWeather);

      results.push({
        routePoint: point,
        multiSourceData,
        primaryWeather,
        alerts: alerts.length > 0 ? alerts : undefined,
        sourceComparison: comparisonData,
      });
    }
  }

  return results;
}

/**
 * Get all available providers and models
 */
export function getAvailableProviders(customKeys?: CustomApiKeys): WeatherProviderId[] {
  const available: WeatherProviderId[] = [
    'open-meteo',
    'ecmwf',
    'gfs',
    'icon',
    'meteofrance',
    'gem',
  ];

  if (customKeys?.openweathermap || process.env.OPENWEATHER_API_KEY || process.env.NEXT_PUBLIC_OPENWEATHERMAP_KEY) {
    available.push('openweathermap');
  }
  if (customKeys?.weatherapi || process.env.WEATHERAPI_KEY || process.env.NEXT_PUBLIC_WEATHERAPI_KEY) {
    available.push('weatherapi');
  }
  if (customKeys?.visualcrossing || process.env.VISUAL_CROSSING_API_KEY || process.env.NEXT_PUBLIC_VISUAL_CROSSING_KEY) {
    available.push('visual-crossing');
  }

  return available;
}

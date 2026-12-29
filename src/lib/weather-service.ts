import { WeatherData, WeatherForecast, RoutePoint, WeatherAlert } from '@/types';
import { WEATHER_API, WEATHER_THRESHOLDS } from './constants';
import { getCachedWeatherData, setCachedWeatherData, setCachedWeatherDataBatch } from './mongodb';

export interface BatchWeatherPoint {
  lat: number;
  lon: number;
  estimatedTime?: Date | string;
}

// Abstract Weather Service Interface
export interface WeatherService {
  fetchWeatherData(lat: number, lon: number, targetTime?: Date): Promise<WeatherData | null>;
  fetchBatchWeatherData?(points: BatchWeatherPoint[]): Promise<WeatherData[]>;
  getName(): string;
  getApiLimits(): { requestsPerMinute: number; requestsPerDay: number };
}

interface OpenMeteoCurrentBlock {
  time: string;
  temperature_2m: number;
  apparent_temperature: number;
  pressure_msl: number;
  relative_humidity_2m: number;
  cloud_cover: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  wind_gusts_10m?: number;
  precipitation?: number;
  weather_code: number;
  is_day?: number;
  [key: string]: unknown;
}

interface OpenMeteoHourlyBlock {
  time: string[];
  temperature_2m?: Array<number | null>;
  apparent_temperature?: Array<number | null>;
  relative_humidity_2m?: Array<number | null>;
  dew_point_2m?: Array<number | null>;
  precipitation?: Array<number | null>;
  precipitation_probability?: Array<number | null>;
  rain?: Array<number | null>;
  snowfall?: Array<number | null>;
  weather_code?: Array<number | null>;
  cloud_cover?: Array<number | null>;
  pressure_msl?: Array<number | null>;
  visibility?: Array<number | null>;
  wind_speed_10m?: Array<number | null>;
  wind_direction_10m?: Array<number | null>;
  wind_gusts_10m?: Array<number | null>;
  uv_index?: Array<number | null>;
  is_day?: Array<number | null>;
}

interface OpenMeteoDailyBlock {
  time?: string[];
  sunrise?: string[];
  sunset?: string[];
}

interface OpenMeteoApiResponse {
  current?: OpenMeteoCurrentBlock;
  hourly?: OpenMeteoHourlyBlock;
  daily?: OpenMeteoDailyBlock;
  [key: string]: unknown;
}

/**
 * Parse Open-Meteo timestamp safely as UTC when timezone=GMT is requested.
 */
export function parseOpenMeteoTimeMs(timeStr: string): number {
  if (!timeStr) return Date.now();
  const hasOffset = /Z$|[+-]\d{2}:?\d{2}$/.test(timeStr);
  const parsed = new Date(hasOffset ? timeStr : `${timeStr}Z`).getTime();
  return isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Circular linear interpolation between two compass angles (0-360°).
 */
function interpolateAngleDeg(degA: number, degB: number, t: number): number {
  const diff = (((degB - degA) % 360) + 540) % 360 - 180;
  return (((degA + diff * t) % 360) + 360) % 360;
}

function calculateForecastDaysNeeded(points: BatchWeatherPoint[]): number {
  const nowMs = Date.now();
  let maxMs = nowMs;
  for (const p of points) {
    if (p.estimatedTime) {
      const ms = new Date(p.estimatedTime).getTime();
      if (!isNaN(ms) && ms > maxMs) {
        maxMs = ms;
      }
    }
  }
  const daysAhead = Math.ceil((maxMs - nowMs) / (24 * 60 * 60 * 1000)) + 2;
  return Math.max(2, Math.min(16, daysAhead));
}

const OPEN_METEO_HOURLY_VARS = [
  'temperature_2m',
  'relative_humidity_2m',
  'dew_point_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'rain',
  'snowfall',
  'weather_code',
  'pressure_msl',
  'cloud_cover',
  'visibility',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'uv_index',
  'is_day',
].join(',');

// Open-Meteo Service Implementation
export class OpenMeteoService implements WeatherService {
  private readonly baseUrl = 'https://api.open-meteo.com/v1';

  getName(): string {
    return 'Open-Meteo';
  }

  getApiLimits() {
    return {
      requestsPerMinute: 600,
      requestsPerDay: 10000,
    };
  }

  async fetchWeatherData(lat: number, lon: number, targetTime?: Date): Promise<WeatherData | null> {
    try {
      const forecastDays = calculateForecastDaysNeeded([{ lat, lon, estimatedTime: targetTime }]);
      const params = new URLSearchParams({
        latitude: lat.toString(),
        longitude: lon.toString(),
        hourly: OPEN_METEO_HOURLY_VARS,
        daily: 'sunrise,sunset',
        wind_speed_unit: 'ms',
        timezone: 'GMT',
        forecast_days: forecastDays.toString(),
      });

      const response = await fetch(`${this.baseUrl}/forecast?${params}`);

      if (!response.ok) {
        throw new Error(`Open-Meteo API error: ${response.status}`);
      }

      const data: OpenMeteoApiResponse = await response.json();

      if (data.hourly && Array.isArray(data.hourly.time) && data.hourly.time.length > 0) {
        return this.transformHourlyToWeatherData(data, lat, lon, targetTime);
      }

      return this.transformToWeatherData(data, lat, lon);
    } catch (error) {
      console.error('Error fetching from Open-Meteo:', error);
      throw error;
    }
  }

  async fetchBatchWeatherData(points: BatchWeatherPoint[]): Promise<WeatherData[]> {
    if (!points || points.length === 0) return [];

    const CHUNK_SIZE = 40;
    const chunkPromises: Promise<WeatherData[]>[] = [];

    for (let i = 0; i < points.length; i += CHUNK_SIZE) {
      const chunk = points.slice(i, i + CHUNK_SIZE);
      chunkPromises.push(this.fetchChunk(chunk));
    }

    const chunkResults = await Promise.all(chunkPromises);
    return chunkResults.flat();
  }

  private async fetchChunk(chunk: BatchWeatherPoint[]): Promise<WeatherData[]> {
    const lats = chunk.map((p) => p.lat.toFixed(4)).join(',');
    const lons = chunk.map((p) => p.lon.toFixed(4)).join(',');
    const forecastDays = calculateForecastDaysNeeded(chunk);

    const params = new URLSearchParams({
      latitude: lats,
      longitude: lons,
      hourly: OPEN_METEO_HOURLY_VARS,
      daily: 'sunrise,sunset',
      wind_speed_unit: 'ms',
      timezone: 'GMT',
      forecast_days: forecastDays.toString(),
    });

    const response = await fetch(`${this.baseUrl}/forecast?${params}`);

    if (!response.ok) {
      throw new Error(`Open-Meteo API error: ${response.status}`);
    }

    const raw = await response.json();
    const items: OpenMeteoApiResponse[] = Array.isArray(raw) ? raw : [raw];
    const results: WeatherData[] = [];

    for (let j = 0; j < chunk.length; j++) {
      const item = items[j];
      const pt = chunk[j];
      if (!item) continue;

      const targetDate = pt.estimatedTime ? new Date(pt.estimatedTime) : undefined;
      if (item.hourly && Array.isArray(item.hourly.time) && item.hourly.time.length > 0) {
        results.push(this.transformHourlyToWeatherData(item, pt.lat, pt.lon, targetDate));
      } else if (item.current) {
        results.push(this.transformToWeatherData(item, pt.lat, pt.lon));
      }
    }

    return results;
  }

  /**
   * Transform time-aligned hourly Open-Meteo data into WeatherData for the exact
   * waypoint arrival time (with smooth interpolation between bracketing hours).
   */
  public transformHourlyToWeatherData(
    data: OpenMeteoApiResponse,
    lat: number,
    lon: number,
    targetTime?: Date
  ): WeatherData {
    const hourly = data.hourly!;
    const times = hourly.time;
    const targetMs =
      targetTime && !isNaN(targetTime.getTime()) ? targetTime.getTime() : Date.now();

    const timeMs = times.map(parseOpenMeteoTimeMs);

    // Find bracketing hourly indices [idxA, idxB] around targetMs
    let idxA = 0;
    let idxB = 0;
    let frac = 0;

    if (targetMs <= timeMs[0]) {
      idxA = 0;
      idxB = 0;
    } else if (targetMs >= timeMs[timeMs.length - 1]) {
      idxA = timeMs.length - 1;
      idxB = timeMs.length - 1;
    } else {
      for (let i = 0; i < timeMs.length - 1; i++) {
        if (targetMs >= timeMs[i] && targetMs <= timeMs[i + 1]) {
          idxA = i;
          idxB = i + 1;
          const span = timeMs[i + 1] - timeMs[i];
          frac = span > 0 ? (targetMs - timeMs[i]) / span : 0;
          break;
        }
      }
    }

    const nearestIdx = frac >= 0.5 ? idxB : idxA;

    const lerpNum = (arr: Array<number | null> | undefined, fallback: number): number => {
      const a = arr?.[idxA];
      const b = arr?.[idxB];
      if (a != null && b != null) return a + (b - a) * frac;
      if (a != null) return a;
      if (b != null) return b;
      return fallback;
    };

    const temp = Number(lerpNum(hourly.temperature_2m, 15).toFixed(1));
    const humidity = Math.round(lerpNum(hourly.relative_humidity_2m, 60));
    const feelsLike = Number(lerpNum(hourly.apparent_temperature, temp).toFixed(1));
    const dewPoint =
      hourly.dew_point_2m?.[nearestIdx] != null
        ? Number(lerpNum(hourly.dew_point_2m, temp).toFixed(1))
        : Number(this.calculateDewPoint(temp, humidity).toFixed(1));
    const pressure = Math.round(lerpNum(hourly.pressure_msl, 1013));
    const clouds = Math.round(lerpNum(hourly.cloud_cover, 0));
    const visibility = Math.round(lerpNum(hourly.visibility, 10000));
    const windSpeed = Number(lerpNum(hourly.wind_speed_10m, 0).toFixed(1));
    const windGustRaw = lerpNum(hourly.wind_gusts_10m, windSpeed);
    const windGust = Number(Math.max(windSpeed, windGustRaw).toFixed(1));

    const degA = hourly.wind_direction_10m?.[idxA] ?? 0;
    const degB = hourly.wind_direction_10m?.[idxB] ?? degA;
    const windDeg = Math.round(interpolateAngleDeg(degA, degB, frac));

    const uvi = Number(Math.max(0, lerpNum(hourly.uv_index, 0)).toFixed(1));
    const weatherCode = Number(hourly.weather_code?.[nearestIdx] ?? 0);
    const isDay =
      hourly.is_day?.[nearestIdx] !== undefined && hourly.is_day?.[nearestIdx] !== null
        ? hourly.is_day[nearestIdx] === 1
        : undefined;

    const precipMm = Number(Math.max(0, hourly.precipitation?.[nearestIdx] ?? 0).toFixed(2));
    const rainMm = Number(Math.max(0, hourly.rain?.[nearestIdx] ?? 0).toFixed(2));
    // Open-Meteo snowfall is in cm; convert to mm water equivalent (approx 1 cm -> 1 mm SWE for precipitation display, or keep mm)
    const snowCm = Number(Math.max(0, hourly.snowfall?.[nearestIdx] ?? 0));
    const snowMm = Number((snowCm * 10).toFixed(2));
    const effectiveRain = rainMm > 0 ? rainMm : snowMm === 0 && precipMm > 0 ? precipMm : 0;

    const popRaw = hourly.precipitation_probability?.[nearestIdx];
    const pop =
      popRaw != null
        ? Math.max(0, Math.min(1, popRaw / 100))
        : precipMm > 0
          ? Math.min(1, Math.max(0.2, 0.4 + precipMm * 0.2))
          : 0;

    // Match daily sunrise/sunset for the target UTC date
    let sunrise: string | undefined;
    let sunset: string | undefined;
    if (data.daily?.time && data.daily.sunrise && data.daily.sunset) {
      const targetDayKey = new Date(targetMs).toISOString().slice(0, 10);
      let dayIdx = data.daily.time.findIndex((d) => d === targetDayKey);
      if (dayIdx === -1) dayIdx = 0;
      const rawSunrise = data.daily.sunrise[dayIdx];
      const rawSunset = data.daily.sunset[dayIdx];
      if (rawSunrise) {
        sunrise = /Z$|[+-]\d{2}:?\d{2}$/.test(rawSunrise) ? rawSunrise : `${rawSunrise}Z`;
      }
      if (rawSunset) {
        sunset = /Z$|[+-]\d{2}:?\d{2}$/.test(rawSunset) ? rawSunset : `${rawSunset}Z`;
      }
    }

    return {
      lat,
      lon,
      dt: Math.floor(targetMs / 1000),
      temp,
      feels_like: feelsLike,
      pressure,
      humidity,
      dew_point: dewPoint,
      uvi,
      clouds,
      visibility,
      wind_speed: windSpeed,
      wind_deg: windDeg,
      wind_gust: windGust,
      weather: [this.mapWeatherCode(weatherCode, isDay)],
      pop,
      rain: effectiveRain > 0 ? { '1h': effectiveRain } : undefined,
      snow: snowMm > 0 ? { '1h': snowMm } : undefined,
      is_day: isDay,
      sunrise,
      sunset,
    };
  }

  public transformToWeatherData(data: OpenMeteoApiResponse, lat: number, lon: number): WeatherData {
    const current = data.current!;
    const isDay =
      current.is_day !== undefined && current.is_day !== null
        ? current.is_day === 1
        : undefined;

    return {
      lat,
      lon,
      dt: Math.floor(parseOpenMeteoTimeMs(current.time) / 1000),
      temp: current.temperature_2m,
      feels_like: current.apparent_temperature,
      pressure: current.pressure_msl,
      humidity: current.relative_humidity_2m,
      dew_point: this.calculateDewPoint(current.temperature_2m, current.relative_humidity_2m),
      uvi: 0,
      clouds: current.cloud_cover,
      visibility: 10000,
      wind_speed: current.wind_speed_10m,
      wind_deg: current.wind_direction_10m,
      wind_gust: current.wind_gusts_10m,
      weather: [this.mapWeatherCode(current.weather_code, isDay)],
      pop:
        current.precipitation !== undefined
          ? current.precipitation > 0
            ? Math.min(1, Math.max(0.2, 0.4 + current.precipitation * 0.2))
            : 0
          : 0,
      rain:
        current.precipitation !== undefined && current.precipitation > 0
          ? { '1h': current.precipitation }
          : undefined,
      snow: undefined,
      is_day: isDay,
    };
  }

  private calculateDewPoint(temp: number, humidity: number): number {
    const a = 17.27;
    const b = 237.7;
    const safeHumidity = Math.max(1, Math.min(100, humidity));
    const alpha = (a * temp) / (b + temp) + Math.log(safeHumidity / 100);
    return (b * alpha) / (a - alpha);
  }

  private mapWeatherCode(
    code: number,
    isDay?: boolean
  ): { id: number; main: string; description: string; icon: string } {
    const suffix = isDay === false ? 'n' : 'd';
    // Complete WMO Weather interpretation codes mapping
    const weatherMap: Record<number, { main: string; description: string; icon: string }> = {
      0: { main: 'Clear', description: 'Clear sky', icon: `01${suffix}` },
      1: { main: 'Clouds', description: 'Mainly clear', icon: `02${suffix}` },
      2: { main: 'Clouds', description: 'Partly cloudy', icon: `03${suffix}` },
      3: { main: 'Clouds', description: 'Overcast', icon: `04${suffix}` },
      45: { main: 'Fog', description: 'Fog', icon: `50${suffix}` },
      48: { main: 'Fog', description: 'Depositing rime fog', icon: `50${suffix}` },
      51: { main: 'Drizzle', description: 'Light drizzle', icon: `09${suffix}` },
      53: { main: 'Drizzle', description: 'Moderate drizzle', icon: `09${suffix}` },
      55: { main: 'Drizzle', description: 'Dense drizzle', icon: `09${suffix}` },
      56: { main: 'Drizzle', description: 'Light freezing drizzle', icon: `09${suffix}` },
      57: { main: 'Drizzle', description: 'Dense freezing drizzle', icon: `09${suffix}` },
      61: { main: 'Rain', description: 'Slight rain', icon: `10${suffix}` },
      63: { main: 'Rain', description: 'Moderate rain', icon: `10${suffix}` },
      65: { main: 'Rain', description: 'Heavy rain', icon: `10${suffix}` },
      66: { main: 'Rain', description: 'Light freezing rain', icon: `13${suffix}` },
      67: { main: 'Rain', description: 'Heavy freezing rain', icon: `13${suffix}` },
      71: { main: 'Snow', description: 'Slight snow fall', icon: `13${suffix}` },
      73: { main: 'Snow', description: 'Moderate snow fall', icon: `13${suffix}` },
      75: { main: 'Snow', description: 'Heavy snow fall', icon: `13${suffix}` },
      77: { main: 'Snow', description: 'Snow grains', icon: `13${suffix}` },
      80: { main: 'Rain', description: 'Slight rain showers', icon: `09${suffix}` },
      81: { main: 'Rain', description: 'Moderate rain showers', icon: `09${suffix}` },
      82: { main: 'Rain', description: 'Violent rain showers', icon: `09${suffix}` },
      85: { main: 'Snow', description: 'Slight snow showers', icon: `13${suffix}` },
      86: { main: 'Snow', description: 'Heavy snow showers', icon: `13${suffix}` },
      95: { main: 'Thunderstorm', description: 'Thunderstorm', icon: `11${suffix}` },
      96: { main: 'Thunderstorm', description: 'Thunderstorm with slight hail', icon: `11${suffix}` },
      99: { main: 'Thunderstorm', description: 'Thunderstorm with heavy hail', icon: `11${suffix}` },
    };

    const weather = weatherMap[code] || { main: 'Clouds', description: 'Partly cloudy', icon: `02${suffix}` };
    return {
      id: code,
      ...weather,
    };
  }
}

// OpenWeatherMap Service (Legacy)
export class OpenWeatherMapService implements WeatherService {
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  getName(): string {
    return 'OpenWeatherMap';
  }

  getApiLimits() {
    return {
      requestsPerMinute: 60,
      requestsPerDay: 1000,
    };
  }

  async fetchWeatherData(lat: number, lon: number): Promise<WeatherData | null> {
    const url = `${WEATHER_API.BASE_URL}/weather?lat=${lat}&lon=${lon}&appid=${this.apiKey}&units=metric`;

    const response = await fetch(url);

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error('Invalid API key');
      } else if (response.status === 429) {
        throw new Error('API rate limit exceeded');
      } else {
        throw new Error(`Weather API error: ${response.status}`);
      }
    }

    const data: OpenWeatherResponse = await response.json();

    return {
      lat: data.coord.lat,
      lon: data.coord.lon,
      dt: data.dt,
      temp: data.main.temp,
      feels_like: data.main.feels_like,
      pressure: data.main.pressure,
      humidity: data.main.humidity,
      dew_point: data.main.temp,
      uvi: 0,
      clouds: data.clouds.all,
      visibility: data.visibility,
      wind_speed: data.wind.speed,
      wind_deg: data.wind.deg,
      wind_gust: data.wind.gust,
      weather: data.weather,
      pop: undefined,
      rain: data.rain ? { '1h': data.rain['1h'] } : undefined,
      snow: data.snow ? { '1h': data.snow['1h'] } : undefined,
    };
  }
}

// Weather Service Factory - Simplified to use only Open-Meteo
class WeatherServiceFactory {
  private static instance: WeatherService | null = null;

  static getService(): WeatherService {
    if (!this.instance) {
      this.instance = new OpenMeteoService();
    }

    return this.instance;
  }

  static setService(service: WeatherService): void {
    this.instance = service;
  }

  static reset(): void {
    this.instance = null;
  }
}

export { WeatherServiceFactory };

// Rate limiting
const rateLimiter = {
  requests: [] as number[],
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX || '60'),
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW || '60000'),

  canMakeRequest(): boolean {
    const now = Date.now();
    this.requests = this.requests.filter((time) => now - time < this.windowMs);
    return this.requests.length < this.maxRequests;
  },

  recordRequest(): void {
    this.requests.push(Date.now());
  },
};

interface OpenWeatherResponse {
  coord: { lon: number; lat: number };
  weather: Array<{ id: number; main: string; description: string; icon: string }>;
  base: string;
  main: {
    temp: number;
    feels_like: number;
    temp_min: number;
    temp_max: number;
    pressure: number;
    humidity: number;
  };
  visibility: number;
  wind: { speed: number; deg: number; gust?: number };
  clouds: { all: number };
  dt: number;
  sys: { type: number; id: number; country: string; sunrise: number; sunset: number };
  timezone: number;
  id: number;
  name: string;
  cod: number;
  rain?: { '1h': number; '3h': number };
  snow?: { '1h': number; '3h': number };
}

/**
 * Fetch weather data using the configured weather service with caching
 */
export async function fetchWeatherData(
  lat: number,
  lon: number,
  targetTime?: Date
): Promise<WeatherData | null> {
  try {
    // Only use coordinate-only cache when querying current weather (no future targetTime)
    const isNearNow =
      !targetTime || Math.abs(targetTime.getTime() - Date.now()) < 30 * 60 * 1000;
    if (isNearNow) {
      const cached = await getCachedWeatherData(lat, lon);
      if (cached) {
        return cached.data;
      }
    }

    if (!rateLimiter.canMakeRequest()) {
      throw new Error('Rate limit exceeded. Please try again later.');
    }

    const weatherService = WeatherServiceFactory.getService();
    rateLimiter.recordRequest();

    const weatherData = await weatherService.fetchWeatherData(lat, lon, targetTime);

    if (!weatherData) {
      throw new Error('No weather data received');
    }

    if (isNearNow) {
      await setCachedWeatherData({
        lat: weatherData.lat,
        lon: weatherData.lon,
        data: weatherData,
        timestamp: new Date(),
        expiresAt: new Date(Date.now() + WEATHER_API.CACHE_DURATION),
      });
    }

    return weatherData;
  } catch (error) {
    console.error('Error fetching weather data:', error);
    throw error;
  }
}

/**
 * Generate weather alerts based on thresholds (human-readable km/h wind speeds)
 */
export function generateWeatherAlerts(weather: WeatherData): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];
  const windKmh = Math.round(weather.wind_speed * 3.6);
  const gustKmh = weather.wind_gust ? Math.round(weather.wind_gust * 3.6) : windKmh;

  // Wind alerts
  if (weather.wind_speed >= WEATHER_THRESHOLDS.WIND.EXTREME || (weather.wind_gust ?? 0) >= 22) {
    alerts.push({
      type: 'wind',
      severity: 'extreme',
      title: 'Extreme Wind Warning',
      description: `Severe winds of ${windKmh} km/h (gusts ${gustKmh} km/h). High risk on exposed ridges and descents.`,
    });
  } else if (weather.wind_speed >= WEATHER_THRESHOLDS.WIND.HIGH || (weather.wind_gust ?? 0) >= 15) {
    alerts.push({
      type: 'wind',
      severity: 'high',
      title: 'High Wind Advisory',
      description: `Strong winds of ${windKmh} km/h (gusts up to ${gustKmh} km/h). Exercise caution on open terrain.`,
    });
  }

  // Temperature alerts
  if (weather.temp >= WEATHER_THRESHOLDS.TEMPERATURE.EXTREME_HOT) {
    alerts.push({
      type: 'temperature',
      severity: 'extreme',
      title: 'Extreme Heat Warning',
      description: `Dangerous heat of ${Math.round(weather.temp)}°C (feels like ${Math.round(weather.feels_like)}°C). High risk of heat exhaustion.`,
    });
  } else if (weather.temp >= WEATHER_THRESHOLDS.TEMPERATURE.HOT) {
    alerts.push({
      type: 'temperature',
      severity: 'medium',
      title: 'Hot Weather Advisory',
      description: `High temperature of ${Math.round(weather.temp)}°C. Increase fluid and electrolyte intake.`,
    });
  } else if (weather.temp <= WEATHER_THRESHOLDS.TEMPERATURE.EXTREME_COLD) {
    alerts.push({
      type: 'temperature',
      severity: 'extreme',
      title: 'Extreme Cold Warning',
      description: `Dangerous cold of ${Math.round(weather.temp)}°C (wind chill ${Math.round(weather.feels_like)}°C). Risk of hypothermia.`,
    });
  } else if (weather.temp <= WEATHER_THRESHOLDS.TEMPERATURE.FREEZING) {
    alerts.push({
      type: 'temperature',
      severity: 'medium',
      title: 'Freezing Temperature',
      description: `Temperature at or below freezing (${Math.round(weather.temp)}°C). Watch for black ice on shaded tarmac.`,
    });
  }

  // Precipitation alerts
  const precipitation = weather.rain?.['1h'] || weather.snow?.['1h'] || 0;
  if (precipitation >= WEATHER_THRESHOLDS.PRECIPITATION.EXTREME) {
    alerts.push({
      type: 'precipitation',
      severity: 'extreme',
      title: 'Extreme Precipitation Warning',
      description: `Torrential ${weather.snow?.['1h'] ? 'snow' : 'rain'} of ${precipitation.toFixed(1)} mm/h.`,
    });
  } else if (precipitation >= WEATHER_THRESHOLDS.PRECIPITATION.HEAVY) {
    alerts.push({
      type: 'precipitation',
      severity: 'high',
      title: 'Heavy Precipitation Alert',
      description: `Heavy ${weather.snow?.['1h'] ? 'snow' : 'rain'} of ${precipitation.toFixed(1)} mm/h. Expect reduced grip and visibility.`,
    });
  } else if (weather.weather[0]?.main === 'Thunderstorm') {
    alerts.push({
      type: 'precipitation',
      severity: 'high',
      title: 'Thunderstorm Risk',
      description: `${weather.weather[0].description}. Avoid exposed ridges and high passes during lightning activity.`,
    });
  }

  // Visibility alerts
  if (weather.visibility <= WEATHER_THRESHOLDS.VISIBILITY.VERY_POOR) {
    alerts.push({
      type: 'visibility',
      severity: 'high',
      title: 'Very Poor Visibility',
      description: `Visibility reduced to ${weather.visibility}m. Run high-visibility lights and reduce descent speed.`,
    });
  } else if (weather.visibility <= WEATHER_THRESHOLDS.VISIBILITY.POOR) {
    alerts.push({
      type: 'visibility',
      severity: 'medium',
      title: 'Poor Visibility',
      description: `Reduced visibility of ${weather.visibility}m (fog or heavy mist).`,
    });
  }

  return alerts;
}

/**
 * Get time-aligned weather forecasts for multiple route points with native batching
 */
export async function getWeatherForecasts(routePoints: RoutePoint[]): Promise<WeatherForecast[]> {
  if (!routePoints || routePoints.length === 0) {
    return [];
  }

  const weatherService = WeatherServiceFactory.getService();
  const forecasts: WeatherForecast[] = [];

  // 1. Ultra-fast native multi-coordinate time-aligned batch fetching
  if (weatherService instanceof OpenMeteoService || 'fetchBatchWeatherData' in weatherService) {
    try {
      const batchService = weatherService as OpenMeteoService;
      const weatherList = await batchService.fetchBatchWeatherData(
        routePoints.map((p) => ({
          lat: p.lat,
          lon: p.lon,
          estimatedTime: p.estimatedTime,
        }))
      );

      for (let i = 0; i < routePoints.length; i++) {
        const point = routePoints[i];
        const weather = weatherList[i];
        if (weather) {
          const alerts = generateWeatherAlerts(weather);
          forecasts.push({
            routePoint: point,
            weather,
            alerts: alerts.length > 0 ? alerts : undefined,
          });
        }
      }

      if (forecasts.length > 0) {
        setCachedWeatherDataBatch(
          forecasts.map((f) => ({
            lat: f.weather.lat,
            lon: f.weather.lon,
            data: f.weather,
            timestamp: new Date(),
            expiresAt: new Date(Date.now() + WEATHER_API.CACHE_DURATION),
          }))
        ).catch((err) => {
          console.warn('Background batch weather caching error:', err);
        });

        return forecasts;
      }
    } catch (batchErr) {
      console.warn('Batch weather fetch error, falling back to parallel fetch:', batchErr);
    }
  }

  // 2. Fallback: parallel point fetch
  const BATCH_SIZE = 12;
  const errors: string[] = [];

  for (let i = 0; i < routePoints.length; i += BATCH_SIZE) {
    const batch = routePoints.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.allSettled(
      batch.map(async (point) => {
        const weather = await fetchWeatherData(
          point.lat,
          point.lon,
          point.estimatedTime ? new Date(point.estimatedTime) : undefined
        );
        if (weather) {
          const alerts = generateWeatherAlerts(weather);
          return {
            routePoint: point,
            weather,
            alerts: alerts.length > 0 ? alerts : undefined,
          };
        }
        return null;
      })
    );

    batchResults.forEach((result) => {
      if (result.status === 'fulfilled' && result.value) {
        forecasts.push(result.value);
      } else if (result.status === 'rejected') {
        errors.push(result.reason?.message || 'Point fetch failed');
      }
    });
  }

  if (forecasts.length === 0 && errors.length > 0) {
    throw new Error(`Failed to fetch weather data: ${errors.join('; ')}`);
  }

  return forecasts;
}

/**
 * Test Open-Meteo API connection
 */
export async function testWeatherAPI(): Promise<boolean> {
  try {
    const weather = await fetchWeatherData(51.5074, -0.1278);
    return weather !== null;
  } catch (error) {
    console.error('Weather API test failed:', error);
    return false;
  }
}

"use client";

import React from 'react';
import {
  Wind,
  Droplets,
  Thermometer,
  Gauge,
  AlertTriangle,
  Eye,
  BarChart3,
  ShieldCheck,
  Sunrise,
  Sunset,
  Moon,
} from 'lucide-react';
import { Route, WeatherForecast, WeatherSummaryStats } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatPrecipitation,
  formatPressure,
  formatPercentage,
  formatDistance,
  formatTime,
} from '@/lib/format';
import { buildRideReadinessBrief } from '@/lib/route-pacing';
import { cn } from '@/lib/utils';

interface WeatherSummaryProps {
  forecasts: WeatherForecast[];
  route?: Route | null;
  units?: 'metric' | 'imperial';
  className?: string;
}

function calculateWeatherStats(forecasts: WeatherForecast[]): WeatherSummaryStats {
  if (forecasts.length === 0) {
    return {
      temperature: { min: 0, max: 0, avg: 0, range: 0 },
      wind: { min: 0, max: 0, avg: 0 },
      precipitation: { total: 0, maxHourly: 0, rainyPoints: 0, totalPoints: 0 },
      atmospheric: {
        humidity: { min: 0, max: 0, avg: 0 },
        pressure: { min: 0, max: 0, avg: 0 },
        visibility: { min: 0, max: 0, avg: 0 },
      },
      alerts: { total: 0, bySeverity: {}, byType: {} },
    };
  }

  const temps = forecasts.map((f) => f.weather.temp);
  const winds = forecasts.map((f) => f.weather.wind_speed);
  const humidities = forecasts.map((f) => f.weather.humidity);
  const pressures = forecasts.map((f) => f.weather.pressure);
  const visibilities = forecasts.map((f) => f.weather.visibility || 10000);
  const precipitations = forecasts.map(
    (f) => (f.weather.rain?.['1h'] || 0) + (f.weather.snow?.['1h'] || 0)
  );

  const allAlerts = forecasts.flatMap((f) => f.alerts || []);
  const alertsBySeverity: Record<string, number> = {};
  const alertsByType: Record<string, number> = {};

  allAlerts.forEach((alert) => {
    alertsBySeverity[alert.severity] = (alertsBySeverity[alert.severity] || 0) + 1;
    alertsByType[alert.type] = (alertsByType[alert.type] || 0) + 1;
  });

  return {
    temperature: {
      min: Math.min(...temps),
      max: Math.max(...temps),
      avg: temps.reduce((sum, t) => sum + t, 0) / temps.length,
      range: Math.max(...temps) - Math.min(...temps),
    },
    wind: {
      min: Math.min(...winds),
      max: Math.max(...winds),
      avg: winds.reduce((sum, w) => sum + w, 0) / winds.length,
      maxGust: Math.max(...forecasts.map((f) => f.weather.wind_gust || 0)),
    },
    precipitation: {
      total: precipitations.reduce((sum, p) => sum + p, 0),
      maxHourly: Math.max(...precipitations),
      rainyPoints: precipitations.filter((p) => p > 0).length,
      totalPoints: forecasts.length,
    },
    atmospheric: {
      humidity: {
        min: Math.min(...humidities),
        max: Math.max(...humidities),
        avg: humidities.reduce((sum, h) => sum + h, 0) / humidities.length,
      },
      pressure: {
        min: Math.min(...pressures),
        max: Math.max(...pressures),
        avg: pressures.reduce((sum, p) => sum + p, 0) / pressures.length,
      },
      visibility: {
        min: Math.min(...visibilities),
        max: Math.max(...visibilities),
        avg: visibilities.reduce((sum, v) => sum + v, 0) / visibilities.length,
      },
    },
    alerts: {
      total: allAlerts.length,
      bySeverity: alertsBySeverity,
      byType: alertsByType,
    },
  };
}

export function WeatherSummary({
  forecasts,
  route,
  units = 'metric',
  className,
}: WeatherSummaryProps) {
  const readiness = React.useMemo(
    () => buildRideReadinessBrief(forecasts, route),
    [forecasts, route]
  );

  if (!forecasts || forecasts.length === 0) {
    return (
      <div
        className={cn(
          'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
          className
        )}
      >
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] font-medium">
          <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Route Weather Summary</span>
        </div>
        <div className="mt-4 flex items-center justify-center h-24 text-[var(--muted)] border border-dashed border-[var(--line-strong)] font-mono text-xs">
          Generate a forecast to view route summary &amp; kit recommendations.
        </div>
      </div>
    );
  }

  const stats = calculateWeatherStats(forecasts);
  const routeDistance = forecasts[forecasts.length - 1]?.routePoint.distance || 0;
  const tempRangeDisplay =
    units === 'imperial'
      ? `${(stats.temperature.range * 1.8).toFixed(1)}°F`
      : `${stats.temperature.range.toFixed(1)}°C`;

  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)] space-y-5',
        className
      )}
    >
      {/* Header + Daylight Window */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em]">
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Route Weather Summary</span>
          </div>
          <p className="text-[12.5px] text-[var(--muted)] mt-0.5">
            Aggregated metrics along {formatDistance(routeDistance, units)} · {forecasts.length}{' '}
            waypoints
          </p>
        </div>

        {readiness && (readiness.sunrise || readiness.sunset) && (
          <div className="flex items-center gap-2.5 px-2.5 py-1 border border-[var(--line-strong)] bg-[var(--surface)] font-mono text-[10.5px] tabular-nums">
            {readiness.sunrise && (
              <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                <Sunrise className="h-3.5 w-3.5 text-[var(--accent)]" />
                {formatTime(readiness.sunrise)}
              </span>
            )}
            {readiness.sunrise && readiness.sunset && (
              <span className="text-[var(--muted)]">→</span>
            )}
            {readiness.sunset && (
              <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                <Sunset className="h-3.5 w-3.5 text-[var(--meteo-cross)]" />
                {formatTime(readiness.sunset)}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Daylight Warning Banner */}
      {readiness?.daylightWarning && (
        <div className="p-3 border border-[var(--line-strong)] border-l-2 border-l-[var(--meteo-night)] bg-[var(--surface)] flex items-center gap-2.5 text-[13px] text-[var(--ink)]">
          <Moon className="h-4 w-4 text-[var(--meteo-night)] shrink-0" />
          <span>{readiness.daylightWarning}</span>
        </div>
      )}

      {/* Primary 4-Column Spec Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--line-strong)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)]">
        {/* Temperature */}
        <div className="p-4 space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
            <span>Temperature</span>
            <Thermometer className="h-3.5 w-3.5 text-[var(--accent)]" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Range</span>
              <span className="font-semibold text-[var(--ink)]">
                {formatTemperature(stats.temperature.min, units)} –{' '}
                {formatTemperature(stats.temperature.max, units)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Average</span>
              <span className="font-semibold text-[var(--accent)]">
                {formatTemperature(stats.temperature.avg, units)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Spread</span>
              <span className="text-[var(--ink-soft)]">{tempRangeDisplay}</span>
            </div>
          </div>
        </div>

        {/* Wind Profile */}
        <div className="p-4 space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
            <span>Wind Profile</span>
            <Wind className="h-3.5 w-3.5 text-[var(--meteo-tail)]" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Range</span>
              <span className="font-semibold text-[var(--ink)]">
                {formatWindSpeed(stats.wind.min, units)} – {formatWindSpeed(stats.wind.max, units)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Average</span>
              <span className="text-[var(--ink-soft)]">
                {formatWindSpeed(stats.wind.avg, units)}
              </span>
            </div>
            {stats.wind.maxGust && stats.wind.maxGust > 0 && (
              <div className="flex items-baseline justify-between">
                <span className="text-[10.5px] text-[var(--muted)]">Max Gust</span>
                <span className="font-semibold text-[var(--accent)]">
                  {formatWindSpeed(stats.wind.maxGust, units)}
                </span>
              </div>
            )}
            {readiness && (
              <div className="flex items-center justify-between pt-1.5 border-t border-[var(--line)] text-[10px]">
                <span className="text-[var(--muted)]">Exposure</span>
                <span className="font-medium flex items-center gap-1.5">
                  <span className="text-[var(--meteo-head)]">{readiness.headwindPct}% Head</span>
                  <span className="text-[var(--line-strong)]">·</span>
                  <span className="text-[var(--meteo-tail)]">{readiness.tailwindPct}% Tail</span>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Precipitation */}
        <div className="p-4 space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
            <span>Precipitation</span>
            <Droplets className="h-3.5 w-3.5 text-[var(--meteo-rain)]" />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Total</span>
              <span className="font-semibold text-[var(--meteo-rain)]">
                {formatPrecipitation(stats.precipitation.total, units)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Max / hr</span>
              <span className="font-semibold text-[var(--ink)]">
                {formatPrecipitation(stats.precipitation.maxHourly, units)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-[10.5px] text-[var(--muted)]">Wet pts</span>
              <span className="text-[var(--ink-soft)]">
                {stats.precipitation.rainyPoints} / {stats.precipitation.totalPoints}
              </span>
            </div>
          </div>
        </div>

        {/* Alerts */}
        <div className="p-4 space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
            <span>Alerts</span>
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--accent)]" />
          </div>
          {stats.alerts.total > 0 ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-[10.5px] text-[var(--muted)]">Triggered</span>
                <span className="font-semibold text-[var(--accent)]">{stats.alerts.total}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {Object.entries(stats.alerts.bySeverity).map(([severity, count]) => (
                  <span
                    key={severity}
                    className="text-[9.5px] px-1.5 py-0.5 border border-[var(--accent)] text-[var(--accent)] uppercase tracking-[0.05em]"
                  >
                    {severity}: {count}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-[11.5px] text-[var(--meteo-tail)] pt-1">
              All track segments nominal
            </div>
          )}
        </div>
      </div>

      {/* Kit & Layering Brief */}
      {readiness && readiness.kitRecommendations.length > 0 && (
        <div className="p-4 border border-[var(--line-strong)] border-l-2 border-l-[var(--accent)] bg-[var(--surface)]/55 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Kit &amp; Layering Brief</span>
            </div>
            <span className="px-2 py-0.5 border border-[var(--line-strong)] bg-[var(--bg)] font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--ink-soft)] tabular-nums">
              Thermal: {readiness.thermalRating} · Min Feels{' '}
              {formatTemperature(readiness.minFeelsLikeC, units)}
            </span>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[13px] text-[var(--ink-soft)]">
            {readiness.kitRecommendations.map((rec, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="text-[var(--accent)] font-mono mt-0.5">→</span>
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Atmospheric Spec Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 border border-[var(--line)] divide-y md:divide-y-0 md:divide-x divide-[var(--line)] bg-[var(--surface)]/35 font-mono text-xs tabular-nums">
        <div className="p-3 text-center">
          <div className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)] uppercase tracking-[0.05em]">
            <Gauge className="h-3 w-3" /> Humidity
          </div>
          <div className="font-semibold text-[var(--ink)] mt-0.5">
            {formatPercentage(stats.atmospheric.humidity.min)} –{' '}
            {formatPercentage(stats.atmospheric.humidity.max)}
          </div>
        </div>
        <div className="p-3 text-center">
          <div className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)] uppercase tracking-[0.05em]">
            <Gauge className="h-3 w-3" /> Pressure
          </div>
          <div className="font-semibold text-[var(--ink)] mt-0.5">
            {formatPressure(stats.atmospheric.pressure.min, units)} –{' '}
            {formatPressure(stats.atmospheric.pressure.max, units)}
          </div>
        </div>
        <div className="p-3 text-center col-span-2 md:col-span-1">
          <div className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)] uppercase tracking-[0.05em]">
            <Eye className="h-3 w-3" /> Visibility
          </div>
          <div className="font-semibold text-[var(--ink)] mt-0.5">
            {formatDistance(stats.atmospheric.visibility.min / 1000, units)} –{' '}
            {formatDistance(stats.atmospheric.visibility.max / 1000, units)}
          </div>
        </div>
      </div>
    </div>
  );
}

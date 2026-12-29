"use client";

import { useRef, useEffect } from 'react';
import {
  Clock,
  Wind,
  Droplets,
  Thermometer,
  Moon,
  Sun,
  Cloud,
  CloudRain,
  CloudSnow,
  CloudLightning,
  CloudDrizzle,
  CloudFog,
} from 'lucide-react';
import { WeatherForecast, SelectedWeatherPoint } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatTime,
  formatDistance,
  formatElevation,
  formatPrecipitation,
  calculateBearing,
  getRelativeWind,
} from '@/lib/format';
import { cn } from '@/lib/utils';

interface WeatherTimelineProps {
  forecasts: WeatherForecast[];
  units?: 'metric' | 'imperial';
  className?: string;
  onPointSelect?: (forecastIndex: number, source: 'timeline' | 'chart' | 'map') => void;
  selectedPoint?: SelectedWeatherPoint | null;
}

function renderConditionIcon(mainRaw?: string, isDay?: boolean) {
  const main = (mainRaw || '').toLowerCase();
  const cls = 'h-4 w-4 text-[var(--ink-soft)] shrink-0';
  if (main === 'clear') {
    return isDay === false ? (
      <Moon className="h-4 w-4 text-[var(--meteo-night)] shrink-0" />
    ) : (
      <Sun className="h-4 w-4 text-[var(--meteo-cross)] shrink-0" />
    );
  }
  if (main === 'clouds') return <Cloud className={cls} />;
  if (main === 'rain') return <CloudRain className="h-4 w-4 text-[var(--meteo-rain)] shrink-0" />;
  if (main === 'snow') return <CloudSnow className="h-4 w-4 text-[var(--meteo-rain)] shrink-0" />;
  if (main === 'thunderstorm')
    return <CloudLightning className="h-4 w-4 text-[var(--accent)] shrink-0" />;
  if (main === 'drizzle')
    return <CloudDrizzle className="h-4 w-4 text-[var(--meteo-rain)] shrink-0" />;
  if (main === 'mist' || main === 'fog') return <CloudFog className={cls} />;
  return <Sun className={cls} />;
}

export function WeatherTimeline({
  forecasts,
  units = 'metric',
  className,
  onPointSelect,
  selectedPoint,
}: WeatherTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current && forecasts.length > 0) {
      scrollRef.current.scrollLeft = 0;
    }
  }, [forecasts]);

  if (!forecasts || forecasts.length === 0) {
    return (
      <div
        className={cn(
          'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
          className
        )}
      >
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] font-medium">
          <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Waypoint Timeline</span>
        </div>
        <div className="mt-4 flex items-center justify-center h-24 text-[var(--muted)] border border-dashed border-[var(--line-strong)] font-mono text-xs">
          Generate a forecast to inspect chronological intervals.
        </div>
      </div>
    );
  }

  const totalAlerts = forecasts.reduce(
    (sum, forecast) => sum + (forecast.alerts?.length || 0),
    0
  );

  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
        className
      )}
    >
      <div className="flex items-center justify-between mb-4 border-b border-[var(--line)] pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em]">
            <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Waypoint Timeline</span>
            {totalAlerts > 0 && (
              <span className="px-1.5 py-0.5 border border-[var(--accent)] text-[var(--accent)] text-[9.5px] font-medium">
                {totalAlerts} Alert{totalAlerts > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <p className="text-[12px] text-[var(--muted)] mt-0.5">
            Chronological intervals along{' '}
            {formatDistance(forecasts[forecasts.length - 1]?.routePoint.distance || 0, units)} ·
            click any card to inspect on map
          </p>
        </div>
      </div>

      <div ref={scrollRef} className="flex gap-2.5 overflow-x-auto pb-2.5 custom-scrollbar">
        {forecasts.map((forecast, index) => {
          const hasAlerts = forecast.alerts && forecast.alerts.length > 0;
          const isSelected = selectedPoint?.forecastIndex === index;

          const prevPt = forecasts[Math.max(0, index - 1)].routePoint;
          const nextPt = forecasts[Math.min(forecasts.length - 1, index + 1)].routePoint;
          const heading = calculateBearing(prevPt, nextPt);
          const relWind = getRelativeWind(
            heading,
            forecast.weather.wind_speed,
            forecast.weather.wind_deg
          );

          return (
            <button
              key={index}
              type="button"
              onClick={() => onPointSelect?.(index, 'timeline')}
              className={cn(
                'shrink-0 w-48 p-3 border text-left transition-colors cursor-pointer font-mono text-xs tabular-nums relative',
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--surface)]'
                  : hasAlerts
                    ? 'border-[var(--accent)]/60 bg-[var(--bg)] hover:bg-[var(--surface)]'
                    : 'border-[var(--line-strong)] bg-[var(--bg)] hover:border-[var(--ink)] hover:bg-[var(--surface)]'
              )}
            >
              {isSelected && (
                <span className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--accent)]" />
              )}

              {/* Distance & ETA */}
              <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-[var(--line)] text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[var(--accent)]">
                    {formatDistance(forecast.routePoint.distance, units)}
                  </span>
                  {forecast.weather.is_day === false && (
                    <Moon className="h-3 w-3 text-[var(--meteo-night)]" />
                  )}
                </div>
                {forecast.routePoint.estimatedTime && (
                  <span className="text-[var(--muted)] text-[10px]">
                    {formatTime(forecast.routePoint.estimatedTime)}
                  </span>
                )}
              </div>

              {/* Condition */}
              <div className="flex items-center gap-2 mb-2.5">
                {renderConditionIcon(
                  forecast.weather.weather[0]?.main,
                  forecast.weather.is_day
                )}
                <span className="font-sans text-[12.5px] font-medium text-[var(--ink)] capitalize truncate">
                  {forecast.weather.weather[0]?.description}
                </span>
              </div>

              {/* Temperature */}
              <div className="flex items-baseline justify-between mb-1.5">
                <span className="inline-flex items-center gap-1 text-[var(--ink)] font-semibold">
                  <Thermometer className="h-3 w-3 text-[var(--muted)]" />
                  {formatTemperature(forecast.weather.temp, units)}
                </span>
                <span className="text-[10px] text-[var(--muted)]">
                  Feels {formatTemperature(forecast.weather.feels_like, units)}
                </span>
              </div>

              {/* Wind */}
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1 text-[var(--ink)] font-medium">
                  <Wind className="h-3 w-3 text-[var(--muted)]" />
                  {formatWindSpeed(forecast.weather.wind_speed, units)}
                </span>
                <span
                  className="px-1.5 py-0.2 border text-[9px] uppercase tracking-[0.05em] font-medium"
                  style={{
                    borderColor:
                      relWind.type === 'Headwind'
                        ? 'var(--meteo-head)'
                        : relWind.type === 'Tailwind'
                          ? 'var(--meteo-tail)'
                          : 'var(--meteo-cross)',
                    color:
                      relWind.type === 'Headwind'
                        ? 'var(--meteo-head)'
                        : relWind.type === 'Tailwind'
                          ? 'var(--meteo-tail)'
                          : 'var(--meteo-cross)',
                  }}
                >
                  {relWind.type}
                </span>
              </div>

              {/* Precip */}
              {(forecast.weather.rain?.['1h'] || forecast.weather.snow?.['1h']) && (
                <div className="flex items-center gap-1.5 mb-1.5 text-[11px] text-[var(--meteo-rain)]">
                  <Droplets className="h-3 w-3" />
                  <span>
                    {formatPrecipitation(
                      forecast.weather.rain?.['1h'] || forecast.weather.snow?.['1h'] || 0,
                      units
                    )}
                    /h
                  </span>
                </div>
              )}

              {/* Details */}
              <div className="grid grid-cols-2 gap-1 text-[10px] text-[var(--muted)] pt-1.5 border-t border-[var(--line)]">
                <div>
                  <span className="block text-[9px] uppercase">Humid</span>
                  <span className="text-[var(--ink)] font-medium">
                    {Math.round(forecast.weather.humidity)}%
                  </span>
                </div>
                <div>
                  <span className="block text-[9px] uppercase">Cloud</span>
                  <span className="text-[var(--ink)] font-medium">
                    {Math.round(forecast.weather.clouds)}%
                  </span>
                </div>
              </div>

              {/* Elevation */}
              {forecast.routePoint.elevation !== undefined && (
                <div className="text-[10px] text-[var(--muted)] mt-1.5 pt-1.5 border-t border-[var(--line)] flex justify-between">
                  <span className="uppercase text-[9px]">Elev</span>
                  <span className="text-[var(--ink)]">
                    {formatElevation(forecast.routePoint.elevation, units)}
                  </span>
                </div>
              )}

              {hasAlerts && (
                <div className="mt-1.5 pt-1.5 border-t border-[var(--accent)]/40 text-[9.5px] text-[var(--accent)] font-medium truncate">
                  ⚠ {forecast.alerts![0].title}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {forecasts.length > 3 && (
        <div className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--muted)] text-center mt-2">
          ← Scroll through {forecasts.length} waypoints →
        </div>
      )}
    </div>
  );
}

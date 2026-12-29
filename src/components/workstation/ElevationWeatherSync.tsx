"use client";

import React, { useState, useRef, useMemo, useCallback } from 'react';
import {
  Mountain,
  Wind,
  Thermometer,
  CloudRain,
  Maximize2,
  Minimize2,
  Activity,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, WeatherForecast } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatDistance,
  formatElevation,
  formatTime,
  convertTemp,
  convertWindSpeed,
  convertDistance,
  calculateBearing,
  getRelativeWind,
} from '@/lib/format';
import { playTactileClick } from '@/lib/audio-fx';

export type GraphMetricMode = 'elevation' | 'temperature' | 'rain' | 'wind' | 'multi';

interface ElevationWeatherSyncProps {
  route: Route | null;
  forecasts: WeatherForecast[];
  units?: 'metric' | 'imperial';
  hoveredIndex?: number | null;
  onHoverPoint?: (forecast: WeatherForecast | null, index: number | null) => void;
  onSelectPoint?: (forecast: WeatherForecast, index: number) => void;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
  className?: string;
}

export function ElevationWeatherSync({
  route,
  forecasts,
  units = 'metric',
  hoveredIndex: externalHoveredIndex,
  onHoverPoint,
  onSelectPoint,
  isExpanded: externalExpanded,
  onToggleExpand,
  className,
}: ElevationWeatherSyncProps) {
  const [internalMetric, setInternalMetric] = useState<GraphMetricMode>('elevation');
  const [internalHoverIndex, setInternalHoverIndex] = useState<number | null>(null);
  const [internalExpanded, setInternalExpanded] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const isExpanded = externalExpanded ?? internalExpanded;
  const toggleExpand = onToggleExpand ?? (() => setInternalExpanded(!internalExpanded));

  const activeIndex =
    externalHoveredIndex ?? internalHoverIndex ?? (forecasts.length > 0 ? 0 : null);
  const activeForecast =
    activeIndex !== null && forecasts[activeIndex] ? forecasts[activeIndex] : null;

  const points = useMemo(() => route?.points || [], [route?.points]);
  const totalDist =
    route?.totalDistance || (points.length > 0 ? points[points.length - 1].distance : 1);

  const svgWidth = 840;
  const svgHeight = isExpanded ? 236 : 118;
  const padTop = 14;
  const padBottom = 16;
  const usableHeight = svgHeight - padTop - padBottom;

  // 1. Elevation Profile Calculations
  const elevations = useMemo(() => points.map((p) => p.elevation ?? 0), [points]);
  const minElev = elevations.length > 0 ? Math.min(...elevations) : 0;
  const maxElev = elevations.length > 0 ? Math.max(...elevations) : 1000;
  const elevRange = Math.max(maxElev - minElev, 100);

  const elevationPathD = useMemo(() => {
    if (points.length < 2 || totalDist <= 0) return '';
    const coords = points.map((p) => {
      const x = (p.distance / totalDist) * svgWidth;
      const normalizedElev = ((p.elevation ?? minElev) - minElev) / elevRange;
      const y = padTop + (1 - normalizedElev) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M 0,${svgHeight - padBottom} L ${coords.join(' L ')} L ${svgWidth},${svgHeight - padBottom} Z`;
  }, [points, totalDist, minElev, elevRange, usableHeight, svgHeight, padBottom, padTop]);

  const elevationLineD = useMemo(() => {
    if (points.length < 2 || totalDist <= 0) return '';
    const coords = points.map((p) => {
      const x = (p.distance / totalDist) * svgWidth;
      const normalizedElev = ((p.elevation ?? minElev) - minElev) / elevRange;
      const y = padTop + (1 - normalizedElev) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [points, totalDist, minElev, elevRange, usableHeight, padTop]);

  // 2. Temperature Data Calculations (unit-aware)
  const temperatures = useMemo(
    () => forecasts.map((f) => convertTemp(f.weather.temp, units)),
    [forecasts, units]
  );
  const feelsLikeTemps = useMemo(
    () => forecasts.map((f) => convertTemp(f.weather.feels_like, units)),
    [forecasts, units]
  );
  const allTemps = [...temperatures, ...feelsLikeTemps];
  const minTemp = allTemps.length > 0 ? Math.floor(Math.min(...allTemps)) - 2 : 0;
  const maxTemp = allTemps.length > 0 ? Math.ceil(Math.max(...allTemps)) + 2 : 30;
  const tempRange = Math.max(maxTemp - minTemp, 5);
  const freezingValue = units === 'imperial' ? 32 : 0;
  const tempUnitSym = units === 'imperial' ? '°F' : '°C';
  const windUnitLabel = units === 'imperial' ? 'mph' : 'km/h';

  const tempLineD = useMemo(() => {
    if (forecasts.length < 2 || totalDist <= 0) return '';
    const coords = forecasts.map((f, i) => {
      const x = (f.routePoint.distance / totalDist) * svgWidth;
      const normalized = (temperatures[i] - minTemp) / tempRange;
      const y = padTop + (1 - normalized) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [forecasts, temperatures, totalDist, minTemp, tempRange, usableHeight, padTop]);

  const feelsLikeLineD = useMemo(() => {
    if (forecasts.length < 2 || totalDist <= 0) return '';
    const coords = forecasts.map((f, i) => {
      const x = (f.routePoint.distance / totalDist) * svgWidth;
      const normalized = (feelsLikeTemps[i] - minTemp) / tempRange;
      const y = padTop + (1 - normalized) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [forecasts, feelsLikeTemps, totalDist, minTemp, tempRange, usableHeight, padTop]);

  const freezingTempY = useMemo(() => {
    if (minTemp > freezingValue || maxTemp < freezingValue) return null;
    const normalized = (freezingValue - minTemp) / tempRange;
    return padTop + (1 - normalized) * usableHeight;
  }, [minTemp, maxTemp, freezingValue, tempRange, usableHeight, padTop]);

  // 3. Wind Data Calculations
  const windSpeeds = useMemo(
    () => forecasts.map((f) => convertWindSpeed(f.weather.wind_speed, units)),
    [forecasts, units]
  );
  const windGusts = useMemo(
    () =>
      forecasts.map((f) =>
        convertWindSpeed(f.weather.wind_gust ?? f.weather.wind_speed * 1.25, units)
      ),
    [forecasts, units]
  );
  const maxWindVal = Math.max(Math.max(...windGusts, ...windSpeeds, 20), 25);

  const windLineD = useMemo(() => {
    if (forecasts.length < 2 || totalDist <= 0) return '';
    const coords = forecasts.map((f, i) => {
      const x = (f.routePoint.distance / totalDist) * svgWidth;
      const normalized = windSpeeds[i] / maxWindVal;
      const y = padTop + (1 - normalized) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [forecasts, totalDist, windSpeeds, maxWindVal, usableHeight, padTop]);

  const windGustAreaD = useMemo(() => {
    if (forecasts.length < 2 || totalDist <= 0) return '';
    const topCoords = forecasts.map((f, i) => {
      const x = (f.routePoint.distance / totalDist) * svgWidth;
      const normalized = windGusts[i] / maxWindVal;
      const y = padTop + (1 - normalized) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M 0,${svgHeight - padBottom} L ${topCoords.join(' L ')} L ${svgWidth},${svgHeight - padBottom} Z`;
  }, [forecasts, totalDist, windGusts, maxWindVal, usableHeight, svgHeight, padBottom, padTop]);

  // 4. Precipitation Data Calculations
  const rainProbLineD = useMemo(() => {
    if (forecasts.length < 2 || totalDist <= 0) return '';
    const coords = forecasts.map((f) => {
      const x = (f.routePoint.distance / totalDist) * svgWidth;
      const pop = f.weather.pop ?? 0;
      const y = padTop + (1 - pop) * usableHeight;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return `M ${coords.join(' L ')}`;
  }, [forecasts, totalDist, usableHeight, padTop]);

  // Active Aerodynamic Wind Analysis
  const windAnalysis = useMemo(() => {
    if (!activeForecast || points.length < 2) return null;
    const currentDist = activeForecast.routePoint.distance;
    let closestIdx = 0;
    let minDiff = Infinity;
    for (let i = 0; i < points.length; i++) {
      const diff = Math.abs(points[i].distance - currentDist);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    const nextIdx = Math.min(closestIdx + 1, points.length - 1);
    const prevIdx = Math.max(closestIdx - 1, 0);

    const heading = calculateBearing(points[prevIdx], points[nextIdx]);
    return getRelativeWind(
      heading,
      activeForecast.weather.wind_speed,
      activeForecast.weather.wind_deg
    );
  }, [activeForecast, points]);

  const lastHoveredIndexRef = useRef<number | null>(null);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!svgRef.current || forecasts.length === 0) return;

      const width = svgRef.current.clientWidth || 400;
      const clientX =
        typeof e.nativeEvent.offsetX === 'number'
          ? e.nativeEvent.offsetX
          : e.clientX - svgRef.current.getBoundingClientRect().left;

      const ratio = Math.max(0, Math.min(1, clientX / width));
      const targetDist = ratio * totalDist;

      let closestIndex = 0;
      let closestDiff = Infinity;
      for (let i = 0; i < forecasts.length; i++) {
        const diff = Math.abs(forecasts[i].routePoint.distance - targetDist);
        if (diff < closestDiff) {
          closestDiff = diff;
          closestIndex = i;
        }
      }

      if (closestIndex === lastHoveredIndexRef.current) return;
      lastHoveredIndexRef.current = closestIndex;
      setInternalHoverIndex(closestIndex);
      if (onHoverPoint) onHoverPoint(forecasts[closestIndex], closestIndex);
    },
    [forecasts, totalDist, onHoverPoint]
  );

  const handleMouseLeave = useCallback(() => {
    if (lastHoveredIndexRef.current === null) return;
    lastHoveredIndexRef.current = null;
    setInternalHoverIndex(null);
    if (onHoverPoint) onHoverPoint(null, null);
  }, [onHoverPoint]);

  const handleTouchScrub = useCallback(
    (e: React.TouchEvent<SVGSVGElement>) => {
      if (!svgRef.current || forecasts.length === 0) return;
      const touch = e.touches[0];
      if (!touch) return;

      const rect = svgRef.current.getBoundingClientRect();
      const clientX = touch.clientX - rect.left;
      const ratio = Math.max(0, Math.min(1, clientX / (rect.width || 1)));
      const targetDist = ratio * totalDist;

      let closestIndex = 0;
      let closestDiff = Infinity;
      for (let i = 0; i < forecasts.length; i++) {
        const diff = Math.abs(forecasts[i].routePoint.distance - targetDist);
        if (diff < closestDiff) {
          closestDiff = diff;
          closestIndex = i;
        }
      }

      if (closestIndex === lastHoveredIndexRef.current) return;
      lastHoveredIndexRef.current = closestIndex;
      setInternalHoverIndex(closestIndex);
      if (onHoverPoint) onHoverPoint(forecasts[closestIndex], closestIndex);
    },
    [forecasts, totalDist, onHoverPoint]
  );

  const handleTouchEnd = useCallback(() => {
    if (
      lastHoveredIndexRef.current !== null &&
      forecasts[lastHoveredIndexRef.current] &&
      onSelectPoint
    ) {
      onSelectPoint(forecasts[lastHoveredIndexRef.current], lastHoveredIndexRef.current);
    }
  }, [forecasts, onSelectPoint]);

  const handleClick = () => {
    if (activeIndex !== null && forecasts[activeIndex] && onSelectPoint) {
      onSelectPoint(forecasts[activeIndex], activeIndex);
    }
  };

  if (!route) {
    return (
      <div className="h-full flex items-center justify-center p-4 text-[var(--muted)] font-mono text-xs select-none">
        <Activity className="h-4 w-4 mr-2 text-[var(--accent)]" />
        <span>Elevation &amp; telemetry standby · load a GPX track</span>
      </div>
    );
  }

  const activeCursorX =
    activeForecast && totalDist > 0
      ? (activeForecast.routePoint.distance / totalDist) * svgWidth
      : null;

  const activeCursorY = (() => {
    if (!activeForecast || activeIndex === null) return padTop + usableHeight / 2;
    if (internalMetric === 'elevation') {
      const normalized = ((activeForecast.routePoint.elevation ?? minElev) - minElev) / elevRange;
      return padTop + (1 - Math.max(0, Math.min(1, normalized))) * usableHeight;
    }
    if (internalMetric === 'temperature') {
      const tVal = convertTemp(activeForecast.weather.temp, units);
      const normalized = (tVal - minTemp) / tempRange;
      return padTop + (1 - Math.max(0, Math.min(1, normalized))) * usableHeight;
    }
    if (internalMetric === 'rain') {
      const pop = activeForecast.weather.pop ?? 0;
      return padTop + (1 - Math.max(0, Math.min(1, pop))) * usableHeight;
    }
    if (internalMetric === 'wind') {
      const wVal = convertWindSpeed(activeForecast.weather.wind_speed, units);
      const normalized = wVal / maxWindVal;
      return padTop + (1 - Math.max(0, Math.min(1, normalized))) * usableHeight;
    }
    return padTop + usableHeight / 2;
  })();

  return (
    <div
      className={cn(
        'h-full flex flex-col justify-between px-3 py-1.5 select-none font-mono text-xs bg-[var(--bg)]',
        className
      )}
    >
      {/* 1. Top Control & Live Telemetry Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[var(--line)]">
        <div className="flex items-center border border-[var(--line-strong)] bg-[var(--bg)] text-[10px]">
          {(
            [
              {
                id: 'elevation',
                label: 'Elevation',
                short: 'Elev',
                icon: Mountain,
              },
              {
                id: 'temperature',
                label: `Temp`,
                short: 'Temp',
                icon: Thermometer,
              },
              {
                id: 'rain',
                label: 'Rain',
                short: 'Rain',
                icon: CloudRain,
              },
              {
                id: 'wind',
                label: 'Wind',
                short: 'Wind',
                icon: Wind,
              },
            ] as const
          ).map((tab, idx) => {
            const Icon = tab.icon;
            const active = internalMetric === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playTactileClick();
                  setInternalMetric(tab.id);
                }}
                className={cn(
                  'h-6 px-2 flex items-center gap-1 uppercase tracking-[0.05em] transition-colors cursor-pointer',
                  idx > 0 && 'border-l border-[var(--line)]',
                  active
                    ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                )}
              >
                <Icon className="h-3 w-3" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.short}</span>
              </button>
            );
          })}
        </div>

        {/* Active Telemetry Readout + Expand Toggle */}
        <div className="flex items-center gap-2 text-[10.5px] tabular-nums">
          {activeForecast && (
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="text-[var(--accent)] font-semibold">
                {formatDistance(activeForecast.routePoint.distance, units)}
              </span>
              {activeForecast.routePoint.estimatedTime && (
                <>
                  <span className="hidden md:inline text-[var(--muted)]">·</span>
                  <span className="hidden md:inline text-[var(--muted)]">
                    {formatTime(activeForecast.routePoint.estimatedTime)}
                  </span>
                </>
              )}
              <span className="text-[var(--muted)]">·</span>
              <span className="text-[var(--ink)]">
                {formatElevation(activeForecast.routePoint.elevation ?? 0, units)}
              </span>
              <span className="text-[var(--muted)]">·</span>
              <span className="text-[var(--ink)] font-semibold">
                {formatTemperature(activeForecast.weather.temp, units)}
              </span>
              <span className="hidden sm:inline text-[var(--muted)] text-[10px]">
                (Feels {formatTemperature(activeForecast.weather.feels_like, units)})
              </span>
              <span className="text-[var(--muted)]">·</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[var(--ink)] font-medium">
                  {formatWindSpeed(activeForecast.weather.wind_speed, units)}
                </span>
                {windAnalysis && (
                  <span
                    className="px-1.5 py-0.2 border uppercase text-[9px] tracking-[0.05em] font-medium"
                    style={{
                      borderColor:
                        windAnalysis.type === 'Headwind'
                          ? 'var(--meteo-head)'
                          : windAnalysis.type === 'Tailwind'
                            ? 'var(--meteo-tail)'
                            : 'var(--meteo-cross)',
                      color:
                        windAnalysis.type === 'Headwind'
                          ? 'var(--meteo-head)'
                          : windAnalysis.type === 'Tailwind'
                            ? 'var(--meteo-tail)'
                            : 'var(--meteo-cross)',
                    }}
                  >
                    {windAnalysis.type}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline text-[var(--muted)]">·</span>
              <span className="hidden sm:inline text-[var(--meteo-rain)] font-medium">
                {Math.round((activeForecast.weather.pop ?? 0) * 100)}% rain
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              playTactileClick();
              toggleExpand();
            }}
            title={isExpanded ? 'Collapse graph height' : 'Expand graph height'}
            className="h-6 w-6 inline-flex items-center justify-center border border-[var(--line-strong)] text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* 2. Monograph SVG Canvas (matching portfolio-2026 .route-ele-box aesthetic) */}
      <div className="relative flex-1 min-h-[82px] w-full mt-1 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={handleTouchScrub}
          onTouchMove={handleTouchScrub}
          onTouchEnd={handleTouchEnd}
          onClick={handleClick}
          className="w-full h-full cursor-crosshair overflow-visible touch-none"
        >
          <defs>
            <linearGradient id="monoElevFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
            </linearGradient>

            <linearGradient id="monoWindFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--meteo-cross)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--meteo-cross)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Architectural Hairline Grid */}
          <line
            x1={0}
            y1={padTop}
            x2={svgWidth}
            y2={padTop}
            stroke="var(--line)"
            strokeDasharray="3,3"
            strokeWidth="1"
          />
          <line
            x1={0}
            y1={padTop + usableHeight / 2}
            x2={svgWidth}
            y2={padTop + usableHeight / 2}
            stroke="var(--line)"
            strokeDasharray="3,3"
            strokeWidth="1"
          />
          <line
            x1={0}
            y1={svgHeight - padBottom}
            x2={svgWidth}
            y2={svgHeight - padBottom}
            stroke="var(--line-strong)"
            strokeWidth="1"
          />

          {/* MODE A: ELEVATION PROFILE */}
          {internalMetric === 'elevation' && (
            <>
              {elevationPathD && <path d={elevationPathD} fill="url(#monoElevFill)" />}
              {elevationLineD && (
                <path
                  d={elevationLineD}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <text x={4} y={padTop + 10} fill="var(--muted)" fontSize="9" fontFamily="monospace">
                MAX {formatElevation(maxElev, units)}
              </text>
              <text
                x={4}
                y={svgHeight - padBottom - 6}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
              >
                MIN {formatElevation(minElev, units)}
              </text>
            </>
          )}

          {/* MODE B: TEMPERATURE */}
          {internalMetric === 'temperature' && (
            <>
              {freezingTempY !== null && (
                <g>
                  <line
                    x1={0}
                    y1={freezingTempY}
                    x2={svgWidth}
                    y2={freezingTempY}
                    stroke="var(--meteo-rain)"
                    strokeWidth="1"
                    strokeDasharray="4,4"
                  />
                  <text
                    x={svgWidth - 8}
                    y={Math.max(padTop + 10, freezingTempY - 6)}
                    fill="var(--meteo-rain)"
                    fontSize="8.5"
                    fontFamily="monospace"
                    textAnchor="end"
                  >
                    {freezingValue}
                    {tempUnitSym} FREEZING
                  </text>
                </g>
              )}

              {feelsLikeLineD && (
                <path
                  d={feelsLikeLineD}
                  fill="none"
                  stroke="var(--ink-soft)"
                  strokeWidth="1.5"
                  strokeDasharray="4,4"
                  opacity={0.75}
                />
              )}

              {tempLineD && (
                <path
                  d={tempLineD}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}

              <g>
                <line
                  x1={svgWidth - 200}
                  y1={padTop + 6}
                  x2={svgWidth - 182}
                  y2={padTop + 6}
                  stroke="var(--accent)"
                  strokeWidth="2.2"
                />
                <text
                  x={svgWidth - 177}
                  y={padTop + 9}
                  fill="var(--ink)"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  AIR TEMP
                </text>

                <line
                  x1={svgWidth - 112}
                  y1={padTop + 6}
                  x2={svgWidth - 94}
                  y2={padTop + 6}
                  stroke="var(--ink-soft)"
                  strokeWidth="1.5"
                  strokeDasharray="3,3"
                />
                <text
                  x={svgWidth - 89}
                  y={padTop + 9}
                  fill="var(--muted)"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  FEELS LIKE
                </text>
              </g>

              <text x={4} y={padTop + 10} fill="var(--accent)" fontSize="9" fontFamily="monospace">
                HIGH {maxTemp}
                {tempUnitSym}
              </text>
              <text
                x={4}
                y={svgHeight - padBottom - 3}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
              >
                LOW {minTemp}
                {tempUnitSym}
              </text>

              {activeCursorX !== null && activeForecast && (
                <g>
                  <rect
                    x={Math.max(96, Math.min(activeCursorX - 70, svgWidth - 148))}
                    y={3}
                    width="140"
                    height="18"
                    fill="var(--bg)"
                    stroke="var(--line-strong)"
                    strokeWidth="1"
                  />
                  <text
                    x={Math.max(96, Math.min(activeCursorX - 70, svgWidth - 148)) + 70}
                    y={15}
                    fill="var(--ink)"
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    AIR {formatTemperature(activeForecast.weather.temp, units)} · FEELS{' '}
                    {formatTemperature(activeForecast.weather.feels_like, units)}
                  </text>
                </g>
              )}
            </>
          )}

          {/* MODE C: PRECIPITATION */}
          {internalMetric === 'rain' && (
            <>
              {forecasts.map((f) => {
                const rainMm = (f.weather.rain?.['1h'] || 0) + (f.weather.snow?.['1h'] || 0);
                if (rainMm <= 0.05) return null;
                const x = (f.routePoint.distance / totalDist) * svgWidth;
                const barH = Math.min((rainMm / 10) * usableHeight, usableHeight);
                return (
                  <rect
                    key={`rain-${f.routePoint.distance}`}
                    x={x - 4}
                    y={svgHeight - padBottom - barH}
                    width={8}
                    height={barH}
                    fill="var(--meteo-rain)"
                    fillOpacity="0.45"
                  />
                );
              })}

              {rainProbLineD && (
                <path
                  d={rainProbLineD}
                  fill="none"
                  stroke="var(--meteo-rain)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}

              <text
                x={4}
                y={padTop + 10}
                fill="var(--meteo-rain)"
                fontSize="9"
                fontFamily="monospace"
              >
                100% PROBABILITY
              </text>
              <text
                x={4}
                y={svgHeight - padBottom - 4}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
              >
                0% DRY
              </text>
            </>
          )}

          {/* MODE D: WIND SPEED & PEAK GUSTS */}
          {internalMetric === 'wind' && (
            <>
              {windGustAreaD && <path d={windGustAreaD} fill="url(#monoWindFill)" />}
              {windLineD && (
                <path
                  d={windLineD}
                  fill="none"
                  stroke="var(--meteo-cross)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}

              <text
                x={4}
                y={padTop + 10}
                fill="var(--accent)"
                fontSize="9"
                fontFamily="monospace"
              >
                PEAK GUSTS {Math.round(maxWindVal)} {windUnitLabel}
              </text>
              <text
                x={4}
                y={svgHeight - padBottom - 4}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
              >
                SUSTAINED ({windUnitLabel})
              </text>

              {activeCursorX !== null && activeForecast && (
                <g>
                  <rect
                    x={Math.max(132, Math.min(activeCursorX - 82, svgWidth - 172))}
                    y={3}
                    width="164"
                    height="18"
                    fill="var(--bg)"
                    stroke="var(--line-strong)"
                    strokeWidth="1"
                  />
                  <text
                    x={Math.max(132, Math.min(activeCursorX - 82, svgWidth - 172)) + 82}
                    y={15}
                    fill="var(--ink)"
                    fontSize="9"
                    fontWeight="600"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    WIND {formatWindSpeed(activeForecast.weather.wind_speed, units)}
                    {windAnalysis ? ` · ${windAnalysis.type.toUpperCase()}` : ''}
                  </text>
                </g>
              )}
            </>
          )}

          {/* Synchronized Vertical Hairline & Curve-Tracking Pin */}
          {activeCursorX !== null && (
            <g>
              <line
                x1={activeCursorX}
                y1={0}
                x2={activeCursorX}
                y2={svgHeight - padBottom}
                stroke="var(--accent)"
                strokeWidth="1.25"
                strokeDasharray="3,2"
              />
              <circle
                cx={activeCursorX}
                cy={activeCursorY}
                r="4"
                fill="var(--accent)"
                stroke="var(--bg)"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* Distance X-Axis Labels */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const distVal = convertDistance(ratio * totalDist, units).toFixed(0);
            const suffix = units === 'imperial' ? 'mi' : 'km';
            const x = ratio * svgWidth;
            return (
              <text
                key={ratio}
                x={x}
                y={svgHeight - 3}
                fill="var(--muted)"
                fontSize="9"
                fontFamily="monospace"
                textAnchor={ratio === 0 ? 'start' : ratio === 1 ? 'end' : 'middle'}
              >
                {distVal}
                {suffix}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

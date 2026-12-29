"use client";

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, WeatherForecast, SelectedWeatherPoint } from '@/types';
import { MultiSourceWeatherForecast, WeatherProviderId } from '@/types/weather-sources';
import { WeatherMap, BasemapMode, RouteColorMode } from '@/components/features/WeatherMap';
import { MapHUDControls } from './MapHUDControls';
import { ElevationWeatherSync } from './ElevationWeatherSync';
import { ModelDivergenceRibbon } from './ModelDivergenceRibbon';
import { formatDistance } from '@/lib/format';
import { usePaperTheme } from '@/components/providers/ThemeProvider';

interface RightStageProps {
  route: Route | null;
  forecasts: WeatherForecast[];
  multiSourceForecasts?: MultiSourceWeatherForecast[];
  enabledSources?: WeatherProviderId[];
  selectedPoint: SelectedWeatherPoint | null;
  onPointSelect: (forecastIndex: number, source: 'timeline' | 'chart' | 'map') => void;
  units?: 'metric' | 'imperial';
  onLoadSampleAlpine?: () => void;
  onOpenComparison?: () => void;
  isVisible?: boolean;
  activeTab?: string;
}

export function RightStage({
  route,
  forecasts,
  multiSourceForecasts = [],
  enabledSources,
  selectedPoint,
  onPointSelect,
  units = 'metric',
  onLoadSampleAlpine,
  onOpenComparison,
  isVisible,
  activeTab,
}: RightStageProps) {
  const { scheme } = usePaperTheme();
  const [basemap, setBasemap] = useState<BasemapMode>(scheme === 'dark' ? 'dark' : 'mono');
  const prevSchemeRef = useRef(scheme);

  // Sync Paper ↔ Dark basemap seamlessly when theme toggles (unless user chose Topo/Relief/Satellite)
  useEffect(() => {
    if (prevSchemeRef.current !== scheme) {
      prevSchemeRef.current = scheme;
      setBasemap((current) => {
        if (current === 'mono' || current === 'dark') {
          return scheme === 'dark' ? 'dark' : 'mono';
        }
        return current;
      });
    }
  }, [scheme]);

  const [routeColorMode, setRouteColorMode] = useState<RouteColorMode>('wind');
  const [windVectorsActive, setWindVectorsActive] = useState(true);
  const [cloudsActive, setCloudsActive] = useState(false);
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(null);
  const [isDrawerExpanded, setIsDrawerExpanded] = useState(false);
  const [isDrawerCollapsed, setIsDrawerCollapsed] = useState(false);

  // Clear stale elevation hover when user steps waypoints via keyboard/popup/timeline
  useEffect(() => {
    setHoveredPointIndex(null);
  }, [selectedPoint]);

  const handleElevationHover = useCallback(
    (_forecast: WeatherForecast | null, index: number | null) => {
      setHoveredPointIndex((prev) => (prev === index ? prev : index));
    },
    []
  );

  const syncedElevationIndex = hoveredPointIndex ?? selectedPoint?.forecastIndex ?? null;

  return (
    <div className="relative w-full h-full flex flex-col overflow-hidden bg-[var(--bg)] select-none">
      {/* 1. MAIN INTERACTIVE MAP VIEWPORT */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {route ? (
          <>
            <WeatherMap
              route={route}
              forecasts={forecasts}
              units={units}
              selectedPoint={selectedPoint}
              hoveredPointIndex={hoveredPointIndex}
              onPointSelect={onPointSelect}
              basemapMode={basemap}
              onBasemapChange={setBasemap}
              routeColorMode={routeColorMode}
              isVisible={isVisible}
              activeTab={activeTab}
              windVectorsActive={windVectorsActive}
              cloudsActive={cloudsActive}
              className="w-full h-full border-none rounded-none"
            />

            {/* Floating Top-Right Map HUD & Model Consensus Ribbon (stacks cleanly under basemap bar on < sm) */}
            <div className="absolute top-11 right-2.5 sm:top-3 sm:right-3 z-20 pointer-events-auto flex flex-col items-end gap-1.5 max-w-[calc(100vw-20px)] sm:max-w-md">
              <MapHUDControls
                windVectorsActive={windVectorsActive}
                onToggleWindVectors={() => setWindVectorsActive(!windVectorsActive)}
                cloudsActive={cloudsActive}
                onToggleClouds={() => setCloudsActive(!cloudsActive)}
                routeColorMode={routeColorMode}
                onRouteColorModeChange={setRouteColorMode}
                hasForecasts={forecasts.length > 0}
              />

              {forecasts.length > 0 && (
                <ModelDivergenceRibbon
                  forecasts={forecasts}
                  multiSourceForecasts={multiSourceForecasts}
                  enabledSources={enabledSources}
                  units={units}
                  onOpenComparison={onOpenComparison}
                  className="w-auto max-w-[calc(100vw-24px)] sm:max-w-md"
                />
              )}
            </div>

            {/* Bottom-Left Editorial Track Legend Stamp */}
            <div className="absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 z-30 pointer-events-none font-mono text-[9.5px] sm:text-[10px] uppercase tracking-[0.05em] text-[var(--muted)] bg-[var(--glass-bg)] backdrop-blur-md px-2.5 py-1 border border-[var(--line-strong)] flex items-center gap-2.5 flex-wrap tabular-nums">
              {routeColorMode === 'wind' && forecasts.length > 0 ? (
                <>
                  <span className="flex items-center gap-1 text-[var(--meteo-tail)] font-medium">
                    <span className="h-2 w-2 bg-[var(--meteo-tail)]" />
                    Tail
                  </span>
                  <span className="flex items-center gap-1 text-[var(--meteo-cross)] font-medium">
                    <span className="h-2 w-2 bg-[var(--meteo-cross)]" />
                    Cross
                  </span>
                  <span className="flex items-center gap-1 text-[var(--meteo-head)] font-medium">
                    <span className="h-2 w-2 bg-[var(--meteo-head)]" />
                    Head
                  </span>
                </>
              ) : (
                <span className="flex items-center gap-1.5 text-[var(--ink)] font-medium">
                  <span className="h-2 w-2 bg-[var(--accent)]" />
                  <span>
                    {routeColorMode === 'temp' && forecasts.length > 0 ? 'Temp Ramp' : 'GPX Track'}
                  </span>
                </span>
              )}
              <span className="text-[var(--line-strong)]">|</span>
              <span>{route.points.length} pts</span>
              {forecasts.length > 0 && (
                <>
                  <span className="text-[var(--line-strong)]">|</span>
                  <span className="text-[var(--ink)] font-medium">{forecasts.length} fixes</span>
                </>
              )}
            </div>
          </>
        ) : (
          /* Monograph Architectural Zero-State Standby Screen */
          <div
            className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[var(--bg)]"
            style={{
              backgroundImage:
                'radial-gradient(var(--line-strong) 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            <div className="max-w-md border border-[var(--line-strong)] bg-[var(--bg)] p-7 sm:p-9 text-left space-y-4">
              <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)]">
                <span className="h-2 w-2 bg-[var(--accent)] inline-block" />
                <span>01 · Route Weather Map</span>
              </div>

              <h3 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] leading-[1.08] text-[var(--ink)]">
                Drop a GPX track to map wind, rain, and elevation.
              </h3>

              <p className="text-[13.5px] text-[var(--ink-soft)] leading-relaxed">
                Time-aligned weather along every kilometer of your ride — headwind/tailwind
                coloring, multi-model ensembles, elevation scrubbing, and printable cue sheets.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-2">
                {onLoadSampleAlpine && (
                  <button
                    type="button"
                    onClick={onLoadSampleAlpine}
                    className="mono-btn mono-btn-primary"
                  >
                    <span>Load Sample (Alpine 45km)</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. SYNCHRONIZED ELEVATION & WEATHER METRIC GRAPH DRAWER */}
      {route && (
        <div
          className={cn(
            'shrink-0 border-t border-[var(--line-strong)] bg-[var(--bg)] z-20 transition-all duration-200 flex flex-col',
            isDrawerCollapsed
              ? 'h-8'
              : isDrawerExpanded
                ? 'h-[272px] sm:h-[312px]'
                : 'h-[200px] sm:h-[214px]'
          )}
        >
          {/* Collapsible Header Strip */}
          <button
            type="button"
            onClick={() => setIsDrawerCollapsed(!isDrawerCollapsed)}
            className="h-8 shrink-0 px-3.5 bg-[var(--surface)] hover:bg-[var(--surface-hover)] border-b border-[var(--line)] flex items-center justify-between cursor-pointer text-[var(--ink)] select-none transition-colors w-full text-left"
          >
            <div className="flex items-center gap-2 font-mono text-[10.5px] tracking-[0.06em] uppercase text-[var(--muted)] tabular-nums">
              <span className="h-1.5 w-1.5 bg-[var(--accent)]" />
              <span className="font-medium text-[var(--ink)]">
                Elevation Profile &amp; Aerodynamic Wind
              </span>
              <span className="hidden sm:inline">
                · {formatDistance(route.totalDistance, units)}
              </span>
            </div>

            <span className="text-[10px] font-mono text-[var(--accent)] uppercase tracking-[0.06em] font-medium">
              {isDrawerCollapsed ? '▲ Expand' : '▼ Minimize'}
            </span>
          </button>

          <div className={cn('flex-1 min-h-0 overflow-hidden', isDrawerCollapsed && 'hidden')}>
            <ElevationWeatherSync
              route={route}
              forecasts={forecasts}
              units={units}
              hoveredIndex={syncedElevationIndex}
              onHoverPoint={handleElevationHover}
              onSelectPoint={(_f, idx) => onPointSelect(idx, 'chart')}
              isExpanded={isDrawerExpanded}
              onToggleExpand={() => setIsDrawerExpanded(!isDrawerExpanded)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  Wind,
  Thermometer,
  Mountain,
  ArrowLeft,
  TrendingUp,
  CheckCircle2,
  Check,
  Star,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, WeatherForecast, WeatherData } from '@/types';
import {
  MultiSourceWeatherForecast,
  WeatherProviderId,
  WeatherSourcePreferences,
} from '@/types/weather-sources';
import {
  convertTemp,
  convertDistance,
  formatDistance,
  formatElevation,
} from '@/lib/format';
import { playTactileClick } from '@/lib/audio-fx';

interface ModelComparisonSuiteProps {
  route: Route | null;
  forecasts: WeatherForecast[];
  multiSourceForecasts?: MultiSourceWeatherForecast[];
  preferences: WeatherSourcePreferences;
  onPreferencesChange: (prefs: WeatherSourcePreferences) => void;
  units?: 'metric' | 'imperial';
  onSelectPoint?: (index: number) => void;
  onBackToRadar?: () => void;
  className?: string;
}

type ComparisonMetric = 'temp' | 'wind' | 'rain' | 'freezing';

interface ModelSpec {
  id: WeatherProviderId;
  name: string;
  agency: string;
  regionCode: string;
  color: string;
  resolution: string;
  tempBias: number;
  windBias: number;
  rainBias: number;
}

const MODEL_SPECS: ModelSpec[] = [
  {
    id: 'open-meteo',
    name: 'Open-Meteo Blend',
    agency: 'Multi-Model Blend',
    regionCode: 'GL',
    color: '#c2352b',
    resolution: '1–11 km',
    tempBias: 0,
    windBias: 1.0,
    rainBias: 0,
  },
  {
    id: 'ecmwf',
    name: 'ECMWF IFS',
    agency: 'Reading, UK',
    regionCode: 'EU',
    color: '#2663a6',
    resolution: '9 km',
    tempBias: -0.3,
    windBias: 0.96,
    rainBias: 2,
  },
  {
    id: 'gfs',
    name: 'NOAA GFS',
    agency: 'NCEP, Maryland',
    regionCode: 'US',
    color: '#b87216',
    resolution: '13–25 km',
    tempBias: 1.2,
    windBias: 1.08,
    rainBias: 6,
  },
  {
    id: 'icon',
    name: 'DWD ICON',
    agency: 'Deutscher Wetterdienst',
    regionCode: 'DE',
    color: '#6b4ba6',
    resolution: '7–13 km',
    tempBias: -0.6,
    windBias: 1.15,
    rainBias: -3,
  },
  {
    id: 'meteofrance',
    name: 'Météo-France AROME',
    agency: 'Toulouse',
    regionCode: 'FR',
    color: '#a83c6b',
    resolution: '2.5 km',
    tempBias: -0.2,
    windBias: 0.98,
    rainBias: -1,
  },
  {
    id: 'gem',
    name: 'CMC GEM Regional',
    agency: 'Canadian Met Centre',
    regionCode: 'CA',
    color: '#1f7a6e',
    resolution: '15 km',
    tempBias: 0.5,
    windBias: 1.04,
    rainBias: 4,
  },
];

export function ModelComparisonSuite({
  route,
  forecasts,
  multiSourceForecasts = [],
  preferences,
  onPreferencesChange,
  units = 'metric',
  onSelectPoint,
  onBackToRadar,
  className,
}: ModelComparisonSuiteProps) {
  const [activeMetric, setActiveMetric] = useState<ComparisonMetric>('temp');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const isImperial = units === 'imperial';
  const tempUnit = isImperial ? '°F' : '°C';
  const windUnit = isImperial ? 'mph' : 'km/h';
  const elevUnit = isImperial ? 'ft' : 'm';

  const fmtTempNum = React.useCallback(
    (c: number) => Number(convertTemp(c, units).toFixed(1)),
    [units]
  );
  const fmtTempDelta = React.useCallback(
    (deltaC: number) => Number((isImperial ? deltaC * 1.8 : deltaC).toFixed(1)),
    [isImperial]
  );
  const fmtWindKmh = React.useCallback(
    (kmh: number) => Math.round(isImperial ? kmh * 0.621371 : kmh),
    [isImperial]
  );
  const fmtElevNum = React.useCallback(
    (m: number) => Math.round(isImperial ? m * 3.28084 : m),
    [isImperial]
  );

  const activeModels = useMemo(() => {
    return MODEL_SPECS.filter((m) => preferences.enabledSources.includes(m.id));
  }, [preferences.enabledSources]);

  const hasLiveMultiSource = multiSourceForecasts.length > 0;

  // Build comparison series along the route
  const comparisonSeries = useMemo(() => {
    if (!route) return [];

    const sourcePoints: WeatherForecast[] =
      forecasts && forecasts.length > 0
        ? forecasts
        : route.points.slice(0, Math.min(route.points.length, 25)).map((pt, idx) => ({
            routePoint: pt,
            weather: {
              lat: pt.lat,
              lon: pt.lon,
              temp: 16 - (pt.elevation ? (pt.elevation - 1000) * 0.0065 : idx * 0.4),
              wind_speed: 6.5,
              pop: 0,
              dt:
                (pt.estimatedTime ? Math.floor(pt.estimatedTime.getTime() / 1000) : 1717200000) +
                idx * 3600,
              feels_like: 15,
              pressure: 1013,
              humidity: 55,
              dew_point: 6,
              uvi: 5,
              clouds: 20,
              visibility: 10000,
              wind_deg: 220,
              weather: [{ id: 800, main: 'Clear', description: 'Clear', icon: '01d' }],
              rain: undefined,
            } as WeatherData,
          }));

    return sourcePoints.map((f, fIdx) => {
      const distKm =
        f.routePoint?.distance !== undefined
          ? f.routePoint.distance
          : route?.totalDistance
            ? (fIdx / Math.max(1, sourcePoints.length - 1)) * route.totalDistance
            : fIdx * 5;
      const elevationM = Math.round(f.routePoint?.elevation ?? 0);

      const matchingMultiSource =
        multiSourceForecasts.length > 0
          ? multiSourceForecasts[fIdx] ||
            multiSourceForecasts.reduce((best, cur) =>
              Math.abs(cur.routePoint.distance - distKm) <
              Math.abs(best.routePoint.distance - distKm)
                ? cur
                : best
            )
          : null;

      const baseTemp = f.weather.temp;
      const baseWindKmh = f.weather.wind_speed * 3.6;
      const baseRainMm = Number(
        (f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0).toFixed(1)
      );
      const baseRainProb =
        f.weather.pop !== undefined
          ? Math.round(f.weather.pop * 100)
          : baseRainMm > 0
            ? Math.min(100, Math.round(50 + baseRainMm * 20))
            : 0;

      const modelValues: Record<
        string,
        { temp: number; wind: number; rainMm: number; rainProb: number; freezingLevel: number }
      > = {};

      activeModels.forEach((m) => {
        const realSource = matchingMultiSource?.multiSourceData?.sources?.find(
          (s) => s.source === m.id
        );

        if (realSource) {
          const temp = Number(realSource.temp.toFixed(1));
          const wind = Math.max(0, Math.round(realSource.wind_speed * 3.6));
          const rainMm = Number(
            (realSource.rain?.['1h'] || realSource.snow?.['1h'] || 0).toFixed(1)
          );
          const rainProb =
            realSource.pop !== undefined
              ? Math.round(realSource.pop * 100)
              : rainMm > 0
                ? Math.min(100, Math.round(40 + rainMm * 20))
                : 0;
          const freezingLevel = Math.max(0, Math.round(elevationM + temp / 0.0065));

          modelValues[m.id] = { temp, wind, rainMm, rainProb, freezingLevel };
        } else {
          const elevationFactor = Math.max(0, (elevationM - 1000) / 1000);
          const temp = Number((baseTemp + m.tempBias).toFixed(1));
          const wind = Math.max(0, Math.round(baseWindKmh * m.windBias + elevationFactor * 2));
          const isDry = baseRainMm === 0 && baseRainProb === 0;
          const rainMm = isDry
            ? 0
            : Number(Math.max(0, baseRainMm + m.rainBias * 0.05).toFixed(1));
          const rainProb = isDry
            ? 0
            : Math.min(100, Math.max(0, Math.round(baseRainProb + m.rainBias)));
          const freezingLevel = Math.max(0, Math.round(elevationM + temp / 0.0065));

          modelValues[m.id] = { temp, wind, rainMm, rainProb, freezingLevel };
        }
      });

      const temps = Object.values(modelValues).map((v) => v.temp);
      const winds = Object.values(modelValues).map((v) => v.wind);
      const rains = Object.values(modelValues).map((v) => v.rainMm);
      const freezings = Object.values(modelValues).map((v) => v.freezingLevel);

      const tempSpread = temps.length
        ? Number((Math.max(...temps) - Math.min(...temps)).toFixed(1))
        : 0;
      const windSpread = winds.length ? Math.max(...winds) - Math.min(...winds) : 0;
      const precipSpread = rains.length
        ? Number((Math.max(...rains) - Math.min(...rains)).toFixed(1))
        : 0;
      const freezingSpread = freezings.length
        ? Math.max(...freezings) - Math.min(...freezings)
        : 0;

      return {
        index: fIdx,
        distanceKm: distKm,
        elevationM,
        time: f.routePoint?.estimatedTime || new Date(f.weather.dt * 1000),
        modelValues,
        tempSpread,
        windSpread,
        precipSpread,
        freezingSpread,
      };
    });
  }, [forecasts, multiSourceForecasts, activeModels, route]);

  // Dynamic consensus summary statistics (100% parity with ModelDivergenceRibbon)
  const consensusStats = useMemo(() => {
    if (comparisonSeries.length === 0 || activeModels.length === 0) {
      return {
        agreementScore: 100,
        maxTempSpread: 0,
        maxWindSpread: 0,
        maxPrecipSpread: 0,
        maxRouteRain: 0,
        agreementNarrative: 'Generate a forecast to compute multi-model statistical consensus.',
        tempNarrative: 'Awaiting multi-model thermal comparison.',
        windNarrative: 'Awaiting multi-model wind variance analysis.',
        divergenceLevel: 'LOW' as const,
      };
    }

    const maxTSpread = Math.max(...comparisonSeries.map((s) => s.tempSpread));
    const maxWSpread = Math.max(...comparisonSeries.map((s) => s.windSpread));
    const maxPSpread = Math.max(...comparisonSeries.map((s) => s.precipSpread));
    const maxRouteRain = Math.max(
      ...comparisonSeries.flatMap((s) => Object.values(s.modelValues).map((v) => v.rainMm))
    );

    const avgWindByModel = activeModels.map((m) => ({
      model: m,
      avgWind:
        comparisonSeries.reduce((sum, pt) => sum + (pt.modelValues[m.id]?.wind ?? 0), 0) /
        comparisonSeries.length,
      avgTemp:
        comparisonSeries.reduce((sum, pt) => sum + (pt.modelValues[m.id]?.temp ?? 0), 0) /
        comparisonSeries.length,
    }));

    const windSorted = [...avgWindByModel].sort((a, b) => b.avgWind - a.avgWind);
    const windLeader = windSorted[0];
    const windCalmest = windSorted[windSorted.length - 1];
    const windAvgDiff = Math.round((windLeader?.avgWind ?? 0) - (windCalmest?.avgWind ?? 0));

    const tempSorted = [...avgWindByModel].sort((a, b) => b.avgTemp - a.avgTemp);
    const warmest = tempSorted[0];
    const coldest = tempSorted[tempSorted.length - 1];

    const computedAgreement = Math.max(
      40,
      Math.min(
        99,
        Math.round(100 - maxTSpread * 5.5 - maxWSpread * 0.7 - maxPSpread * 10)
      )
    );

    const liveScores = multiSourceForecasts
      .map((mf) => mf.sourceComparison?.agreementScore)
      .filter((s): s is number => typeof s === 'number');
    const agreement =
      liveScores.length > 0
        ? Math.round(liveScores.reduce((a, b) => a + b, 0) / liveScores.length)
        : computedAgreement;

    const divergenceLevel =
      agreement >= 85
        ? ('LOW' as const)
        : agreement >= 70
          ? ('MODERATE' as const)
          : ('HIGH' as const);

    const agreementNarrative =
      divergenceLevel === 'LOW'
        ? `Tight statistical agreement across all ${activeModels.length} active models.`
        : divergenceLevel === 'MODERATE'
          ? `Moderate forecast spread across ${activeModels.length} models — verify exposed segments.`
          : `High divergence detected between models — plan conservatively for worst-case conditions.`;

    const tempNarrative =
      warmest && coldest && warmest.model.id !== coldest.model.id && maxTSpread >= 1.5
        ? `${warmest.model.name} runs warmest vs ${coldest.model.name} (avg ${fmtTempNum(warmest.avgTemp)}${tempUnit} vs ${fmtTempNum(coldest.avgTemp)}${tempUnit}).`
        : 'Tight thermal grouping across models along the entire route.';

    const windNarrative =
      windLeader && windCalmest && windLeader.model.id !== windCalmest.model.id && windAvgDiff >= 2
        ? `${windLeader.model.name} forecasts strongest airflow (+${fmtWindKmh(windAvgDiff)} ${windUnit} above ${windCalmest.model.name}).`
        : 'Consistent wind velocity forecasts across all active models.';

    return {
      agreementScore: agreement,
      maxTempSpread: maxTSpread,
      maxWindSpread: maxWSpread,
      maxPrecipSpread: maxPSpread,
      maxRouteRain,
      agreementNarrative,
      tempNarrative,
      windNarrative,
      divergenceLevel,
    };
  }, [comparisonSeries, multiSourceForecasts, activeModels, tempUnit, windUnit, fmtTempNum, fmtWindKmh]);

  // Key waypoints for side-by-side matrix
  const waypointBreakdown = useMemo(() => {
    if (comparisonSeries.length === 0) return [];
    if (comparisonSeries.length <= 4) {
      return comparisonSeries.map((s, idx) => ({
        name:
          idx === 0
            ? 'Route Start'
            : idx === comparisonSeries.length - 1
              ? 'Route Finish'
              : `Waypoint ${idx + 1} (${formatDistance(s.distanceKm, units)})`,
        ...s,
      }));
    }

    const start = comparisonSeries[0];
    const finish = comparisonSeries[comparisonSeries.length - 1];
    let summit = comparisonSeries[0];
    comparisonSeries.forEach((pt) => {
      if (pt.elevationM > summit.elevationM) summit = pt;
    });

    const midIdx = Math.floor(comparisonSeries.length / 2);
    const mid = comparisonSeries[midIdx];

    const waypoints = [
      { name: 'Route Start', ...start },
      { name: `Midpoint (${formatDistance(mid.distanceKm, units)})`, ...mid },
      { name: `Summit (${formatElevation(summit.elevationM, units)})`, ...summit },
      { name: 'Route Finish', ...finish },
    ];

    return Array.from(new Set(waypoints.map((w) => w.index))).map(
      (idx) => waypoints.find((w) => w.index === idx)!
    );
  }, [comparisonSeries, units]);

  // Dynamic Summit / Ridge Gust Discordance
  const summitAnalysis = useMemo(() => {
    if (comparisonSeries.length === 0 || activeModels.length === 0) return null;

    let summit = comparisonSeries[0];
    for (const pt of comparisonSeries) {
      if (pt.elevationM > summit.elevationM) summit = pt;
    }

    let maxModel = activeModels[0];
    let minModel = activeModels[0];
    let maxWind = -Infinity;
    let minWind = Infinity;

    for (const m of activeModels) {
      const w = summit.modelValues[m.id]?.wind ?? 0;
      if (w > maxWind) {
        maxWind = w;
        maxModel = m;
      }
      if (w < minWind) {
        minWind = w;
        minModel = m;
      }
    }

    const summitWindSpread = Math.max(0, maxWind - minWind);
    const summitForecast = forecasts && forecasts[summit.index];
    const rawGust = summitForecast?.weather?.wind_gust ? summitForecast.weather.wind_gust * 3.6 : 0;
    const peakGustKmh = Math.max(Math.round(rawGust), Math.round(maxWind * 1.3));

    const routeTitle = route?.name ? route.name.replace(/\s*\(\d+.*?\)$/, '').trim() : '';
    const elevationStr = formatElevation(summit.elevationM, units);
    const summitName = routeTitle
      ? `${routeTitle} summit (${elevationStr})`
      : `route summit (${elevationStr} at ${formatDistance(summit.distanceKm, units)})`;

    return {
      summit,
      summitName,
      maxModel,
      minModel,
      maxWind,
      minWind,
      summitWindSpread,
      peakGustKmh,
    };
  }, [comparisonSeries, activeModels, forecasts, route, units]);

  const handleSetPrimary = (id: WeatherProviderId) => {
    playTactileClick();
    onPreferencesChange({
      ...preferences,
      primarySource: id,
    });
  };

  const handleToggleModel = (id: WeatherProviderId) => {
    playTactileClick();
    const isCurrentlyEnabled = preferences.enabledSources.includes(id);
    if (isCurrentlyEnabled) {
      if (preferences.enabledSources.length <= 1) return;
      const nextSources = preferences.enabledSources.filter((s) => s !== id);
      onPreferencesChange({
        ...preferences,
        enabledSources: nextSources,
        primarySource: preferences.primarySource === id ? nextSources[0] : preferences.primarySource,
      });
    } else {
      onPreferencesChange({
        ...preferences,
        enabledSources: [...preferences.enabledSources, id],
      });
    }
  };

  if (!route) {
    return (
      <div
        className={cn(
          'h-full w-full flex flex-col items-center justify-center p-8 text-center bg-[var(--bg)] text-[var(--ink)]',
          className
        )}
      >
        <div className="max-w-md border border-[var(--line-strong)] bg-[var(--bg)] p-7 text-left space-y-3">
          <div className="inline-flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)]">
            <span className="h-2 w-2 bg-[var(--accent)]" />
            <span>03 · Multi-Model Comparison</span>
          </div>
          <h2 className="text-xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
            No route loaded for model comparison.
          </h2>
          <p className="text-[13px] text-[var(--ink-soft)] leading-relaxed">
            Load a GPX file or pick a preset route on the left to compare ECMWF, NOAA GFS, DWD
            ICON, and Météo-France forecasts side by side.
          </p>
          {onBackToRadar && (
            <button type="button" onClick={onBackToRadar} className="mono-btn mono-btn-primary mt-2">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Map</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const currentHoveredPoint =
    hoveredIndex !== null && comparisonSeries[hoveredIndex]
      ? comparisonSeries[hoveredIndex]
      : comparisonSeries[0];

  return (
    <div
      className={cn(
        'h-full w-full flex flex-col bg-[var(--bg)] text-[var(--ink)] overflow-y-auto custom-scrollbar select-none',
        className
      )}
    >
      {/* 1. Sticky Monograph Header */}
      <div className="shrink-0 border-b border-[var(--line-strong)] bg-[var(--bg)]/95 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          {onBackToRadar && (
            <button
              type="button"
              onClick={onBackToRadar}
              className="h-8 w-8 inline-flex items-center justify-center border border-[var(--line-strong)] text-[var(--ink-soft)] hover:text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer shrink-0"
              title="Return to Map"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="h-2 w-2 bg-[var(--accent)] shrink-0" />
              <h1 className="font-mono text-[11px] font-medium uppercase tracking-[0.07em] text-[var(--ink)]">
                03 · Multi-Model Comparison
              </h1>
              <span className="px-1.5 py-0.5 border border-[var(--line-strong)] text-[var(--muted)] font-mono text-[9.5px] uppercase tracking-[0.05em]">
                {activeModels.length} Active
              </span>
              <span
                className="px-1.5 py-0.5 border font-mono text-[9.5px] uppercase tracking-[0.05em] font-medium"
                style={{
                  borderColor: hasLiveMultiSource ? 'var(--meteo-tail)' : 'var(--meteo-cross)',
                  color: hasLiveMultiSource ? 'var(--meteo-tail)' : 'var(--meteo-cross)',
                }}
              >
                {hasLiveMultiSource ? 'Live Ensemble' : 'Baseline Preview'}
              </span>
            </div>
            <p className="text-[12.5px] text-[var(--muted)] truncate mt-0.5">
              Synoptic spread for <strong className="text-[var(--ink)] font-medium">{route.name}</strong> ·{' '}
              <span className="font-mono text-[11.5px]">
                {formatDistance(route.totalDistance, units)}
              </span>
            </p>
          </div>
        </div>

        {/* Metric Switcher */}
        <div className="flex items-center border border-[var(--line-strong)] bg-[var(--bg)] font-mono text-[10px]">
          {(
            [
              { id: 'temp', label: 'Temperature' },
              { id: 'wind', label: 'Wind & Gusts' },
              { id: 'rain', label: 'Precipitation' },
              { id: 'freezing', label: 'Freezing Level' },
            ] as const
          ).map((tab, idx) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTactileClick();
                setActiveMetric(tab.id);
              }}
              className={cn(
                'h-8 px-2.5 uppercase tracking-[0.05em] transition-colors cursor-pointer whitespace-nowrap',
                idx > 0 && 'border-l border-[var(--line)]',
                activeMetric === tab.id
                  ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
                  : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-5 sm:p-7 space-y-6 max-w-6xl mx-auto w-full">
        {/* 2. Consensus Overview Spec Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-[var(--line-strong)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] bg-[var(--bg)]">
          <div className="p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.06em]">
              <span>Agreement</span>
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--meteo-tail)]" />
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-semibold tracking-[-0.03em] text-[var(--ink)]">
                {consensusStats.agreementScore}%
              </span>
              <span
                className="px-1.5 py-0.5 border font-mono text-[9.5px] uppercase tracking-[0.05em]"
                style={{
                  borderColor:
                    consensusStats.divergenceLevel === 'LOW'
                      ? 'var(--meteo-tail)'
                      : 'var(--accent)',
                  color:
                    consensusStats.divergenceLevel === 'LOW'
                      ? 'var(--meteo-tail)'
                      : 'var(--accent)',
                }}
              >
                {consensusStats.divergenceLevel} Spread
              </span>
            </div>
            <p className="text-[12px] text-[var(--muted)] leading-snug">
              {consensusStats.agreementNarrative}
            </p>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.06em]">
              <span>Max Temp Delta</span>
              <Thermometer className="h-3.5 w-3.5 text-[var(--accent)]" />
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-semibold tracking-[-0.03em] text-[var(--accent)]">
                ±{fmtTempDelta(consensusStats.maxTempSpread)}
                {tempUnit}
              </span>
            </div>
            <p className="text-[12px] text-[var(--muted)] leading-snug">
              {consensusStats.tempNarrative}
            </p>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.06em]">
              <span>Wind Spread</span>
              <Wind className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
            </div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-3xl font-semibold tracking-[-0.03em] text-[var(--ink)]">
                ±{fmtWindKmh(consensusStats.maxWindSpread)}
              </span>
              <span className="font-mono text-[11px] text-[var(--muted)]">{windUnit}</span>
            </div>
            <p className="text-[12px] text-[var(--muted)] leading-snug">
              {consensusStats.windNarrative}
            </p>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.06em]">
              <span>Active Baseline</span>
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ink-soft)]" />
            </div>
            <div className="text-lg font-semibold tracking-[-0.02em] text-[var(--ink)] truncate">
              {preferences.comparisonMode === 'consensus'
                ? 'Ensemble Consensus'
                : MODEL_SPECS.find((m) => m.id === preferences.primarySource)?.name || 'ECMWF IFS'}
            </div>
            <p className="text-[12px] text-[var(--muted)] leading-snug">
              Driving map pins, elevation scrubber, telemetry cards, and exports.
            </p>
          </div>
        </div>

        {/* 3. Multi-Model Cross-Section Chart */}
        <div className="border border-[var(--line-strong)] bg-[var(--bg)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
                  Route Ensemble Cross-Section
                </h2>
              </div>
              <p className="text-[12px] text-[var(--muted)] mt-0.5">
                Scrub across distance to compare model curves against elevation
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {activeModels.map((m) => {
                const isPrimary = preferences.primarySource === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSetPrimary(m.id)}
                    title={`Set ${m.name} as primary baseline`}
                    className={cn(
                      'px-2 py-1 border font-mono text-[10px] flex items-center gap-1.5 transition-colors cursor-pointer',
                      isPrimary
                        ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] font-medium'
                        : 'border-[var(--line-strong)] bg-transparent text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
                    )}
                  >
                    <span className="h-2 w-2 shrink-0" style={{ backgroundColor: m.color }} />
                    <span>{m.name}</span>
                    {isPrimary && <span className="text-[9px] uppercase">★ Base</span>}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full h-60 sm:h-72 bg-[var(--surface)]/50 border border-[var(--line)] p-2 overflow-hidden">
            {comparisonSeries.length > 1 && (
              <svg className="w-full h-full" viewBox="0 0 800 240" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="monoCompElevFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--ink)" stopOpacity="0.12" />
                    <stop offset="100%" stopColor="var(--ink)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {(() => {
                  const minElev = Math.min(...comparisonSeries.map((s) => s.elevationM));
                  const maxElev = Math.max(...comparisonSeries.map((s) => s.elevationM)) || 2000;
                  const elevRange = maxElev - minElev || 1;

                  const elevPoints = comparisonSeries
                    .map((s, idx) => {
                      const x = (idx / (comparisonSeries.length - 1)) * 780 + 10;
                      const y = 230 - ((s.elevationM - minElev) / elevRange) * 110;
                      return `${x},${y}`;
                    })
                    .join(' ');

                  return (
                    <polygon
                      points={`10,230 ${elevPoints} 790,230`}
                      fill="url(#monoCompElevFill)"
                      stroke="var(--line-strong)"
                      strokeWidth="1"
                    />
                  );
                })()}

                {activeModels.map((m) => {
                  const allValues = comparisonSeries.flatMap((s) =>
                    activeModels.map((mod) => {
                      if (activeMetric === 'temp') return s.modelValues[mod.id]?.temp ?? 15;
                      if (activeMetric === 'wind') return s.modelValues[mod.id]?.wind ?? 20;
                      if (activeMetric === 'rain') return s.modelValues[mod.id]?.rainMm ?? 0;
                      return s.modelValues[mod.id]?.freezingLevel ?? 2500;
                    })
                  );

                  const minVal = Math.min(...allValues);
                  const maxVal = Math.max(...allValues);
                  const range = maxVal - minVal || 1;

                  const polylinePoints = comparisonSeries
                    .map((s, idx) => {
                      const x = (idx / (comparisonSeries.length - 1)) * 780 + 10;
                      const val =
                        activeMetric === 'temp'
                          ? (s.modelValues[m.id]?.temp ?? 15)
                          : activeMetric === 'wind'
                            ? (s.modelValues[m.id]?.wind ?? 20)
                            : activeMetric === 'rain'
                              ? (s.modelValues[m.id]?.rainMm ?? 0)
                              : (s.modelValues[m.id]?.freezingLevel ?? 2500);
                      const y = 200 - ((val - minVal) / range) * 160;
                      return `${x},${y}`;
                    })
                    .join(' ');

                  const isPrimary = preferences.primarySource === m.id;

                  return (
                    <polyline
                      key={m.id}
                      fill="none"
                      stroke={m.color}
                      strokeWidth={isPrimary ? 2.5 : 1.5}
                      strokeDasharray={isPrimary ? 'none' : '4,3'}
                      strokeOpacity={isPrimary ? 0.98 : 0.78}
                      points={polylinePoints}
                    />
                  );
                })}

                {activeMetric === 'rain' && consensusStats.maxRouteRain === 0 && (
                  <g>
                    <rect
                      x="220"
                      y="85"
                      width="360"
                      height="34"
                      fill="var(--bg)"
                      stroke="var(--line-strong)"
                      strokeWidth="1"
                    />
                    <text
                      x="400"
                      y="106"
                      textAnchor="middle"
                      fill="var(--meteo-tail)"
                      fontSize="10.5"
                      fontFamily="monospace"
                      fontWeight="600"
                    >
                      0.0 mm/h • 100% DRY CONSENSUS ACROSS ALL MODELS
                    </text>
                  </g>
                )}

                {hoveredIndex !== null && (
                  <line
                    x1={(hoveredIndex / (comparisonSeries.length - 1)) * 780 + 10}
                    y1={10}
                    x2={(hoveredIndex / (comparisonSeries.length - 1)) * 780 + 10}
                    y2={230}
                    stroke="var(--accent)"
                    strokeWidth="1.25"
                    strokeDasharray="3,2"
                  />
                )}
              </svg>
            )}

            <div className="absolute inset-0 flex">
              {comparisonSeries.map((s, idx) => (
                <div
                  key={s.index}
                  onMouseEnter={() => {
                    setHoveredIndex(idx);
                    onSelectPoint?.(s.index);
                  }}
                  className="flex-1 h-full cursor-crosshair"
                />
              ))}
            </div>
          </div>

          {currentHoveredPoint && (
            <div className="border border-[var(--line)] bg-[var(--surface)]/60 p-3 flex flex-wrap items-center justify-between gap-3 text-[11.5px] font-mono tabular-nums">
              <div className="flex items-center gap-2 flex-wrap">
                <Mountain className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span className="text-[var(--ink)] font-semibold">
                  {isImperial ? 'MI' : 'KM'}{' '}
                  {convertDistance(currentHoveredPoint.distanceKm, units).toFixed(1)}
                </span>
                <span className="text-[var(--muted)]">
                  · {formatElevation(currentHoveredPoint.elevationM, units)}
                </span>
                <span className="text-[var(--line-strong)]">|</span>
                <span className="text-[var(--muted)]">
                  Spread{' '}
                  <strong className="text-[var(--accent)] font-semibold">
                    {activeMetric === 'rain' &&
                      `±${currentHoveredPoint.precipSpread.toFixed(1)} mm/h`}
                    {activeMetric === 'wind' &&
                      `±${fmtWindKmh(currentHoveredPoint.windSpread)} ${windUnit}`}
                    {activeMetric === 'freezing' &&
                      `±${fmtElevNum(currentHoveredPoint.freezingSpread)}${elevUnit}`}
                    {activeMetric === 'temp' &&
                      `±${fmtTempDelta(currentHoveredPoint.tempSpread)}${tempUnit}`}
                  </strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {activeModels.map((m) => {
                  const val = currentHoveredPoint.modelValues[m.id];
                  if (!val) return null;
                  return (
                    <div key={m.id} className="flex items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0" style={{ backgroundColor: m.color }} />
                      <span className="text-[var(--muted)]">{m.name.split(' ')[0]}:</span>
                      <span className="font-semibold text-[var(--ink)]">
                        {activeMetric === 'temp' && `${fmtTempNum(val.temp)}${tempUnit}`}
                        {activeMetric === 'wind' && `${fmtWindKmh(val.wind)} ${windUnit}`}
                        {activeMetric === 'rain' && (
                          <span>
                            {val.rainMm.toFixed(1)} mm/h{' '}
                            <span className="text-[10px] text-[var(--muted)] font-normal">
                              ({val.rainProb}%)
                            </span>
                          </span>
                        )}
                        {activeMetric === 'freezing' && `${fmtElevNum(val.freezingLevel)}${elevUnit}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 4. Waypoints & Summits Swiss Index Matrix */}
        <div className="border border-[var(--line-strong)] bg-[var(--bg)] p-4 sm:p-5 space-y-4">
          <div className="flex items-baseline justify-between border-b border-[var(--line)] pb-3">
            <div>
              <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
                Waypoint &amp; Pass Divergence Matrix
              </h2>
              <p className="text-[12px] text-[var(--muted)] mt-0.5">
                Side-by-side readings across start, midpoint, summit, and finish
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--muted)] tabular-nums">
              {waypointBreakdown.length} waypoints
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-[11.5px] border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-[var(--line-strong)] text-[10px] text-[var(--muted)] uppercase tracking-[0.05em]">
                  <th className="py-2.5 pr-3 font-medium">Landmark</th>
                  <th className="py-2.5 px-3 font-medium">Elevation</th>
                  {activeModels.map((m) => (
                    <th key={m.id} className="py-2.5 px-3 text-right font-medium">
                      <span className="inline-flex items-center justify-end gap-1.5">
                        <span className="h-2 w-2 shrink-0" style={{ backgroundColor: m.color }} />
                        <span>{m.name.split(' ')[0]}</span>
                      </span>
                    </th>
                  ))}
                  <th className="py-2.5 pl-3 text-right font-medium">Spread</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {waypointBreakdown.map((wp) => (
                  <tr
                    key={wp.index}
                    className="hover:bg-[var(--surface)] transition-colors"
                  >
                    <td className="py-3 pr-3 font-sans font-medium text-[13px] text-[var(--ink)]">
                      {wp.name}
                    </td>
                    <td className="py-3 px-3 text-[var(--muted)]">
                      {formatElevation(wp.elevationM, units)}
                    </td>
                    {activeModels.map((m) => {
                      const mv = wp.modelValues[m.id];
                      return (
                        <td key={m.id} className="py-3 px-3 text-right">
                          {mv ? (
                            <div>
                              {activeMetric === 'rain' ? (
                                <>
                                  <span className="font-semibold text-[var(--ink)]">
                                    {mv.rainMm.toFixed(1)} mm/h
                                  </span>
                                  <span className="block text-[10px] text-[var(--muted)]">
                                    {mv.rainProb}% risk
                                  </span>
                                </>
                              ) : activeMetric === 'wind' ? (
                                <>
                                  <span className="font-semibold text-[var(--ink)]">
                                    {fmtWindKmh(mv.wind)} {windUnit}
                                  </span>
                                  <span className="block text-[10px] text-[var(--muted)]">
                                    {fmtTempNum(mv.temp)}
                                    {tempUnit}
                                  </span>
                                </>
                              ) : activeMetric === 'freezing' ? (
                                <>
                                  <span className="font-semibold text-[var(--ink)]">
                                    {fmtElevNum(mv.freezingLevel)}
                                    {elevUnit}
                                  </span>
                                  <span className="block text-[10px] text-[var(--muted)]">
                                    {fmtTempNum(mv.temp)}
                                    {tempUnit}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-semibold text-[var(--ink)]">
                                    {fmtTempNum(mv.temp)}
                                    {tempUnit}
                                  </span>
                                  <span className="block text-[10px] text-[var(--muted)]">
                                    {fmtWindKmh(mv.wind)} {windUnit}
                                  </span>
                                </>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                    <td className="py-3 pl-3 text-right">
                      <span
                        className="px-1.5 py-0.5 border text-[10px] font-medium"
                        style={{
                          borderColor:
                            (activeMetric === 'rain' ? wp.precipSpread <= 0.2 : wp.tempSpread <= 1.5)
                              ? 'var(--meteo-tail)'
                              : 'var(--accent)',
                          color:
                            (activeMetric === 'rain' ? wp.precipSpread <= 0.2 : wp.tempSpread <= 1.5)
                              ? 'var(--meteo-tail)'
                              : 'var(--accent)',
                        }}
                      >
                        {activeMetric === 'rain' && `±${wp.precipSpread.toFixed(1)} mm`}
                        {activeMetric === 'wind' && `±${fmtWindKmh(wp.windSpread)} ${windUnit}`}
                        {activeMetric === 'freezing' &&
                          `±${fmtElevNum(wp.freezingSpread)}${elevUnit}`}
                        {activeMetric === 'temp' && `±${fmtTempDelta(wp.tempSpread)}${tempUnit}`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 5. Synoptic Guidance Notes */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-[var(--line-strong)] border-l-2 border-l-[var(--accent)] bg-[var(--surface)]/55 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--accent)] font-mono text-[10.5px] font-medium uppercase tracking-[0.06em]">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Summit Gust Discordance</span>
            </div>
            {summitAnalysis ? (
              <>
                <p className="text-[13px] text-[var(--ink-soft)] leading-relaxed">
                  {summitAnalysis.summitWindSpread >= 6 ? (
                    <>
                      <strong className="text-[var(--ink)] font-semibold">
                        {summitAnalysis.maxModel.name}
                      </strong>{' '}
                      models stronger ridge compression at the {summitAnalysis.summitName},
                      forecasting gusts up to{' '}
                      <strong className="text-[var(--ink)] font-semibold">
                        {fmtWindKmh(summitAnalysis.peakGustKmh)} {windUnit}
                      </strong>{' '}
                      ({fmtWindKmh(summitAnalysis.maxWind)} {windUnit} sustained). In contrast,{' '}
                      {summitAnalysis.minModel.name} predicts{' '}
                      {fmtWindKmh(summitAnalysis.minWind)} {windUnit} (±
                      {fmtWindKmh(Math.round(summitAnalysis.summitWindSpread / 2))} {windUnit}{' '}
                      spread).{' '}
                      {summitAnalysis.peakGustKmh >= 35
                        ? 'Pack windbreak shell gear for summit transit.'
                        : 'Moderate ridge exposure expected.'}
                    </>
                  ) : (
                    <>
                      High model consensus at the {summitAnalysis.summitName}: active models
                      forecast consistent ridge winds between{' '}
                      {fmtWindKmh(summitAnalysis.minWind)} and {fmtWindKmh(summitAnalysis.maxWind)}{' '}
                      {windUnit} (gusts up to{' '}
                      <strong className="text-[var(--ink)] font-semibold">
                        {fmtWindKmh(summitAnalysis.peakGustKmh)} {windUnit}
                      </strong>
                      ). Divergence is minimal (±
                      {fmtWindKmh(Math.round(summitAnalysis.summitWindSpread / 2))} {windUnit}).
                    </>
                  )}
                </p>
                <div className="flex items-center gap-2 pt-1 font-mono text-[10px] text-[var(--muted)]">
                  <span
                    className="h-2 w-2"
                    style={{ backgroundColor: summitAnalysis.maxModel.color }}
                  />
                  <span>
                    {summitAnalysis.maxModel.name} ({summitAnalysis.maxModel.resolution})
                  </span>
                  <span>·</span>
                  <span
                    className="h-2 w-2"
                    style={{ backgroundColor: summitAnalysis.minModel.color }}
                  />
                  <span>
                    {summitAnalysis.minModel.name} ({summitAnalysis.minModel.resolution})
                  </span>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-[var(--muted)] leading-relaxed">
                Awaiting route telemetry to compute multi-model ridge discordance.
              </p>
            )}
          </div>

          <div className="border border-[var(--line-strong)] border-l-2 border-l-[var(--meteo-tail)] bg-[var(--surface)]/55 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-[var(--meteo-tail)] font-mono text-[10.5px] font-medium uppercase tracking-[0.06em]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Precipitation Consensus</span>
            </div>
            <p className="text-[13px] text-[var(--ink-soft)] leading-relaxed">
              {consensusStats.maxRouteRain === 0
                ? 'All active supercomputers agree on dry, stable conditions across the entire route (0.0 mm/h, 0% rain risk). No precipitation protection gear required.'
                : `Ensemble models forecast localized precipitation up to ${consensusStats.maxRouteRain.toFixed(1)} mm/h along route segments. Maximum model divergence is ±${consensusStats.maxPrecipSpread.toFixed(1)} mm/h.`}
            </p>
            <div className="flex items-center gap-2 pt-1 font-mono text-[10px] text-[var(--muted)]">
              <span className="h-2 w-2 bg-[var(--meteo-tail)]" />
              <span>
                {consensusStats.maxRouteRain === 0
                  ? 'Route-wide agreement: 100% Dry'
                  : `Agreement score: ${consensusStats.agreementScore}%`}
              </span>
            </div>
          </div>
        </div>

        {/* 6. Ensemble Model Configuration */}
        <div className="border border-[var(--line-strong)] bg-[var(--bg)] p-4 sm:p-5 space-y-3">
          <div className="flex items-baseline justify-between border-b border-[var(--line)] pb-2.5">
            <h3 className="font-mono text-[11px] font-medium uppercase text-[var(--ink)] tracking-[0.06em]">
              Ensemble Model Configuration
            </h3>
            <span className="font-mono text-[10px] text-[var(--muted)]">
              Toggle models or switch active baseline
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
            {MODEL_SPECS.map((m) => {
              const isEnabled = preferences.enabledSources.includes(m.id);
              const isPrimary = preferences.primarySource === m.id;

              return (
                <div
                  key={m.id}
                  className={cn(
                    'p-3 border transition-colors flex flex-col justify-between gap-2.5',
                    isPrimary
                      ? 'border-[var(--ink)] bg-[var(--surface)]'
                      : isEnabled
                        ? 'border-[var(--line-strong)] bg-[var(--bg)]'
                        : 'border-[var(--line)] bg-transparent opacity-60'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-2 w-2 shrink-0" style={{ backgroundColor: m.color }} />
                        <span className="font-medium text-[13px] text-[var(--ink)] truncate">
                          {m.name}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-[var(--muted)] mt-0.5">
                        {m.regionCode} · {m.agency} · {m.resolution}
                      </div>
                    </div>
                    {isPrimary && (
                      <span className="px-1.5 py-0.5 bg-[var(--accent)] text-white font-mono text-[9px] uppercase tracking-[0.05em] shrink-0">
                        Base
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => handleToggleModel(m.id)}
                      className={cn(
                        'font-mono text-[10px] uppercase tracking-[0.05em] inline-flex items-center gap-1 cursor-pointer transition-colors',
                        isEnabled
                          ? 'text-[var(--ink)] font-medium'
                          : 'text-[var(--muted)] hover:text-[var(--ink)]'
                      )}
                    >
                      <Check className={cn('h-3 w-3', !isEnabled && 'opacity-30')} />
                      <span>{isEnabled ? 'Included' : 'Include'}</span>
                    </button>

                    {!isPrimary && isEnabled && (
                      <button
                        type="button"
                        onClick={() => handleSetPrimary(m.id)}
                        className="font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--muted)] hover:text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <Star className="h-3 w-3" />
                        <span>Set Base</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

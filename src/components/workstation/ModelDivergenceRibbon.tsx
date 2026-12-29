"use client";

import React, { useState, useMemo } from 'react';
import { ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WeatherForecast } from '@/types';
import {
  MultiSourceWeatherForecast,
  WeatherProviderId,
  WEATHER_PROVIDERS,
} from '@/types/weather-sources';
import { formatTemperature, formatWindSpeed } from '@/lib/format';

interface ModelDivergenceRibbonProps {
  forecasts: WeatherForecast[];
  multiSourceForecasts?: MultiSourceWeatherForecast[];
  enabledSources?: WeatherProviderId[];
  units?: 'metric' | 'imperial';
  onOpenComparison?: () => void;
  className?: string;
}

const DEFAULT_RIBBON_MODELS: WeatherProviderId[] = ['ecmwf', 'gfs', 'icon', 'meteofrance'];

export function ModelDivergenceRibbon({
  forecasts,
  multiSourceForecasts = [],
  enabledSources,
  units = 'metric',
  onOpenComparison,
  className,
}: ModelDivergenceRibbonProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  const hasMultiSource = multiSourceForecasts && multiSourceForecasts.length > 0;

  const { models, agreementScore, varianceLabel, isHighSpread } = useMemo(() => {
    if (!forecasts || forecasts.length === 0) {
      return { models: [], agreementScore: 100, varianceLabel: 'Nominal', isHighSpread: false };
    }

    const avgTemp =
      forecasts.reduce((acc, f) => acc + f.weather.temp, 0) / forecasts.length;
    const maxWindMs = Math.max(...forecasts.map((f) => f.weather.wind_speed));
    const totalRainPts = forecasts.filter(
      (f) => (f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0) > 0.1
    ).length;

    const modelIdsToShow: WeatherProviderId[] =
      enabledSources && enabledSources.length > 0
        ? enabledSources.filter((id) => Boolean(WEATHER_PROVIDERS[id]))
        : DEFAULT_RIBBON_MODELS;

    const computedModels = modelIdsToShow.map((id) => {
      const cfg = WEATHER_PROVIDERS[id];
      if (hasMultiSource) {
        const modelPts = multiSourceForecasts
          .map((mf) => mf.multiSourceData.sources.find((s) => s.source === id))
          .filter((s): s is NonNullable<typeof s> => Boolean(s));

        if (modelPts.length > 0) {
          const mAvgTemp =
            modelPts.reduce((acc, s) => acc + s.temp, 0) / modelPts.length;
          const mMaxWindMs = Math.max(
            ...modelPts.map((s) => s.wind_gust ?? s.wind_speed)
          );
          const mRainPts = modelPts.filter(
            (s) => (s.rain?.['1h'] || s.snow?.['1h'] || 0) > 0.1
          ).length;
          const mRainProb = Math.round((mRainPts / modelPts.length) * 100);
          return {
            id,
            name: cfg?.name || id.toUpperCase(),
            tempC: mAvgTemp,
            windMs: mMaxWindMs,
            rainProb: mRainProb,
            color: cfg?.color || '#c2352b',
            isLive: true,
          };
        }
      }

      const rainProb =
        totalRainPts === 0 ? 0 : Math.round((totalRainPts / forecasts.length) * 100);
      return {
        id,
        name: cfg?.name || id.toUpperCase(),
        tempC: avgTemp,
        windMs: maxWindMs,
        rainProb,
        color: cfg?.color || '#c2352b',
        isLive: false,
      };
    });

    // Exact same agreement calculation as ModelComparisonSuite
    let score = 100;
    if (hasMultiSource) {
      const scores = multiSourceForecasts
        .map((mf) => mf.sourceComparison?.agreementScore)
        .filter((s): s is number => typeof s === 'number');
      if (scores.length > 0) {
        score = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      }
    }

    const label = !hasMultiSource
      ? 'Single-Model Baseline'
      : score >= 85
        ? 'High Model Agreement'
        : score >= 70
          ? 'Moderate Spread'
          : 'Significant Divergence';

    return {
      models: computedModels,
      agreementScore: score,
      varianceLabel: label,
      isHighSpread: hasMultiSource && score < 75,
    };
  }, [forecasts, multiSourceForecasts, enabledSources, hasMultiSource]);

  if (!forecasts || forecasts.length === 0) return null;

  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--glass-bg)] backdrop-blur-md font-mono text-xs text-[var(--ink)] select-none overflow-hidden',
        className
      )}
    >
      {/* Header Bar */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full px-3 py-1.5 bg-[var(--glass-surface)] hover:bg-[var(--surface-hover)] flex items-center justify-between gap-2.5 cursor-pointer transition-colors text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-2 w-2 shrink-0"
            style={{
              backgroundColor: isHighSpread ? 'var(--accent)' : 'var(--meteo-tail)',
            }}
          />
          <span className="font-medium tracking-[0.06em] uppercase text-[10px] text-[var(--ink)] whitespace-nowrap">
            Model Consensus
          </span>
          <span
            className="px-1.5 py-0.5 border text-[9.5px] tabular-nums shrink-0 whitespace-nowrap font-medium"
            style={{
              borderColor: isHighSpread ? 'var(--accent)' : 'var(--meteo-tail)',
              color: isHighSpread ? 'var(--accent)' : 'var(--meteo-tail)',
            }}
          >
            {agreementScore}%
          </span>
        </div>

        <div className="flex items-center gap-1 text-[var(--muted)] shrink-0">
          <span className="text-[9.5px] uppercase tracking-[0.05em] whitespace-nowrap">
            {isExpanded ? 'Hide' : `${models.length} Models`}
          </span>
          {isExpanded ? (
            <ChevronUp className="h-3.5 w-3.5 text-[var(--ink)]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </div>
      </button>

      {/* Expanded Model Divergence Table */}
      {isExpanded && (
        <div className="p-3 border-t border-[var(--line)] space-y-2.5 text-[11px]">
          <div className="grid grid-cols-4 gap-2 text-[9.5px] text-[var(--muted)] uppercase tracking-[0.05em] border-b border-[var(--line)] pb-1">
            <span>Model</span>
            <span className="text-right">Avg Temp</span>
            <span className="text-right">Max Gust</span>
            <span className="text-right">Rain Risk</span>
          </div>

          <div className="divide-y divide-[var(--line)] tabular-nums">
            {models.map((m) => (
              <div
                key={m.id}
                className="grid grid-cols-4 gap-2 items-center py-1.5 text-[var(--ink)] hover:bg-[var(--surface)] transition-colors px-0.5"
              >
                <div className="flex items-center gap-1.5 truncate">
                  <span
                    className="h-2 w-2 shrink-0"
                    style={{ backgroundColor: m.color }}
                  />
                  <span className="font-medium truncate">{m.name}</span>
                </div>
                <span className="text-right">{formatTemperature(m.tempC, units)}</span>
                <span className="text-right text-[var(--accent)] font-medium">
                  {formatWindSpeed(m.windMs, units)}
                </span>
                <span className="text-right text-[var(--meteo-rain)] font-medium">
                  {m.rainProb}%
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between text-[10px] text-[var(--muted)]">
            <span className="flex items-center gap-1.5">
              {isHighSpread ? (
                <AlertTriangle className="h-3 w-3 text-[var(--accent)]" />
              ) : (
                <CheckCircle2 className="h-3 w-3 text-[var(--meteo-tail)]" />
              )}
              <span>{varianceLabel}</span>
            </span>
            <span className="uppercase tracking-[0.04em]">
              {hasMultiSource ? 'Live Ensemble' : 'Base Sync'}
            </span>
          </div>

          {onOpenComparison && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenComparison();
              }}
              className="mono-btn w-full h-8 text-[10px]"
            >
              <span>Open Model Comparison</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

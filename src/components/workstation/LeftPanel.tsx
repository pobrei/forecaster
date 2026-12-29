"use client";

import React from 'react';
import { ArrowRight, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, AppSettings } from '@/types';
import { WeatherSourcePreferences } from '@/types/weather-sources';
import { GpxDropzone } from './GpxDropzone';
import { ActivityPacePresets } from './ActivityPacePresets';
import { ModelSelectorMatrix } from './ModelSelectorMatrix';
import { playTelemetryChirp } from '@/lib/audio-fx';

interface LeftPanelProps {
  route: Route | null;
  settings: AppSettings;
  preferences: WeatherSourcePreferences;
  onRouteLoaded: (route: Route) => void;
  onResetRoute: () => void;
  onSettingsChange: (settings: AppSettings) => void;
  onPreferencesChange: (prefs: WeatherSourcePreferences) => void;
  onGenerateForecast: () => void;
  isLoading: boolean;
  hasForecasts: boolean;
  onOpenComparison?: () => void;
}

export function LeftPanel({
  route,
  settings,
  preferences,
  onRouteLoaded,
  onResetRoute,
  onSettingsChange,
  onPreferencesChange,
  onGenerateForecast,
  isLoading,
  hasForecasts,
  onOpenComparison,
}: LeftPanelProps) {
  const handleCtaClick = () => {
    playTelemetryChirp();
    onGenerateForecast();
  };

  return (
    <div className="flex flex-col min-h-full text-[var(--ink)]">
      {/* Hairline-divided editorial sections matching portfolio-2026 */}
      <div className="space-y-5 pb-6 flex-1">
        <section className="pb-5 border-b border-[var(--line)]">
          <GpxDropzone
            route={route}
            settings={settings}
            onRouteLoaded={onRouteLoaded}
            onResetRoute={onResetRoute}
            isLoading={isLoading}
          />
        </section>

        <section className="pb-5 border-b border-[var(--line)]">
          <ActivityPacePresets
            settings={settings}
            onSettingsChange={onSettingsChange}
            route={route}
          />
        </section>

        <section className="pb-2">
          <ModelSelectorMatrix
            preferences={preferences}
            onPreferencesChange={onPreferencesChange}
            isLoading={isLoading}
          />
        </section>
      </div>

      {/* Flush Sticky Bottom Action Bar */}
      <div className="-mx-4 px-4 py-3.5 sticky bottom-0 z-10 bg-[var(--bg)] border-t border-[var(--line)] space-y-2">
        <button
          type="button"
          onClick={handleCtaClick}
          disabled={!route || isLoading}
          className={cn(
            'w-full h-10 px-4 font-mono text-[11px] font-medium uppercase tracking-[0.06em] flex items-center justify-center gap-2 border transition-colors cursor-pointer',
            !route
              ? 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] cursor-not-allowed'
              : isLoading
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white cursor-wait'
                : 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] hover:bg-[var(--accent)] hover:border-[var(--accent)] hover:text-white'
          )}
        >
          {isLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Fetching models…</span>
            </>
          ) : hasForecasts ? (
            <>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Update Forecast</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              <span>Generate Forecast</span>
            </>
          )}
        </button>

        {hasForecasts && onOpenComparison && (
          <button
            type="button"
            onClick={onOpenComparison}
            className="w-full h-8 px-3 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] font-mono text-[10.5px] uppercase tracking-[0.05em] text-[var(--ink-soft)] hover:text-[var(--ink)] flex items-center justify-between transition-colors cursor-pointer"
          >
            <span>Compare {preferences.enabledSources.length} Models</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}

        {!route && (
          <p className="font-mono text-[10px] text-[var(--muted)] text-center">
            Drop a .gpx file or pick a sample route above
          </p>
        )}
      </div>
    </div>
  );
}

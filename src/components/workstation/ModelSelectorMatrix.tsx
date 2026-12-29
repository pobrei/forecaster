"use client";

import React from 'react';
import { Check, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  WeatherProviderId,
  WeatherSourcePreferences,
} from '@/types/weather-sources';
import { playTactileClick } from '@/lib/audio-fx';
import { toast } from 'sonner';

interface ModelSelectorMatrixProps {
  preferences: WeatherSourcePreferences;
  onPreferencesChange: (prefs: WeatherSourcePreferences) => void;
  isLoading?: boolean;
  className?: string;
}

const SUPPORTED_MODELS: Array<{
  id: WeatherProviderId;
  name: string;
  agency: string;
  resolution: string;
  color: string;
}> = [
  { id: 'open-meteo', name: 'Best Match', agency: 'Open-Meteo', resolution: '1–11 km', color: '#1f7a4c' },
  { id: 'ecmwf', name: 'ECMWF IFS', agency: 'Europe', resolution: '9 km', color: '#2663a6' },
  { id: 'gfs', name: 'NOAA GFS', agency: 'USA', resolution: '13–25 km', color: '#b45309' },
  { id: 'icon', name: 'DWD ICON', agency: 'Germany', resolution: '7–13 km', color: '#6d28d9' },
  { id: 'meteofrance', name: 'Météo-France', agency: 'AROME', resolution: '2.5 km', color: '#be185d' },
  { id: 'gem', name: 'CMC GEM', agency: 'Canada', resolution: '15 km', color: '#0e7490' },
];

export function ModelSelectorMatrix({
  preferences,
  onPreferencesChange,
  isLoading: _isLoading = false,
  className,
}: ModelSelectorMatrixProps) {
  const handleToggleModel = (id: WeatherProviderId, e?: React.MouseEvent) => {
    e?.stopPropagation();
    playTactileClick();

    const isEnabled = preferences.enabledSources.includes(id);
    if (isEnabled) {
      if (preferences.enabledSources.length <= 1) {
        toast.info('Keep at least one model enabled');
        return;
      }
      const newEnabled = preferences.enabledSources.filter((m) => m !== id);
      const newPrimary =
        preferences.primarySource === id ? newEnabled[0] : preferences.primarySource;
      onPreferencesChange({
        ...preferences,
        enabledSources: newEnabled,
        primarySource: newPrimary,
      });
    } else {
      onPreferencesChange({
        ...preferences,
        enabledSources: [...preferences.enabledSources, id],
      });
    }
  };

  const handleSetPrimary = (id: WeatherProviderId, e: React.MouseEvent) => {
    e.stopPropagation();
    playTactileClick();
    const newEnabled = preferences.enabledSources.includes(id)
      ? preferences.enabledSources
      : [...preferences.enabledSources, id];

    onPreferencesChange({
      ...preferences,
      primarySource: id,
      enabledSources: newEnabled,
    });
    const label = SUPPORTED_MODELS.find((m) => m.id === id)?.name || id;
    toast.success(`Baseline set to ${label}`, { duration: 1500 });
  };

  const handleModeChange = (mode: 'single' | 'comparison' | 'consensus') => {
    playTactileClick();
    onPreferencesChange({ ...preferences, comparisonMode: mode });
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
          <span className="text-[var(--accent)] mr-2">03</span>
          Weather Models
        </h2>
        <span className="font-mono text-[10px] text-[var(--muted)] tabular-nums">
          {preferences.enabledSources.length} / {SUPPORTED_MODELS.length} active
        </span>
      </div>

      {/* Mode Hairline Selector */}
      <div className="grid grid-cols-3 border border-[var(--line-strong)] divide-x divide-[var(--line)] font-mono text-[10px] uppercase tracking-[0.04em]">
        {(
          [
            { id: 'single', label: 'Base' },
            { id: 'comparison', label: 'Compare' },
            { id: 'consensus', label: 'Consensus' },
          ] as const
        ).map((tab) => {
          const active = preferences.comparisonMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeChange(tab.id)}
              className={cn(
                'h-7 transition-colors cursor-pointer',
                active
                  ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
                  : 'bg-transparent text-[var(--ink-soft)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 2-Column Clean Swiss Model Cards */}
      <div className="grid grid-cols-2 gap-1.5">
        {SUPPORTED_MODELS.map((model) => {
          const isEnabled = preferences.enabledSources.includes(model.id);
          const isPrimary = preferences.primarySource === model.id;

          return (
            <div
              key={model.id}
              onClick={() => handleToggleModel(model.id)}
              className={cn(
                'group px-2.5 py-2 border transition-colors cursor-pointer select-none flex flex-col justify-between gap-1.5',
                isEnabled
                  ? 'border-[var(--line-strong)] bg-[var(--surface)]/55 hover:border-[var(--ink)]'
                  : 'border-[var(--line)] bg-transparent opacity-50 hover:opacity-80'
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: model.color }}
                  />
                  <span className="text-[12px] font-medium text-[var(--ink)] truncate">
                    {model.name}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleSetPrimary(model.id, e)}
                  title={isPrimary ? 'Active baseline model' : 'Set as baseline model'}
                  aria-label={`Set ${model.name} as baseline`}
                  className={cn(
                    'p-0.5 transition-colors shrink-0 cursor-pointer',
                    isPrimary
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--ink)]'
                  )}
                >
                  <Star className={cn('h-3 w-3', isPrimary && 'fill-current')} />
                </button>
              </div>

              <div className="flex items-center justify-between font-mono text-[9.5px] text-[var(--muted)]">
                <span className="truncate">
                  {model.agency} · {model.resolution}
                </span>
                <span
                  className={cn(
                    'h-3.5 w-3.5 border inline-flex items-center justify-center shrink-0 ml-1',
                    isEnabled
                      ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                      : 'border-[var(--line-strong)] text-transparent'
                  )}
                >
                  <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  X,
  Trash2,
  Calendar,
  Mountain,
  Wind,
  Thermometer,
  ArrowUpRight,
  RefreshCw,
  Plus,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, WeatherForecast, AppSettings } from '@/types';
import { formatDistance, formatTemperature, formatWindSpeed, formatElevation } from '@/lib/format';
import { playTactileClick, playTelemetryChirp } from '@/lib/audio-fx';
import { toast } from 'sonner';

export interface SavedExpeditionSummary {
  id: string;
  name: string;
  description?: string;
  stats: {
    totalDistance: number;
    totalElevationGain?: number;
    estimatedDuration?: number;
    pointsCount?: number;
    pointCount?: number;
    forecastPointCount?: number;
    minTemp?: number;
    maxTemp?: number;
    maxWind?: number;
  };
  createdAt?: string;
  updatedAt?: string;
  savedAt?: string;
}

export interface FullSavedExpedition extends SavedExpeditionSummary {
  route: Route;
  forecasts: WeatherForecast[];
  settings?: AppSettings;
}

interface AtlasArchiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeRoute: Route | null;
  units?: 'metric' | 'imperial';
  onLoadExpedition: (expedition: {
    route: Route;
    forecasts: WeatherForecast[];
    settings?: AppSettings;
  }) => void;
  onSaveCurrentRoute?: () => Promise<void> | void;
  isSavingCurrent?: boolean;
}

function reviveExpeditionDates(full: FullSavedExpedition): {
  route: Route;
  forecasts: WeatherForecast[];
  settings?: AppSettings;
} {
  const revivedRoute: Route = {
    ...full.route,
    points: (full.route?.points || []).map((p) => ({
      ...p,
      estimatedTime: p.estimatedTime ? new Date(p.estimatedTime) : undefined,
    })),
  };

  const revivedForecasts: WeatherForecast[] = (full.forecasts || []).map((f) => ({
    ...f,
    routePoint: {
      ...f.routePoint,
      estimatedTime: f.routePoint?.estimatedTime ? new Date(f.routePoint.estimatedTime) : undefined,
    },
  }));

  let revivedSettings: AppSettings | undefined;
  if (full.settings) {
    const parsedStart = new Date(full.settings.startTime);
    revivedSettings = {
      ...full.settings,
      startTime: isNaN(parsedStart.getTime())
        ? new Date(Date.now() + 60 * 60 * 1000)
        : parsedStart,
      units: full.settings.units === 'imperial' ? 'imperial' : 'metric',
      timezone: full.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  }

  return {
    route: revivedRoute,
    forecasts: revivedForecasts,
    settings: revivedSettings,
  };
}

export function AtlasArchiveModal({
  isOpen,
  onClose,
  activeRoute,
  units = 'metric',
  onLoadExpedition,
  onSaveCurrentRoute,
  isSavingCurrent = false,
}: AtlasArchiveModalProps) {
  const [expeditions, setExpeditions] = useState<SavedExpeditionSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingExpeditionId, setLoadingExpeditionId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchExpeditions = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/expeditions');
      const data = await res.json();
      if (data.success && Array.isArray(data.expeditions)) {
        setExpeditions(data.expeditions);
      }
    } catch (err) {
      console.error('Failed to load expeditions from Atlas:', err);
      toast.error('Could not retrieve saved routes from archive');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchExpeditions();
    }
  }, [isOpen, fetchExpeditions]);

  const handleArchiveAndRefresh = async () => {
    if (!onSaveCurrentRoute) return;
    await onSaveCurrentRoute();
    await fetchExpeditions();
  };

  const handleLoad = async (id: string, name: string) => {
    setLoadingExpeditionId(id);
    playTactileClick();
    try {
      toast.loading(`Loading "${name}"...`, { id: 'load-exp' });
      const res = await fetch(`/api/expeditions/${id}`);
      const data = await res.json();
      if (!res.ok || !data.success || !data.expedition) {
        throw new Error(data.error || 'Failed to load saved route');
      }

      const full: FullSavedExpedition = data.expedition;
      playTelemetryChirp();
      onLoadExpedition(reviveExpeditionDates(full));

      toast.dismiss('load-exp');
      toast.success(`Loaded "${full.name}"`);
      onClose();
    } catch (err) {
      toast.dismiss('load-exp');
      toast.error(err instanceof Error ? err.message : 'Error loading saved route');
    } finally {
      setLoadingExpeditionId(null);
    }
  };

  const handleDelete = async (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete "${name}" from archive?`)) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/expeditions/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete');
      }
      setExpeditions((prev) => prev.filter((exp) => exp.id !== id));
      toast.success(`Removed "${name}" from archive`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeletingId(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] bg-[var(--bg)] border border-[var(--line-strong)] shadow-2xl flex flex-col overflow-hidden text-[var(--ink)] stage-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--line-strong)] bg-[var(--surface)]/60">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 bg-[var(--accent)]" />
              <h2 className="font-mono text-[11px] font-medium tracking-[0.07em] uppercase text-[var(--ink)]">
                Saved Route Archive
              </h2>
              <span className="font-mono text-[10px] px-1.5 py-0.5 border border-[var(--line-strong)] text-[var(--muted)] tabular-nums">
                {expeditions.length} saved
              </span>
            </div>
            <p className="text-[12px] text-[var(--muted)] mt-0.5">
              Restore archived GPX tracks, settings, and weather snapshots
            </p>
          </div>

          <div className="flex items-center border border-[var(--line-strong)]">
            <button
              type="button"
              onClick={fetchExpeditions}
              disabled={isLoading}
              title="Refresh archive"
              className="h-8 w-8 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isLoading && 'animate-spin text-[var(--accent)]')} />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close Archive"
              className="h-8 w-8 inline-flex items-center justify-center border-l border-[var(--line)] text-[var(--ink-soft)] hover:text-[var(--accent)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Save Active Route Bar */}
        {activeRoute && onSaveCurrentRoute && (
          <div className="px-5 py-2.5 bg-[var(--surface)]/40 border-b border-[var(--line)] flex items-center justify-between gap-3">
            <div className="text-[12px] text-[var(--muted)] truncate">
              Active:{' '}
              <strong className="text-[var(--ink)] font-medium">{activeRoute.name}</strong>{' '}
              <span className="font-mono text-[11px]">
                ({formatDistance(activeRoute.totalDistance, units)})
              </span>
            </div>

            <button
              type="button"
              onClick={handleArchiveAndRefresh}
              disabled={isSavingCurrent}
              className="mono-btn mono-btn-primary h-8 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isSavingCurrent ? 'Saving…' : 'Save Current'}</span>
            </button>
          </div>
        )}

        {/* Saved Routes List */}
        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
          {isLoading && expeditions.length === 0 ? (
            <div className="py-16 text-center text-[var(--muted)] font-mono text-xs space-y-2.5">
              <RefreshCw className="h-6 w-6 mx-auto animate-spin text-[var(--accent)]" />
              <p className="uppercase tracking-[0.06em]">Loading archive…</p>
            </div>
          ) : expeditions.length === 0 ? (
            <div className="py-14 text-center border border-dashed border-[var(--line-strong)] p-6 space-y-2">
              <Database className="h-7 w-7 mx-auto text-[var(--muted)] opacity-50" />
              <p className="font-medium text-sm text-[var(--ink)]">No routes archived yet</p>
              <p className="max-w-sm mx-auto text-[12.5px] text-[var(--muted)]">
                Load a GPX route, generate its weather forecast, and click Save to store it here.
              </p>
            </div>
          ) : (
            <div className="border border-[var(--line-strong)] divide-y divide-[var(--line)]">
              {expeditions.map((exp) => {
                const rawTimestamp = exp.updatedAt || exp.createdAt || exp.savedAt;
                const parsedDate = rawTimestamp ? new Date(rawTimestamp) : null;
                const dateStr =
                  parsedDate && !isNaN(parsedDate.getTime())
                    ? parsedDate.toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })
                    : 'Recent';

                const isItemLoading = loadingExpeditionId === exp.id;
                const isItemDeleting = deletingId === exp.id;

                return (
                  <div
                    key={exp.id}
                    onClick={() => handleLoad(exp.id, exp.name)}
                    className={cn(
                      'group px-4 py-3.5 bg-[var(--bg)] hover:bg-[var(--surface)] transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                      isItemLoading && 'opacity-65 pointer-events-none'
                    )}
                  >
                    <div className="space-y-1 flex-1 min-w-0">
                      <div className="text-[14px] font-medium text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors truncate">
                        {exp.name}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
                        <span className="inline-flex items-center gap-1 text-[var(--ink)]">
                          <Mountain className="h-3 w-3 text-[var(--accent)]" />
                          {formatDistance(exp.stats.totalDistance, units)}
                          {exp.stats.totalElevationGain
                            ? ` · +${formatElevation(exp.stats.totalElevationGain, units)}`
                            : ''}
                        </span>

                        {exp.stats.minTemp !== undefined && exp.stats.maxTemp !== undefined && (
                          <span className="inline-flex items-center gap-1">
                            <Thermometer className="h-3 w-3" />
                            {formatTemperature(exp.stats.minTemp, units)}–
                            {formatTemperature(exp.stats.maxTemp, units)}
                          </span>
                        )}

                        {exp.stats.maxWind !== undefined && exp.stats.maxWind > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Wind className="h-3 w-3" />
                            Max {formatWindSpeed(exp.stats.maxWind, units)}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {dateStr}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={(e) => handleDelete(exp.id, exp.name, e)}
                        disabled={isItemDeleting}
                        title="Delete archived route"
                        className="h-8 w-8 inline-flex items-center justify-center border border-[var(--line-strong)] text-[var(--muted)] hover:text-[var(--accent)] hover:border-[var(--accent)] transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isItemLoading}
                        className="mono-btn h-8 group-hover:bg-[var(--ink)] group-hover:text-[var(--bg)] group-hover:border-[var(--ink)]"
                      >
                        <span>{isItemLoading ? 'Loading…' : 'Load'}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-[var(--surface)]/60 border-t border-[var(--line)] flex items-center justify-between font-mono text-[10px] text-[var(--muted)] uppercase tracking-[0.05em]">
          <span>Storage: MongoDB Atlas</span>
          <span>Collection: saved_expeditions</span>
        </div>
      </div>
    </div>
  );
}

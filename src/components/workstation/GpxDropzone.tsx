"use client";

import React, { useState, useRef, useCallback } from 'react';
import { Upload, RotateCcw, ChevronDown, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, AppSettings } from '@/types';
import { playTactileClick, playTelemetryChirp } from '@/lib/audio-fx';
import { SAMPLE_EXPEDITIONS, createAlpine45KmSampleRoute } from '@/lib/sample-routes';
import { calculateEstimatedDurationHours } from '@/lib/route-pacing';
import { formatDistance, formatElevation, formatDuration } from '@/lib/format';
import { toast } from 'sonner';

interface GpxDropzoneProps {
  route: Route | null;
  settings?: AppSettings;
  onRouteLoaded: (route: Route) => void;
  onResetRoute?: () => void;
  isLoading?: boolean;
  className?: string;
}

export function GpxDropzone({
  route,
  settings,
  onRouteLoaded,
  onResetRoute,
  isLoading = false,
  className,
}: GpxDropzoneProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const units = settings?.units || 'metric';

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const processGpxFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.gpx')) {
        toast.error('Please upload a valid .gpx file');
        return;
      }

      setIsProcessing(true);
      playTelemetryChirp();
      toast.loading(`Parsing ${file.name}…`, { id: 'gpx-upload' });

      try {
        const formData = new FormData();
        formData.append('gpx', file);

        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        const json = await res.json();
        if (!res.ok || !json.success || !json.data?.route) {
          throw new Error(json.error || 'Failed to parse GPX route');
        }

        toast.dismiss('gpx-upload');
        toast.success(`Loaded ${json.data.route.name}`, {
          description: `${json.data.route.totalDistance.toFixed(1)} km · ${json.data.route.points.length} pts`,
        });

        onRouteLoaded(json.data.route);
      } catch (err) {
        toast.dismiss('gpx-upload');
        console.error('GPX Ingestion Error:', err);
        toast.error(err instanceof Error ? err.message : 'Error processing GPX file');
      } finally {
        setIsProcessing(false);
      }
    },
    [onRouteLoaded]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const files = e.dataTransfer.files;
      if (files && files.length > 0) {
        processGpxFile(files[0]);
      }
    },
    [processGpxFile]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processGpxFile(files[0]);
    }
    e.target.value = '';
  };

  const handleLoadAlpine45 = () => {
    playTactileClick();
    const sample = createAlpine45KmSampleRoute();
    toast.success('Loaded Swiss Alps Klausen Pass (45 km)');
    onRouteLoaded(sample);
  };

  const handleSelectPreset = (presetId: string) => {
    playTactileClick();
    setShowPresetMenu(false);
    const preset = SAMPLE_EXPEDITIONS.find((p) => p.id === presetId);
    if (preset) {
      toast.success(`Loaded ${preset.title}`);
      onRouteLoaded(preset.route);
    }
  };

  const liveDuration =
    route && settings && settings.averageSpeed > 0
      ? formatDuration(
          calculateEstimatedDurationHours(
            route.totalDistance,
            settings.averageSpeed,
            route.totalElevationGain || 0,
            Boolean(settings.climbAdjusted)
          )
        )
      : route?.estimatedDuration
        ? `${route.estimatedDuration.toFixed(1)}h`
        : '—';

  return (
    <div className={cn('space-y-3', className)}>
      {/* Numbered Section Head */}
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
          <span className="text-[var(--accent)] mr-2">01</span>
          Route · GPX
        </h2>

        {route && (
          <span className="font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--meteo-tail)]">
            ● Loaded
          </span>
        )}
      </div>

      {!route ? (
        <div className="space-y-2.5">
          <div
            onDragEnter={handleDragEnter}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'group border border-dashed p-5 text-center cursor-pointer transition-colors select-none',
              isDragOver
                ? 'border-[var(--accent)] bg-[var(--surface-hover)]'
                : 'border-[var(--line-strong)] hover:border-[var(--ink)] bg-[var(--surface)]/55 hover:bg-[var(--surface)]'
            )}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".gpx,application/gpx+xml"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-col items-center gap-2">
              <Upload
                className={cn(
                  'h-4 w-4 transition-colors',
                  isDragOver
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--muted)] group-hover:text-[var(--ink)]'
                )}
              />
              <div>
                <p className="text-[13px] font-medium text-[var(--ink)]">
                  {isDragOver ? 'Release to load GPX' : 'Drop GPX file or click to browse'}
                </p>
                <p className="font-mono text-[10px] text-[var(--muted)] mt-0.5">
                  WGS84 Track or Route (.gpx) · Max 4 MB
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-stretch gap-1.5">
            <button
              type="button"
              onClick={handleLoadAlpine45}
              disabled={isLoading || isProcessing}
              className="flex-1 h-8 px-2.5 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink)] flex items-center justify-between transition-colors cursor-pointer disabled:opacity-45"
            >
              <span className="truncate">Load Sample (Alpine 45km)</span>
              <ArrowRight className="h-3 w-3 shrink-0 ml-1 text-[var(--accent)]" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowPresetMenu(!showPresetMenu)}
                title="More sample routes"
                aria-label="More sample routes"
                aria-expanded={showPresetMenu}
                className="h-8 w-8 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] text-[var(--ink)] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronDown
                  className={cn('h-3.5 w-3.5 transition-transform', showPresetMenu && 'rotate-180')}
                />
              </button>

              {showPresetMenu && (
                <div className="absolute right-0 top-full mt-1 w-64 border border-[var(--line-strong)] bg-[var(--bg)] shadow-xl z-50 divide-y divide-[var(--line)]">
                  <div className="px-2.5 py-1.5 font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--muted)] bg-[var(--surface)]">
                    Sample Routes
                  </div>
                  {SAMPLE_EXPEDITIONS.map((exp) => (
                    <button
                      key={exp.id}
                      type="button"
                      onClick={() => handleSelectPreset(exp.id)}
                      className="w-full text-left px-2.5 py-2 hover:bg-[var(--surface)] transition-colors flex items-baseline justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium text-[var(--ink)] truncate">
                          {exp.title}
                        </div>
                        <div className="font-mono text-[10px] text-[var(--muted)] truncate">
                          {exp.region}
                        </div>
                      </div>
                      <span className="font-mono text-[10.5px] text-[var(--accent)] font-medium shrink-0 tabular-nums">
                        {exp.distanceKm} km
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Loaded Route Monograph Spec Block (mirrors portfolio-2026 .route-card) */
        <div className="border border-[var(--line-strong)] bg-[var(--surface)]/50 p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--muted)]">
                Active Track
              </div>
              <h3
                className="font-sans font-medium text-[14px] text-[var(--ink)] truncate mt-0.5 tracking-[-0.01em]"
                title={route.name}
              >
                {route.name}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => {
                playTactileClick();
                onResetRoute?.();
              }}
              title="Replace or clear route"
              aria-label="Clear route"
              className="p-1 text-[var(--muted)] hover:text-[var(--accent)] transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 py-2 border-y border-[var(--line)] font-mono tabular-nums">
            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.05em] text-[var(--muted)]">
                Dist
              </span>
              <span className="text-[12.5px] font-medium text-[var(--ink)]">
                {formatDistance(route.totalDistance, units)}
              </span>
            </div>

            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.05em] text-[var(--muted)]">
                Climb
              </span>
              <span className="text-[12.5px] font-medium text-[var(--ink)]">
                {route.totalElevationGain
                  ? `+${formatElevation(route.totalElevationGain, units)}`
                  : '—'}
              </span>
            </div>

            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.05em] text-[var(--muted)]">
                Points
              </span>
              <span className="text-[12.5px] font-medium text-[var(--ink)]">
                {route.points.length}
              </span>
            </div>

            <div>
              <span className="block text-[9.5px] uppercase tracking-[0.05em] text-[var(--muted)]">
                Est. Time
              </span>
              <span className="text-[12.5px] font-medium text-[var(--accent)]">
                {liveDuration}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer underline underline-offset-4"
            >
              Upload another GPX
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".gpx,application/gpx+xml"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => setShowPresetMenu(!showPresetMenu)}
              className="font-mono text-[10px] uppercase tracking-[0.05em] text-[var(--muted)] hover:text-[var(--accent)] transition-colors cursor-pointer inline-flex items-center gap-1"
            >
              <span>Presets</span>
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>

          {showPresetMenu && (
            <div className="border-t border-[var(--line)] pt-2 space-y-1">
              {SAMPLE_EXPEDITIONS.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  onClick={() => handleSelectPreset(exp.id)}
                  className="w-full text-left px-2 py-1.5 hover:bg-[var(--surface-hover)] transition-colors flex items-baseline justify-between gap-2 cursor-pointer"
                >
                  <span className="text-[12px] text-[var(--ink)] truncate">{exp.title}</span>
                  <span className="font-mono text-[10px] text-[var(--accent)] shrink-0 tabular-nums">
                    {exp.distanceKm} km
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

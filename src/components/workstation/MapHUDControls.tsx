"use client";

import React from 'react';
import {
  Layers,
  Wind,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { playTactileClick } from '@/lib/audio-fx';
import type { RouteColorMode } from '@/components/features/WeatherMap';

interface MapHUDControlsProps {
  windVectorsActive: boolean;
  onToggleWindVectors: () => void;
  cloudsActive: boolean;
  onToggleClouds: () => void;
  routeColorMode?: RouteColorMode;
  onRouteColorModeChange?: (mode: RouteColorMode) => void;
  hasForecasts?: boolean;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onResetView?: () => void;
  className?: string;
}

export function MapHUDControls({
  windVectorsActive,
  onToggleWindVectors,
  cloudsActive,
  onToggleClouds,
  routeColorMode = 'track',
  onRouteColorModeChange,
  hasForecasts = false,
  onZoomIn,
  onZoomOut,
  onResetView,
  className,
}: MapHUDControlsProps) {
  return (
    <div className={cn('flex flex-col items-end gap-1.5 font-mono text-xs select-none', className)}>
      {/* 1. Floating Layer Toggle Cluster */}
      <div className="flex flex-wrap items-center justify-end bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--line-strong)]">
        <button
          type="button"
          onClick={() => {
            playTactileClick();
            onToggleWindVectors();
          }}
          title={windVectorsActive ? 'Disable Wind Vectors' : 'Enable Wind Vectors'}
          className={cn(
            'h-7 px-2.5 flex items-center gap-1.5 transition-colors text-[10px] tracking-[0.06em] uppercase cursor-pointer',
            windVectorsActive
              ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
              : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
          )}
        >
          <Wind className="h-3 w-3" />
          <span>VECTORS</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTactileClick();
            onToggleClouds();
          }}
          title={cloudsActive ? 'Disable Cloud Meters' : 'Enable Cloud Meters'}
          className={cn(
            'h-7 px-2.5 flex items-center gap-1.5 border-l border-[var(--line)] transition-colors text-[10px] tracking-[0.06em] uppercase cursor-pointer',
            cloudsActive
              ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
              : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
          )}
        >
          <Layers className="h-3 w-3" />
          <span>CLOUDS</span>
        </button>

        {/* Route Polyline Weather Gradient Selector */}
        {onRouteColorModeChange && hasForecasts && (
          <div className="flex items-center border-l border-[var(--line-strong)]">
            {(['track', 'wind', 'temp'] as RouteColorMode[]).map((mode, idx) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  playTactileClick();
                  onRouteColorModeChange(mode);
                }}
                title={
                  mode === 'wind'
                    ? 'Color route by Headwind / Crosswind / Tailwind'
                    : mode === 'temp'
                      ? 'Color route by Temperature gradient'
                      : 'Standard solid route track'
                }
                className={cn(
                  'h-7 px-2 text-[9.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer',
                  idx > 0 && 'border-l border-[var(--line)]',
                  routeColorMode === mode
                    ? 'bg-[var(--accent)] text-white font-medium'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
                )}
              >
                {mode === 'track' ? 'LINE' : mode === 'wind' ? 'WIND' : 'TEMP'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 2. Optional Map Navigation Controls */}
      {(onZoomIn || onZoomOut || onResetView) && (
        <div className="flex flex-col bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--line-strong)]">
          {onZoomIn && (
            <button
              type="button"
              onClick={() => {
                playTactileClick();
                onZoomIn();
              }}
              title="Zoom In"
              className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          )}

          {onZoomOut && (
            <button
              type="button"
              onClick={() => {
                playTactileClick();
                onZoomOut();
              }}
              title="Zoom Out"
              className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-t border-[var(--line)] transition-colors cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
          )}

          {onResetView && (
            <button
              type="button"
              onClick={() => {
                playTactileClick();
                onResetView();
              }}
              title="Recenter Map on Route"
              className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--accent)] hover:bg-[var(--surface)] border-t border-[var(--line)] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

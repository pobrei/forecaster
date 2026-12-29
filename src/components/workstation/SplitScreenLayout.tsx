"use client";

import React, { useState, useEffect } from 'react';
import {
  Map as MapIcon,
  BarChart3,
  Sliders,
  Download,
  RotateCcw,
  Volume2,
  VolumeX,
  Database,
  Scale,
  ArrowUpLeft,
  Bookmark,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Route, WeatherForecast } from '@/types';
import { formatDistance, formatElevation } from '@/lib/format';
import { isAudioMuted, setAudioMuted, playTactileClick } from '@/lib/audio-fx';
import { usePaperTheme } from '@/components/providers/ThemeProvider';
import { toast } from 'sonner';

export type WorkstationStage = 'radar' | 'telemetry' | 'comparison' | 'export';
export type MobileTab = 'parameters' | 'map' | 'comparison' | 'telemetry' | 'dispatch';

interface SplitScreenLayoutProps {
  leftPanel: React.ReactNode;
  mapStage: React.ReactNode;
  telemetryStage?: React.ReactNode;
  comparisonStage?: React.ReactNode;
  exportStage?: React.ReactNode;
  route: Route | null;
  forecasts: WeatherForecast[];
  units?: 'metric' | 'imperial';
  onToggleUnits?: () => void;
  onResetRoute?: () => void;
  onSaveExpedition?: () => void;
  onOpenArchive?: () => void;
  isSavingExpedition?: boolean;
  activeStage?: WorkstationStage;
  onStageChange?: (stage: WorkstationStage) => void;
  activeMobileTab?: MobileTab;
  onMobileTabChange?: (tab: MobileTab) => void;
}

const PORTFOLIO_URL =
  process.env.NEXT_PUBLIC_PORTFOLIO_URL || 'https://filippsh.pages.dev';

const STAGE_ITEMS: Array<{ id: WorkstationStage; num: string; label: string; ariaLabel: string }> = [
  { id: 'radar', num: '01', label: 'Map', ariaLabel: 'Map & Route' },
  { id: 'telemetry', num: '02', label: 'Telemetry', ariaLabel: 'Telemetry' },
  { id: 'comparison', num: '03', label: 'Models', ariaLabel: 'Model Comparison' },
  { id: 'export', num: '04', label: 'Export', ariaLabel: 'Export Dossier' },
];

export function SplitScreenLayout({
  leftPanel,
  mapStage,
  telemetryStage,
  comparisonStage,
  exportStage,
  route,
  forecasts: _forecasts,
  units = 'metric',
  onToggleUnits,
  onResetRoute,
  onSaveExpedition,
  onOpenArchive,
  isSavingExpedition = false,
  activeStage: externalStage,
  onStageChange,
  activeMobileTab: externalTab,
  onMobileTabChange,
}: SplitScreenLayoutProps) {
  const [internalStage, setInternalStage] = useState<WorkstationStage>('radar');
  const [internalTab, setInternalTab] = useState<MobileTab>('parameters');
  const [muted, setMuted] = useState(true);
  const { scheme, toggleScheme } = usePaperTheme();

  const currentStage = externalStage ?? internalStage;
  const activeTab = externalTab ?? internalTab;

  const handleStageChange = (stage: WorkstationStage) => {
    playTactileClick();
    if (onStageChange) {
      onStageChange(stage);
    } else {
      setInternalStage(stage);
    }
  };

  const handleTabChange = (tab: MobileTab) => {
    playTactileClick();
    if (onMobileTabChange) {
      onMobileTabChange(tab);
    } else {
      setInternalTab(tab);
    }

    if (tab === 'comparison') {
      handleStageChange('comparison');
    } else if (tab === 'dispatch') {
      handleStageChange('export');
    } else if (tab === 'telemetry') {
      handleStageChange('telemetry');
    } else {
      handleStageChange('radar');
    }
  };

  useEffect(() => {
    setMuted(isAudioMuted());
    const handleAudioToggle = (e: Event) => {
      const customEvent = e as CustomEvent<{ muted: boolean }>;
      setMuted(customEvent.detail.muted);
    };
    window.addEventListener('forecaster-audio-toggle', handleAudioToggle);
    return () => window.removeEventListener('forecaster-audio-toggle', handleAudioToggle);
  }, []);

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setAudioMuted(next);
    toast.info(next ? 'Sound muted' : 'Sound enabled', { duration: 1400 });
  };

  const handleReset = () => {
    playTactileClick();
    onResetRoute?.();
  };

  const handleUnitsClick = () => {
    playTactileClick();
    onToggleUnits?.();
  };

  const handleThemeToggle = () => {
    playTactileClick();
    toggleScheme();
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[var(--bg)] text-[var(--ink)] font-sans antialiased">
      {/* ===================================================================== */}
      {/* 1. MONOGRAPH EDITORIAL HEADER BAR                                     */}
      {/* ===================================================================== */}
      <header className="h-12 shrink-0 border-b border-[var(--line)] bg-[var(--bg)] px-3 sm:px-5 flex items-center justify-between gap-3 z-40">
        {/* Left: Wordmark + Portfolio Return + Active Route Spec */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-baseline gap-2.5 shrink-0">
            <a
              href={PORTFOLIO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Back to filippsh portfolio"
              className="hidden sm:inline-flex items-center gap-1 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--muted)] hover:text-[var(--accent)] transition-colors"
            >
              <ArrowUpLeft className="h-3 w-3" />
              <span>filippsh</span>
            </a>
            <span className="hidden sm:inline text-[var(--line-strong)]">/</span>
            <span className="font-sans font-semibold tracking-[-0.025em] text-[15px] text-[var(--ink)]">
              Forecaster<span className="text-[var(--accent)]">.</span>
            </span>
          </div>

          {route && (
            <div className="hidden xl:flex items-center gap-2 border-l border-[var(--line)] pl-3 font-mono text-[10.5px] text-[var(--muted)] tabular-nums min-w-0">
              <span className="text-[var(--ink)] font-medium truncate max-w-[180px]" title={route.name}>
                {route.name}
              </span>
              <span>·</span>
              <span>{formatDistance(route.totalDistance, units)}</span>
              {route.totalElevationGain ? (
                <>
                  <span>·</span>
                  <span>+{formatElevation(route.totalElevationGain, units)}</span>
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* Center: Numbered Swiss Index Stage Navigation */}
        <nav aria-label="Workstation views" className="hidden md:flex items-center h-full gap-1 lg:gap-2">
          {STAGE_ITEMS.map((item) => {
            const isActive = currentStage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.ariaLabel}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleStageChange(item.id)}
                className={cn(
                  'relative h-full px-2.5 lg:px-3 inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.05em] transition-colors cursor-pointer',
                  isActive
                    ? 'text-[var(--ink)] font-medium'
                    : 'text-[var(--muted)] hover:text-[var(--ink)]'
                )}
              >
                <span
                  className={cn(
                    'text-[10px] tabular-nums transition-colors',
                    isActive ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
                  )}
                >
                  {item.num}
                </span>
                <span>{item.label}</span>
                {isActive && (
                  <span className="absolute inset-x-2 bottom-0 h-[2px] bg-[var(--accent)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Units, Paper Theme Toggle, Archive, Save, Reset, Sound */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleUnits && (
            <button
              type="button"
              onClick={handleUnitsClick}
              title={`Switch to ${units === 'metric' ? 'Imperial (°F, mph, mi)' : 'Metric (°C, km/h, km)'}`}
              aria-label="Toggle measurement units"
              className="h-7 px-2 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-soft)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              {units === 'metric' ? '°C · km' : '°F · mi'}
            </button>
          )}

          {/* 2-State Light / Dark Paper Toggle matching portfolio-2026 */}
          <button
            type="button"
            onClick={handleThemeToggle}
            title={scheme === 'dark' ? 'Switch to Light Paper' : 'Switch to Dark Paper'}
            aria-label="Toggle color theme"
            className="h-7 px-2 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-soft)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <span aria-hidden="true" className="text-[10px]">
              {scheme === 'dark' ? '○' : '●'}
            </span>
            <span className="hidden sm:inline">
              {scheme === 'dark' ? 'Light' : 'Dark'}
            </span>
          </button>

          {onOpenArchive && (
            <button
              type="button"
              onClick={onOpenArchive}
              aria-label="Archive"
              title="Browse saved routes in archive"
              className="h-7 px-2 border border-[var(--line-strong)] hover:border-[var(--ink)] hover:bg-[var(--surface)] font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink-soft)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Database className="h-3 w-3" />
              <span className="hidden sm:inline">Archive</span>
            </button>
          )}

          {route && onSaveExpedition && (
            <button
              type="button"
              onClick={onSaveExpedition}
              disabled={isSavingExpedition}
              title="Save current route and forecast"
              className="h-7 px-2 border border-[var(--line-strong)] hover:border-[var(--accent)] hover:text-[var(--accent)] font-mono text-[10.5px] uppercase tracking-[0.04em] text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
            >
              <Bookmark className="h-3 w-3" />
              <span className="hidden sm:inline">{isSavingExpedition ? 'Saving…' : 'Save'}</span>
            </button>
          )}

          {route && (
            <button
              type="button"
              onClick={handleReset}
              title="Clear current route"
              aria-label="Clear current route"
              className="h-7 w-7 inline-flex items-center justify-center border border-transparent hover:border-[var(--line-strong)] hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleSound}
            title={muted ? 'Unmute audio' : 'Mute audio'}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="h-7 w-7 inline-flex items-center justify-center border border-transparent hover:border-[var(--line-strong)] hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* ===================================================================== */}
      {/* 2. WORKSTATION STAGES                                                 */}
      {/* ===================================================================== */}
      {currentStage === 'telemetry' ? (
        <div className="flex-1 min-h-0 relative overflow-hidden stage-enter">
          {telemetryStage}
        </div>
      ) : currentStage === 'comparison' ? (
        <div className="flex-1 min-h-0 relative overflow-hidden stage-enter">
          {comparisonStage}
        </div>
      ) : currentStage === 'export' ? (
        <div className="flex-1 min-h-0 relative overflow-hidden stage-enter">
          {exportStage}
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row relative overflow-hidden">
          {/* Sticky Editorial Left Rail */}
          <aside
            aria-label="Route parameters"
            className={cn(
              'w-full lg:w-[376px] xl:w-[400px] shrink-0 h-full bg-[var(--bg)] border-r border-[var(--line)] flex flex-col z-20 overflow-hidden',
              activeTab === 'parameters' ? 'flex' : 'hidden lg:flex'
            )}
          >
            <div className="flex-1 overflow-y-auto px-4 pt-4 pb-0 custom-scrollbar">
              {leftPanel}
            </div>
          </aside>

          {/* Fluid Map & Elevation Stage */}
          <main
            className={cn(
              'flex-1 h-full min-w-0 flex flex-col relative overflow-hidden bg-[var(--surface)]',
              activeTab !== 'parameters' ? 'flex' : 'hidden lg:flex'
            )}
          >
            <div className="flex-1 min-h-0 relative w-full h-full overflow-hidden flex flex-col">
              {mapStage}
            </div>
          </main>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. MOBILE BOTTOM NAVIGATION                                           */}
      {/* ===================================================================== */}
      <nav
        aria-label="Mobile views"
        className="lg:hidden shrink-0 min-h-14 border-t border-[var(--line)] bg-[var(--bg)] px-1 py-1 pb-[max(0.35rem,env(safe-area-inset-bottom))] flex items-center justify-around z-50"
      >
        {(
          [
            { id: 'parameters', label: 'Setup', icon: Sliders },
            { id: 'map', label: 'Map', icon: MapIcon },
            { id: 'telemetry', label: 'Data', icon: BarChart3 },
            { id: 'comparison', label: 'Models', icon: Scale },
            { id: 'dispatch', label: 'Export', icon: Download },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleTabChange(tab.id)}
              className={cn(
                'relative flex flex-col items-center justify-center gap-1 flex-1 py-1.5 font-mono text-[10px] uppercase tracking-[0.04em] transition-colors cursor-pointer',
                isActive ? 'text-[var(--ink)] font-medium' : 'text-[var(--muted)]'
              )}
            >
              {isActive && (
                <span className="absolute top-0 inset-x-3 h-[2px] bg-[var(--accent)]" />
              )}
              <Icon className={cn('h-4 w-4', isActive && 'text-[var(--accent)]')} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

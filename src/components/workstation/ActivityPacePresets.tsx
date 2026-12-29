"use client";

import React, { useState, useEffect } from 'react';
import { Plus, Minus, Mountain } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AppSettings, Route } from '@/types';
import { ROUTE_CONFIG } from '@/lib/constants';
import { calculateEstimatedDurationHours } from '@/lib/route-pacing';
import { formatTime } from '@/lib/format';
import { playTactileClick } from '@/lib/audio-fx';

interface ActivityPacePresetsProps {
  settings: AppSettings;
  onSettingsChange: (newSettings: AppSettings) => void;
  route?: Route | null;
  className?: string;
}

interface ActivityProfile {
  id: string;
  name: string;
  speedKmH: number;
}

const ACTIVITY_PROFILES: ActivityProfile[] = [
  { id: 'hiking', name: 'Alpine Hiking', speedKmH: 4.5 },
  { id: 'running', name: 'Trail Running', speedKmH: 9.0 },
  { id: 'gravel', name: 'Gravel / MTB', speedKmH: 15.0 },
  { id: 'road', name: 'Road Cycling', speedKmH: 26.0 },
];

const METRIC_INTERVAL_PRESETS = [
  { label: '2k', km: 2 },
  { label: '5k', km: 5 },
  { label: '10k', km: 10 },
  { label: '15k', km: 15 },
  { label: '25k', km: 25 },
];

const IMPERIAL_INTERVAL_PRESETS = [
  { label: '1mi', km: 2 },
  { label: '3mi', km: 5 },
  { label: '6mi', km: 10 },
  { label: '10mi', km: 16 },
  { label: '15mi', km: 24 },
];

const KM_TO_MI = 0.621371;
const MI_TO_KM = 1.609344;

export function ActivityPacePresets({
  settings,
  onSettingsChange,
  route,
  className,
}: ActivityPacePresetsProps) {
  const isImperial = settings.units === 'imperial';
  const speedUnit = isImperial ? 'mph' : 'km/h';
  const distUnit = isImperial ? 'mi' : 'km';

  const toDisplaySpeed = (kmh: number) =>
    isImperial ? Math.round(kmh * KM_TO_MI * 10) / 10 : Math.round(kmh * 10) / 10;
  const toMetricSpeed = (val: number) =>
    isImperial ? Math.round(val * MI_TO_KM * 10) / 10 : Math.round(val * 10) / 10;

  const toDisplayInterval = (km: number) =>
    isImperial ? Math.max(1, Math.round(km * KM_TO_MI)) : Math.round(km);
  const toMetricInterval = (val: number) =>
    isImperial ? Math.round(val * MI_TO_KM) : Math.round(val);

  const [speedInput, setSpeedInput] = useState<string>(
    toDisplaySpeed(settings.averageSpeed).toString()
  );
  const [intervalInput, setIntervalInput] = useState<string>(
    toDisplayInterval(settings.forecastInterval).toString()
  );
  const [clientNow, setClientNow] = useState<Date | null>(null);

  useEffect(() => {
    setClientNow(new Date());
  }, []);

  useEffect(() => {
    setSpeedInput(
      (isImperial
        ? Math.round(settings.averageSpeed * KM_TO_MI * 10) / 10
        : Math.round(settings.averageSpeed * 10) / 10
      ).toString()
    );
  }, [settings.averageSpeed, isImperial]);

  useEffect(() => {
    setIntervalInput(
      (isImperial
        ? Math.max(1, Math.round(settings.forecastInterval * KM_TO_MI))
        : Math.round(settings.forecastInterval)
      ).toString()
    );
  }, [settings.forecastInterval, isImperial]);

  const handleSelectProfile = (speedKmH: number) => {
    playTactileClick();
    setSpeedInput(toDisplaySpeed(speedKmH).toString());
    onSettingsChange({ ...settings, averageSpeed: speedKmH });
  };

  const handleSpeedInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setSpeedInput(raw);
    const val = parseFloat(raw);
    if (!isNaN(val)) {
      const kmh = toMetricSpeed(val);
      if (kmh >= ROUTE_CONFIG.MIN_SPEED && kmh <= ROUTE_CONFIG.MAX_SPEED) {
        onSettingsChange({ ...settings, averageSpeed: kmh });
      }
    }
  };

  const handleSpeedBlur = () => {
    const val = parseFloat(speedInput);
    const kmh = isNaN(val) ? ROUTE_CONFIG.MIN_SPEED : toMetricSpeed(val);
    const clamped = Math.max(ROUTE_CONFIG.MIN_SPEED, Math.min(ROUTE_CONFIG.MAX_SPEED, kmh));
    setSpeedInput(toDisplaySpeed(clamped).toString());
    onSettingsChange({ ...settings, averageSpeed: clamped });
  };

  const adjustSpeed = (deltaDisplay: number) => {
    playTactileClick();
    const currentDisplay = toDisplaySpeed(
      typeof settings.averageSpeed === 'number' ? settings.averageSpeed : ROUTE_CONFIG.DEFAULT_SPEED
    );
    const nextMetric = Math.max(
      ROUTE_CONFIG.MIN_SPEED,
      Math.min(ROUTE_CONFIG.MAX_SPEED, toMetricSpeed(currentDisplay + deltaDisplay))
    );
    setSpeedInput(toDisplaySpeed(nextMetric).toString());
    onSettingsChange({ ...settings, averageSpeed: nextMetric });
  };

  const handleIntervalInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setIntervalInput(raw);
    const val = parseInt(raw, 10);
    if (!isNaN(val)) {
      const km = toMetricInterval(val);
      if (km >= ROUTE_CONFIG.MIN_INTERVAL && km <= ROUTE_CONFIG.MAX_INTERVAL) {
        onSettingsChange({ ...settings, forecastInterval: km });
      }
    }
  };

  const handleIntervalBlur = () => {
    const val = parseInt(intervalInput, 10);
    const km = isNaN(val) ? ROUTE_CONFIG.MIN_INTERVAL : toMetricInterval(val);
    const clamped = Math.max(ROUTE_CONFIG.MIN_INTERVAL, Math.min(ROUTE_CONFIG.MAX_INTERVAL, km));
    setIntervalInput(toDisplayInterval(clamped).toString());
    onSettingsChange({ ...settings, forecastInterval: clamped });
  };

  const adjustInterval = (deltaDisplay: number) => {
    playTactileClick();
    const currentDisplay = toDisplayInterval(
      typeof settings.forecastInterval === 'number'
        ? settings.forecastInterval
        : ROUTE_CONFIG.DEFAULT_INTERVAL
    );
    const nextKm = Math.max(
      ROUTE_CONFIG.MIN_INTERVAL,
      Math.min(ROUTE_CONFIG.MAX_INTERVAL, toMetricInterval(currentDisplay + deltaDisplay))
    );
    setIntervalInput(toDisplayInterval(nextKm).toString());
    onSettingsChange({ ...settings, forecastInterval: nextKm });
  };

  const handleSelectInterval = (intervalKm: number) => {
    playTactileClick();
    setIntervalInput(toDisplayInterval(intervalKm).toString());
    onSettingsChange({ ...settings, forecastInterval: intervalKm });
  };

  const handleStartTimeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const d = new Date(e.target.value);
    if (!isNaN(d.getTime())) {
      onSettingsChange({ ...settings, startTime: d });
    }
  };

  const handleSetCurrentTime = () => {
    playTactileClick();
    const now = new Date();
    setClientNow(now);
    onSettingsChange({ ...settings, startTime: now });
  };

  const buildPresetDate = (daysAhead: number, hour: number, minute = 0): Date => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  // Next Saturday (or Sunday if today is already Saturday) at 08:00 local
  const getWeekendDaysAhead = (refDate: Date): { days: number; label: string } => {
    const day = refDate.getDay(); // 0=Sun .. 6=Sat
    if (day === 6) return { days: 1, label: 'Sun 08:00' };
    const daysToSat = (6 - day + 7) % 7 || 7;
    return { days: daysToSat, label: 'Sat 08:00' };
  };

  const weekendMeta = clientNow
    ? getWeekendDaysAhead(clientNow)
    : { days: 1, label: 'Sat 08:00' };

  const departurePresets = [
    { id: 'tmrw-7', label: 'Tmrw 07:00', days: 1, hour: 7 },
    { id: 'tmrw-8', label: 'Tmrw 08:00', days: 1, hour: 8 },
    { id: 'tmrw-10', label: 'Tmrw 10:00', days: 1, hour: 10 },
    { id: 'weekend-8', label: weekendMeta.label, days: weekendMeta.days, hour: 8 },
  ];

  const handleSelectDeparturePreset = (daysAhead: number, hour: number) => {
    playTactileClick();
    const now = new Date();
    setClientNow(now);
    onSettingsChange({ ...settings, startTime: buildPresetDate(daysAhead, hour, 0) });
  };

  const handleAdjustStartMinutes = (deltaMinutes: number) => {
    playTactileClick();
    const current = new Date(settings.startTime);
    const baseMs = isNaN(current.getTime()) ? Date.now() : current.getTime();
    const nowMs = Date.now();
    const maxFutureMs = nowMs + 14 * 24 * 60 * 60 * 1000;
    const nextMs = Math.max(nowMs - 60 * 60 * 1000, Math.min(maxFutureMs, baseMs + deltaMinutes * 60 * 1000));
    onSettingsChange({ ...settings, startTime: new Date(nextMs) });
  };

  const isDeparturePresetActive = (daysAhead: number, hour: number): boolean => {
    if (!clientNow) return false;
    const current = new Date(settings.startTime);
    if (isNaN(current.getTime())) return false;
    const target = new Date(clientNow);
    target.setDate(target.getDate() + daysAhead);
    return (
      current.getFullYear() === target.getFullYear() &&
      current.getMonth() === target.getMonth() &&
      current.getDate() === target.getDate() &&
      current.getHours() === hour &&
      current.getMinutes() === 0
    );
  };

  const handleToggleClimbAdjusted = () => {
    playTactileClick();
    onSettingsChange({ ...settings, climbAdjusted: !settings.climbAdjusted });
  };

  const toLocalDateTimeString = (date: Date): string => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  let estimatedDurationStr = '';
  let estimatedFinishStr = '';
  let estimatedPointsCount = 0;
  if (route && route.totalDistance > 0 && settings.averageSpeed > 0) {
    const totalHours = calculateEstimatedDurationHours(
      route.totalDistance,
      settings.averageSpeed,
      route.totalElevationGain || 0,
      Boolean(settings.climbAdjusted)
    );
    const h = Math.floor(totalHours);
    const m = Math.round((totalHours - h) * 60);
    estimatedDurationStr = h > 0 ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`;
    const finishDate = new Date(new Date(settings.startTime).getTime() + totalHours * 3600 * 1000);
    estimatedFinishStr = formatTime(finishDate);
    estimatedPointsCount = Math.max(
      2,
      Math.floor(route.totalDistance / settings.forecastInterval) + 1
    );
  }

  const matchingProfile = ACTIVITY_PROFILES.find(
    (p) => Math.abs(settings.averageSpeed - p.speedKmH) < 0.1
  );

  const intervalPresets = isImperial ? IMPERIAL_INTERVAL_PRESETS : METRIC_INTERVAL_PRESETS;

  return (
    <div className={cn('space-y-3', className)}>
      {/* Header */}
      <div className="flex items-baseline justify-between">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--ink)]">
          <span className="text-[var(--accent)] mr-2">02</span>
          Pacing &amp; Departure
        </h2>
        <span className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
          {toDisplaySpeed(settings.averageSpeed)} {speedUnit} ·{' '}
          {toDisplayInterval(settings.forecastInterval)} {distUnit}
        </span>
      </div>

      {/* Activity Profile Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        {ACTIVITY_PROFILES.map((profile) => {
          const isSelected = matchingProfile?.id === profile.id;
          return (
            <button
              key={profile.id}
              type="button"
              onClick={() => handleSelectProfile(profile.speedKmH)}
              className={cn(
                'px-2.5 py-2 border text-left transition-colors cursor-pointer flex items-baseline justify-between gap-2',
                isSelected
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]'
                  : 'border-[var(--line-strong)] bg-transparent text-[var(--ink)] hover:border-[var(--ink)] hover:bg-[var(--surface)]'
              )}
            >
              <span className="text-[12.5px] font-medium truncate">{profile.name}</span>
              <span
                className={cn(
                  'font-mono text-[10.5px] shrink-0 tabular-nums',
                  isSelected ? 'text-[var(--bg)]/80' : 'text-[var(--muted)]'
                )}
              >
                {toDisplaySpeed(profile.speedKmH)} {speedUnit}
              </span>
            </button>
          );
        })}
      </div>

      {/* Speed & Interval Inputs */}
      <div className="grid grid-cols-2 gap-2.5 font-mono">
        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <label
              htmlFor="forecaster-speed-input"
              className="text-[10px] uppercase tracking-[0.05em] text-[var(--muted)]"
            >
              Speed
            </label>
            <span className="text-[9.5px] text-[var(--muted)]">{speedUnit}</span>
          </div>

          <div className="flex items-center border border-[var(--line-strong)] bg-[var(--bg)] focus-within:border-[var(--ink)] transition-colors">
            <button
              type="button"
              onClick={() => adjustSpeed(-0.5)}
              className="h-8 w-7 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-r border-[var(--line)] transition-colors cursor-pointer"
              title={`Decrease speed by 0.5 ${speedUnit}`}
            >
              <Minus className="h-3 w-3" />
            </button>
            <input
              id="forecaster-speed-input"
              name="averageSpeed"
              type="number"
              min={toDisplaySpeed(ROUTE_CONFIG.MIN_SPEED)}
              max={toDisplaySpeed(ROUTE_CONFIG.MAX_SPEED)}
              step="0.1"
              value={speedInput}
              onChange={handleSpeedInputChange}
              onBlur={handleSpeedBlur}
              className="w-full h-8 bg-transparent text-center font-mono text-[12px] font-medium text-[var(--ink)] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button
              type="button"
              onClick={() => adjustSpeed(0.5)}
              className="h-8 w-7 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-l border-[var(--line)] transition-colors cursor-pointer"
              title={`Increase speed by 0.5 ${speedUnit}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-baseline justify-between">
            <label
              htmlFor="forecaster-interval-input"
              className="text-[10px] uppercase tracking-[0.05em] text-[var(--muted)]"
            >
              Sample Step
            </label>
            <span className="text-[9.5px] text-[var(--muted)]">{distUnit}</span>
          </div>

          <div className="flex items-center border border-[var(--line-strong)] bg-[var(--bg)] focus-within:border-[var(--ink)] transition-colors">
            <button
              type="button"
              onClick={() => adjustInterval(-1)}
              className="h-8 w-7 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-r border-[var(--line)] transition-colors cursor-pointer"
              title={`Decrease interval by 1 ${distUnit}`}
            >
              <Minus className="h-3 w-3" />
            </button>
            <input
              id="forecaster-interval-input"
              name="forecastInterval"
              type="number"
              min={toDisplayInterval(ROUTE_CONFIG.MIN_INTERVAL)}
              max={toDisplayInterval(ROUTE_CONFIG.MAX_INTERVAL)}
              step="1"
              value={intervalInput}
              onChange={handleIntervalInputChange}
              onBlur={handleIntervalBlur}
              className="w-full h-8 bg-transparent text-center font-mono text-[12px] font-medium text-[var(--ink)] tabular-nums focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <button
              type="button"
              onClick={() => adjustInterval(1)}
              className="h-8 w-7 inline-flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-l border-[var(--line)] transition-colors cursor-pointer"
              title={`Increase interval by 1 ${distUnit}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick Interval Pills */}
      <div className="flex items-center gap-1">
        {intervalPresets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => handleSelectInterval(preset.km)}
            className={cn(
              'flex-1 h-7 border font-mono text-[10.5px] transition-colors cursor-pointer tabular-nums',
              settings.forecastInterval === preset.km
                ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] font-medium'
                : 'border-[var(--line-strong)] bg-transparent text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
            )}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Departure Time */}
      <div className="space-y-1.5 font-mono">
        <div className="flex items-baseline justify-between gap-2">
          <label
            htmlFor="forecaster-start-time-input"
            className="text-[10px] uppercase tracking-[0.05em] text-[var(--muted)]"
          >
            Departure (Local)
          </label>
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.05em]">
            <button
              type="button"
              onClick={() => handleAdjustStartMinutes(-30)}
              title="Move departure 30 minutes earlier"
              className="text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              -30m
            </button>
            <button
              type="button"
              onClick={() => handleAdjustStartMinutes(30)}
              title="Move departure 30 minutes later"
              className="text-[var(--muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              +30m
            </button>
            <span className="text-[var(--line-strong)]">·</span>
            <button
              type="button"
              onClick={handleSetCurrentTime}
              className="text-[var(--accent)] hover:underline underline-offset-4 cursor-pointer"
            >
              Now
            </button>
          </div>
        </div>

        {/* Quick 1-click departure presets */}
        <div className="grid grid-cols-4 gap-1">
          {departurePresets.map((preset) => {
            const active = isDeparturePresetActive(preset.days, preset.hour);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectDeparturePreset(preset.days, preset.hour)}
                className={cn(
                  'h-7 px-1 border font-mono text-[9.5px] tracking-[0.02em] transition-colors cursor-pointer tabular-nums whitespace-nowrap',
                  active
                    ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)] font-medium'
                    : 'border-[var(--line-strong)] bg-transparent text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <input
          id="forecaster-start-time-input"
          name="startTime"
          type="datetime-local"
          value={toLocalDateTimeString(new Date(settings.startTime))}
          onChange={handleStartTimeChange}
          className="w-full h-8 bg-[var(--bg)] border border-[var(--line-strong)] focus:border-[var(--ink)] px-2.5 text-[var(--ink)] text-[11.5px] font-mono focus:outline-none transition-colors"
        />
      </div>

      {/* Grade-Adjusted Climbing ETA Switch */}
      <button
        type="button"
        onClick={handleToggleClimbAdjusted}
        aria-pressed={Boolean(settings.climbAdjusted)}
        className={cn(
          'w-full h-8 px-2.5 border font-mono text-[10.5px] uppercase tracking-[0.04em] flex items-center justify-between transition-colors cursor-pointer',
          settings.climbAdjusted
            ? 'border-[var(--accent)] bg-[var(--surface)] text-[var(--ink)]'
            : 'border-[var(--line-strong)] text-[var(--ink-soft)] hover:border-[var(--ink)] hover:text-[var(--ink)]'
        )}
      >
        <span className="inline-flex items-center gap-1.5">
          <Mountain className={cn('h-3.5 w-3.5', settings.climbAdjusted && 'text-[var(--accent)]')} />
          <span>Grade-Adjusted ETA</span>
        </span>
        <span
          className={cn(
            'text-[10px] font-medium',
            settings.climbAdjusted ? 'text-[var(--accent)]' : 'text-[var(--muted)]'
          )}
        >
          {settings.climbAdjusted ? 'ON' : 'FLAT'}
        </span>
      </button>

      {/* Pacing Readout Strip */}
      {route && route.totalDistance > 0 && (
        <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between font-mono text-[10.5px] text-[var(--muted)] tabular-nums">
          <span>
            ETA <strong className="text-[var(--ink)] font-medium">{estimatedDurationStr}</strong>
            {estimatedFinishStr ? ` · Finish ${estimatedFinishStr}` : ''}
          </span>
          <strong className="text-[var(--ink)] font-medium">{estimatedPointsCount} points</strong>
        </div>
      )}
    </div>
  );
}

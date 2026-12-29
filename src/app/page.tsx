"use client";

import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import {
  Thermometer,
  Wind,
  Droplets,
  Sun,
  MapPin,
  Download,
  Activity,
} from 'lucide-react';
import {
  SplitScreenLayout,
  MobileTab,
  WorkstationStage,
  LeftPanel,
  RightStage,
  ModelComparisonSuite,
  AtlasArchiveModal,
  ElevationWeatherSync,
} from '@/components/workstation';
import {
  WeatherCharts,
  WeatherTimeline,
  WeatherSummary,
  UnifiedExport,
} from '@/components/features';
import { MetricGrid } from '@/components/ui';
import { Route, AppSettings, SelectedWeatherPoint, WeatherForecast } from '@/types';
import { createAlpine45KmSampleRoute } from '@/lib/sample-routes';
import { useProgressiveWeather } from '@/hooks/useProgressiveWeather';
import { useMultiSourceWeather } from '@/hooks/useMultiSourceWeather';
import { useWeatherSourcePreferences, useSettings, useAppStore } from '@/store/app-store';
import { WeatherSourcePreferences, WEATHER_PROVIDERS } from '@/types/weather-sources';
import { formatTemperature, formatWindSpeed, formatDistance } from '@/lib/format';
import { playTelemetryChirp, playTactileClick } from '@/lib/audio-fx';
import { toast } from 'sonner';

export default function Home() {
  const [stage, setStage] = useState<WorkstationStage>('radar');
  const [route, setRoute] = useState<Route | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<SelectedWeatherPoint | null>(null);
  const [isSavingExpedition, setIsSavingExpedition] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('parameters');
  const urlGpxLoadedRef = useRef(false);

  const settings = useSettings();
  const updateSettings = useAppStore((state) => state.updateSettings);
  const weatherSourcePreferences = useWeatherSourcePreferences();
  const updateWeatherSourcePreferences = useAppStore(
    (state) => state.updateWeatherSourcePreferences
  );

  const handleSettingsChange = useCallback(
    (nextSettings: AppSettings) => {
      updateSettings(nextSettings);
    },
    [updateSettings]
  );

  const handleToggleUnits = useCallback(() => {
    const nextUnits = settings.units === 'metric' ? 'imperial' : 'metric';
    updateSettings({ units: nextUnits });
    toast.info(
      nextUnits === 'metric' ? 'Metric (°C · km/h · km)' : 'Imperial (°F · mph · mi)',
      { duration: 1400 }
    );
  }, [settings.units, updateSettings]);

  const handleWeatherSourceChange = useCallback(
    (prefs: WeatherSourcePreferences) => {
      updateWeatherSourcePreferences(prefs);
    },
    [updateWeatherSourcePreferences]
  );

  const {
    forecasts: baseForecasts,
    isLoading: isGeneratingForecast,
    loadWeatherData,
    setForecasts,
    reset: resetWeatherData,
  } = useProgressiveWeather({
    onError: (error) => {
      console.error('Weather loading failed:', error);
      toast.error('Could not reach Open-Meteo. Check your connection.');
    },
  });

  const {
    forecasts: multiSourceForecasts,
    isLoading: isLoadingMultiSource,
    loadMultiSourceWeather,
    reset: resetMultiSource,
  } = useMultiSourceWeather();

  // Derive active forecasts from selected baseline model or Consensus mode
  const activeForecasts = useMemo<WeatherForecast[]>(() => {
    if (baseForecasts.length === 0) return [];
    if (multiSourceForecasts.length === 0) return baseForecasts;

    const { comparisonMode, primarySource } = weatherSourcePreferences;

    const findMultiSource = (distanceKm: number, idx: number) => {
      const exact = multiSourceForecasts[idx];
      if (exact && Math.abs(exact.routePoint.distance - distanceKm) < 1.5) return exact;
      let best = multiSourceForecasts[0];
      let minDiff = Math.abs(best.routePoint.distance - distanceKm);
      for (const ms of multiSourceForecasts) {
        const diff = Math.abs(ms.routePoint.distance - distanceKm);
        if (diff < minDiff) {
          minDiff = diff;
          best = ms;
        }
      }
      return minDiff <= 5 ? best : null;
    };

    if (comparisonMode === 'consensus') {
      return baseForecasts.map((base, idx) => {
        const ms = findMultiSource(base.routePoint.distance, idx);
        const cons = ms?.multiSourceData.consensus;
        if (!cons) return base;

        const sources = ms.multiSourceData.sources;
        const avgFeels =
          sources.reduce((s, x) => s + x.feels_like, 0) / Math.max(1, sources.length);
        const maxGust = Math.max(
          ...sources.map((x) => x.wind_gust ?? x.wind_speed),
          base.weather.wind_gust ?? base.weather.wind_speed
        );
        const avgPop =
          sources.reduce((s, x) => s + (x.pop ?? 0), 0) / Math.max(1, sources.length);
        const precipVal = cons.precipitation.value;

        return {
          ...base,
          weather: {
            ...base.weather,
            temp: cons.temp.value,
            feels_like: Number(avgFeels.toFixed(1)),
            humidity: Math.round(cons.humidity.value),
            pressure: Math.round(cons.pressure.value),
            clouds: Math.round(cons.clouds.value),
            wind_speed: cons.wind_speed.value,
            wind_deg: cons.wind_deg.value,
            wind_gust: Number(maxGust.toFixed(1)),
            pop: Number(avgPop.toFixed(2)),
            rain: precipVal > 0 ? { '1h': precipVal } : undefined,
            weather: [
              {
                id: base.weather.weather[0]?.id ?? 800,
                main: cons.weather.condition,
                description: cons.weather.condition,
                icon: cons.weather.icon,
              },
            ],
          },
        };
      });
    }

    if (primarySource && primarySource !== 'open-meteo') {
      return baseForecasts.map((base, idx) => {
        const ms = findMultiSource(base.routePoint.distance, idx);
        const sourced = ms?.multiSourceData.sources.find((s) => s.source === primarySource);
        if (!sourced) return base;

        return {
          ...base,
          weather: {
            ...base.weather,
            temp: sourced.temp,
            feels_like: sourced.feels_like,
            humidity: sourced.humidity,
            pressure: sourced.pressure,
            clouds: sourced.clouds,
            wind_speed: sourced.wind_speed,
            wind_deg: sourced.wind_deg,
            wind_gust: sourced.wind_gust ?? base.weather.wind_gust,
            visibility: sourced.visibility ?? base.weather.visibility,
            uvi: sourced.uvi ?? base.weather.uvi,
            pop: sourced.pop ?? base.weather.pop,
            rain: sourced.rain,
            snow: sourced.snow,
            weather: sourced.weather?.length ? sourced.weather : base.weather.weather,
          },
        };
      });
    }

    return baseForecasts;
  }, [baseForecasts, multiSourceForecasts, weatherSourcePreferences]);

  const activeModelLabel = useMemo(() => {
    if (weatherSourcePreferences.comparisonMode === 'consensus') {
      return `Consensus · ${weatherSourcePreferences.enabledSources.length} models`;
    }
    return WEATHER_PROVIDERS[weatherSourcePreferences.primarySource]?.name || 'Best Match';
  }, [weatherSourcePreferences]);

  const handleLoadSavedExpedition = useCallback(
    ({
      route: savedRoute,
      forecasts: savedForecasts,
      settings: savedSettings,
    }: {
      route: Route;
      forecasts: WeatherForecast[];
      settings?: AppSettings;
    }) => {
      setRoute(savedRoute);
      setForecasts(savedForecasts);
      resetMultiSource();
      if (savedSettings) {
        updateSettings(savedSettings);
      }
      setSelectedPoint(null);
      setStage('radar');
    },
    [setForecasts, resetMultiSource, updateSettings]
  );

  const handleRouteLoaded = useCallback(
    (newRoute: Route) => {
      setRoute(newRoute);
      resetWeatherData();
      resetMultiSource();
      setSelectedPoint(null);
    },
    [resetWeatherData, resetMultiSource]
  );

  const handleResetRoute = useCallback(() => {
    setRoute(null);
    resetWeatherData();
    resetMultiSource();
    setSelectedPoint(null);
    setStage('radar');
    toast.info('Route cleared', { duration: 1500 });
  }, [resetWeatherData, resetMultiSource]);

  const handlePointSelection = useCallback(
    (forecastIndex: number, source: 'timeline' | 'chart' | 'map') => {
      setSelectedPoint((prev) => {
        if (prev?.forecastIndex === forecastIndex && prev?.source === source) {
          return prev;
        }
        return activeForecasts[forecastIndex]
          ? {
              forecastIndex,
              forecast: activeForecasts[forecastIndex],
              source,
            }
          : null;
      });
    },
    [activeForecasts]
  );

  // Support deep-linking a GPX URL from filippsh /riding (e.g. ?gpx=https://.../montseny-3600.gpx)
  useEffect(() => {
    if (urlGpxLoadedRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const gpxUrl = params.get('gpx');
    if (!gpxUrl) return;
    urlGpxLoadedRef.current = true;

    const loadExternalGpx = async () => {
      try {
        const parsed = new URL(gpxUrl, window.location.origin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
        toast.loading('Loading GPX from link…', { id: 'url-gpx' });
        const resp = await fetch(parsed.toString());
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const text = await resp.text();
        const rawName = parsed.pathname.split('/').pop() || 'route.gpx';
        const safeName = rawName.toLowerCase().endsWith('.gpx') ? rawName : `${rawName}.gpx`;
        const file = new File([text], safeName, { type: 'application/gpx+xml' });
        const form = new FormData();
        form.append('gpx', file);
        const upRes = await fetch('/api/upload', { method: 'POST', body: form });
        const upJson = await upRes.json();
        toast.dismiss('url-gpx');
        if (upRes.ok && upJson.success && upJson.data?.route) {
          handleRouteLoaded(upJson.data.route);
          toast.success(`Loaded ${upJson.data.route.name}`);
        } else {
          throw new Error(upJson.error || 'Could not parse linked GPX');
        }
      } catch (err) {
        toast.dismiss('url-gpx');
        toast.error(err instanceof Error ? err.message : 'Could not load linked GPX');
      }
    };

    loadExternalGpx();
  }, [handleRouteLoaded]);

  // Fluid keyboard navigation: 1–4 switches stages, ←/→ steps waypoints, Esc closes popups/modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (isArchiveOpen) setIsArchiveOpen(false);
        else if (selectedPoint) setSelectedPoint(null);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '1') {
        playTactileClick();
        setStage('radar');
      } else if (e.key === '2') {
        playTactileClick();
        setStage('telemetry');
      } else if (e.key === '3') {
        playTactileClick();
        setStage('comparison');
      } else if (e.key === '4') {
        playTactileClick();
        setStage('export');
      } else if (
        (e.key === 'ArrowRight' || e.key === 'ArrowLeft') &&
        activeForecasts.length > 0 &&
        !isArchiveOpen
      ) {
        e.preventDefault();
        const cur = selectedPoint?.forecastIndex ?? -1;
        const nextIdx =
          e.key === 'ArrowRight'
            ? Math.min(activeForecasts.length - 1, cur + 1)
            : Math.max(0, cur <= 0 ? 0 : cur - 1);
        handlePointSelection(nextIdx, 'chart');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeForecasts, selectedPoint, isArchiveOpen, handlePointSelection]);

  const handleGenerateForecast = async () => {
    if (!route) {
      toast.error('Load a GPX route first');
      return;
    }

    try {
      toast.loading(`Fetching ${weatherSourcePreferences.enabledSources.length} weather models…`, {
        id: 'forecast-gen',
      });

      const [baseResult] = await Promise.allSettled([
        loadWeatherData(route, settings),
        loadMultiSourceWeather(
          route,
          settings,
          weatherSourcePreferences.enabledSources,
          weatherSourcePreferences.customApiKeys
        ),
      ]);

      toast.dismiss('forecast-gen');
      if (baseResult.status === 'fulfilled') {
        toast.success(`Forecast ready · ${route.name}`);
      }
    } catch (error) {
      toast.dismiss('forecast-gen');
      console.error('Forecast generation error:', error);
      toast.error('Error generating forecast');
    }
  };

  const handleSaveExpeditionToAtlas = async () => {
    if (!route) {
      toast.error('No route loaded to save');
      return;
    }
    setIsSavingExpedition(true);
    try {
      playTelemetryChirp();
      toast.loading('Saving route to archive…', { id: 'save-exp' });
      const res = await fetch('/api/expeditions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: route.name,
          route,
          forecasts: activeForecasts,
          settings,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save route');
      }
      toast.dismiss('save-exp');
      toast.success(`Saved "${route.name}" to archive`);
    } catch (err) {
      toast.dismiss('save-exp');
      toast.error(err instanceof Error ? err.message : 'Failed to save route');
    } finally {
      setIsSavingExpedition(false);
    }
  };

  const renderTelemetryStage = () => (
    <div className="h-full w-full overflow-y-auto bg-[var(--bg)] custom-scrollbar">
      <div className="p-4 sm:p-8 space-y-6 max-w-6xl mx-auto w-full">
        {activeForecasts.length === 0 ? (
        <div className="py-24 text-center space-y-3 border border-[var(--line)] bg-[var(--surface)]/40">
          <Activity className="h-6 w-6 mx-auto text-[var(--muted)]" />
          <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
            Load a GPX route and generate a forecast to inspect route telemetry
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--line)]">
            <div>
              <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1">
                <span className="text-[var(--accent)] mr-1.5">■</span>
                02 · Route Telemetry · {activeModelLabel}
              </p>
              <h1 className="text-[22px] sm:text-[28px] font-medium tracking-[-0.025em] text-[var(--ink)] leading-tight">
                {route?.name}
              </h1>
            </div>

            {selectedPoint && (
              <button
                type="button"
                onClick={() => {
                  setStage('radar');
                  setMobileTab('map');
                }}
                className="mono-btn"
              >
                <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />
                <span>
                  Show {formatDistance(selectedPoint.forecast.routePoint.distance, settings.units)} on Map
                </span>
              </button>
            )}
          </div>

          <MetricGrid
            metrics={[
              {
                icon: <Thermometer className="h-4 w-4" />,
                label: 'Temperature',
                value: `${formatTemperature(
                  Math.min(...activeForecasts.map((f) => f.weather.temp)),
                  settings.units
                )} – ${formatTemperature(
                  Math.max(...activeForecasts.map((f) => f.weather.temp)),
                  settings.units
                )}`,
                trend: `Min feels ${formatTemperature(
                  Math.min(...activeForecasts.map((f) => f.weather.feels_like)),
                  settings.units
                )}`,
                trendDirection: 'neutral',
                color: 'red',
              },
              {
                icon: <Wind className="h-4 w-4" />,
                label: 'Peak Wind / Gust',
                value: formatWindSpeed(
                  Math.max(
                    ...activeForecasts.map((f) => f.weather.wind_gust ?? f.weather.wind_speed)
                  ),
                  settings.units
                ),
                trend: `Max sustained ${formatWindSpeed(
                  Math.max(...activeForecasts.map((f) => f.weather.wind_speed)),
                  settings.units
                )}`,
                trendDirection: 'up',
                color: 'blue',
              },
              {
                icon: <Droplets className="h-4 w-4" />,
                label: 'Rain Risk',
                value: `${Math.round(
                  Math.max(...activeForecasts.map((f) => (f.weather.pop ?? 0) * 100))
                )}%`,
                trend: `${activeForecasts
                  .reduce((s, f) => s + (f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0), 0)
                  .toFixed(1)} mm total`,
                trendDirection: 'neutral',
                color: 'green',
              },
              {
                icon: <Sun className="h-4 w-4" />,
                label: 'Peak UV Index',
                value: `${Math.max(...activeForecasts.map((f) => f.weather.uvi ?? 0)).toFixed(1)}`,
                trend: `${activeForecasts.length} hourly fixes`,
                trendDirection: 'neutral',
                color: 'yellow',
              },
            ]}
          />

          <WeatherSummary forecasts={activeForecasts} route={route} units={settings.units} />

          {route && (
            <div className="h-[250px] border border-[var(--line-strong)] bg-[var(--bg)] overflow-hidden">
              <ElevationWeatherSync
                route={route}
                forecasts={activeForecasts}
                units={settings.units}
                hoveredIndex={selectedPoint?.forecastIndex ?? null}
                onHoverPoint={() => {}}
                onSelectPoint={(_f, idx) => handlePointSelection(idx, 'chart')}
                isExpanded={true}
              />
            </div>
          )}

          <WeatherTimeline
            forecasts={activeForecasts}
            units={settings.units}
            onPointSelect={(idx, src) => handlePointSelection(idx, src)}
            selectedPoint={selectedPoint}
          />

          <WeatherCharts
            forecasts={activeForecasts}
            units={settings.units}
            onPointSelect={handlePointSelection}
            selectedPoint={selectedPoint}
          />
        </>
      )}
      </div>
    </div>
  );

  return (
    <>
      <SplitScreenLayout
        route={route}
        forecasts={activeForecasts}
        units={settings.units}
        onToggleUnits={handleToggleUnits}
        onResetRoute={handleResetRoute}
        onSaveExpedition={handleSaveExpeditionToAtlas}
        onOpenArchive={() => setIsArchiveOpen(true)}
        isSavingExpedition={isSavingExpedition}
        activeStage={stage}
        onStageChange={setStage}
        activeMobileTab={mobileTab}
        onMobileTabChange={setMobileTab}
        leftPanel={
          <LeftPanel
            route={route}
            settings={settings}
            preferences={weatherSourcePreferences}
            onRouteLoaded={handleRouteLoaded}
            onResetRoute={handleResetRoute}
            onSettingsChange={handleSettingsChange}
            onPreferencesChange={handleWeatherSourceChange}
            onGenerateForecast={handleGenerateForecast}
            isLoading={isGeneratingForecast || isLoadingMultiSource}
            hasForecasts={activeForecasts.length > 0}
            onOpenComparison={() => setStage('comparison')}
          />
        }
        mapStage={
          <RightStage
            route={route}
            forecasts={activeForecasts}
            multiSourceForecasts={multiSourceForecasts}
            enabledSources={weatherSourcePreferences.enabledSources}
            selectedPoint={selectedPoint}
            onPointSelect={handlePointSelection}
            units={settings.units}
            isVisible={stage === 'radar'}
            activeTab={mobileTab}
            onOpenComparison={() => setStage('comparison')}
            onLoadSampleAlpine={() => {
              const sampleAlpine = createAlpine45KmSampleRoute();
              handleRouteLoaded(sampleAlpine);
              toast.success('Loaded Swiss Alps Klausen Pass (45 km)');
            }}
          />
        }
        telemetryStage={renderTelemetryStage()}
        comparisonStage={
          <ModelComparisonSuite
            route={route}
            forecasts={activeForecasts}
            multiSourceForecasts={multiSourceForecasts}
            preferences={weatherSourcePreferences}
            onPreferencesChange={handleWeatherSourceChange}
            units={settings.units}
            onSelectPoint={(idx) => handlePointSelection(idx, 'chart')}
            onBackToRadar={() => setStage('radar')}
          />
        }
        exportStage={
          <div className="h-full w-full overflow-y-auto bg-[var(--bg)] custom-scrollbar">
            <div className="p-4 sm:p-8 space-y-6 max-w-6xl mx-auto w-full">
              {!route || activeForecasts.length === 0 ? (
                <div className="py-24 text-center space-y-3 border border-[var(--line)] bg-[var(--surface)]/40">
                  <Download className="h-6 w-6 mx-auto text-[var(--muted)]" />
                  <p className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--muted)]">
                    Export ready once a route and forecast are generated
                  </p>
                </div>
              ) : (
                <>
                  <div className="pb-4 border-b border-[var(--line)]">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1">
                      <span className="text-[var(--accent)] mr-1.5">■</span>
                      04 · Export &amp; Cue Sheet
                    </p>
                    <h1 className="text-[22px] sm:text-[28px] font-medium tracking-[-0.025em] text-[var(--ink)] leading-tight">
                      {route.name}
                    </h1>
                  </div>
                  <WeatherSummary forecasts={activeForecasts} route={route} units={settings.units} />
                  <UnifiedExport route={route} forecasts={activeForecasts} settings={settings} />
                </>
              )}
            </div>
          </div>
        }
      />

      <AtlasArchiveModal
        isOpen={isArchiveOpen}
        onClose={() => setIsArchiveOpen(false)}
        activeRoute={route}
        units={settings.units}
        onLoadExpedition={handleLoadSavedExpedition}
        onSaveCurrentRoute={handleSaveExpeditionToAtlas}
        isSavingCurrent={isSavingExpedition}
      />
    </>
  );
}

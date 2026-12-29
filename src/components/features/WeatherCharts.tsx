"use client";

import React from 'react';
import { cn } from '@/lib/utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { BarChart3, TrendingUp, Wind, Droplets, Gauge } from 'lucide-react';
import { WeatherForecast, SelectedWeatherPoint } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatPrecipitation,
  formatPressure,
  formatPercentage,
  formatDistance,
  convertTemp,
  convertWindSpeed,
} from '@/lib/format';
import { usePaperTheme } from '@/components/providers/ThemeProvider';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface WeatherChartsProps {
  forecasts: WeatherForecast[];
  units?: 'metric' | 'imperial';
  className?: string;
  onPointSelect?: (forecastIndex: number, source: 'timeline' | 'chart' | 'map') => void;
  selectedPoint?: SelectedWeatherPoint | null;
}

export function WeatherCharts({
  forecasts,
  units = 'metric',
  className,
  onPointSelect,
}: WeatherChartsProps) {
  const { scheme } = usePaperTheme();
  const isDark = scheme === 'dark';

  if (!forecasts || forecasts.length === 0) {
    return (
      <div
        className={cn(
          'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
          className
        )}
      >
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] font-medium">
          <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>Telemetry Charts</span>
        </div>
        <div className="mt-4 flex items-center justify-center h-32 text-[var(--muted)] border border-dashed border-[var(--line-strong)] font-mono text-xs">
          Generate a forecast to plot temperature, wind, precipitation, and pressure curves.
        </div>
      </div>
    );
  }

  const palette = isDark
    ? {
        ink: '#ece8df',
        inkSoft: '#c5c0b5',
        muted: '#948f85',
        accent: '#e05044',
        accentFill: 'rgba(224, 80, 68, 0.16)',
        tail: '#4ab57c',
        tailFill: 'rgba(74, 181, 124, 0.16)',
        rain: '#5da0e5',
        rainFill: 'rgba(93, 160, 229, 0.45)',
        grid: 'rgba(236, 232, 223, 0.12)',
        tooltipBg: 'rgba(17, 17, 16, 0.96)',
        tooltipBorder: 'rgba(236, 232, 223, 0.28)',
      }
    : {
        ink: '#141413',
        inkSoft: '#3b3934',
        muted: '#66625a',
        accent: '#c2352b',
        accentFill: 'rgba(194, 53, 43, 0.12)',
        tail: '#1f7a4c',
        tailFill: 'rgba(31, 122, 76, 0.14)',
        rain: '#2663a6',
        rainFill: 'rgba(38, 99, 166, 0.40)',
        grid: 'rgba(20, 20, 19, 0.11)',
        tooltipBg: 'rgba(244, 241, 234, 0.96)',
        tooltipBorder: 'rgba(20, 20, 19, 0.28)',
      };

  const isImperial = units === 'imperial';
  const tempUnitLabel = isImperial ? '°F' : '°C';
  const windUnitLabel = isImperial ? 'mph' : 'km/h';

  const labels = forecasts.map((forecast) =>
    formatDistance(forecast.routePoint.distance, units)
  );

  const temperatureData = {
    labels,
    datasets: [
      {
        label: `Air Temp (${tempUnitLabel})`,
        data: forecasts.map((f) => Number(convertTemp(f.weather.temp, units).toFixed(1))),
        borderColor: palette.accent,
        backgroundColor: palette.accentFill,
        borderWidth: 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        fill: true,
        tension: 0.32,
      },
      {
        label: `Feels Like (${tempUnitLabel})`,
        data: forecasts.map((f) => Number(convertTemp(f.weather.feels_like, units).toFixed(1))),
        borderColor: palette.inkSoft,
        backgroundColor: 'transparent',
        borderWidth: 1.5,
        borderDash: [4, 4],
        pointRadius: 2,
        fill: false,
        tension: 0.32,
      },
    ],
  };

  const precipitationData = {
    labels,
    datasets: [
      {
        label: isImperial ? 'Precipitation (in/h)' : 'Precipitation (mm/h)',
        data: forecasts.map((f) => {
          const mm = (f.weather.rain?.['1h'] || 0) + (f.weather.snow?.['1h'] || 0);
          return Number((isImperial ? mm * 0.0393701 : mm).toFixed(2));
        }),
        backgroundColor: palette.rainFill,
        borderColor: palette.rain,
        borderWidth: 1,
      },
    ],
  };

  const windData = {
    labels,
    datasets: [
      {
        label: `Sustained Wind (${windUnitLabel})`,
        data: forecasts.map((f) => Math.round(convertWindSpeed(f.weather.wind_speed, units))),
        borderColor: palette.tail,
        backgroundColor: palette.tailFill,
        borderWidth: 2,
        pointRadius: 3,
        fill: true,
        tension: 0.32,
      },
      {
        label: `Peak Gusts (${windUnitLabel})`,
        data: forecasts.map((f) =>
          Math.round(convertWindSpeed(f.weather.wind_gust ?? f.weather.wind_speed, units))
        ),
        borderColor: palette.accent,
        backgroundColor: 'transparent',
        borderWidth: 1.75,
        borderDash: [4, 4],
        pointRadius: 2,
        fill: false,
        tension: 0.32,
      },
    ],
  };

  const atmosphericData = {
    labels,
    datasets: [
      {
        label: 'Humidity (%)',
        data: forecasts.map((f) => f.weather.humidity),
        borderColor: palette.rain,
        backgroundColor: 'transparent',
        borderWidth: 2,
        yAxisID: 'y',
      },
      {
        label: 'Pressure (hPa)',
        data: forecasts.map((f) => f.weather.pressure),
        borderColor: palette.accent,
        backgroundColor: 'transparent',
        borderWidth: 2,
        yAxisID: 'y1',
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          color: palette.ink,
          font: { family: '"IBM Plex Mono", monospace', size: 11 },
          boxWidth: 12,
          boxHeight: 12,
        },
      },
      tooltip: {
        mode: 'index' as const,
        intersect: false,
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        cornerRadius: 2,
        titleColor: palette.accent,
        bodyColor: palette.ink,
        titleFont: { family: '"IBM Plex Mono", monospace', size: 11 },
        bodyFont: { family: '"IBM Plex Mono", monospace', size: 11 },
      },
    },
    scales: {
      x: {
        display: true,
        grid: { color: palette.grid },
        ticks: { color: palette.muted, font: { family: '"IBM Plex Mono", monospace', size: 10 } },
        title: {
          display: true,
          text: 'Distance',
          color: palette.muted,
          font: { family: '"IBM Plex Mono", monospace', size: 10 },
        },
      },
      y: {
        display: true,
        grid: { color: palette.grid },
        ticks: { color: palette.muted, font: { family: '"IBM Plex Mono", monospace', size: 10 } },
        title: {
          display: true,
          text: 'Value',
          color: palette.muted,
          font: { family: '"IBM Plex Mono", monospace', size: 10 },
        },
      },
    },
    animation: {
      duration: 0,
    },
    onClick: (_event: unknown, elements: unknown[]) => {
      if (elements.length > 0 && onPointSelect) {
        const elementIndex = (elements[0] as { index: number }).index;
        onPointSelect(elementIndex, 'chart');
      }
    },
    onHover: (event: unknown, elements: unknown[]) => {
      const nativeEvent = event as { native: { target: { style: { cursor: string } } } };
      nativeEvent.native.target.style.cursor = elements.length > 0 ? 'pointer' : 'default';
    },
  };

  const atmosphericOptions = {
    ...chartOptions,
    scales: {
      ...chartOptions.scales,
      y: {
        type: 'linear' as const,
        display: true,
        position: 'left' as const,
        grid: { color: palette.grid },
        ticks: { color: palette.muted, font: { family: '"IBM Plex Mono", monospace', size: 10 } },
        title: {
          display: true,
          text: 'Humidity (%)',
          color: palette.muted,
          font: { family: '"IBM Plex Mono", monospace', size: 10 },
        },
        min: 0,
        max: 100,
      },
      y1: {
        type: 'linear' as const,
        display: true,
        position: 'right' as const,
        ticks: { color: palette.accent, font: { family: '"IBM Plex Mono", monospace', size: 10 } },
        title: {
          display: true,
          text: 'Pressure (hPa)',
          color: palette.accent,
          font: { family: '"IBM Plex Mono", monospace', size: 10 },
        },
        grid: {
          drawOnChartArea: false,
        },
      },
    },
  };

  const tabTriggerCls =
    'flex items-center justify-center gap-1.5 h-8 px-2 font-mono text-[10.5px] uppercase tracking-[0.05em] text-[var(--ink-soft)] rounded-none data-[state=active]:bg-[var(--ink)] data-[state=active]:text-[var(--bg)] data-[state=active]:shadow-none transition-colors cursor-pointer';

  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
        className
      )}
      id="weather-charts"
    >
      <div className="flex items-center justify-between mb-4 border-b border-[var(--line)] pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em]">
            <BarChart3 className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Meteorological Telemetry Charts</span>
          </div>
          <p className="text-[12px] text-[var(--muted)] mt-0.5">
            Click any data point on a curve to highlight that waypoint on the map
          </p>
        </div>
      </div>

      <Tabs defaultValue="temperature" className="w-full">
        <TabsList className="grid w-full grid-cols-4 h-auto p-0 bg-[var(--bg)] border border-[var(--line-strong)] rounded-none mb-4 divide-x divide-[var(--line)]">
          <TabsTrigger value="temperature" className={tabTriggerCls}>
            <TrendingUp className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">Temperature</span>
            <span className="sm:hidden">Temp</span>
          </TabsTrigger>
          <TabsTrigger value="precipitation" className={tabTriggerCls}>
            <Droplets className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">Precipitation</span>
            <span className="sm:hidden">Rain</span>
          </TabsTrigger>
          <TabsTrigger value="wind" className={tabTriggerCls}>
            <Wind className="h-3 w-3 shrink-0" />
            <span>Wind</span>
          </TabsTrigger>
          <TabsTrigger value="atmospheric" className={tabTriggerCls}>
            <Gauge className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">Atmospheric</span>
            <span className="sm:hidden">Atmo</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="temperature" className="space-y-4">
          <div className="h-64 p-3 bg-[var(--surface)]/45 border border-[var(--line)]">
            <Line key={`temp-${scheme}`} data={temperatureData} options={chartOptions} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 border border-[var(--line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] font-mono text-xs tabular-nums">
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Min Temp</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatTemperature(Math.min(...forecasts.map((f) => f.weather.temp)), units)}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Max Temp</p>
              <p className="font-semibold text-[var(--accent)] text-sm mt-0.5">
                {formatTemperature(Math.max(...forecasts.map((f) => f.weather.temp)), units)}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Avg Temp</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatTemperature(
                  forecasts.reduce((sum, f) => sum + f.weather.temp, 0) / forecasts.length,
                  units
                )}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Range</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {(
                  (Math.max(...forecasts.map((f) => f.weather.temp)) -
                    Math.min(...forecasts.map((f) => f.weather.temp))) *
                  (isImperial ? 1.8 : 1)
                ).toFixed(1)}
                {tempUnitLabel}
              </p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="precipitation" className="space-y-4">
          <div className="h-64 p-3 bg-[var(--surface)]/45 border border-[var(--line)]">
            <Bar key={`rain-${scheme}`} data={precipitationData} options={chartOptions} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 border border-[var(--line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] font-mono text-xs tabular-nums">
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Total Precip</p>
              <p className="font-semibold text-[var(--meteo-rain)] text-sm mt-0.5">
                {formatPrecipitation(
                  forecasts.reduce(
                    (sum, f) => sum + (f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0),
                    0
                  ),
                  units
                )}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Max Hourly</p>
              <p className="font-semibold text-[var(--accent)] text-sm mt-0.5">
                {formatPrecipitation(
                  Math.max(
                    ...forecasts.map(
                      (f) => f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0
                    )
                  ),
                  units
                )}
              </p>
            </div>
            <div className="p-3 text-center col-span-2 md:col-span-1">
              <p className="text-[var(--muted)] text-[10px] uppercase">Wet Waypoints</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {
                  forecasts.filter(
                    (f) => (f.weather.rain?.['1h'] || 0) > 0 || (f.weather.snow?.['1h'] || 0) > 0
                  ).length
                }{' '}
                / {forecasts.length}
              </p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="wind" className="space-y-4">
          <div className="h-64 p-3 bg-[var(--surface)]/45 border border-[var(--line)]">
            <Line key={`wind-${scheme}`} data={windData} options={chartOptions} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 border border-[var(--line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] font-mono text-xs tabular-nums">
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Min Wind</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatWindSpeed(
                  Math.min(...forecasts.map((f) => f.weather.wind_speed)),
                  units
                )}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Max Wind</p>
              <p className="font-semibold text-[var(--accent)] text-sm mt-0.5">
                {formatWindSpeed(
                  Math.max(...forecasts.map((f) => f.weather.wind_speed)),
                  units
                )}
              </p>
            </div>
            <div className="p-3 text-center col-span-2 md:col-span-1">
              <p className="text-[var(--muted)] text-[10px] uppercase">Avg Wind</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatWindSpeed(
                  forecasts.reduce((sum, f) => sum + f.weather.wind_speed, 0) / forecasts.length,
                  units
                )}
              </p>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="atmospheric" className="space-y-4">
          <div className="h-64 p-3 bg-[var(--surface)]/45 border border-[var(--line)]">
            <Line key={`atmo-${scheme}`} data={atmosphericData} options={atmosphericOptions} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 border border-[var(--line)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--line)] font-mono text-xs tabular-nums">
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Min Humidity</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatPercentage(Math.min(...forecasts.map((f) => f.weather.humidity)))}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Max Humidity</p>
              <p className="font-semibold text-[var(--ink)] text-sm mt-0.5">
                {formatPercentage(Math.max(...forecasts.map((f) => f.weather.humidity)))}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Min Pressure</p>
              <p className="font-semibold text-[var(--accent)] text-sm mt-0.5">
                {formatPressure(Math.min(...forecasts.map((f) => f.weather.pressure)), units)}
              </p>
            </div>
            <div className="p-3 text-center">
              <p className="text-[var(--muted)] text-[10px] uppercase">Max Pressure</p>
              <p className="font-semibold text-[var(--accent)] text-sm mt-0.5">
                {formatPressure(Math.max(...forecasts.map((f) => f.weather.pressure)), units)}
              </p>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

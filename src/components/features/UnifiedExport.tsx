"use client";

import React, { useState, useRef } from 'react';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Download,
  FileText,
  Image as ImageIcon,
  FileSpreadsheet,
  FileCode,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { Route, WeatherForecast, AppSettings } from '@/types';
import {
  generateTextPDFReport,
  generateHTMLReport,
  generateCSVReport,
  generateGeoJSONReport,
  downloadBlob,
  generateExportFilename,
} from '@/lib/pdf-generator';
import {
  formatTemperature,
  formatWindSpeed,
  formatDistance,
  formatElevation,
  formatPressure,
  formatPrecipitation,
} from '@/lib/format';
import { toast } from 'sonner';

interface UnifiedExportProps {
  route: Route;
  forecasts: WeatherForecast[];
  settings: AppSettings;
  className?: string;
}

interface ExportOptions {
  includeCharts: boolean;
  includeMap: boolean;
  includeWeatherDetails: boolean;
  includeAlerts: boolean;
  includeStatistics: boolean;
}

export function UnifiedExport({ route, forecasts, settings, className }: UnifiedExportProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportOptions, setExportOptions] = useState<ExportOptions>({
    includeCharts: true,
    includeMap: true,
    includeWeatherDetails: true,
    includeAlerts: true,
    includeStatistics: true,
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleExportOptionChange = (key: keyof ExportOptions, value: boolean) => {
    setExportOptions((prev) => ({ ...prev, [key]: value }));
  };

  // PDF Export
  const handleExportPDF = async () => {
    if (!route || !forecasts.length) {
      toast.error('No data available for export');
      return;
    }

    setIsExporting(true);
    setExportProgress(0);

    try {
      const progressInterval = setInterval(() => {
        setExportProgress((prev) => Math.min(prev + 20, 90));
      }, 100);

      const pdfBlob = generateTextPDFReport(route, forecasts, settings);

      clearInterval(progressInterval);
      setExportProgress(100);

      const filename = generateExportFilename(route, 'pdf');
      downloadBlob(pdfBlob, filename);

      toast.success('PDF report generated');
      setTimeout(() => setExportProgress(0), 2000);
    } catch (error) {
      console.error('PDF export error:', error);
      toast.error('Failed to generate PDF report');
      setExportProgress(0);
    } finally {
      setIsExporting(false);
    }
  };

  // HTML Export
  const handleExportHTML = async () => {
    if (!route || !forecasts.length) {
      toast.error('No data available for export');
      return;
    }

    try {
      const htmlBlob = generateHTMLReport(route, forecasts, settings);
      const filename = generateExportFilename(route, 'html');
      downloadBlob(htmlBlob, filename);
      toast.success('HTML report exported');
    } catch (error) {
      console.error('HTML export error:', error);
      toast.error('Failed to export HTML report');
    }
  };

  // CSV Export
  const handleExportCSV = async () => {
    if (!route || !forecasts.length) {
      toast.error('No data available for export');
      return;
    }

    try {
      const csvBlob = generateCSVReport(route, forecasts, settings);
      const filename = generateExportFilename(route, 'csv');
      downloadBlob(csvBlob, filename);
      toast.success('CSV data exported');
    } catch (error) {
      console.error('CSV export error:', error);
      toast.error('Failed to export CSV data');
    }
  };

  // JSON Export
  const handleExportJSON = async () => {
    if (!route || !forecasts.length) {
      toast.error('No data available for export');
      return;
    }

    try {
      const exportData = {
        route,
        forecasts,
        settings,
        exportedAt: new Date().toISOString(),
        version: '2.0.0',
      };

      const jsonBlob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json',
      });

      const filename = generateExportFilename(route, 'json');
      downloadBlob(jsonBlob, filename);
      toast.success('JSON data exported');
    } catch (error) {
      console.error('JSON export error:', error);
      toast.error('Failed to export JSON data');
    }
  };

  // GeoJSON Export
  const handleExportGeoJSON = async () => {
    if (!route || !forecasts.length) {
      toast.error('No data available for export');
      return;
    }

    try {
      const geojsonBlob = generateGeoJSONReport(route, forecasts, settings);
      const filename = generateExportFilename(route, 'geojson');
      downloadBlob(geojsonBlob, filename);
      toast.success('GeoJSON route exported');
    } catch (error) {
      console.error('GeoJSON export error:', error);
      toast.error('Failed to export GeoJSON');
    }
  };

  // 2400px Monograph Warm-Paper Cue Sheet PNG Export
  const handleExportPNG = async () => {
    if (!canvasRef.current || !forecasts.length || !route) {
      toast.error('Unable to generate export image: missing route or forecast data');
      return;
    }

    setIsExporting(true);
    setExportProgress(10);

    try {
      let chartCanvas: HTMLCanvasElement | null = null;
      if (exportOptions.includeCharts) {
        const chartElem = document.querySelector('#weather-charts canvas') as HTMLCanvasElement | null;
        if (chartElem && chartElem.width > 0 && chartElem.height > 0) {
          chartCanvas = chartElem;
        }
      }

      let mapCanvas: HTMLCanvasElement | null = null;
      if (exportOptions.includeMap) {
        const mapCanvases = Array.from(
          document.querySelectorAll('#weather-map canvas')
        ) as HTMLCanvasElement[];
        const validCanvases = mapCanvases.filter(
          (c) => c !== canvasRef.current && c.width > 0 && c.height > 0
        );
        if (validCanvases.length > 0) {
          const maxW = Math.max(...validCanvases.map((c) => c.width));
          const maxH = Math.max(...validCanvases.map((c) => c.height));
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = maxW;
          tempCanvas.height = maxH;
          const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
          if (tempCtx) {
            validCanvases.forEach((c) => {
              try {
                const transform = c.style.transform;
                if (transform) {
                  const matrixMatch = transform.match(/^matrix\(([^\(]*)\)$/);
                  if (matrixMatch) {
                    const m = matrixMatch[1].split(',').map(Number);
                    tempCtx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
                  }
                } else {
                  tempCtx.setTransform(1, 0, 0, 1, 0, 0);
                }
                tempCtx.drawImage(c, 0, 0);
              } catch {
                // Ignore tainted canvas
              }
            });
            tempCtx.setTransform(1, 0, 0, 1, 0, 0);
            mapCanvas = tempCanvas;
          }
        }
      }

      setExportProgress(25);

      const temps = forecasts.map((f) => f.weather.temp);
      const feels = forecasts.map((f) => f.weather.feels_like);
      const winds = forecasts.map((f) => f.weather.wind_speed);
      const pressures = forecasts.map((f) => f.weather.pressure);
      const humidities = forecasts.map((f) => f.weather.humidity);
      const precips = forecasts.map(
        (f) => (f.weather.rain?.['1h'] || f.weather.snow?.['1h'] || 0)
      );

      const stats = {
        minTemp: Math.min(...temps),
        maxTemp: Math.max(...temps),
        avgTemp: temps.reduce((a, b) => a + b, 0) / temps.length,
        minFeels: Math.min(...feels),
        maxFeels: Math.max(...feels),
        maxWind: Math.max(...winds),
        avgWind: winds.reduce((a, b) => a + b, 0) / winds.length,
        minPressure: Math.min(...pressures),
        maxPressure: Math.max(...pressures),
        avgHumidity: humidities.reduce((a, b) => a + b, 0) / humidities.length,
        totalPrecip: precips.reduce((a, b) => a + b, 0),
        rainyPoints: precips.filter((p) => p > 0).length,
      };

      const allAlerts = forecasts.flatMap((f) => f.alerts || []);
      const uniqueAlerts = allAlerts.filter(
        (alert, idx, self) => idx === self.findIndex((a) => a.title === alert.title)
      );

      // Monograph Warm Matte Paper Palette
      const P = {
        bg: '#f4f1ea',
        surface: '#eae6dc',
        ink: '#141413',
        inkSoft: '#3b3934',
        muted: '#66625a',
        line: '#cfc9bc',
        lineStrong: '#141413',
        accent: '#c2352b',
        tail: '#1f7a4c',
        rain: '#2663a6',
        cross: '#a66a12',
      };

      const width = 2400;
      const margin = 100;
      const contentWidth = width - margin * 2;

      let totalHeight = 50 + 40 + 65 + 58 + 100 + 50;

      if (exportOptions.includeStatistics) {
        totalHeight += 40 + 180 + 50;
      }

      if (exportOptions.includeAlerts && uniqueAlerts.length > 0) {
        totalHeight += 40 + Math.min(uniqueAlerts.length, 2) * 100 + 50;
      }

      let chartDrawHeight = 0;
      if (exportOptions.includeCharts) {
        if (chartCanvas) {
          const aspect = chartCanvas.height / chartCanvas.width;
          chartDrawHeight = Math.round(Math.min(Math.max((contentWidth - 40) * aspect, 560), 820));
        } else {
          chartDrawHeight = 520;
        }
        totalHeight += 40 + chartDrawHeight + 40 + 50;
      }

      let mapDrawHeight = 0;
      if (exportOptions.includeMap) {
        if (mapCanvas) {
          const aspect = mapCanvas.height / mapCanvas.width;
          mapDrawHeight = Math.round(Math.min(Math.max((contentWidth - 40) * aspect, 620), 860));
        } else {
          mapDrawHeight = 540;
        }
        totalHeight += 40 + mapDrawHeight + 75 + 50;
      }

      const sampleIndices: number[] = [];
      if (exportOptions.includeWeatherDetails && forecasts.length > 0) {
        const maxRows = Math.min(forecasts.length, 8);
        const step = forecasts.length > 1 ? (forecasts.length - 1) / (maxRows - 1) : 1;
        for (let i = 0; i < maxRows; i++) {
          const idx = Math.min(Math.round(i * step), forecasts.length - 1);
          if (!sampleIndices.includes(idx)) {
            sampleIndices.push(idx);
          }
        }
        totalHeight += 40 + 55 + sampleIndices.length * 50 + 50;
      }

      totalHeight += 160;

      const canvas = canvasRef.current;
      canvas.width = width;
      canvas.height = totalHeight;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas context not available');

      setExportProgress(50);

      const drawBox = (
        x: number,
        y: number,
        w: number,
        h: number,
        fill?: string,
        stroke?: string,
        lineWidth = 1.5
      ) => {
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(x, y, w, h);
        }
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lineWidth;
          ctx.strokeRect(x, y, w, h);
        }
      };

      // Paper background + architectural framing rule
      ctx.fillStyle = P.bg;
      ctx.fillRect(0, 0, width, totalHeight);
      drawBox(36, 36, width - 72, totalHeight - 72, undefined, P.line, 2);

      let currentY = 60;

      // Top Monograph Masthead
      ctx.fillStyle = P.accent;
      ctx.fillRect(margin, currentY + 10, 14, 14);
      ctx.font = '600 16px monospace';
      ctx.fillStyle = P.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('FORECASTER. // ROUTE WEATHER CUE SHEET', margin + 28, currentY + 18);

      ctx.font = '15px monospace';
      ctx.fillStyle = P.muted;
      ctx.textAlign = 'right';
      ctx.fillText(
        `GENERATED ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC`,
        width - margin,
        currentY + 18
      );

      currentY += 56;

      // Title
      ctx.font = '600 46px Inter, system-ui, -apple-system, sans-serif';
      ctx.fillStyle = P.ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(route.name, margin, currentY);

      currentY += 62;

      // Route Spec Strip
      const routeCardHeight = 92;
      drawBox(margin, currentY, contentWidth, routeCardHeight, P.surface, P.lineStrong, 1.5);
      ctx.fillStyle = P.accent;
      ctx.fillRect(margin, currentY, 6, routeCardHeight);

      const routeStats = [
        `DIST ${formatDistance(route.totalDistance, settings.units)}`,
        `CLIMB +${formatElevation(route.totalElevationGain || 0, settings.units)}`,
        `WAYPOINTS ${forecasts.length}`,
        `STEP ${formatDistance(settings.forecastInterval, settings.units)}`,
        `MULTI-MODEL ENSEMBLE`,
      ];

      ctx.font = '500 16px monospace';
      ctx.fillStyle = P.ink;
      ctx.textBaseline = 'middle';
      ctx.fillText(routeStats.join('   ·   '), margin + 28, currentY + routeCardHeight / 2);

      currentY += routeCardHeight + 50;

      // 01. Metrics Grid
      if (exportOptions.includeStatistics) {
        ctx.font = '600 18px monospace';
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';
        ctx.fillText('01 · AGGREGATED METEOROLOGICAL METRICS', margin, currentY);

        currentY += 24;

        const cardGap = 20;
        const cardWidth = (contentWidth - 3 * cardGap) / 4;
        const cardHeight = 156;

        const metricCards = [
          {
            title: 'TEMPERATURE',
            main: `${formatTemperature(stats.minTemp, settings.units)} → ${formatTemperature(stats.maxTemp, settings.units)}`,
            sub: `Avg ${formatTemperature(stats.avgTemp, settings.units)} · Min feels ${formatTemperature(stats.minFeels, settings.units)}`,
            accent: P.accent,
          },
          {
            title: 'WIND VELOCITY',
            main: `Max ${formatWindSpeed(stats.maxWind, settings.units)}`,
            sub: `Avg ${formatWindSpeed(stats.avgWind, settings.units)} sustained`,
            accent: P.tail,
          },
          {
            title: 'PRECIPITATION',
            main: `${formatPrecipitation(stats.totalPrecip, settings.units)}`,
            sub: `${stats.rainyPoints} / ${forecasts.length} waypoints wet`,
            accent: P.rain,
          },
          {
            title: 'ATMOSPHERIC',
            main: `${formatPressure(stats.minPressure, settings.units)}`,
            sub: `Avg humidity ${stats.avgHumidity.toFixed(0)}%`,
            accent: P.ink,
          },
        ];

        metricCards.forEach((card, idx) => {
          const cardX = margin + idx * (cardWidth + cardGap);
          drawBox(cardX, currentY, cardWidth, cardHeight, P.surface, P.line, 1.5);
          ctx.fillStyle = card.accent;
          ctx.fillRect(cardX, currentY, cardWidth, 4);

          ctx.font = '600 13px monospace';
          ctx.fillStyle = P.muted;
          ctx.textAlign = 'left';
          ctx.fillText(card.title, cardX + 22, currentY + 34);

          ctx.font = '600 30px Inter, system-ui, sans-serif';
          ctx.fillStyle = P.ink;
          ctx.fillText(card.main, cardX + 22, currentY + 82);

          ctx.font = '14px monospace';
          ctx.fillStyle = P.inkSoft;
          ctx.fillText(card.sub, cardX + 22, currentY + 124);
        });

        currentY += cardHeight + 48;
      }

      // Alerts
      if (exportOptions.includeAlerts && uniqueAlerts.length > 0) {
        ctx.font = '600 18px monospace';
        ctx.fillStyle = P.accent;
        ctx.textAlign = 'left';
        ctx.fillText('WEATHER ADVISORIES', margin, currentY);

        currentY += 22;

        uniqueAlerts.slice(0, 2).forEach((alert) => {
          const alertHeight = 84;
          drawBox(margin, currentY, contentWidth, alertHeight, P.surface, P.accent, 1.5);
          ctx.fillStyle = P.accent;
          ctx.fillRect(margin, currentY, 6, alertHeight);

          ctx.font = '600 17px monospace';
          ctx.fillStyle = P.accent;
          ctx.textAlign = 'left';
          ctx.fillText(
            `${alert.title.toUpperCase()} (${alert.severity.toUpperCase()})`,
            margin + 24,
            currentY + 30
          );

          ctx.font = '15px Inter, system-ui, sans-serif';
          ctx.fillStyle = P.ink;
          const truncatedDesc =
            alert.description.length > 180
              ? `${alert.description.substring(0, 180)}…`
              : alert.description;
          ctx.fillText(truncatedDesc, margin + 24, currentY + 60);

          currentY += alertHeight + 14;
        });

        currentY += 30;
      }

      // 02. Weather Chart Section
      if (exportOptions.includeCharts) {
        ctx.font = '600 18px monospace';
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';
        ctx.fillText('02 · ELEVATION & THERMAL CURVES', margin, currentY);

        currentY += 24;

        const chartBoxHeight = chartDrawHeight + 40;
        drawBox(margin, currentY, contentWidth, chartBoxHeight, P.bg, P.lineStrong, 1.5);

        if (chartCanvas) {
          try {
            ctx.drawImage(chartCanvas, margin + 20, currentY + 20, contentWidth - 40, chartDrawHeight);
          } catch (err) {
            console.warn('Could not draw chart to canvas:', err);
          }
        } else if (forecasts.length >= 2) {
          const cx = margin + 80;
          const cy = currentY + 50;
          const cw = contentWidth - 160;
          const ch = chartDrawHeight - 90;
          const maxD = Math.max(route.totalDistance, 1);

          ctx.strokeStyle = P.line;
          ctx.lineWidth = 1;
          for (let g = 0; g <= 4; g++) {
            const gy = cy + (ch / 4) * g;
            ctx.beginPath();
            ctx.moveTo(cx, gy);
            ctx.lineTo(cx + cw, gy);
            ctx.stroke();
          }

          const elevs = route.points.map((p) => p.elevation ?? 0);
          const minEl = Math.min(...elevs);
          const maxEl = Math.max(...elevs);
          const elSpan = Math.max(maxEl - minEl, 50);
          ctx.beginPath();
          ctx.moveTo(cx, cy + ch);
          route.points.forEach((p) => {
            const px = cx + (p.distance / maxD) * cw;
            const py = cy + ch - (((p.elevation ?? minEl) - minEl) / elSpan) * (ch * 0.65);
            ctx.lineTo(px, py);
          });
          ctx.lineTo(cx + cw, cy + ch);
          ctx.closePath();
          ctx.fillStyle = 'rgba(194, 53, 43, 0.14)';
          ctx.fill();

          const minT = Math.min(...temps) - 2;
          const maxT = Math.max(...temps) + 2;
          const tSpan = Math.max(maxT - minT, 4);
          ctx.beginPath();
          ctx.strokeStyle = P.accent;
          ctx.lineWidth = 4;
          forecasts.forEach((f, idx) => {
            const px = cx + (f.routePoint.distance / maxD) * cw;
            const py = cy + ch - ((f.weather.temp - minT) / tSpan) * ch;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();

          ctx.beginPath();
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = P.ink;
          ctx.lineWidth = 2.5;
          forecasts.forEach((f, idx) => {
            const px = cx + (f.routePoint.distance / maxD) * cw;
            const py = cy + ch - ((f.weather.feels_like - minT) / tSpan) * ch;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.font = '600 14px monospace';
          ctx.fillStyle = P.accent;
          ctx.textAlign = 'left';
          ctx.fillText(
            `■ AIR TEMP (${formatTemperature(stats.minTemp, settings.units)} – ${formatTemperature(stats.maxTemp, settings.units)})`,
            cx,
            cy - 14
          );
          ctx.fillStyle = P.ink;
          ctx.fillText(`--- FEELS LIKE`, cx + 430, cy - 14);
          ctx.fillStyle = P.muted;
          ctx.fillText(
            `▲ ELEVATION (${formatElevation(minEl, settings.units)} – ${formatElevation(maxEl, settings.units)})`,
            cx + 650,
            cy - 14
          );

          ctx.textAlign = 'center';
          for (let k = 0; k <= 4; k++) {
            const frac = k / 4;
            ctx.fillText(formatDistance(maxD * frac, settings.units), cx + cw * frac, cy + ch + 28);
          }
        }

        currentY += chartBoxHeight + 48;
      }

      // 03. Map Schematic
      if (exportOptions.includeMap) {
        ctx.font = '600 18px monospace';
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';
        ctx.fillText('03 · ROUTE CARTOGRAPHY & WAYPOINTS', margin, currentY);

        currentY += 24;

        const mapBoxHeight = mapDrawHeight + 70;
        drawBox(margin, currentY, contentWidth, mapBoxHeight, P.bg, P.lineStrong, 1.5);

        if (mapCanvas) {
          try {
            ctx.drawImage(mapCanvas, margin + 20, currentY + 20, contentWidth - 40, mapDrawHeight);
          } catch (err) {
            console.warn('Could not draw map to canvas:', err);
          }
        } else if (route.points.length >= 2) {
          const mx = margin + 20;
          const my = currentY + 20;
          const mw = contentWidth - 40;
          const mh = mapDrawHeight;
          drawBox(mx, my, mw, mh, P.surface, P.line, 1);

          const lats = route.points.map((p) => p.lat);
          const lons = route.points.map((p) => p.lon);
          const minLat = Math.min(...lats);
          const maxLat = Math.max(...lats);
          const minLon = Math.min(...lons);
          const maxLon = Math.max(...lons);
          const latSpan = Math.max(maxLat - minLat, 0.005);
          const lonSpan = Math.max(maxLon - minLon, 0.005);
          const pad = 70;
          const scale = Math.min((mw - pad * 2) / lonSpan, (mh - pad * 2) / latSpan);
          const offsetX = mx + (mw - lonSpan * scale) / 2;
          const offsetY = my + (mh - latSpan * scale) / 2;
          const proj = (lat: number, lon: number) => ({
            x: offsetX + (lon - minLon) * scale,
            y: offsetY + (maxLat - lat) * scale,
          });

          ctx.beginPath();
          ctx.strokeStyle = P.accent;
          ctx.lineWidth = 5;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          route.points.forEach((p, idx) => {
            const pt = proj(p.lat, p.lon);
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();

          forecasts.forEach((f) => {
            const pt = proj(f.routePoint.lat, f.routePoint.lon);
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
            ctx.fillStyle = P.ink;
            ctx.fill();
            ctx.strokeStyle = P.bg;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.font = '600 14px monospace';
            ctx.fillStyle = P.ink;
            ctx.textAlign = 'center';
            ctx.fillText(formatTemperature(f.weather.temp, settings.units), pt.x, pt.y - 16);
          });
        }

        const legendY = currentY + mapDrawHeight + 44;
        ctx.font = '500 13px monospace';
        ctx.fillStyle = P.muted;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          'PROJECTION: EPSG:4326 (WGS 84)   ·   TIME-ALIGNED OPEN-METEO WAYPOINT FIXES',
          margin + 24,
          legendY
        );

        currentY += mapBoxHeight + 48;
      }

      // 04. Waypoint Cue Table
      if (exportOptions.includeWeatherDetails && sampleIndices.length > 0) {
        ctx.font = '600 18px monospace';
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';
        ctx.fillText('04 · WAYPOINT WEATHER CUE SHEET', margin, currentY);

        currentY += 24;

        const tableHeight = 55 + sampleIndices.length * 50;
        drawBox(margin, currentY, contentWidth, tableHeight, P.bg, P.lineStrong, 1.5);
        drawBox(margin, currentY, contentWidth, 55, P.surface, P.lineStrong, 1);

        ctx.font = '600 14px monospace';
        ctx.fillStyle = P.ink;
        ctx.textAlign = 'left';

        const colX = [
          margin + 24,
          margin + 120,
          margin + 320,
          margin + 520,
          margin + 740,
          margin + 960,
          margin + 1240,
          margin + 1480,
          margin + 1720,
          margin + 1960,
        ];

        ctx.fillText('#', colX[0], currentY + 34);
        ctx.fillText('DISTANCE', colX[1], currentY + 34);
        ctx.fillText('ELEVATION', colX[2], currentY + 34);
        ctx.fillText('TEMP', colX[3], currentY + 34);
        ctx.fillText('FEELS', colX[4], currentY + 34);
        ctx.fillText('WIND', colX[5], currentY + 34);
        ctx.fillText('HUMID', colX[6], currentY + 34);
        ctx.fillText('PRESSURE', colX[7], currentY + 34);
        ctx.fillText('PRECIP', colX[8], currentY + 34);
        ctx.fillText('CONDITIONS', colX[9], currentY + 34);

        let rowY = currentY + 55;

        sampleIndices.forEach((fIdx, rowIdx) => {
          const item = forecasts[fIdx];
          if (rowIdx % 2 === 1) {
            ctx.fillStyle = P.surface;
            ctx.fillRect(margin + 1, rowY, contentWidth - 2, 50);
          }

          ctx.strokeStyle = P.line;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(margin, rowY + 50);
          ctx.lineTo(margin + contentWidth, rowY + 50);
          ctx.stroke();

          ctx.font = '14px monospace';
          ctx.fillStyle = P.ink;

          const ptNumber = String(fIdx + 1).padStart(2, '0');
          const distStr = formatDistance(item.routePoint.distance, settings.units);
          const elevStr = item.routePoint.elevation
            ? formatElevation(item.routePoint.elevation, settings.units)
            : '—';
          const tempStr = formatTemperature(item.weather.temp, settings.units);
          const feelsStr = formatTemperature(item.weather.feels_like, settings.units);
          const windStr = formatWindSpeed(item.weather.wind_speed, settings.units);
          const humStr = `${Math.round(item.weather.humidity)}%`;
          const pressStr = formatPressure(item.weather.pressure, settings.units);
          const precipVal = item.weather.rain?.['1h'] || item.weather.snow?.['1h'] || 0;
          const precipStr =
            precipVal > 0 ? formatPrecipitation(precipVal, settings.units) : '0.0 mm';
          const condStr = (item.weather.weather[0]?.description || 'Clear').slice(0, 18);

          ctx.fillText(ptNumber, colX[0], rowY + 32);
          ctx.fillText(distStr, colX[1], rowY + 32);
          ctx.fillText(elevStr, colX[2], rowY + 32);
          ctx.fillText(tempStr, colX[3], rowY + 32);
          ctx.fillText(feelsStr, colX[4], rowY + 32);
          ctx.fillText(windStr, colX[5], rowY + 32);
          ctx.fillText(humStr, colX[6], rowY + 32);
          ctx.fillText(pressStr, colX[7], rowY + 32);
          ctx.fillText(precipStr, colX[8], rowY + 32);
          ctx.fillText(condStr, colX[9], rowY + 32);

          rowY += 50;
        });

        currentY += tableHeight + 48;
      }

      // Archival Footer
      ctx.strokeStyle = P.lineStrong;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(margin, currentY);
      ctx.lineTo(width - margin, currentY);
      ctx.stroke();

      currentY += 30;
      ctx.font = '600 15px monospace';
      ctx.fillStyle = P.ink;
      ctx.textAlign = 'left';
      ctx.fillText('FORECASTER. // FILIPPSH ROUTE WEATHER ARCHIVE', margin, currentY);

      ctx.font = '13px monospace';
      ctx.fillStyle = P.muted;
      ctx.fillText(
        'WGS 84 · 2400 PX PRINT-READY MONOGRAPH EXPORT',
        margin,
        currentY + 24
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = P.accent;
      ctx.fillText(`REF-${Date.now().toString(36).toUpperCase()}`, width - margin, currentY + 12);

      setExportProgress(90);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `forecaster-${route.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-${Date.now()}.png`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toast.success('2400px Monograph PNG sheet exported');
            setExportProgress(100);
          }
        },
        'image/png',
        1.0
      );
    } catch (error) {
      console.error('PNG export error:', error);
      toast.error('Failed to export weather forecast image');
    } finally {
      setIsExporting(false);
      setTimeout(() => setExportProgress(0), 1500);
    }
  };

  const tabTriggerCls =
    'h-8 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--ink-soft)] rounded-none data-[state=active]:bg-[var(--ink)] data-[state=active]:text-[var(--bg)] data-[state=active]:shadow-none transition-colors cursor-pointer';

  return (
    <div
      className={cn(
        'border border-[var(--line-strong)] bg-[var(--bg)] p-5 text-[var(--ink)]',
        className
      )}
    >
      <div className="flex items-center justify-between mb-4 border-b border-[var(--line)] pb-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.06em]">
            <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>Cue Sheet &amp; Data Export</span>
          </div>
          <p className="text-[12.5px] text-[var(--muted)] mt-0.5">
            Download printable route briefs or structured weather data
          </p>
        </div>
      </div>

      <Tabs defaultValue="reports" className="w-full">
        <TabsList className="grid w-full grid-cols-3 h-auto p-0 bg-[var(--bg)] border border-[var(--line-strong)] rounded-none mb-4 divide-x divide-[var(--line)]">
          <TabsTrigger value="reports" className={tabTriggerCls}>
            Reports
          </TabsTrigger>
          <TabsTrigger value="data" className={tabTriggerCls}>
            Raw Data
          </TabsTrigger>
          <TabsTrigger value="options" className={tabTriggerCls}>
            Options
          </TabsTrigger>
        </TabsList>

        <TabsContent value="reports" className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportHTML}
              disabled={isExporting}
              className="mono-btn h-10"
            >
              <FileText className="h-4 w-4" />
              <span>Export HTML Report</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDF}
              disabled={isExporting}
              className="mono-btn mono-btn-primary h-10"
            >
              <FileText className="h-4 w-4" />
              <span>{isExporting ? 'Generating…' : 'Export PDF Cue Sheet'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPNG}
              disabled={isExporting}
              className="mono-btn h-10 md:col-span-2"
            >
              <ImageIcon className="h-4 w-4 text-[var(--accent)]" />
              <span>Export 2400px Monograph PNG Sheet</span>
            </button>
          </div>

          {isExporting && exportProgress > 0 && (
            <div className="space-y-2 p-3 border border-[var(--line-strong)] bg-[var(--surface)] font-mono text-xs">
              <div className="flex items-center gap-2 text-[var(--ink)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                <span>Compiling export: {exportProgress}%</span>
              </div>
              <Progress value={exportProgress} className="w-full" />
            </div>
          )}
        </TabsContent>

        <TabsContent value="data" className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={isExporting}
              className="mono-btn h-10"
            >
              <FileSpreadsheet className="h-4 w-4 text-[var(--meteo-tail)]" />
              <span>CSV Table</span>
            </button>

            <button
              type="button"
              onClick={handleExportJSON}
              disabled={isExporting}
              className="mono-btn h-10"
            >
              <FileCode className="h-4 w-4 text-[var(--accent)]" />
              <span>JSON Payload</span>
            </button>

            <button
              type="button"
              onClick={handleExportGeoJSON}
              disabled={isExporting}
              className="mono-btn h-10"
            >
              <FileCode className="h-4 w-4 text-[var(--meteo-rain)]" />
              <span>GeoJSON Track</span>
            </button>
          </div>
        </TabsContent>

        <TabsContent value="options" className="space-y-3">
          <div className="divide-y divide-[var(--line)] border border-[var(--line-strong)] bg-[var(--surface)]/45">
            {(
              [
                ['includeCharts', 'Include Elevation & Weather Curves'],
                ['includeMap', 'Include Route Cartography'],
                ['includeWeatherDetails', 'Include Waypoint Cue Table'],
                ['includeAlerts', 'Include Weather Advisories'],
                ['includeStatistics', 'Include Aggregate Metrics'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between px-3.5 py-2.5">
                <Label
                  htmlFor={`export-${key}`}
                  className="text-[13px] text-[var(--ink)] cursor-pointer font-normal"
                >
                  {label}
                </Label>
                <Switch
                  id={`export-${key}`}
                  checked={exportOptions[key]}
                  onCheckedChange={(checked) => handleExportOptionChange(key, checked)}
                />
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      <div className="mt-4 pt-3 border-t border-[var(--line)] text-[12px] text-[var(--muted)] flex items-start gap-2">
        <CheckCircle className="h-3.5 w-3.5 text-[var(--meteo-tail)] shrink-0 mt-0.5" />
        <span>
          Standalone HTML, printable PDF cue sheet, 2400px warm-paper PNG sheet, CSV, JSON, and
          GeoJSON.
        </span>
      </div>
    </div>
  );
}

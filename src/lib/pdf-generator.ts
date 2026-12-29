import jsPDF from 'jspdf';
import { Route, WeatherForecast, AppSettings, ExportOptions } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatDistance,
  formatDateTime,
  formatPrecipitation,
  formatWindDirection,
  getWindDirectionArrow,
  convertTemp,
  convertWindSpeed,
} from './format';
import { EXPORT_CONFIG } from './constants';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generate PDF report from route and weather data
 */
export async function generatePDFReport(
  route: Route,
  forecasts: WeatherForecast[],
  settings: AppSettings,
  _options: ExportOptions = {
    includeMap: true,
    includeCharts: true,
    includeWeatherDetails: true,
    includeAlerts: true,
    format: 'pdf',
  }
): Promise<Blob> {
  return generateTextPDFReport(route, forecasts, settings);
}

/**
 * Download blob as file
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generate CSV report from route and weather data
 */
export function generateCSVReport(
  route: Route,
  forecasts: WeatherForecast[],
  settings: AppSettings
): Blob {
  const isImperial = settings.units === 'imperial';
  const tempUnit = isImperial ? '°F' : '°C';
  const windUnit = isImperial ? 'mph' : 'km/h';
  const distUnit = isImperial ? 'mi' : 'km';

  const headers = [
    `Distance (${distUnit})`,
    'Latitude',
    'Longitude',
    'Elevation (m)',
    'Estimated Time',
    `Temperature (${tempUnit})`,
    `Feels Like (${tempUnit})`,
    'Weather Condition',
    `Wind Speed (${windUnit})`,
    `Wind Gust (${windUnit})`,
    'Wind Direction',
    'Humidity (%)',
    'Pressure (hPa)',
    'Precipitation (mm/h)',
    'Rain Prob (%)',
    'UV Index',
    'Alerts',
  ];

  const rows = forecasts.map((forecast) => {
    const distVal = isImperial
      ? forecast.routePoint.distance * 0.621371
      : forecast.routePoint.distance;
    const tempVal = convertTemp(forecast.weather.temp, settings.units);
    const feelsVal = convertTemp(forecast.weather.feels_like, settings.units);
    const windVal = convertWindSpeed(forecast.weather.wind_speed, settings.units);
    const gustVal = forecast.weather.wind_gust
      ? convertWindSpeed(forecast.weather.wind_gust, settings.units)
      : windVal;
    const precip = (forecast.weather.rain?.['1h'] || forecast.weather.snow?.['1h']) || 0;

    return [
      distVal.toFixed(2),
      forecast.routePoint.lat.toFixed(6),
      forecast.routePoint.lon.toFixed(6),
      forecast.routePoint.elevation !== undefined ? Math.round(forecast.routePoint.elevation) : '',
      forecast.routePoint.estimatedTime ? formatDateTime(forecast.routePoint.estimatedTime) : '',
      tempVal.toFixed(1),
      feelsVal.toFixed(1),
      forecast.weather.weather[0]?.description || '',
      windVal.toFixed(1),
      gustVal.toFixed(1),
      `${formatWindDirection(forecast.weather.wind_deg)} (${Math.round(forecast.weather.wind_deg)}°)`,
      forecast.weather.humidity.toString(),
      Math.round(forecast.weather.pressure).toString(),
      precip.toFixed(1),
      Math.round((forecast.weather.pop ?? 0) * 100).toString(),
      (forecast.weather.uvi ?? 0).toFixed(1),
      forecast.alerts?.map((alert) => alert.title).join('; ') || '',
    ].map(escapeCsvCell);
  });

  const csvContent = [
    `# Weather Forecast Report for ${route.name.replace(/[\r\n]/g, ' ')}`,
    `# Generated on ${formatDateTime(new Date())}`,
    `# Route Distance: ${formatDistance(route.totalDistance, settings.units)}`,
    `# Total Points: ${forecasts.length}`,
    '',
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.join(',')),
  ].join('\n');

  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

/**
 * Generate HTML report from route and weather data (XSS-safe escaped output)
 */
export function generateHTMLReport(
  route: Route,
  forecasts: WeatherForecast[],
  settings: AppSettings
): Blob {
  const totalAlerts = forecasts.reduce((sum, f) => sum + (f.alerts?.length || 0), 0);
  const temps = forecasts.map((f) => f.weather.temp);
  const winds = forecasts.map((f) => f.weather.wind_speed);
  const safeRouteName = escapeHtml(route.name);

  const forecastRows = forecasts
    .map((f, i) => {
      const timeStr = f.routePoint.estimatedTime ? escapeHtml(formatDateTime(f.routePoint.estimatedTime)) : '-';
      const tempStr = escapeHtml(formatTemperature(f.weather.temp, settings.units));
      const feelsStr = escapeHtml(formatTemperature(f.weather.feels_like, settings.units));
      const condStr = escapeHtml(f.weather.weather[0]?.description || 'Clear');
      const windStr = escapeHtml(
        `${formatWindSpeed(f.weather.wind_speed, settings.units)} ${formatWindDirection(f.weather.wind_deg)}`
      );
      const rainVal = (f.weather.rain?.['1h'] || f.weather.snow?.['1h']) || 0;
      const rainStr = rainVal > 0 ? escapeHtml(formatPrecipitation(rainVal, settings.units)) : '-';
      const alertsStr =
        f.alerts
          ?.map((a) => `<span style="color:#dc2626;font-weight:600;">⚠️ ${escapeHtml(a.title)}</span>`)
          .join('<br/>') || '-';

      return `
      <tr>
        <td>#${i + 1} (${escapeHtml(formatDistance(f.routePoint.distance, settings.units))})</td>
        <td>${timeStr}</td>
        <td><strong>${tempStr}</strong> <span style="color:#64748b;font-size:0.85em;">(${feelsStr})</span></td>
        <td>${condStr}</td>
        <td>${windStr}</td>
        <td>${Math.round(f.weather.humidity)}%</td>
        <td>${rainStr}</td>
        <td>${alertsStr}</td>
      </tr>
    `;
    })
    .join('');

  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Weather Forecast Report - ${safeRouteName}</title>
    <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 40px; line-height: 1.6; color: #1e293b; background: #ffffff; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #b45309; padding-bottom: 20px; }
        .header h1 { color: #0f172a; margin: 0 0 8px 0; }
        .header h2 { color: #b45309; margin: 0 0 6px 0; font-weight: 600; }
        .summary-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin: 20px 0 30px 0; }
        .summary-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; text-align: center; }
        .summary-card .label { font-size: 0.85em; color: #64748b; font-weight: 500; }
        .summary-card .value { font-size: 1.3em; font-weight: 700; color: #0f172a; margin-top: 4px; }
        .forecast-table { width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 0.9em; }
        .forecast-table th, .forecast-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        .forecast-table th { background: #f1f5f9; font-weight: 600; color: #334155; }
        .forecast-table tr:nth-child(even) { background: #f8fafc; }
        .forecast-table tr:hover { background: #f1f5f9; }
        .footer { margin-top: 40px; text-align: center; color: #94a3b8; font-size: 0.85em; border-top: 1px solid #e2e8f0; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Forecaster Weather Report</h1>
        <h2>${safeRouteName}</h2>
        <p>Generated on ${escapeHtml(formatDateTime(new Date()))}</p>
    </div>

    <div class="summary-grid">
        <div class="summary-card">
            <div class="label">Total Distance</div>
            <div class="value">${escapeHtml(formatDistance(route.totalDistance, settings.units))}</div>
        </div>
        <div class="summary-card">
            <div class="label">Forecast Points</div>
            <div class="value">${forecasts.length}</div>
        </div>
        <div class="summary-card">
            <div class="label">Temp Range</div>
            <div class="value">${escapeHtml(formatTemperature(Math.min(...temps), settings.units))} - ${escapeHtml(formatTemperature(Math.max(...temps), settings.units))}</div>
        </div>
        <div class="summary-card">
            <div class="label">Peak Wind</div>
            <div class="value">${escapeHtml(formatWindSpeed(Math.max(...winds), settings.units))}</div>
        </div>
        <div class="summary-card">
            <div class="label">Weather Alerts</div>
            <div class="value">${totalAlerts}</div>
        </div>
    </div>

    <h3>Detailed Route Forecast</h3>
    <table class="forecast-table">
        <thead>
            <tr>
                <th>Point</th>
                <th>Estimated Time</th>
                <th>Temp (Feels)</th>
                <th>Condition</th>
                <th>Wind</th>
                <th>Humidity</th>
                <th>Precipitation</th>
                <th>Alerts</th>
            </tr>
        </thead>
        <tbody>
            ${forecastRows}
        </tbody>
    </table>

    <div class="footer">
        <p>Generated by Forecaster &bull; Outdoor Weather Planning</p>
    </div>
</body>
</html>`;

  return new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
}

/**
 * Generate GeoJSON FeatureCollection with embedded weather metadata
 */
export function generateGeoJSONReport(
  route: Route,
  forecasts: WeatherForecast[],
  settings: AppSettings
): Blob {
  const geojson = {
    type: 'FeatureCollection',
    metadata: {
      name: route.name,
      totalDistanceKm: route.totalDistance,
      totalElevationGainM: route.totalElevationGain,
      units: settings?.units || 'metric',
      generatedAt: new Date().toISOString(),
      generator: 'Forecaster Weather Planner',
    },
    features: [
      {
        type: 'Feature',
        properties: {
          name: route.name,
          distanceKm: route.totalDistance,
          elevationGainM: route.totalElevationGain,
        },
        geometry: {
          type: 'LineString',
          coordinates: route.points.map((p) => [p.lon, p.lat, p.elevation || 0]),
        },
      },
      ...forecasts.map((f, i) => ({
        type: 'Feature',
        properties: {
          index: i + 1,
          distanceKm: f.routePoint.distance,
          estimatedTime: f.routePoint.estimatedTime
            ? new Date(f.routePoint.estimatedTime).toISOString()
            : undefined,
          temperatureC: f.weather.temp,
          feelsLikeC: f.weather.feels_like,
          condition: f.weather.weather[0]?.description || 'Clear',
          windSpeedMs: f.weather.wind_speed,
          windSpeedKmh: Number((f.weather.wind_speed * 3.6).toFixed(1)),
          windGustKmh: f.weather.wind_gust
            ? Number((f.weather.wind_gust * 3.6).toFixed(1))
            : undefined,
          windDirectionDeg: f.weather.wind_deg,
          humidityPct: f.weather.humidity,
          pressureHpa: f.weather.pressure,
          precipitationMmh: (f.weather.rain?.['1h'] || f.weather.snow?.['1h']) || 0,
          precipitationProbPct: Math.round((f.weather.pop ?? 0) * 100),
          uvIndex: f.weather.uvi ?? 0,
          alerts: f.alerts?.map((a) => a.title) || [],
        },
        geometry: {
          type: 'Point',
          coordinates: [f.routePoint.lon, f.routePoint.lat, f.routePoint.elevation || 0],
        },
      })),
    ],
  };

  return new Blob([JSON.stringify(geojson, null, 2)], {
    type: 'application/geo+json;charset=utf-8;',
  });
}

/**
 * Generate filename for export
 */
export function generateExportFilename(
  route: Route,
  format: 'pdf' | 'json' | 'csv' | 'html' | 'geojson' = 'pdf'
): string {
  const sanitizedName = route.name.replace(/[^a-zA-Z0-9-_]/g, '_');
  const timestamp = new Date().toISOString().split('T')[0];
  return `forecaster_${sanitizedName}_${timestamp}.${format}`;
}

/**
 * Generate text-based PDF report
 */
export function generateTextPDFReport(
  route: Route,
  forecasts: WeatherForecast[],
  settings: AppSettings
): Blob {
  const pdf = new jsPDF({
    orientation: EXPORT_CONFIG.PDF.ORIENTATION,
    unit: 'mm',
    format: EXPORT_CONFIG.PDF.FORMAT,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = EXPORT_CONFIG.PDF.MARGIN;
  let currentY = margin;

  const checkPageBreak = (requiredHeight: number) => {
    if (currentY + requiredHeight > pageHeight - margin) {
      pdf.addPage();
      currentY = margin;
    }
  };

  // Title Page
  pdf.setFontSize(22);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Weather Forecast Report', pageWidth / 2, currentY, { align: 'center' });
  currentY += 12;

  pdf.setFontSize(15);
  pdf.setFont('helvetica', 'normal');
  pdf.text(route.name, pageWidth / 2, currentY, { align: 'center' });
  currentY += 8;

  pdf.setFontSize(10);
  pdf.text(`Generated on ${formatDateTime(new Date())}`, pageWidth / 2, currentY, { align: 'center' });
  currentY += 16;

  // Route Summary
  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Route Summary', margin, currentY);
  currentY += 8;

  const speedDisplay =
    settings.units === 'imperial'
      ? `${(settings.averageSpeed * 0.621371).toFixed(1)} mph`
      : `${settings.averageSpeed} km/h`;

  const routeInfo = [
    ['Total Distance:', formatDistance(route.totalDistance, settings.units)],
    ['Elevation Gain:', route.totalElevationGain ? `+${Math.round(route.totalElevationGain)} m` : 'N/A'],
    ['Forecast Points:', forecasts.length.toString()],
    ['Start Time:', formatDateTime(settings.startTime)],
    ['Average Speed:', `${speedDisplay}${settings.climbAdjusted ? ' (grade-adjusted)' : ''}`],
  ];

  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'normal');

  routeInfo.forEach(([label, value]) => {
    pdf.text(label, margin, currentY);
    pdf.text(value, margin + 55, currentY);
    currentY += 6;
  });

  currentY += 10;

  // Weather Summary
  if (forecasts.length > 0) {
    checkPageBreak(45);

    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('Weather Summary', margin, currentY);
    currentY += 8;

    const temps = forecasts.map((f) => f.weather.temp);
    const winds = forecasts.map((f) => f.weather.wind_speed);
    const totalAlerts = forecasts.reduce((sum, f) => sum + (f.alerts?.length || 0), 0);

    const weatherSummary = [
      [
        'Temperature Range:',
        `${formatTemperature(Math.min(...temps), settings.units)} to ${formatTemperature(Math.max(...temps), settings.units)}`,
      ],
      [
        'Average Temperature:',
        formatTemperature(temps.reduce((a, b) => a + b, 0) / temps.length, settings.units),
      ],
      [
        'Wind Speed Range:',
        `${formatWindSpeed(Math.min(...winds), settings.units)} to ${formatWindSpeed(Math.max(...winds), settings.units)}`,
      ],
      ['Weather Alerts:', `${totalAlerts}`],
    ];

    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'normal');

    weatherSummary.forEach(([label, value]) => {
      pdf.text(label, margin, currentY);
      pdf.text(value, margin + 55, currentY);
      currentY += 6;
    });

    currentY += 10;
  }

  // Detailed Weather Data
  checkPageBreak(40);

  pdf.setFontSize(14);
  pdf.setFont('helvetica', 'bold');
  pdf.text('Detailed Weather Forecast', margin, currentY);
  currentY += 8;

  forecasts.forEach((forecast) => {
    checkPageBreak(26);

    pdf.setFontSize(11);
    pdf.setFont('helvetica', 'bold');
    pdf.text(`${formatDistance(forecast.routePoint.distance, settings.units)}`, margin, currentY);

    if (forecast.routePoint.estimatedTime) {
      pdf.setFont('helvetica', 'normal');
      pdf.text(`(${formatDateTime(forecast.routePoint.estimatedTime)})`, margin + 30, currentY);
    }

    currentY += 6;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);

    const weatherDetails = [
      `Temperature: ${formatTemperature(forecast.weather.temp, settings.units)} (feels like ${formatTemperature(forecast.weather.feels_like, settings.units)})`,
      `Condition: ${forecast.weather.weather[0]?.description || 'Unknown'}`,
      `Wind: ${formatWindSpeed(forecast.weather.wind_speed, settings.units)} ${getWindDirectionArrow(forecast.weather.wind_deg)} ${formatWindDirection(forecast.weather.wind_deg)} (${Math.round(forecast.weather.wind_deg)}°)`,
      `Humidity: ${Math.round(forecast.weather.humidity)}%  |  Pressure: ${Math.round(forecast.weather.pressure)} hPa  |  UV: ${(forecast.weather.uvi ?? 0).toFixed(1)}`,
    ];

    if (forecast.weather.rain?.['1h'] || forecast.weather.snow?.['1h']) {
      const precip = forecast.weather.rain?.['1h'] || forecast.weather.snow?.['1h'] || 0;
      weatherDetails.push(
        `Precipitation: ${formatPrecipitation(precip, settings.units)}/h (${Math.round((forecast.weather.pop ?? 0) * 100)}% prob)`
      );
    }

    if (forecast.alerts && forecast.alerts.length > 0) {
      weatherDetails.push(`ALERTS: ${forecast.alerts.map((a) => a.title).join(', ')}`);
    }

    weatherDetails.forEach((detail) => {
      pdf.text(detail, margin + 4, currentY);
      currentY += 4.2;
    });

    currentY += 3;
  });

  // Footer
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'normal');
    pdf.text(`Generated by Forecaster - Page ${i} of ${totalPages}`, pageWidth / 2, pageHeight - 10, {
      align: 'center',
    });
  }

  return new Blob([pdf.output('blob')], { type: 'application/pdf' });
}

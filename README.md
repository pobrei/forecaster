# Forecaster — Expedition Route Meteorology

Time-aligned GPX route weather planning workstation for cyclists, gravel/ultra riders, trail runners, and mountain athletes.

Upload a `.gpx` route (or pick a preset), set your departure time, speed, and sampling interval, and get hourly interpolated forecasts matched to your exact arrival time at every kilometer — across 6 free meteorological models with zero API keys required.

## Highlights

- **Time-Aligned Hourly Forecasting**: Queries Open-Meteo hourly forecasts (up to 16 days ahead) in UTC and interpolates temperature, feels-like, wind speed/gusts, circular wind direction, precipitation, UV index, visibility, and sunrise/sunset to each waypoint's exact ETA.
- **Grade-Adjusted Climbing ETA**: Optional climb-adjusted pacing mode adds realistic elevation-gain penalties so summit and finish arrival times reflect mountain routes.
- **Multi-Model Ensemble & Consensus**: Fetches **Open-Meteo Best Match**, **ECMWF IFS**, **NOAA GFS**, **DWD ICON**, **Météo-France**, and **CMC GEM** in parallel using native multi-coordinate batching. Switch the active baseline model or toggle **Ensemble Consensus** mode to drive the map, elevation drawer, and exports.
- **Aerodynamic Wind & Polyline Overlays**: Interactive OpenLayers map (Satellite, Dark, B&W, Terrain, Topo) with directional wind arrows pointing in airflow direction, plus live **Headwind / Crosswind / Tailwind** and **Temperature** route polyline coloring.
- **Synchronized Elevation & Telemetry**: Scrubbable SVG elevation/temp/rain/wind profile synced bidirectionally with the map, plus a dedicated **Telemetry** stage with **Kit & Layering Brief**, **Daylight / Sunset Warnings**, interactive timeline, and Chart.js graphs.
- **Metric & Imperial Units**: One-click `°C · KM` / `°F · MI` switching across every chart, map popup, table, and export.
- **Dossier Export & Atlas Archive**: Export reports in **PDF**, **2400px PNG**, **HTML**, **CSV**, **JSON**, and **GeoJSON**, and archive expeditions in MongoDB Atlas (with automatic in-memory fallback when unconfigured).

## Tech Stack

- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript
- **Styling**: Tailwind CSS v4 + Inter & JetBrains Mono
- **State**: Zustand (persisted settings & model preferences)
- **Maps**: OpenLayers 10 (Esri Satellite/Dark/Light/Relief + OpenTopoMap)
- **Charts**: Custom synchronized SVG + Chart.js 4
- **Weather Data**: Open-Meteo API (free, no key required)
- **Persistence**: MongoDB Atlas (optional; graceful in-memory fallback)

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Optional environment variables in `.env.local`:
- `MONGODB_URI` — enables persistent caching and Atlas Expedition Archive.

## Scripts

```bash
npm run dev          # Local development server
npm run type-check   # TypeScript strict check
npm run lint         # ESLint check
npm test             # Jest unit & component tests
npm run test:e2e     # Playwright end-to-end tests
npm run build        # Production Next.js build
```

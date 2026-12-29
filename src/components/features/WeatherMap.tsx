"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  X,
  Wind,
  Droplets,
  Gauge,
  CloudRain,
  Moon,
  Sun,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Route, WeatherForecast, SelectedWeatherPoint } from '@/types';
import {
  formatTemperature,
  formatWindSpeed,
  formatPressure,
  formatPrecipitation,
  formatWindDirection,
  getWindDirectionRotation,
  formatTime,
  formatDistance,
  formatElevation,
  convertTemp,
  calculateBearing,
  getRelativeWind,
  getRouteBearingAtDistance,
} from '@/lib/format';
import { MAP_CONFIG } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { playTactileClick } from '@/lib/audio-fx';
import { usePaperTheme } from '@/components/providers/ThemeProvider';

// OpenLayers imports
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import XYZ from 'ol/source/XYZ';
import { LineString, Point } from 'ol/geom';
import { Feature } from 'ol';
import { Style, Stroke, Circle, Fill, Text, Icon } from 'ol/style';
import { fromLonLat } from 'ol/proj';
import { defaults as defaultControls } from 'ol/control';
import Overlay from 'ol/Overlay';

export type BasemapMode = 'mono' | 'dark' | 'topo' | 'terrain' | 'satellite';
export type RouteColorMode = 'track' | 'wind' | 'temp';

interface WeatherMapProps {
  route?: Route;
  forecasts?: WeatherForecast[];
  units?: 'metric' | 'imperial';
  className?: string;
  selectedPoint?: SelectedWeatherPoint | null;
  hoveredPointIndex?: number | null;
  onPointSelect?: (forecastIndex: number, source: 'timeline' | 'chart' | 'map') => void;
  basemapMode?: BasemapMode;
  onBasemapChange?: (mode: BasemapMode) => void;
  routeColorMode?: RouteColorMode;
  isVisible?: boolean;
  activeTab?: string;
  windVectorsActive?: boolean;
  cloudsActive?: boolean;
}

const BASEMAP_ORDER: BasemapMode[] = ['mono', 'dark', 'topo', 'terrain', 'satellite'];

const BASEMAP_SOURCES: Record<
  BasemapMode,
  { name: string; label: string; shortLabel: string; url: string; maxZoom: number; attribution: string }
> = {
  mono: {
    name: 'Paper B&W',
    label: 'Paper',
    shortLabel: 'Paper',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16,
    attribution: '© Esri, HERE, Garmin',
  },
  dark: {
    name: 'Dark Slate',
    label: 'Dark',
    shortLabel: 'Dark',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 16,
    attribution: '© Esri, HERE, DeLorme',
  },
  topo: {
    name: 'Mountain Topo',
    label: 'Topo',
    shortLabel: 'Topo',
    url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    attribution: '© OpenTopoMap',
  },
  terrain: {
    name: 'Shaded Relief',
    label: 'Relief',
    shortLabel: 'Relief',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 13,
    attribution: '© Esri, USGS',
  },
  satellite: {
    name: 'Satellite',
    label: 'Satellite',
    shortLabel: 'Sat',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: '© Esri, Maxar',
  },
};

/**
 * Generate a crisp SVG Data URL for a directional wind vector arrow.
 * Arrow points in the direction the wind is BLOWING TOWARD.
 */
function createWindVectorSvg(
  windFromDeg: number,
  speedMs: number,
  isDarkSurface: boolean
): string {
  const blowTowardDeg = getWindDirectionRotation(windFromDeg);
  const bgFill = isDarkSurface ? '#111110' : '#f4f1ea';
  let color = isDarkSurface ? '#4ab57c' : '#1f7a4c'; // calm/gentle (< 6 m/s)
  if (speedMs >= 6 && speedMs < 11) {
    color = isDarkSurface ? '#e09f3e' : '#a66a12'; // moderate (22-40 km/h)
  } else if (speedMs >= 11) {
    color = isDarkSurface ? '#e05044' : '#c2352b'; // strong / gale (40+ km/h)
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="26" height="26" viewBox="0 0 26 26">
      <g transform="rotate(${blowTowardDeg} 13 13)">
        <circle cx="13" cy="13" r="10.5" fill="${bgFill}" fill-opacity="0.93" stroke="${color}" stroke-width="1.5" />
        <path d="M13 4.5 L16.8 12 L13 10.2 L9.2 12 Z" fill="${color}" />
        <line x1="13" y1="10.2" x2="13" y2="19.5" stroke="${color}" stroke-width="1.8" stroke-linecap="square" />
      </g>
    </svg>
  `;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function getTempColorHex(tempC: number, isDarkSurface: boolean): string {
  if (tempC <= 0) return isDarkSurface ? '#60a5fa' : '#1d5da8';
  if (tempC < 10) return isDarkSurface ? '#5da0e5' : '#2663a6';
  if (tempC < 20) return isDarkSurface ? '#4ab57c' : '#1f7a4c';
  if (tempC < 28) return isDarkSurface ? '#e09f3e' : '#a66a12';
  return isDarkSurface ? '#e05044' : '#c2352b';
}

export function WeatherMap({
  route,
  forecasts,
  units = 'metric',
  className,
  selectedPoint,
  hoveredPointIndex,
  onPointSelect,
  basemapMode: externalBasemap,
  onBasemapChange,
  routeColorMode = 'track',
  isVisible = true,
  activeTab,
  windVectorsActive = true,
  cloudsActive = false,
}: WeatherMapProps) {
  const { scheme } = usePaperTheme();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<Map | null>(null);
  const baseTileLayerRef = useRef<TileLayer | null>(null);
  const routeLayerRef = useRef<VectorLayer | null>(null);
  const weatherLayerRef = useRef<VectorLayer | null>(null);
  const windVectorLayerRef = useRef<VectorLayer | null>(null);
  const cloudVectorLayerRef = useRef<VectorLayer | null>(null);
  const reticleLayerRef = useRef<VectorLayer | null>(null);
  const hoverReticleLayerRef = useRef<VectorLayer | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<Overlay | null>(null);

  const [internalBasemap, setInternalBasemap] = useState<BasemapMode>(
    scheme === 'dark' ? 'dark' : 'mono'
  );
  const [localSelectedPoint, setLocalSelectedPoint] = useState<WeatherForecast | null>(null);
  const [localSelectedIndex, setLocalSelectedIndex] = useState<number | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const windVectorsActiveRef = useRef(windVectorsActive);
  useEffect(() => {
    windVectorsActiveRef.current = windVectorsActive;
  }, [windVectorsActive]);

  const onPointSelectRef = useRef(onPointSelect);
  useEffect(() => {
    onPointSelectRef.current = onPointSelect;
  }, [onPointSelect]);

  const currentBasemap = externalBasemap ?? internalBasemap;
  const isDarkSurface = currentBasemap === 'dark' || currentBasemap === 'satellite';
  const initialBasemapRef = useRef(currentBasemap);

  // Aerodynamic Relative Wind Analysis (Headwind / Tailwind / Crosswind)
  const localWindAnalysis = useMemo(() => {
    if (!localSelectedPoint) return null;
    const distance = localSelectedPoint.routePoint.distance;
    let heading = 0;
    if (route?.points && route.points.length >= 2) {
      heading = getRouteBearingAtDistance(route.points, distance);
    } else if (forecasts && forecasts.length >= 2) {
      const idx = forecasts.findIndex((f) => f.routePoint.distance === distance);
      if (idx !== -1) {
        const prev = forecasts[Math.max(0, idx - 1)].routePoint;
        const next = forecasts[Math.min(forecasts.length - 1, idx + 1)].routePoint;
        heading = calculateBearing(prev, next);
      }
    }
    return getRelativeWind(
      heading,
      localSelectedPoint.weather.wind_speed,
      localSelectedPoint.weather.wind_deg
    );
  }, [localSelectedPoint, route, forecasts]);

  const handleSwitchBasemap = (mode: BasemapMode) => {
    playTactileClick();
    if (onBasemapChange) {
      onBasemapChange(mode);
    } else {
      setInternalBasemap(mode);
    }
  };

  /**
   * Fit map viewport to the entire route bounds with responsive padding
   */
  const fitRouteToBounds = useCallback(
    (animate = true) => {
      if (!mapInstanceRef.current || !route || !route.points || route.points.length === 0) return;
      const map = mapInstanceRef.current;
      map.updateSize();
      const size = map.getSize();
      if (!size || size[0] <= 0 || size[1] <= 0) return;

      const coords = route.points.map((p) => fromLonLat([p.lon, p.lat]));
      if (coords.length === 0) return;
      const line = new LineString(coords);
      const extent = line.getExtent();
      if (!extent || !isFinite(extent[0]) || extent[0] >= extent[2]) return;

      const isMobile = size[0] < 640;
      const padding = isMobile ? [92, 26, 48, 22] : [76, 86, 64, 60];

      map.getView().fit(extent, {
        padding,
        maxZoom: 15,
        duration: animate ? 380 : 0,
      });
    },
    [route]
  );

  // Re-fit route whenever route or tab visibility switches to map
  useEffect(() => {
    if (isVisible || activeTab === 'map') {
      const timer = setTimeout(() => {
        fitRouteToBounds(true);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isVisible, activeTab, fitRouteToBounds]);

  const fitRouteToBoundsRef = useRef(fitRouteToBounds);
  useEffect(() => {
    fitRouteToBoundsRef.current = fitRouteToBounds;
  }, [fitRouteToBounds]);

  // 1. Initialize Map Instance (single leak-free click handler)
  useEffect(() => {
    if (!mapRef.current) return;

    const baseSource = new XYZ({
      url: BASEMAP_SOURCES[initialBasemapRef.current].url,
      maxZoom: BASEMAP_SOURCES[initialBasemapRef.current].maxZoom,
      crossOrigin: 'anonymous',
    });

    const baseTile = new TileLayer({
      source: baseSource,
    });
    baseTileLayerRef.current = baseTile;

    const map = new Map({
      target: mapRef.current,
      layers: [baseTile],
      view: new View({
        center: fromLonLat(MAP_CONFIG.DEFAULT_CENTER),
        zoom: MAP_CONFIG.DEFAULT_ZOOM,
        maxZoom: 19,
      }),
      controls: defaultControls({
        zoom: false,
        rotate: false,
        attribution: true,
        attributionOptions: {
          collapsed: true,
          collapsible: true,
        },
      }),
    });

    if (popupRef.current) {
      const overlay = new Overlay({
        element: popupRef.current,
        autoPan: { animation: { duration: 220 }, margin: 84 },
        positioning: 'bottom-center',
        stopEvent: true,
        offset: [0, -14],
      });
      map.addOverlay(overlay);
      overlayRef.current = overlay;
    }

    mapInstanceRef.current = map;
    setMapReady(true);

    map.on('click', (event) => {
      let foundForecast: WeatherForecast | null = null;
      let foundIdx: number | null = null;

      map.forEachFeatureAtPixel(
        event.pixel,
        (f) => {
          if (f && f.get('forecast')) {
            foundForecast = f.get('forecast') as WeatherForecast;
            foundIdx = f.get('forecastIndex') as number;
            return true;
          }
          return false;
        },
        { hitTolerance: 16 }
      );

      if (foundForecast && foundIdx !== null) {
        const f = foundForecast as WeatherForecast;
        const pointCoord = fromLonLat([f.routePoint.lon, f.routePoint.lat]);
        setLocalSelectedPoint(f);
        setLocalSelectedIndex(foundIdx);
        if (overlayRef.current) overlayRef.current.setPosition(pointCoord);
        map.getView().animate({
          center: pointCoord,
          duration: 360,
        });
        onPointSelectRef.current?.(foundIdx, 'map');
      } else {
        setLocalSelectedPoint(null);
        setLocalSelectedIndex(null);
        if (overlayRef.current) overlayRef.current.setPosition(undefined);
      }
    });

    let pointerMoveRaf: number | null = null;
    map.on('pointermove', (event) => {
      if (event.dragging) return;
      if (pointerMoveRaf !== null) cancelAnimationFrame(pointerMoveRaf);
      pointerMoveRaf = requestAnimationFrame(() => {
        const target = map.getTargetElement();
        if (!target) return;
        const hit = map.hasFeatureAtPixel(event.pixel);
        target.style.cursor = hit ? 'pointer' : '';
      });
    });

    const resizeObserver = new ResizeObserver((entries) => {
      map.updateSize();
      for (const entry of entries) {
        if (entry.contentRect.width > 50 && entry.contentRect.height > 50) {
          fitRouteToBoundsRef.current(false);
        }
      }
    });
    if (mapRef.current) {
      resizeObserver.observe(mapRef.current);
    }

    return () => {
      if (pointerMoveRaf !== null) cancelAnimationFrame(pointerMoveRaf);
      resizeObserver.disconnect();
      map.setTarget(undefined);
      mapInstanceRef.current = null;
      setMapReady(false);
    };
  }, []);

  // 2. Update Basemap Layer when mode changes
  useEffect(() => {
    if (!baseTileLayerRef.current) return;
    const config = BASEMAP_SOURCES[currentBasemap];
    baseTileLayerRef.current.setSource(
      new XYZ({
        url: config.url,
        maxZoom: config.maxZoom,
        crossOrigin: 'anonymous',
      })
    );
  }, [currentBasemap]);

  // 3. Render Route Polyline & Meteorological Fixes (surface-contrast aware)
  useEffect(() => {
    if (!mapInstanceRef.current || !route) return;
    const map = mapInstanceRef.current;

    if (routeLayerRef.current) {
      map.removeLayer(routeLayerRef.current);
      routeLayerRef.current = null;
    }
    if (weatherLayerRef.current) {
      map.removeLayer(weatherLayerRef.current);
      weatherLayerRef.current = null;
    }
    if (windVectorLayerRef.current) {
      map.removeLayer(windVectorLayerRef.current);
      windVectorLayerRef.current = null;
    }

    const accentHex = isDarkSurface ? '#e05044' : '#c2352b';
    const tailHex = isDarkSurface ? '#4ab57c' : '#1f7a4c';
    const crossHex = isDarkSurface ? '#e09f3e' : '#a66a12';
    const headHex = accentHex;
    const labelTextColor = isDarkSurface ? '#ece8df' : '#141413';
    const labelHaloColor = isDarkSurface ? '#111110' : '#f4f1ea';
    const casingColor = isDarkSurface ? 'rgba(17, 17, 16, 0.80)' : 'rgba(244, 241, 234, 0.92)';

    const routeFeatures: Feature[] = [];

    if (routeColorMode !== 'track' && forecasts && forecasts.length >= 2) {
      const allCoords = route.points.map((p) => fromLonLat([p.lon, p.lat]));
      const casingFeature = new Feature({ geometry: new LineString(allCoords) });
      casingFeature.setStyle(
        new Style({
          stroke: new Stroke({
            color: casingColor,
            width: 8,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        })
      );
      routeFeatures.push(casingFeature);

      for (let fIdx = 0; fIdx < forecasts.length - 1; fIdx++) {
        const fA = forecasts[fIdx];
        const fB = forecasts[fIdx + 1];
        const segPoints = route.points.filter(
          (p) =>
            p.distance >= fA.routePoint.distance - 0.05 &&
            p.distance <= fB.routePoint.distance + 0.05
        );
        const coords =
          segPoints.length >= 2
            ? segPoints.map((p) => fromLonLat([p.lon, p.lat]))
            : [
                fromLonLat([fA.routePoint.lon, fA.routePoint.lat]),
                fromLonLat([fB.routePoint.lon, fB.routePoint.lat]),
              ];

        let segColor = accentHex;
        if (routeColorMode === 'wind') {
          const heading = calculateBearing(fA.routePoint, fB.routePoint);
          const rel = getRelativeWind(heading, fA.weather.wind_speed, fA.weather.wind_deg);
          if (rel.type === 'Headwind') segColor = headHex;
          else if (rel.type === 'Tailwind') segColor = tailHex;
          else segColor = crossHex;
        } else if (routeColorMode === 'temp') {
          const avgTemp = (fA.weather.temp + fB.weather.temp) / 2;
          segColor = getTempColorHex(avgTemp, isDarkSurface);
        }

        const segFeature = new Feature({ geometry: new LineString(coords) });
        segFeature.setStyle(
          new Style({
            stroke: new Stroke({
              color: segColor,
              width: 4,
              lineCap: 'round',
              lineJoin: 'round',
            }),
          })
        );
        routeFeatures.push(segFeature);
      }
    } else {
      const routeCoordinates = route.points.map((p) => fromLonLat([p.lon, p.lat]));
      const routeLine = new LineString(routeCoordinates);
      const routeFeature = new Feature({ geometry: routeLine });

      routeFeature.setStyle([
        new Style({
          stroke: new Stroke({
            color: casingColor,
            width: 7,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        }),
        new Style({
          stroke: new Stroke({
            color: accentHex,
            width: 3.5,
            lineCap: 'round',
            lineJoin: 'round',
          }),
        }),
      ]);
      routeFeatures.push(routeFeature);
    }

    // Milestones (Start, Peak/Summit, Finish) — offset below to avoid colliding with temp badges
    const milestoneFeatures: Feature[] = [];
    if (route.points.length >= 2) {
      const startPt = route.points[0];
      const startFeature = new Feature({
        geometry: new Point(fromLonLat([startPt.lon, startPt.lat])),
      });
      startFeature.setStyle(
        new Style({
          image: new Circle({
            radius: 5.5,
            fill: new Fill({ color: tailHex }),
            stroke: new Stroke({ color: labelHaloColor, width: 2 }),
          }),
          text: new Text({
            text: 'START',
            font: '600 10px "IBM Plex Mono", monospace',
            fill: new Fill({ color: tailHex }),
            stroke: new Stroke({ color: labelHaloColor, width: 3 }),
            offsetY: 16,
          }),
        })
      );
      milestoneFeatures.push(startFeature);

      let peakIdx = 0;
      let maxElev = -Infinity;
      route.points.forEach((p, i) => {
        if ((p.elevation ?? 0) > maxElev) {
          maxElev = p.elevation ?? 0;
          peakIdx = i;
        }
      });

      if (maxElev > 0 && peakIdx !== 0 && peakIdx !== route.points.length - 1) {
        const peakPt = route.points[peakIdx];
        const peakFeature = new Feature({
          geometry: new Point(fromLonLat([peakPt.lon, peakPt.lat])),
        });
        peakFeature.setStyle(
          new Style({
            image: new Circle({
              radius: 5.5,
              fill: new Fill({ color: accentHex }),
              stroke: new Stroke({ color: labelHaloColor, width: 2 }),
            }),
            text: new Text({
              text: `▲ SUMMIT ${formatElevation(maxElev, units)}`,
              font: '600 10px "IBM Plex Mono", monospace',
              fill: new Fill({ color: accentHex }),
              stroke: new Stroke({ color: labelHaloColor, width: 3 }),
              offsetY: 22,
            }),
          })
        );
        milestoneFeatures.push(peakFeature);
      }

      const finishPt = route.points[route.points.length - 1];
      const finishFeature = new Feature({
        geometry: new Point(fromLonLat([finishPt.lon, finishPt.lat])),
      });
      finishFeature.setStyle(
        new Style({
          image: new Circle({
            radius: 5.5,
            fill: new Fill({ color: labelTextColor }),
            stroke: new Stroke({ color: labelHaloColor, width: 2 }),
          }),
          text: new Text({
            text: `FINISH ${formatDistance(route.totalDistance, units)}`,
            font: '600 10px "IBM Plex Mono", monospace',
            fill: new Fill({ color: labelTextColor }),
            stroke: new Stroke({ color: labelHaloColor, width: 3 }),
            offsetY: 22,
          }),
        })
      );
      milestoneFeatures.push(finishFeature);
    }

    const routeSource = new VectorSource({
      features: [...routeFeatures, ...milestoneFeatures],
    });

    const routeLayer = new VectorLayer({
      source: routeSource,
      zIndex: 10,
    });
    map.addLayer(routeLayer);
    routeLayerRef.current = routeLayer;

    if (forecasts && forecasts.length > 0) {
      const weatherFeatures: Feature[] = [];
      const windFeatures: Feature[] = [];

      forecasts.forEach((forecast, index) => {
        const coord = fromLonLat([forecast.routePoint.lon, forecast.routePoint.lat]);
        const pointGeom = new Point(coord);

        const weatherFeature = new Feature({
          geometry: pointGeom,
          forecast,
          forecastIndex: index,
        });

        const tempC = forecast.weather.temp;
        const displayTemp = Math.round(convertTemp(tempC, units));
        const tempColor = getTempColorHex(tempC, isDarkSurface);

        weatherFeature.setStyle(
          new Style({
            image: new Circle({
              radius: 6.5,
              fill: new Fill({ color: tempColor }),
              stroke: new Stroke({ color: labelHaloColor, width: 1.75 }),
            }),
            text: new Text({
              text: `${displayTemp}°`,
              font: '600 11px "IBM Plex Mono", monospace',
              fill: new Fill({ color: labelTextColor }),
              stroke: new Stroke({ color: labelHaloColor, width: 3 }),
              offsetY: -14,
            }),
          })
        );
        weatherFeatures.push(weatherFeature);

        const windFeature = new Feature({
          geometry: pointGeom,
          forecast,
          forecastIndex: index,
          isWindBarb: true,
        });

        const windIconUrl = createWindVectorSvg(
          forecast.weather.wind_deg,
          forecast.weather.wind_speed,
          isDarkSurface
        );

        windFeature.setStyle(
          new Style({
            image: new Icon({
              src: windIconUrl,
              scale: 0.85,
              anchor: [0.5, 0.5],
              displacement: [16, -2],
            }),
          })
        );
        windFeatures.push(windFeature);
      });

      const weatherSource = new VectorSource({ features: weatherFeatures });
      const weatherLayer = new VectorLayer({
        source: weatherSource,
        zIndex: 20,
      });
      map.addLayer(weatherLayer);
      weatherLayerRef.current = weatherLayer;

      const windSource = new VectorSource({ features: windFeatures });
      const windLayer = new VectorLayer({
        source: windSource,
        zIndex: 22,
        visible: windVectorsActiveRef.current,
      });
      map.addLayer(windLayer);
      windVectorLayerRef.current = windLayer;
    }

    fitRouteToBounds(false);
  }, [route, forecasts, units, routeColorMode, isDarkSurface, fitRouteToBounds]);

  // 4. Toggle Wind Vector barb layer visibility
  useEffect(() => {
    if (windVectorLayerRef.current) {
      windVectorLayerRef.current.setVisible(windVectorsActive);
    }
  }, [windVectorsActive]);

  // 5. Waypoint Cloud Density Meters
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (cloudVectorLayerRef.current) {
      map.removeLayer(cloudVectorLayerRef.current);
      cloudVectorLayerRef.current = null;
    }

    if (!cloudsActive) return;

    if (forecasts && forecasts.length > 0) {
      const cloudFeatures: Feature[] = [];
      const badgeBg = isDarkSurface ? 'rgba(17, 17, 16, 0.92)' : 'rgba(244, 241, 234, 0.94)';
      const badgeText = isDarkSurface ? '#ece8df' : '#141413';

      forecasts.forEach((f, index) => {
        const cloudCover = Math.round(f.weather.clouds ?? 0);
        const coord = fromLonLat([f.routePoint.lon, f.routePoint.lat]);
        const cloudFeature = new Feature({
          geometry: new Point(coord),
          forecast: f,
          forecastIndex: index,
        });

        let meterColor = isDarkSurface ? '#4ab57c' : '#1f7a4c';
        let statusLabel = 'CLR';
        if (cloudCover >= 80) {
          meterColor = isDarkSurface ? '#948f85' : '#66625a';
          statusLabel = 'OVC';
        } else if (cloudCover >= 50) {
          meterColor = isDarkSurface ? '#5da0e5' : '#2663a6';
          statusLabel = 'BKN';
        } else if (cloudCover >= 25) {
          meterColor = isDarkSurface ? '#e09f3e' : '#a66a12';
          statusLabel = 'SCT';
        }

        cloudFeature.setStyle([
          new Style({
            image: new Circle({
              radius: 13 + Math.round((cloudCover / 100) * 8),
              fill: new Fill({
                color: isDarkSurface ? 'rgba(17, 17, 16, 0.28)' : 'rgba(20, 20, 19, 0.08)',
              }),
              stroke: new Stroke({ color: meterColor, width: 1.5, lineDash: [3, 3] }),
            }),
            text: new Text({
              text: `${cloudCover}% ${statusLabel}`,
              font: '600 9px "IBM Plex Mono", monospace',
              fill: new Fill({ color: badgeText }),
              backgroundFill: new Fill({ color: badgeBg }),
              backgroundStroke: new Stroke({ color: meterColor, width: 1 }),
              padding: [2, 5, 2, 5],
              offsetY: -30,
            }),
          }),
        ]);

        cloudFeatures.push(cloudFeature);
      });

      if (cloudFeatures.length > 0) {
        const cloudVectorLayer = new VectorLayer({
          source: new VectorSource({ features: cloudFeatures }),
          zIndex: 16,
        });
        map.addLayer(cloudVectorLayer);
        cloudVectorLayerRef.current = cloudVectorLayer;
      }
    }

    return () => {
      if (cloudVectorLayerRef.current) {
        map.removeLayer(cloudVectorLayerRef.current);
        cloudVectorLayerRef.current = null;
      }
    };
  }, [cloudsActive, forecasts, mapReady, isDarkSurface]);

  // 6. Synchronized Reticle Beacon when selectedPoint changes
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (reticleLayerRef.current) {
      map.removeLayer(reticleLayerRef.current);
      reticleLayerRef.current = null;
    }

    if (!selectedPoint) {
      setLocalSelectedPoint(null);
      setLocalSelectedIndex(null);
      if (overlayRef.current) overlayRef.current.setPosition(undefined);
      return;
    }

    const forecast = selectedPoint.forecast;
    const coord = fromLonLat([forecast.routePoint.lon, forecast.routePoint.lat]);
    const accentHex = isDarkSurface ? '#e05044' : '#c2352b';
    const haloHex = isDarkSurface ? '#111110' : '#f4f1ea';

    const reticleFeature = new Feature({
      geometry: new Point(coord),
    });

    reticleFeature.setStyle([
      new Style({
        image: new Circle({
          radius: 14,
          fill: new Fill({
            color: isDarkSurface ? 'rgba(224, 80, 68, 0.22)' : 'rgba(194, 53, 43, 0.16)',
          }),
          stroke: new Stroke({ color: accentHex, width: 1.75, lineDash: [4, 3] }),
        }),
      }),
      new Style({
        image: new Circle({
          radius: 5,
          fill: new Fill({ color: accentHex }),
          stroke: new Stroke({ color: haloHex, width: 2 }),
        }),
      }),
    ]);

    const reticleSource = new VectorSource({ features: [reticleFeature] });
    const reticleLayer = new VectorLayer({
      source: reticleSource,
      zIndex: 30,
    });
    map.addLayer(reticleLayer);
    reticleLayerRef.current = reticleLayer;

    setLocalSelectedPoint(forecast);
    setLocalSelectedIndex(selectedPoint.forecastIndex);
    if (overlayRef.current) overlayRef.current.setPosition(coord);
    if (selectedPoint.source !== 'map') {
      map.getView().animate({
        center: coord,
        duration: 320,
      });
    }
  }, [selectedPoint, isDarkSurface]);

  // 7. Synchronized Hover Beacon during elevation scrubbing
  useEffect(() => {
    if (!mapInstanceRef.current) return;
    const map = mapInstanceRef.current;

    if (hoverReticleLayerRef.current) {
      map.removeLayer(hoverReticleLayerRef.current);
      hoverReticleLayerRef.current = null;
    }

    if (
      hoveredPointIndex === null ||
      hoveredPointIndex === undefined ||
      !forecasts ||
      !forecasts[hoveredPointIndex]
    ) {
      return;
    }

    const forecast = forecasts[hoveredPointIndex];
    const coord = fromLonLat([forecast.routePoint.lon, forecast.routePoint.lat]);
    const accentHex = isDarkSurface ? '#e05044' : '#c2352b';
    const dotFill = isDarkSurface ? '#ece8df' : '#141413';

    const hoverFeature = new Feature({
      geometry: new Point(coord),
    });

    hoverFeature.setStyle([
      new Style({
        image: new Circle({
          radius: 11,
          fill: new Fill({
            color: isDarkSurface ? 'rgba(224, 80, 68, 0.24)' : 'rgba(194, 53, 43, 0.16)',
          }),
          stroke: new Stroke({ color: accentHex, width: 1.75, lineDash: [3, 3] }),
        }),
      }),
      new Style({
        image: new Circle({
          radius: 4,
          fill: new Fill({ color: dotFill }),
          stroke: new Stroke({ color: accentHex, width: 1.5 }),
        }),
      }),
    ]);

    const hoverSource = new VectorSource({ features: [hoverFeature] });
    const hoverLayer = new VectorLayer({
      source: hoverSource,
      zIndex: 35,
    });
    map.addLayer(hoverLayer);
    hoverReticleLayerRef.current = hoverLayer;
  }, [hoveredPointIndex, forecasts, isDarkSurface]);

  const handleZoomIn = () => {
    if (!mapInstanceRef.current) return;
    const view = mapInstanceRef.current.getView();
    const zoom = view.getZoom();
    if (zoom !== undefined) view.setZoom(Math.min(zoom + 1, MAP_CONFIG.MAX_ZOOM));
  };

  const handleZoomOut = () => {
    if (!mapInstanceRef.current) return;
    const view = mapInstanceRef.current.getView();
    const zoom = view.getZoom();
    if (zoom !== undefined) view.setZoom(Math.max(zoom - 1, MAP_CONFIG.MIN_ZOOM));
  };

  const handleResetView = () => {
    playTactileClick();
    fitRouteToBounds(true);
  };

  const handleStepWaypoint = (delta: number) => {
    if (!forecasts || forecasts.length === 0 || localSelectedIndex === null) return;
    const nextIdx = Math.max(0, Math.min(forecasts.length - 1, localSelectedIndex + delta));
    if (nextIdx === localSelectedIndex) return;
    playTactileClick();
    const nextForecast = forecasts[nextIdx];
    const pointCoord = fromLonLat([nextForecast.routePoint.lon, nextForecast.routePoint.lat]);
    setLocalSelectedPoint(nextForecast);
    setLocalSelectedIndex(nextIdx);
    if (overlayRef.current) overlayRef.current.setPosition(pointCoord);
    mapInstanceRef.current?.getView().animate({ center: pointCoord, duration: 280 });
    onPointSelect?.(nextIdx, 'map');
  };

  return (
    <div
      id="weather-map"
      className={cn(
        'relative w-full h-full overflow-hidden select-none bg-[var(--surface)]',
        className
      )}
    >
      {/* Map Canvas Mount */}
      <div ref={mapRef} className="w-full h-full bg-[var(--surface)]" />

      {/* Floating Monograph Basemap Switcher (Top Left) */}
      <div className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-20 flex items-center bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--line-strong)] font-mono text-[10px] max-w-[calc(100%-20px)] sm:max-w-none overflow-x-auto no-scrollbar">
        {BASEMAP_ORDER.map((mode, idx) => (
          <button
            key={mode}
            type="button"
            onClick={() => handleSwitchBasemap(mode)}
            className={cn(
              'h-7 px-2 sm:px-2.5 uppercase tracking-[0.06em] transition-colors cursor-pointer whitespace-nowrap',
              idx > 0 && 'border-l border-[var(--line)]',
              currentBasemap === mode
                ? 'bg-[var(--ink)] text-[var(--bg)] font-medium'
                : 'text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)]'
            )}
          >
            <span className="hidden sm:inline">{BASEMAP_SOURCES[mode].label}</span>
            <span className="sm:hidden">{BASEMAP_SOURCES[mode].shortLabel}</span>
          </button>
        ))}
      </div>

      {/* Floating Navigation Controls */}
      <div className="absolute top-[118px] sm:top-32 right-2.5 sm:right-3 z-20 flex flex-col bg-[var(--glass-bg)] backdrop-blur-md border border-[var(--line-strong)]">
        <button
          type="button"
          onClick={handleZoomIn}
          title="Zoom In"
          className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          title="Zoom Out"
          className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-t border-[var(--line)] transition-colors cursor-pointer"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        {route && (
          <button
            type="button"
            onClick={handleResetView}
            title="Recenter Route"
            className="h-7 w-7 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--accent)] hover:bg-[var(--surface)] border-t border-[var(--line)] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Interactive Waypoint Dossier Popup */}
      <div
        ref={popupRef}
        className={cn(
          'p-3.5 sm:p-4 font-mono text-xs text-[var(--ink)] w-[304px] sm:w-[344px] max-w-[calc(100vw-28px)] pointer-events-auto select-text',
          !localSelectedPoint && 'hidden'
        )}
      >
        {localSelectedPoint && (
          <div className="space-y-2.5">
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-[var(--line)] pb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap tabular-nums">
                  <span className="px-1.5 py-0.5 bg-[var(--ink)] text-[var(--bg)] font-medium text-[10.5px]">
                    {formatDistance(localSelectedPoint.routePoint.distance, units)}
                  </span>
                  <span className="text-[var(--ink)] text-[11px] font-medium">
                    ALT {formatElevation(localSelectedPoint.routePoint.elevation ?? 0, units)}
                  </span>
                  {localSelectedPoint.weather.is_day === false && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--meteo-night)] text-[var(--meteo-night)] text-[9px] uppercase">
                      <Moon className="h-2.5 w-2.5" /> Dark
                    </span>
                  )}
                  {localSelectedPoint.weather.is_day === true && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--line-strong)] text-[var(--muted)] text-[9px] uppercase">
                      <Sun className="h-2.5 w-2.5" /> Day
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-1 text-[9.5px] text-[var(--muted)] tabular-nums">
                  <span>
                    {localSelectedPoint.routePoint.lat.toFixed(4)}°,{' '}
                    {localSelectedPoint.routePoint.lon.toFixed(4)}°
                  </span>
                  {localSelectedPoint.routePoint.estimatedTime && (
                    <>
                      <span>·</span>
                      <span className="text-[var(--ink-soft)]">
                        ETA {formatTime(localSelectedPoint.routePoint.estimatedTime)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center shrink-0 border border-[var(--line-strong)]">
                {forecasts && forecasts.length > 1 && localSelectedIndex !== null && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleStepWaypoint(-1)}
                      disabled={localSelectedIndex <= 0}
                      title="Previous Waypoint (←)"
                      className="h-6 w-6 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] disabled:opacity-30 cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStepWaypoint(1)}
                      disabled={localSelectedIndex >= forecasts.length - 1}
                      title="Next Waypoint (→)"
                      className="h-6 w-6 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border-l border-[var(--line)] disabled:opacity-30 cursor-pointer transition-colors"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setLocalSelectedPoint(null);
                    setLocalSelectedIndex(null);
                    if (overlayRef.current) overlayRef.current.setPosition(undefined);
                  }}
                  title="Close Waypoint Inspector"
                  className={cn(
                    'h-6 w-6 inline-flex items-center justify-center text-[var(--ink-soft)] hover:text-[var(--accent)] hover:bg-[var(--surface)] cursor-pointer transition-colors',
                    forecasts && forecasts.length > 1 && localSelectedIndex !== null && 'border-l border-[var(--line)]'
                  )}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Condition Banner */}
            <div className="flex items-center justify-between px-2.5 py-1.5 bg-[var(--surface)] border border-[var(--line)] text-[11px] tabular-nums">
              <span className="text-[var(--ink)] font-medium uppercase tracking-[0.04em] truncate">
                {localSelectedPoint.weather.weather?.[0]?.description || 'Meteorological Fix'}
              </span>
              <div className="flex items-baseline gap-1.5 shrink-0 ml-2">
                <span className="text-[var(--ink)] font-semibold text-sm">
                  {formatTemperature(localSelectedPoint.weather.temp, units)}
                </span>
                <span className="text-[var(--muted)] text-[10px]">
                  Feels {formatTemperature(localSelectedPoint.weather.feels_like, units)}
                </span>
              </div>
            </div>

            {/* Telemetry Grid */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px] tabular-nums">
              {/* Wind & Gusts */}
              <div className="p-2 border border-[var(--line)] bg-[var(--bg)] space-y-1">
                <div className="flex items-center justify-between text-[var(--muted)] text-[9.5px] uppercase tracking-[0.04em]">
                  <span className="flex items-center gap-1">
                    <Wind className="h-3 w-3" /> Wind
                  </span>
                  <span className="text-[var(--ink)] font-medium">
                    {formatWindDirection(localSelectedPoint.weather.wind_deg)}{' '}
                    {Math.round(localSelectedPoint.weather.wind_deg)}°
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold text-[var(--ink)] text-xs">
                    {formatWindSpeed(localSelectedPoint.weather.wind_speed, units)}
                  </span>
                  {localSelectedPoint.weather.wind_gust && (
                    <span className="text-[var(--accent)] text-[9.5px]">
                      G {formatWindSpeed(localSelectedPoint.weather.wind_gust, units)}
                    </span>
                  )}
                </div>
                {localWindAnalysis && (
                  <div className="flex items-center justify-between pt-1 border-t border-[var(--line)] text-[9px]">
                    <span
                      className="uppercase tracking-[0.05em] font-semibold"
                      style={{
                        color:
                          localWindAnalysis.type === 'Headwind'
                            ? 'var(--meteo-head)'
                            : localWindAnalysis.type === 'Tailwind'
                              ? 'var(--meteo-tail)'
                              : 'var(--meteo-cross)',
                      }}
                    >
                      {localWindAnalysis.type === 'Headwind'
                        ? 'Head'
                        : localWindAnalysis.type === 'Tailwind'
                          ? 'Tail'
                          : 'Cross'}
                    </span>
                    <span className="text-[var(--muted)]">
                      {localWindAnalysis.type === 'Headwind'
                        ? `-${formatWindSpeed(localWindAnalysis.parallelSpeed, units)}`
                        : localWindAnalysis.type === 'Tailwind'
                          ? `+${formatWindSpeed(localWindAnalysis.parallelSpeed, units)}`
                          : formatWindSpeed(localWindAnalysis.crosswindSpeed, units)}
                    </span>
                  </div>
                )}
              </div>

              {/* Precipitation */}
              <div className="p-2 border border-[var(--line)] bg-[var(--bg)] space-y-1">
                <div className="flex items-center justify-between text-[var(--muted)] text-[9.5px] uppercase tracking-[0.04em]">
                  <span className="flex items-center gap-1">
                    <CloudRain className="h-3 w-3" /> Precip
                  </span>
                  <span className="font-semibold text-[var(--meteo-rain)]">
                    {Math.round((localSelectedPoint.weather.pop ?? 0) * 100)}%
                  </span>
                </div>
                <div className="text-[11px] font-medium text-[var(--ink)] pt-0.5">
                  {localSelectedPoint.weather.rain?.['1h']
                    ? `${formatPrecipitation(localSelectedPoint.weather.rain['1h'], units)}/h`
                    : localSelectedPoint.weather.snow?.['1h']
                      ? `${formatPrecipitation(localSelectedPoint.weather.snow['1h'], units)}/h snow`
                      : units === 'imperial'
                        ? '0.00 in/h'
                        : '0.0 mm/h'}
                </div>
              </div>

              {/* Pressure & Clouds */}
              <div className="p-2 border border-[var(--line)] bg-[var(--bg)] space-y-1">
                <div className="flex items-center justify-between text-[var(--muted)] text-[9.5px] uppercase tracking-[0.04em]">
                  <span className="flex items-center gap-1">
                    <Gauge className="h-3 w-3" /> Pressure
                  </span>
                  <span>{Math.round(localSelectedPoint.weather.clouds ?? 0)}% cld</span>
                </div>
                <div className="font-semibold text-[var(--ink)] text-[11px]">
                  {formatPressure(localSelectedPoint.weather.pressure, units)}
                </div>
              </div>

              {/* Humidity, Dew Point & UV */}
              <div className="p-2 border border-[var(--line)] bg-[var(--bg)] space-y-1">
                <div className="flex items-center justify-between text-[var(--muted)] text-[9.5px] uppercase tracking-[0.04em]">
                  <span className="flex items-center gap-1">
                    <Droplets className="h-3 w-3" /> Humidity
                  </span>
                  <span className="font-semibold text-[var(--ink)]">
                    {Math.round(localSelectedPoint.weather.humidity ?? 0)}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-[9.5px] text-[var(--muted)]">
                  <span>
                    Dew{' '}
                    {formatTemperature(
                      localSelectedPoint.weather.dew_point ?? localSelectedPoint.weather.temp,
                      units
                    )}
                  </span>
                  {localSelectedPoint.weather.uvi !== undefined && (
                    <span className="text-[var(--ink-soft)]">
                      UV {localSelectedPoint.weather.uvi.toFixed(1)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Alerts if present */}
            {localSelectedPoint.alerts && localSelectedPoint.alerts.length > 0 && (
              <div className="p-2 border-l-2 border-[var(--accent)] bg-[var(--surface)] text-[10px] space-y-0.5">
                <span className="text-[var(--accent)] font-semibold block uppercase tracking-[0.04em]">
                  {localSelectedPoint.alerts[0].title}
                </span>
                <span className="text-[var(--ink-soft)] font-sans block text-[11px] leading-snug">
                  {localSelectedPoint.alerts[0].description}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Active Overlay Status Indicator (Bottom-Right, shifted clear of OL attribution) */}
      {(cloudsActive || !windVectorsActive) && (
        <div className="absolute bottom-8 right-2.5 sm:bottom-9 sm:right-3 z-30 pointer-events-none flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.05em] bg-[var(--glass-bg)] backdrop-blur-md px-2.5 py-1 border border-[var(--line-strong)] text-[var(--ink-soft)]">
          {cloudsActive && (
            <span className="flex items-center gap-1.5 text-[var(--ink)] font-medium">
              <span className="h-1.5 w-1.5 bg-[var(--meteo-rain)]" />
              <span>Clouds On</span>
            </span>
          )}
          {cloudsActive && !windVectorsActive && <span className="text-[var(--muted)]">·</span>}
          {!windVectorsActive && (
            <span className="flex items-center gap-1.5 text-[var(--muted)]">
              <span className="h-1.5 w-1.5 bg-[var(--muted)]" />
              <span>Vectors Off</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

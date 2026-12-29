import {
  calculateEstimatedDurationHours,
  computeRoutePointTimestamps,
  downsamplePointsEvenly,
  buildRideReadinessBrief,
} from '../route-pacing';
import { calculateCircularMeanDeg } from '../multi-source-weather';
import { Route, WeatherForecast } from '@/types';

describe('Route Pacing, Downsampling, Circular Wind & Ride Readiness', () => {
  const sampleRoute: Route = {
    id: 'test-mountain',
    name: 'Test Mountain Loop',
    totalDistance: 60,
    totalElevationGain: 1800,
    points: [
      { lat: 41.2, lon: 1.7, elevation: 100, distance: 0 },
      { lat: 41.3, lon: 1.7, elevation: 1000, distance: 30 },
      { lat: 41.4, lon: 1.7, elevation: 1900, distance: 60 },
    ],
  };

  test('calculateEstimatedDurationHours computes flat and climb-adjusted ETAs accurately', () => {
    // Flat: 60 km / 20 km/h = 3.0 h
    expect(calculateEstimatedDurationHours(60, 20, 1800, false)).toBeCloseTo(3.0, 2);
    // Climb-adjusted cycling (>11 km/h): +1h per 900m -> 3.0 + 1800/900 = 5.0 h
    expect(calculateEstimatedDurationHours(60, 20, 1800, true)).toBeCloseTo(5.0, 2);
    // Climb-adjusted hiking (<=6 km/h): +1h per 600m -> 12/4 + 600/600 = 4.0 h
    expect(calculateEstimatedDurationHours(12, 4, 600, true)).toBeCloseTo(4.0, 2);
  });

  test('computeRoutePointTimestamps attaches climbing-adjusted timestamps when enabled', () => {
    const startTime = new Date('2026-12-30T07:00:00Z');
    const flatPts = computeRoutePointTimestamps(sampleRoute, sampleRoute.points, {
      startTime,
      averageSpeed: 20,
      climbAdjusted: false,
    });
    const climbPts = computeRoutePointTimestamps(sampleRoute, sampleRoute.points, {
      startTime,
      averageSpeed: 20,
      climbAdjusted: true,
    });

    expect(flatPts[2].estimatedTime?.toISOString()).toBe('2026-12-30T10:00:00.000Z');
    expect(climbPts[2].estimatedTime?.toISOString()).toBe('2026-12-30T12:00:00.000Z');
  });

  test('downsamplePointsEvenly preserves start and finish without truncating the route tail', () => {
    const items = Array.from({ length: 100 }, (_, i) => i);
    const downsampled = downsamplePointsEvenly(items, 20);
    expect(downsampled).toHaveLength(20);
    expect(downsampled[0]).toBe(0);
    expect(downsampled[downsampled.length - 1]).toBe(99);
  });

  test('calculateCircularMeanDeg averages angles cleanly across 0/360 north boundary', () => {
    expect(calculateCircularMeanDeg([350, 10])).toBe(0);
    expect(calculateCircularMeanDeg([355, 5, 0])).toBe(0);
    expect(calculateCircularMeanDeg([80, 100])).toBe(90);
  });

  test('buildRideReadinessBrief detects cold layering, rain shell, strong gusts, and after-dark lights', () => {
    const forecasts: WeatherForecast[] = [
      {
        routePoint: { lat: 41.2, lon: 1.7, elevation: 100, distance: 0 },
        weather: {
          lat: 41.2,
          lon: 1.7,
          dt: 1798621200,
          temp: 8,
          feels_like: 5,
          pressure: 1012,
          humidity: 80,
          dew_point: 5,
          uvi: 2,
          clouds: 85,
          visibility: 9000,
          wind_speed: 6,
          wind_deg: 0, // North wind into Northward ride => Headwind
          wind_gust: 12,
          weather: [{ id: 61, main: 'Rain', description: 'Slight rain', icon: '10d' }],
          pop: 0.75,
          rain: { '1h': 2.5 },
          is_day: true,
          sunrise: '2026-12-30T07:16Z',
          sunset: '2026-12-30T16:31Z',
        },
      },
      {
        routePoint: { lat: 41.4, lon: 1.7, elevation: 1900, distance: 60 },
        weather: {
          lat: 41.4,
          lon: 1.7,
          dt: 1798650000,
          temp: 2,
          feels_like: -1,
          pressure: 1010,
          humidity: 85,
          dew_point: 0,
          uvi: 0,
          clouds: 90,
          visibility: 6000,
          wind_speed: 8,
          wind_deg: 0,
          wind_gust: 13,
          weather: [{ id: 61, main: 'Rain', description: 'Slight rain', icon: '10n' }],
          pop: 0.8,
          rain: { '1h': 1.5 },
          is_day: false,
          sunrise: '2026-12-30T07:16Z',
          sunset: '2026-12-30T16:31Z',
        },
      },
    ];

    const brief = buildRideReadinessBrief(forecasts, sampleRoute);
    expect(brief).not.toBeNull();
    expect(brief?.thermalRating).toBe('freezing');
    expect(brief?.headwindPct).toBe(100);
    expect(brief?.nightWaypointsCount).toBe(1);
    expect(brief?.daylightWarning).toContain('past sunset');
    expect(brief?.kitRecommendations.some((r) => /waterproof rain shell/i.test(r))).toBe(true);
    expect(brief?.kitRecommendations.some((r) => /lights/i.test(r))).toBe(true);
  });
});

import { 
  formatWindDirection, 
  getWindDirectionArrow, 
  getWindDirectionRotation, 
  formatWindInfo,
  calculateBearing,
  getRelativeWind,
} from '../format';

describe('Wind Direction Functions', () => {
  describe('formatWindDirection', () => {
    it('should return correct cardinal directions', () => {
      expect(formatWindDirection(0)).toBe('N');
      expect(formatWindDirection(90)).toBe('E');
      expect(formatWindDirection(180)).toBe('S');
      expect(formatWindDirection(270)).toBe('W');
    });

    it('should handle intermediate directions', () => {
      expect(formatWindDirection(45)).toBe('NE');
      expect(formatWindDirection(135)).toBe('SE');
      expect(formatWindDirection(225)).toBe('SW');
      expect(formatWindDirection(315)).toBe('NW');
    });

    it('should handle values over 360 degrees', () => {
      expect(formatWindDirection(450)).toBe('E'); // 450 - 360 = 90
      expect(formatWindDirection(720)).toBe('N'); // 720 - 720 = 0
    });
  });

  describe('getWindDirectionArrow', () => {
    it('should return a simple arrow character', () => {
      expect(getWindDirectionArrow(0)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(90)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(180)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(270)).toBe('→'); // Returns simple arrow
    });

    it('should handle any degree value', () => {
      expect(getWindDirectionArrow(45)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(135)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(225)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(315)).toBe('→'); // Returns simple arrow
    });

    it('should handle negative values', () => {
      expect(getWindDirectionArrow(-90)).toBe('→'); // Returns simple arrow
      expect(getWindDirectionArrow(-45)).toBe('→'); // Returns simple arrow
    });
  });

  describe('getWindDirectionRotation', () => {
    it('should return correct rotation angles for cardinal directions', () => {
      expect(getWindDirectionRotation(0)).toBe(180); // North wind blows south
      expect(getWindDirectionRotation(90)).toBe(270); // East wind blows west
      expect(getWindDirectionRotation(180)).toBe(0); // South wind blows north
      expect(getWindDirectionRotation(270)).toBe(90); // West wind blows east
    });

    it('should handle values over 360 degrees', () => {
      expect(getWindDirectionRotation(450)).toBe(270); // Same as 90 degrees
      expect(getWindDirectionRotation(720)).toBe(180); // Same as 0 degrees
    });

    it('should handle negative values', () => {
      expect(getWindDirectionRotation(-90)).toBe(90); // Same as 270 degrees
      expect(getWindDirectionRotation(-180)).toBe(0); // Same as 180 degrees
    });
  });

  describe('formatWindInfo', () => {
    it('should format complete wind information in metric units (km/h)', () => {
      const result = formatWindInfo(10, 90, 'metric');
      expect(result).toContain('36 km/h');
      expect(result).toContain('→'); // Simple arrow
      expect(result).toContain('E');
    });

    it('should format complete wind information in imperial units', () => {
      const result = formatWindInfo(10, 180, 'imperial');
      expect(result).toContain('mph');
      expect(result).toContain('→'); // Simple arrow
      expect(result).toContain('S');
    });
  });

  describe('calculateBearing and getRelativeWind', () => {
    it('should calculate correct bearing between coordinates', () => {
      // Going North: lat increases, lon constant
      const northBearing = calculateBearing({ lat: 46.0, lon: 8.0 }, { lat: 47.0, lon: 8.0 });
      expect(Math.round(northBearing)).toBe(0);

      // Going East: lat constant, lon increases
      const eastBearing = calculateBearing({ lat: 0.0, lon: 10.0 }, { lat: 0.0, lon: 20.0 });
      expect(Math.round(eastBearing)).toBe(90);
    });

    it('should detect headwind when wind blows from travel direction', () => {
      // Heading North (0°), Wind blowing FROM North (0°)
      const result = getRelativeWind(0, 20, 0);
      expect(result.type).toBe('Headwind');
      expect(result.isHeadwind).toBe(true);
      expect(result.parallelSpeed).toBe(20);
    });

    it('should detect tailwind when wind blows from behind', () => {
      // Heading North (0°), Wind blowing FROM South (180°)
      const result = getRelativeWind(0, 20, 180);
      expect(result.type).toBe('Tailwind');
      expect(result.isTailwind).toBe(true);
      expect(result.parallelSpeed).toBe(20);
    });

    it('should detect crosswind when wind blows from the side', () => {
      // Heading North (0°), Wind blowing FROM East (90°)
      const result = getRelativeWind(0, 20, 90);
      expect(result.type).toBe('Crosswind');
      expect(result.isCrosswind).toBe(true);
      expect(result.crosswindSpeed).toBe(20);
    });
  });
});


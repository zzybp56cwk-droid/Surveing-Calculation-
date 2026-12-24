export const COORD_SYSTEMS = [
  'Gulshan 303 Dhaka (EPSG:3106)',
  'BUTM (WGS84)',
  'WGS 84 / UTM Zone 46N',
  'WGS 84 / UTM Zone 45N',
] as const;

export type CoordSystem = (typeof COORD_SYSTEMS)[number];

interface Ellipsoid {
  a: number;
  invF: number;
}

const WGS84: Ellipsoid = { a: 6378137.0, invF: 298.257223563 };
// Everest 1830 (1937 Adjustment) — used by Gulshan 303 (EPSG:4682 / EPSG:3106)
const EVEREST_1830: Ellipsoid = { a: 6377276.345, invF: 300.8017 };

// Survey of Bangladesh TOWGS84 shift (EPSG:9679): Gulshan 303 -> WGS84
const GULSHAN_TO_WGS84 = { dx: 283.729, dy: 735.942, dz: 261.143 };

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

function toDegrees(rad: number): number {
  return (rad * 180.0) / Math.PI;
}

function geodeticToEcef(latDeg: number, lonDeg: number, h: number, ell: Ellipsoid): [number, number, number] {
  const f = 1 / ell.invF;
  const e2 = f * (2 - f);
  const lat = toRadians(latDeg);
  const lon = toRadians(lonDeg);
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const n = ell.a / Math.sqrt(1 - e2 * sinLat * sinLat);
  const x = (n + h) * cosLat * Math.cos(lon);
  const y = (n + h) * cosLat * Math.sin(lon);
  const z = (n * (1 - e2) + h) * sinLat;
  return [x, y, z];
}

function ecefToGeodetic(x: number, y: number, z: number, ell: Ellipsoid): [number, number] {
  const f = 1 / ell.invF;
  const e2 = f * (2 - f);
  const p = Math.hypot(x, y);
  const lon = Math.atan2(y, x);
  let lat = Math.atan2(z, p * (1 - e2));
  for (let i = 0; i < 6; i++) {
    const sinLat = Math.sin(lat);
    const n = ell.a / Math.sqrt(1 - e2 * sinLat * sinLat);
    lat = Math.atan2(z + e2 * n * sinLat, p);
  }
  return [toDegrees(lat), toDegrees(lon)];
}

/** Transverse Mercator projection on the supplied ellipsoid */
function transverseMercator(
  latDeg: number,
  lonDeg: number,
  centralMeridian: number,
  falseEasting: number,
  falseNorthing: number,
  k0: number,
  ell: Ellipsoid
): [number, number] {
  const f = 1 / ell.invF;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const lat = toRadians(latDeg);
  const lon = toRadians(lonDeg);
  const lon0 = toRadians(centralMeridian);
  const n = ell.a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const t = Math.tan(lat) ** 2;
  const c = ep2 * Math.cos(lat) ** 2;
  const aa = Math.cos(lat) * (lon - lon0);
  const m =
    ell.a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * lat -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * lat) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * lat) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * lat));
  const east =
    falseEasting +
    k0 *
      n *
      (aa +
        ((1 - t + c) * aa ** 3) / 6 +
        ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * aa ** 5) / 120);
  const north =
    falseNorthing +
    k0 *
      (m +
        n *
          Math.tan(lat) *
          (aa ** 2 / 2 +
            ((5 - t + 9 * c + 4 * c * c) * aa ** 4) / 24 +
            ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * aa ** 6) / 720));
  return [east, north];
}

/** Convert WGS 84 Lat/Lon to the selected Bangladesh coordinate system */
export function convertLatLonToGrid(
  latDeg: number,
  lonDeg: number,
  system: string
): [number, number] {
  if (system.startsWith('Gulshan 303')) {
    // WGS 84 -> Gulshan 303 (inverse of EPSG:9679 TOWGS84 shift)
    const [xw, yw, zw] = geodeticToEcef(latDeg, lonDeg, 0, WGS84);
    const [latG, lonG] = ecefToGeodetic(
      xw - GULSHAN_TO_WGS84.dx,
      yw - GULSHAN_TO_WGS84.dy,
      zw - GULSHAN_TO_WGS84.dz,
      EVEREST_1830
    );
    return transverseMercator(latG, lonG, 90.0, 500000.0, 0.0, 0.9996, EVEREST_1830);
  }

  const centralMeridian = system.includes('46N')
    ? 93.0
    : system.includes('45N')
    ? 87.0
    : 90.0;
  return transverseMercator(latDeg, lonDeg, centralMeridian, 500000.0, 0.0, 0.9996, WGS84);
}

/** Quick bounding-box check for Bangladesh territory */
export function isInBangladesh(latDeg: number, lonDeg: number): boolean {
  return latDeg >= 20.5 && latDeg <= 26.7 && lonDeg >= 88.0 && lonDeg <= 92.7;
}

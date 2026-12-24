import { useEffect, useMemo, useRef, useState } from 'react';
import {
  COORD_SYSTEMS,
  convertLatLonToGrid,
  isInBangladesh,
  type CoordSystem,
} from '../utils/geodesy';

interface TopoPoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
  alt: number;
  accuracy: number;
  easting: number;
  northing: number;
  system: string;
  createdAt: string;
}

const STORAGE_KEY = 'locating_surveying_topo_points_v1';

function num(s: string): number {
  const cleaned = s.trim().replace(/,/g, '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && cleaned !== '' ? parsed : 0.0;
}

function fmt(v: number, digits = 3): string {
  return Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function toDegrees(rad: number): number {
  return (rad * 180.0) / Math.PI;
}

function toDms(deg: number, isLat: boolean): string {
  const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : deg >= 0 ? 'E' : 'W';
  const abs = Math.abs(deg);
  let d = Math.floor(abs);
  const mf = (abs - d) * 60;
  let m = Math.floor(mf);
  let s = (mf - m) * 60;
  if (s >= 59.995) {
    s = 0;
    m++;
  }
  if (m >= 60) {
    m = 0;
    d++;
  }
  return `${d}° ${String(m).padStart(2, '0')}′ ${s.toFixed(2).padStart(5, '0')}″ ${hemi}`;
}

function dmsAzimuth(v: number): string {
  const x = ((v % 360) + 360) % 360;
  let deg = Math.floor(x);
  const mf = (x - deg) * 60;
  let min = Math.floor(mf);
  let sec = (mf - min) * 60;
  if (sec >= 59.995) {
    sec = 0;
    min++;
  }
  if (min >= 60) {
    min = 0;
    deg = (deg + 1) % 360;
  }
  return `${deg}° ${String(min).padStart(2, '0')}′ ${sec.toFixed(2).padStart(5, '0')}″`;
}

/** Delegate to shared geodesy projection supporting Gulshan 303 Dhaka (EPSG:3106), BUTM, and UTM 45N/46N */
function projectToGrid(latDeg: number, lonDeg: number, system: CoordSystem): [number, number] {
  return convertLatLonToGrid(latDeg, lonDeg, system);
}

function loadSavedPoints(): TopoPoint[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function polygonAreaSqM(pts: TopoPoint[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    sum += p1.easting * p2.northing - p2.easting * p1.northing;
  }
  return Math.abs(sum) / 2;
}

function polygonPerimeterM(pts: TopoPoint[]): number {
  if (pts.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length];
    total += Math.hypot(p2.easting - p1.easting, p2.northing - p1.northing);
  }
  return total;
}

type FieldTone = 'blue' | 'green' | 'amber' | 'rose' | 'purple' | 'cyan';

const TONES: Record<FieldTone, { bg: string; border: string; focus: string; label: string; ring: string }> = {
  blue: { bg: '#EFF6FF', border: '#93C5FD', focus: '#1D4ED8', label: '#1E40AF', ring: 'rgba(29, 78, 216, 0.18)' },
  green: { bg: '#ECFDF5', border: '#6EE7B7', focus: '#047857', label: '#065F46', ring: 'rgba(4, 120, 87, 0.18)' },
  amber: { bg: '#FFFBEB', border: '#FCD34D', focus: '#B45309', label: '#92400E', ring: 'rgba(180, 83, 9, 0.18)' },
  rose: { bg: '#FFF1F2', border: '#FDA4AF', focus: '#BE123C', label: '#9F1239', ring: 'rgba(190, 18, 60, 0.18)' },
  purple: { bg: '#F5F3FF', border: '#C4B5FD', focus: '#6D28D9', label: '#5B21B6', ring: 'rgba(109, 40, 217, 0.18)' },
  cyan: { bg: '#ECFEFF', border: '#67E8F9', focus: '#0E7490', label: '#155E75', ring: 'rgba(14, 116, 144, 0.18)' },
};

function TopoField({
  label,
  value,
  onChange,
  tone,
  inputMode = 'decimal',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  tone: FieldTone;
  inputMode?: 'decimal' | 'text';
}) {
  const palette = TONES[tone];
  const cssVars = {
    '--field-bg': palette.bg,
    '--field-focus': palette.focus,
    '--field-label': palette.label,
    '--field-ring': palette.ring,
  } as React.CSSProperties;

  return (
    <div className="relative w-full mt-3.5 mb-1.5" style={cssVars}>
      <input
        type="text"
        inputMode={inputMode}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder=" "
        style={{ backgroundColor: palette.bg, borderColor: palette.border }}
        className="m3-field-input peer w-full h-12 px-3.5 rounded-lg border-[1.5px] text-sm font-medium text-[#0F172A] tabular-nums focus:outline-none transition-shadow"
      />
      <label className="m3-field-label pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#475569] leading-none transition-all">
        {label}
      </label>
    </div>
  );
}

export function MobileTopographerTab() {
  const [system, setSystem] = useState<CoordSystem>('Gulshan 303 Dhaka (EPSG:3106)');
  const [pointName, setPointName] = useState('P1');
  const [latStr, setLatStr] = useState('23.8103');
  const [lonStr, setLonStr] = useState('90.4125');
  const [altStr, setAltStr] = useState('14.0');
  const [accStr, setAccStr] = useState('—');

  const [watching, setWatching] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [gpsError, setGpsError] = useState('');
  const [copied, setCopied] = useState(false);

  const [points, setPoints] = useState<TopoPoint[]>(loadSavedPoints);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
    } catch {
      // Ignore storage write errors
    }
  }, [points]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const latVal = num(latStr);
  const lonVal = num(lonStr);
  const validCoord = latVal >= -80 && latVal <= 84 && lonVal >= -180 && lonVal <= 180;
  const inBangladesh = validCoord && isInBangladesh(latVal, lonVal);
  const [liveEast, liveNorth] = useMemo(
    () => (validCoord ? projectToGrid(latVal, lonVal, system) : [NaN, NaN]),
    [latVal, lonVal, system, validCoord]
  );

  const areaSqM = useMemo(() => polygonAreaSqM(points), [points]);
  const perimeterM = useMemo(() => polygonPerimeterM(points), [points]);

  const applyPosition = (pos: GeolocationPosition) => {
    const { latitude, longitude, altitude, accuracy } = pos.coords;
    setLatStr(latitude.toFixed(6));
    setLonStr(longitude.toFixed(6));
    setAltStr(altitude !== null && Number.isFinite(altitude) ? altitude.toFixed(2) : '0.00');
    setAccStr(`±${accuracy.toFixed(1)} m`);
    setGpsError('');
    setGpsStatus(`GPS Fix Acquired (±${accuracy.toFixed(1)} m)`);
  };

  const handleSingleFix = () => {
    setGpsError('');
    if (!('geolocation' in navigator)) {
      setGpsError('এই ডিভাইস বা ব্রাউজারে GPS সুবিধা নেই।');
      return;
    }
    setGpsStatus('GPS সিগন্যাল নেওয়া হচ্ছে...');
    navigator.geolocation.getCurrentPosition(
      applyPosition,
      (err) => {
        setGpsStatus('');
        setGpsError(
          err.code === 1
            ? 'লোকেশন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে Allow করুন।'
            : 'GPS সিগন্যাল পাওয়া যায়নি। খোলা জায়গায় চেষ্টা করুন।'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleToggleWatch = () => {
    setGpsError('');
    if (watching) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      watchIdRef.current = null;
      setWatching(false);
      setGpsStatus('লাইভ GPS বন্ধ করা হয়েছে।');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsError('এই ডিভাইস বা ব্রাউজারে GPS সুবিধা নেই।');
      return;
    }
    setWatching(true);
    setGpsStatus('লাইভ GPS ট্র্যাকিং চলছে...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      applyPosition,
      (err) => {
        setGpsError(
          err.code === 1
            ? 'লোকেশন অনুমতি পাওয়া যায়নি।'
            : 'GPS সিগন্যাল বিচ্ছিন্ন হয়েছে।'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSavePoint = () => {
    if (!validCoord) {
      setGpsError('সঠিক Latitude (-80 থেকে 84) ও Longitude (-180 থেকে 180) দিন।');
      return;
    }
    const [easting, northing] = projectToGrid(latVal, lonVal, system);
    const label = pointName.trim() || `P${points.length + 1}`;
    const entry: TopoPoint = {
      id: `tp-${Date.now()}`,
      name: label,
      lat: latVal,
      lon: lonVal,
      alt: num(altStr),
      accuracy: accStr.startsWith('±') ? num(accStr.replace('±', '').replace('m', '')) : 0,
      easting,
      northing,
      system,
      createdAt: new Date().toLocaleTimeString('en-US', { hour12: false }),
    };
    const next = [...points, entry];
    setPoints(next);
    setPointName(`P${next.length + 1}`);
    setGpsError('');
    setGpsStatus(`পয়েন্ট "${label}" সংরক্ষিত হয়েছে।`);
  };

  const handleDeletePoint = (id: string) => {
    setPoints((prev) => prev.filter((p) => p.id !== id));
  };

  const handleCopyAll = async () => {
    if (points.length === 0) return;
    const text = points
      .map(
        (p) =>
          `${p.name}: E=${fmt(p.easting)} m, N=${fmt(p.northing)} m, H=${fmt(p.alt, 2)} m, Lat=${p.lat.toFixed(6)}, Lon=${p.lon.toFixed(6)}`
      )
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const handleExportCsv = () => {
    if (points.length === 0) return;
    const header = 'Name,Latitude,Longitude,Easting(m),Northing(m),Altitude(m),Accuracy(m),System,Time';
    const rows = points.map((p) =>
      [
        `"${p.name.replace(/"/g, '""')}"`,
        p.lat.toFixed(6),
        p.lon.toFixed(6),
        p.easting.toFixed(3),
        p.northing.toFixed(3),
        p.alt.toFixed(2),
        p.accuracy.toFixed(1),
        `"${p.system}"`,
        p.createdAt,
      ].join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mobile-topographer-points-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col">
      {/* Header matching the user's requested app name */}
      <div className="flex items-center justify-between gap-3 pb-3 mb-3 border-b border-[#DCE6F5]">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 28 28"
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="5" width="10" height="14" rx="2" />
              <circle cx="14" cy="11" r="2.2" />
              <line x1="14" y1="19" x2="14" y2="25" />
              <line x1="10" y1="25" x2="18" y2="25" />
            </svg>
          </div>
          <div>
            <div className="text-base font-bold text-[#1E3A8A] leading-tight">
              Mobile Topographer
            </div>
            <div className="text-xs text-[#475569]">
              GPS Survey · Coordinates · Waypoints · Area
            </div>
          </div>
        </div>
        <span className="text-xs font-semibold tabular-nums text-[#B91C1C]">
          Acc: {accStr}
        </span>
      </div>

      {/* Live GPS Controls */}
      <div className="grid grid-cols-2 gap-2 mb-3">
        <button
          type="button"
          onClick={handleSingleFix}
          className="h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
        >
          Get GPS Fix
        </button>
        <button
          type="button"
          onClick={handleToggleWatch}
          className={`h-10 rounded-full border text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            watching
              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
              : 'bg-white text-[#1E3A8A] border-[#1D4ED8] hover:bg-[#EFF6FF]'
          }`}
        >
          {watching ? 'Stop Live GPS' : 'Start Live GPS'}
        </button>
      </div>

      {gpsStatus && (
        <div className="text-xs font-medium text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] rounded-lg px-3 py-1.5 mb-2">
          {gpsStatus}
        </div>
      )}
      {gpsError && (
        <div className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-1.5 mb-2">
          {gpsError}
        </div>
      )}

      {/* Coordinate System */}
      <div className="flex flex-wrap gap-x-3 gap-y-1.5 py-1.5 mb-1">
        {COORD_SYSTEMS.map((sys) => (
          <label
            key={sys}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A] cursor-pointer"
          >
            <input
              type="radio"
              name="topo-system"
              checked={system === sys}
              onChange={() => setSystem(sys)}
              className="w-4 h-4 accent-[#DC2626]"
            />
            <span>{sys}</span>
          </label>
        ))}
      </div>

      {validCoord && (
        <div
          className={`text-xs font-medium rounded-lg px-3 py-1.5 mb-1 border ${
            inBangladesh
              ? 'text-[#065F46] bg-[#ECFDF5] border-[#6EE7B7]'
              : 'text-[#92400E] bg-[#FFFBEB] border-[#FCD34D]'
          }`}
        >
          {inBangladesh
            ? 'লোকেশন যাচাই: বাংলাদেশ (Dhaka / Bangladesh Zone)'
            : 'সতর্কতা: প্রদত্ত কোঅর্ডিনেট বাংলাদেশের সীমানার বাইরে।'}
        </div>
      )}

      {/* Inputs */}
      <div className="grid grid-cols-2 gap-2">
        <TopoField
          label="Point Name"
          value={pointName}
          onChange={setPointName}
          tone="amber"
          inputMode="text"
        />
        <TopoField label="Altitude / H (m)" value={altStr} onChange={setAltStr} tone="purple" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <TopoField label="Latitude" value={latStr} onChange={setLatStr} tone="cyan" />
        <TopoField label="Longitude" value={lonStr} onChange={setLonStr} tone="blue" />
      </div>

      {/* Live Projected Output */}
      <div className="mt-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 text-sm tabular-nums space-y-1">
        <div className="flex justify-between gap-2">
          <span className="text-[#475569] font-medium">Easting (E)</span>
          <span className="font-bold text-[#1E3A8A]">
            {validCoord ? `${fmt(liveEast)} m` : '—'}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-[#475569] font-medium">Northing (N)</span>
          <span className="font-bold text-[#1E3A8A]">
            {validCoord ? `${fmt(liveNorth)} m` : '—'}
          </span>
        </div>
        <div className="flex justify-between gap-2 text-xs pt-1 border-t border-[#DBEAFE]">
          <span className="text-[#475569]">DMS Lat / Lon</span>
          <span className="font-medium text-[#1E3A8A] text-right">
            {validCoord ? `${toDms(latVal, true)} · ${toDms(lonVal, false)}` : '—'}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleSavePoint}
        className="w-full h-11 mt-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer"
      >
        Save Point ({pointName.trim() || `P${points.length + 1}`})
      </button>

      {/* Saved Points Plot & Summary */}
      {points.length > 0 && (
        <>
          <hr className="my-5 border-t border-[#DCE6F5]" />

          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-sm font-semibold text-[#1E3A8A]">
              Saved Points ({points.length})
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={handleCopyAll}
                className="h-8 px-3 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-xs font-semibold text-[#1E40AF] cursor-pointer"
              >
                {copied ? 'Copied' : 'Copy All'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="h-8 px-3 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-xs font-semibold text-[#065F46] cursor-pointer"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setPoints([]);
                  setPointName('P1');
                }}
                className="h-8 px-2.5 rounded-lg bg-[#FEE2E2] border border-[#FCA5A5] text-xs font-semibold text-[#B91C1C] cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Area & Perimeter Summary */}
          {points.length >= 2 && (
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] px-3 py-2 text-center">
                <div className="text-[11px] font-medium text-[#065F46]">Perimeter</div>
                <div className="text-sm font-bold text-[#065F46] tabular-nums">
                  {fmt(perimeterM, 2)} m
                </div>
              </div>
              <div className="rounded-lg bg-[#FFFBEB] border border-[#FCD34D] px-3 py-2 text-center">
                <div className="text-[11px] font-medium text-[#92400E]">Area (≥3 pts)</div>
                <div className="text-sm font-bold text-[#92400E] tabular-nums">
                  {points.length >= 3
                    ? `${fmt(areaSqM, 1)} m² · ${fmt(areaSqM / 40.468564, 2)} dec`
                    : '—'}
                </div>
              </div>
            </div>
          )}

          {/* Mini SVG Plot Sketch */}
          {points.length >= 2 && <WaypointSketch points={points} />}

          {/* Points list with leg distance & bearing */}
          <div className="mt-3 border border-[#DCE6F5] rounded-lg divide-y divide-[#E2E8F0] overflow-hidden">
            {points.map((pt, idx) => {
              const prev = idx > 0 ? points[idx - 1] : null;
              const legDist = prev
                ? Math.hypot(pt.easting - prev.easting, pt.northing - prev.northing)
                : 0;
              const legAz = prev
                ? (toDegrees(Math.atan2(pt.easting - prev.easting, pt.northing - prev.northing)) +
                    360) %
                  360
                : 0;

              return (
                <div
                  key={pt.id}
                  className="px-3 py-2.5 bg-white flex items-start justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 tabular-nums space-y-0.5">
                    <div className="font-bold text-[#1E3A8A] text-sm">
                      {pt.name}{' '}
                      <span className="text-[11px] font-normal text-[#64748B]">
                        · {pt.createdAt}
                      </span>
                    </div>
                    <div className="text-[#0F172A] font-medium">
                      E: {fmt(pt.easting)} m · N: {fmt(pt.northing)} m · H: {fmt(pt.alt, 2)} m
                    </div>
                    <div className="text-[#475569]">
                      Lat: {pt.lat.toFixed(6)} · Lon: {pt.lon.toFixed(6)}
                    </div>
                    {prev && (
                      <div className="text-[#B91C1C] font-medium">
                        {prev.name}→{pt.name}: {fmt(legDist, 2)} m · {dmsAzimuth(legAz)}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePoint(pt.id)}
                    className="h-7 px-2 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-semibold shrink-0 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function WaypointSketch({ points }: { points: TopoPoint[] }) {
  const minX = Math.min(...points.map((p) => p.easting));
  const maxX = Math.max(...points.map((p) => p.easting));
  const minY = Math.min(...points.map((p) => p.northing));
  const maxY = Math.max(...points.map((p) => p.northing));
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const W = 320;
  const H = 170;
  const pad = 26;
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const ox = (W - spanX * scale) / 2;
  const oy = (H - spanY * scale) / 2;

  const toXY = (p: TopoPoint) => ({
    x: ox + (p.easting - minX) * scale,
    y: H - (oy + (p.northing - minY) * scale),
  });

  const path = points.map((p) => {
    const c = toXY(p);
    return `${c.x},${c.y}`;
  }).join(' ');

  return (
    <div className="rounded-lg border border-[#BFDBFE] bg-[#F8FAFC] p-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block">
        {points.length >= 3 ? (
          <polygon
            points={path}
            fill="rgba(29, 78, 216, 0.12)"
            stroke="#1D4ED8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ) : (
          <polyline
            points={path}
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        <text x={W - 14} y={18} textAnchor="end" fontSize="11" fontWeight="700" fill="#DC2626">
          N ↑
        </text>
        {points.map((p) => {
          const c = toXY(p);
          return (
            <g key={p.id}>
              <circle cx={c.x} cy={c.y} r="4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
              <text
                x={c.x}
                y={c.y - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#1E3A8A"
              >
                {p.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

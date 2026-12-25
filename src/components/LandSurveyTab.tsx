import { useEffect, useMemo, useRef, useState } from 'react';
import { convertLatLonToGrid, isInBangladesh } from '../utils/geodesy';

const STORAGE_KEY = 'locating_land_survey_v1';
const GULSHAN_SYSTEM = 'Gulshan 303 Dhaka (EPSG:3106)';
const SQ_FT_TO_M2 = 0.09290304;
const FT_TO_M = 0.3048;

interface LandPoint {
  id: string;
  name: string;
  east: number;
  north: number;
  lat?: number;
  lon?: number;
  accuracy?: number;
}

function loadPoints(): LandPoint[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function fmt(v: number, digits = 2): string {
  return Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function fmtFeetInch(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  const totalIn = meters / 0.0254;
  let ft = Math.floor(totalIn / 12);
  let inch = totalIn - ft * 12;
  if (inch >= 11.995) {
    inch = 0;
    ft += 1;
  }
  return `${ft}′ ${inch.toFixed(1)}″`;
}

function parseNum(s: string): number | null {
  const cleaned = s.trim().replace(/,/g, '.');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function LandSurveyTab() {
  const [points, setPoints] = useState<LandPoint[]>(() => loadPoints());
  const [pointName, setPointName] = useState(() => `P${loadPoints().length + 1}`);
  const [mode, setMode] = useState<'gps' | 'en'>('gps');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [eastStr, setEastStr] = useState('');
  const [northStr, setNorthStr] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);

  const pointsRef = useRef(points);
  pointsRef.current = points;
  const pointNameRef = useRef(pointName);
  pointNameRef.current = pointName;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(points));
    } catch {
      // Ignore quota errors
    }
  }, [points]);

  const addPointObj = (east: number, north: number, lat?: number, lon?: number, accuracy?: number, customMsg?: string) => {
    const nm = pointName.trim() || `P${points.length + 1}`;
    const newPt: LandPoint = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: nm,
      east,
      north,
      lat,
      lon,
      accuracy,
    };
    const next = [...points, newPt];
    setPoints(next);
    setPointName(`P${next.length + 1}`);
    setStatus(customMsg ?? `পয়েন্ট "${nm}" যুক্ত ও সেভ হয়েছে।`);
  };

  const captureLiveGps = () => {
    if (!navigator.geolocation) {
      setStatus('এই ডিভাইসে GPS সাপোর্ট নেই।');
      return;
    }
    if (gpsBusy) return;
    setGpsBusy(true);
    setStatus('নতুন লাইভ GPS লোকেশন নেওয়া হচ্ছে...');

    const startedAt = Date.now();
    let done = false;
    let watchId: number | null = null;
    let timerId: number | null = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    const commitFix = (pos: GeolocationPosition, staleWarning = false) => {
      if (done) return;
      done = true;
      cleanup();

      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const acc = pos.coords.accuracy;
      const [east, north] = convertLatLonToGrid(lat, lon, GULSHAN_SYSTEM);
      setLatStr(lat.toFixed(6));
      setLonStr(lon.toFixed(6));
      setEastStr(east.toFixed(3));
      setNorthStr(north.toFixed(3));
      const bdNote = isInBangladesh(lat, lon) ? 'Gulshan 303 ✓' : 'Outside BD';

      const prevPts = pointsRef.current;
      const last = prevPts[prevPts.length - 1];
      const distFromPrev = last ? Math.hypot(east - last.east, north - last.north) : null;
      const nm = pointNameRef.current.trim() || `P${prevPts.length + 1}`;
      const newPt: LandPoint = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: nm,
        east,
        north,
        lat,
        lon,
        accuracy: acc,
      };
      const next = [...prevPts, newPt];
      pointsRef.current = next;
      setPoints(next);
      setPointName(`P${next.length + 1}`);
      if (distFromPrev !== null && distFromPrev < 0.5) {
        setStatus(
          `⚠ "${nm}" সেভ হয়েছে, তবে আগের পয়েন্ট (${last.name}) থেকে দূরত্ব মাত্র ${distFromPrev.toFixed(2)} m! নতুন কোণায় কয়েক সেকেন্ড দাঁড়িয়ে আবার GPS নিন।`
        );
      } else if (staleWarning) {
        setStatus(
          `⚠ নতুন সিগন্যাল না আসায় সর্বশেষ GPS নেওয়া হয়েছে ("${nm}", ±${acc.toFixed(1)} m) — খোলা জায়গায় আবার চেষ্টা করুন।`
        );
      } else {
        const distNote = distFromPrev !== null ? `, আগের পয়েন্ট থেকে ${distFromPrev.toFixed(2)} m` : '';
        setStatus(`✓ "${nm}" লাইভ GPS সেভ হয়েছে (${bdNote}, ±${acc.toFixed(1)} m${distNote})।`);
      }
      setGpsBusy(false);
    };

    let bestFresh: GeolocationPosition | null = null;

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const isFresh = pos.timestamp >= startedAt - 1000;
        if (!isFresh) return;
        if (!bestFresh || pos.coords.accuracy < bestFresh.coords.accuracy) {
          bestFresh = pos;
        }
        // Accept immediately once we have a fresh fix with reasonable accuracy (<= 20 m)
        if (pos.coords.accuracy <= 20) {
          commitFix(pos, false);
        }
      },
      (err) => {
        if (done) return;
        done = true;
        cleanup();
        setStatus(
          err.code === err.PERMISSION_DENIED
            ? 'লোকেশন অনুমতি দিন এবং আবার চেষ্টা করুন।'
            : 'GPS লোকেশন পাওয়া যায়নি। খোলা জায়গায় গিয়ে আবার চেষ্টা করুন।'
        );
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 18000, maximumAge: 0 }
    );

    timerId = window.setTimeout(() => {
      if (done) return;
      if (bestFresh) {
        commitFix(bestFresh, false);
      } else {
        done = true;
        cleanup();
        setStatus('নতুন লাইভ GPS সিগন্যাল পাওয়া যায়নি (টাইমআউট)। খোলা জায়গায় গিয়ে আবার চেষ্টা করুন।');
        setGpsBusy(false);
      }
    }, 18000);
  };

  const addManualPoint = () => {
    if (mode === 'gps') {
      const la = parseNum(latStr);
      const lo = parseNum(lonStr);
      if (la === null || lo === null || la < -80 || la > 84 || lo < -180 || lo > 180) {
        setStatus('সঠিক Latitude ও Longitude দিন।');
        return;
      }
      const [east, north] = convertLatLonToGrid(la, lo, GULSHAN_SYSTEM);
      addPointObj(east, north, la, lo);
    } else {
      const e = parseNum(eastStr);
      const n = parseNum(northStr);
      if (e === null || n === null) {
        setStatus('সঠিক Easting (E) ও Northing (N) মান দিন।');
        return;
      }
      addPointObj(e, n);
    }
  };

  const removePoint = (id: string) => {
    setPoints((prev) => prev.filter((p) => p.id !== id));
  };

  const movePoint = (index: number, dir: -1 | 1) => {
    setPoints((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const clearAll = () => {
    setPoints([]);
    setPointName('P1');
    setStatus('সব পয়েন্ট ক্লিয়ার করা হয়েছে।');
  };

  const geometry = useMemo(() => {
    const legs: { from: string; to: string; distM: number; bearingMils: number }[] = [];
    let perimeterM = 0;

    if (points.length >= 2) {
      const count = points.length >= 3 ? points.length : points.length - 1;
      for (let i = 0; i < count; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        const de = p2.east - p1.east;
        const dn = p2.north - p1.north;
        const distM = Math.hypot(de, dn);
        const deg = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
        const bearingMils = deg * (6400 / 360);
        perimeterM += distM;
        legs.push({ from: p1.name, to: p2.name, distM, bearingMils });
      }
    }

    let areaM2 = 0;
    if (points.length >= 3) {
      let sum = 0;
      for (let i = 0; i < points.length; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        sum += p1.east * p2.north - p2.east * p1.north;
      }
      areaM2 = Math.abs(sum) / 2;
    }

    const areaSqFt = areaM2 / SQ_FT_TO_M2;
    const shotok = areaSqFt / 435.6;
    const katha = areaSqFt / 720;
    const bigha = areaSqFt / 14400;
    const acre = areaSqFt / 43560;
    const hectare = areaM2 / 10000;
    const sqYd = areaM2 / 0.83612736;
    const chotak = areaSqFt / 45;
    const ojutangsho = shotok * 100;

    return {
      legs,
      perimeterM,
      perimeterFt: perimeterM / FT_TO_M,
      areaM2,
      areaSqFt,
      shotok,
      katha,
      bigha,
      acre,
      hectare,
      sqYd,
      chotak,
      ojutangsho,
    };
  }, [points]);

  // SVG plot coordinates
  const plotData = useMemo(() => {
    if (points.length === 0) return null;
    const xs = points.map((p) => p.east);
    const ys = points.map((p) => p.north);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 1);
    const spanY = Math.max(maxY - minY, 1);
    const w = 280;
    const h = 200;
    const pad = 28;
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
    const offsetX = (w - spanX * scale) / 2;
    const offsetY = (h - spanY * scale) / 2;

    const mapped = points.map((p) => ({
      ...p,
      cx: offsetX + (p.east - minX) * scale,
      cy: h - (offsetY + (p.north - minY) * scale),
    }));
    const polyStr = mapped.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' ');
    return { w, h, mapped, polyStr };
  }, [points]);

  const buildReport = () => {
    const lines = [
      `Land Survey Report (${GULSHAN_SYSTEM})`,
      `Total Points: ${points.length}`,
      '',
      ...points.map(
        (p) =>
          `${p.name}: E=${p.east.toFixed(3)} m, N=${p.north.toFixed(3)} m${
            p.lat !== undefined && p.lon !== undefined
              ? ` (Lat ${p.lat.toFixed(6)}, Lon ${p.lon.toFixed(6)})`
              : ''
          }`
      ),
    ];
    if (points.length >= 2) {
      lines.push('');
      lines.push(
        `Perimeter = ${fmt(geometry.perimeterM)} m | ${fmt(geometry.perimeterFt)} ft (${fmtFeetInch(geometry.perimeterM)})`
      );
      lines.push('Sides:');
      geometry.legs.forEach((l) =>
        lines.push(`  ${l.from} → ${l.to}: ${fmt(l.distM)} m (${fmt(l.distM / FT_TO_M)} ft) | ${fmt(l.bearingMils)} Mils`)
      );
    }
    if (points.length >= 3) {
      lines.push('');
      lines.push(`শতাংশ / ডেসিমেল = ${fmt(geometry.shotok, 4)} শতাংশ`);
      lines.push(`কাঠা = ${fmt(geometry.katha, 4)} কাঠা`);
      lines.push(`বিঘা = ${fmt(geometry.bigha, 4)} বিঘা`);
      lines.push(`একর = ${fmt(geometry.acre, 4)} একর`);
      lines.push(`হেক্টর = ${fmt(geometry.hectare, 4)} ha`);
      lines.push(`বর্গফুট = ${fmt(geometry.areaSqFt, 2)} sq ft`);
      lines.push(`বর্গমিটার = ${fmt(geometry.areaM2, 2)} m²`);
      lines.push(`বর্গগজ = ${fmt(geometry.sqYd, 2)} sq yd`);
      lines.push(`ছটাক = ${fmt(geometry.chotak, 2)} ছটাক`);
      lines.push(`অজুতাংশ = ${fmt(geometry.ojutangsho, 2)}`);
    }
    return lines.join('\n');
  };

  const copyReport = async () => {
    const text = buildReport();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const exportCsv = () => {
    const header = 'Point,Easting_m,Northing_m,Latitude,Longitude,Accuracy_m';
    const rows = points.map(
      (p) =>
        `${p.name},${p.east.toFixed(3)},${p.north.toFixed(3)},${p.lat?.toFixed(6) ?? ''},${
          p.lon?.toFixed(6) ?? ''
        },${p.accuracy?.toFixed(1) ?? ''}`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'land_survey_points.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-[#1E3A8A]">Land Survey (জমি পরিমাপ)</h2>
        <p className="text-xs text-[#475569] mt-0.5">
          {GULSHAN_SYSTEM} · বিভিন্ন পয়েন্টের GPS নিয়ে শতাংশ, কাঠা, বিঘা, বর্গফুট হিসাব (অটো সেভ)
        </p>
      </div>

      {/* Live GPS Capture Button */}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={gpsBusy}
          onClick={captureLiveGps}
          className="flex-1 h-11 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          {gpsBusy ? 'লাইভ GPS নেওয়া হচ্ছে...' : `📍 Save GPS Corner (${pointName.trim() || `P${points.length + 1}`})`}
        </button>
      </div>

      {status && (
        <p className="text-xs font-medium text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] rounded-lg px-3 py-2">
          {status}
        </p>
      )}

      {/* Manual Point Entry */}
      <div className="rounded-xl border border-[#DCE6F5] bg-[#F8FAFC] p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-bold text-[#1E3A8A]">ম্যানুয়াল পয়েন্ট যোগ করুন</span>
          <div className="inline-flex rounded-lg border border-[#BFDBFE] overflow-hidden">
            <button
              type="button"
              onClick={() => setMode('gps')}
              className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                mode === 'gps' ? 'bg-[#1D4ED8] text-white' : 'bg-white text-[#1E3A8A]'
              }`}
            >
              Lat / Lon
            </button>
            <button
              type="button"
              onClick={() => setMode('en')}
              className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                mode === 'en' ? 'bg-[#1D4ED8] text-white' : 'bg-white text-[#1E3A8A]'
              }`}
            >
              E / N (m)
            </button>
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-[#92400E]">Point Name</span>
          <input
            type="text"
            value={pointName}
            onChange={(e) => setPointName(e.target.value)}
            placeholder="P1"
            className="w-full h-9 px-2.5 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#B45309]"
          />
        </label>

        {mode === 'gps' ? (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#155E75]">Latitude</span>
              <input
                type="text"
                inputMode="decimal"
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                placeholder="23.810300"
                className="w-full h-10 px-2.5 rounded-lg bg-[#ECFEFF] border border-[#67E8F9] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#0E7490]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#5B21B6]">Longitude</span>
              <input
                type="text"
                inputMode="decimal"
                value={lonStr}
                onChange={(e) => setLonStr(e.target.value)}
                placeholder="90.412500"
                className="w-full h-10 px-2.5 rounded-lg bg-[#F5F3FF] border border-[#C4B5FD] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#6D28D9]"
              />
            </label>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#1E40AF]">Easting (E)</span>
              <input
                type="text"
                inputMode="decimal"
                value={eastStr}
                onChange={(e) => setEastStr(e.target.value)}
                placeholder="542300.607"
                className="w-full h-10 px-2.5 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-[#065F46]">Northing (N)</span>
              <input
                type="text"
                inputMode="decimal"
                value={northStr}
                onChange={(e) => setNorthStr(e.target.value)}
                placeholder="2632990.310"
                className="w-full h-10 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#047857]"
              />
            </label>
          </div>
        )}

        <button
          type="button"
          onClick={addManualPoint}
          className="w-full h-9 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold cursor-pointer"
        >
          + Add Point Manually
        </button>
      </div>

      {/* Area Results */}
      {points.length >= 3 ? (
        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-bold text-[#1E3A8A]">জমির মোট আয়তন (Land Area)</h3>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3">
              <div className="text-[11px] font-semibold text-[#92400E]">শতাংশ / ডেসিমেল</div>
              <div className="text-lg font-bold text-[#0F172A]">{fmt(geometry.shotok, 4)}</div>
            </div>
            <div className="rounded-lg border border-[#FDA4AF] bg-[#FFF1F2] p-3">
              <div className="text-[11px] font-semibold text-[#9F1239]">কাঠা (720 sq ft)</div>
              <div className="text-lg font-bold text-[#0F172A]">{fmt(geometry.katha, 4)}</div>
            </div>
            <div className="rounded-lg border border-[#C4B5FD] bg-[#F5F3FF] p-3">
              <div className="text-[11px] font-semibold text-[#5B21B6]">বিঘা (20 কাঠা)</div>
              <div className="text-lg font-bold text-[#0F172A]">{fmt(geometry.bigha, 4)}</div>
            </div>
            <div className="rounded-lg border border-[#67E8F9] bg-[#ECFEFF] p-3">
              <div className="text-[11px] font-semibold text-[#155E75]">একর (100 শতাংশ)</div>
              <div className="text-lg font-bold text-[#0F172A]">{fmt(geometry.acre, 4)}</div>
            </div>
            <div className="rounded-lg border border-[#6EE7B7] bg-[#ECFDF5] p-3">
              <div className="text-[11px] font-semibold text-[#065F46]">বর্গফুট (Sq. Feet)</div>
              <div className="text-base font-bold text-[#0F172A]">{fmt(geometry.areaSqFt, 2)}</div>
            </div>
            <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] p-3">
              <div className="text-[11px] font-semibold text-[#1E40AF]">বর্গমিটার (m²)</div>
              <div className="text-base font-bold text-[#0F172A]">{fmt(geometry.areaM2, 2)}</div>
            </div>
            <div className="rounded-lg border border-[#FDBA74] bg-[#FFF7ED] p-3">
              <div className="text-[11px] font-semibold text-[#9A3412]">হেক্টর (Hectare)</div>
              <div className="text-base font-bold text-[#0F172A]">{fmt(geometry.hectare, 4)}</div>
            </div>
            <div className="rounded-lg border border-[#A5B4FC] bg-[#EEF2FF] p-3">
              <div className="text-[11px] font-semibold text-[#3730A3]">ছটাক / অজুতাংশ</div>
              <div className="text-sm font-bold text-[#0F172A]">
                {fmt(geometry.chotak, 2)} ছটাক · {fmt(geometry.ojutangsho, 1)} অজু.
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3 py-2 text-xs font-semibold text-[#1E3A8A]">
            পরিসীমা (Perimeter): {fmt(geometry.perimeterM)} m | {fmt(geometry.perimeterFt)} ft ({fmtFeetInch(geometry.perimeterM)})
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-[#93C5FD] bg-[#F8FAFC] px-3.5 py-3 text-xs font-medium text-[#475569]">
          জমির আয়তন (শতাংশ, কাঠা, বিঘা, বর্গফুট) হিসাব করতে জমির কোণা বরাবর কমপক্ষে <strong>৩টি পয়েন্ট</strong> যুক্ত করুন (বর্তমান পয়েন্ট: {points.length})।
        </div>
      )}

      {/* Plot Sketch SVG */}
      {plotData && points.length >= 2 && (
        <div className="rounded-xl border border-[#DCE6F5] bg-white p-2 flex flex-col items-center">
          <div className="text-[11px] font-semibold text-[#475569] mb-1">প্লটের নকশা (Plot Sketch)</div>
          <svg viewBox={`0 0 ${plotData.w} ${plotData.h}`} className="w-full max-w-[320px] h-auto bg-[#F8FAFC] rounded-lg border border-[#E2E8F0]">
            {points.length >= 3 && (
              <polygon
                points={plotData.polyStr}
                fill="#10B981"
                fillOpacity="0.22"
                stroke="#047857"
                strokeWidth="2.2"
              />
            )}
            {points.length === 2 && (
              <line
                x1={plotData.mapped[0].cx}
                y1={plotData.mapped[0].cy}
                x2={plotData.mapped[1].cx}
                y2={plotData.mapped[1].cy}
                stroke="#047857"
                strokeWidth="2.2"
              />
            )}
            {plotData.mapped.map((p) => (
              <g key={p.id}>
                <circle cx={p.cx} cy={p.cy} r="4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.5" />
                <text
                  x={p.cx}
                  y={p.cy - 9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#1E3A8A"
                >
                  {p.name}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Saved Points List & Side Lengths */}
      {points.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1E3A8A]">
              সংরক্ষিত পয়েন্ট ({points.length})
            </h3>
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
            >
              Clear All
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            {points.map((p, idx) => (
              <div
                key={p.id}
                className="rounded-lg border border-[#DCE6F5] bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#1E3A8A]">
                    {p.name}{' '}
                    {p.accuracy !== undefined && (
                      <span className="text-[10px] font-medium text-[#047857]">
                        (±{p.accuracy.toFixed(1)} m)
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#334155]">
                    E: {p.east.toFixed(3)} · N: {p.north.toFixed(3)}
                  </div>
                  {p.lat !== undefined && p.lon !== undefined && (
                    <div className="text-[10px] font-mono text-[#64748B]">
                      {p.lat.toFixed(6)}, {p.lon.toFixed(6)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePoint(idx, -1)}
                    className="w-7 h-7 rounded bg-white border border-[#CBD5E1] text-xs font-bold text-[#1E3A8A] disabled:opacity-30 cursor-pointer"
                    title="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === points.length - 1}
                    onClick={() => movePoint(idx, 1)}
                    className="w-7 h-7 rounded bg-white border border-[#CBD5E1] text-xs font-bold text-[#1E3A8A] disabled:opacity-30 cursor-pointer"
                    title="Move down"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => removePoint(p.id)}
                    className="w-7 h-7 rounded bg-[#FEF2F2] border border-[#FECACA] text-xs font-bold text-[#DC2626] cursor-pointer"
                    title="Delete"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>

          {geometry.legs.length > 0 && (
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-2.5">
              <div className="text-xs font-bold text-[#1E3A8A] mb-1">বাহুর দৈর্ঘ্য (Side Lengths)</div>
              <div className="flex flex-col gap-1">
                {geometry.legs.map((l, i) => (
                  <div key={i} className="text-xs font-medium text-[#0F172A] flex justify-between gap-2">
                    <span>
                      {l.from} → {l.to}
                    </span>
                    <span className="font-mono text-[#1E40AF]">
                      {fmt(l.distM)} m · {fmt(l.distM / FT_TO_M)} ft · {fmt(l.bearingMils, 1)} Mils
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={copyReport}
              className="h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium cursor-pointer"
            >
              {copied ? 'Copied ✓' : 'Copy Report'}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="h-10 rounded-full border border-[#1E3A8A] bg-white hover:bg-[#EFF6FF] text-[#1E3A8A] text-sm font-semibold cursor-pointer"
            >
              Export CSV
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

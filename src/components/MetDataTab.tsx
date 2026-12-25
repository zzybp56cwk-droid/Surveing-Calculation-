import { useCallback, useEffect, useRef, useState } from 'react';
import { convertLatLonToGrid, isInBangladesh } from '../utils/geodesy';

const STORAGE_KEY = 'locating_met_data_v1';
const GULSHAN_SYSTEM = 'Gulshan 303 Dhaka (EPSG:3106)';
const PRESSURE_LEVELS = [1000, 950, 925, 900, 850, 800, 700, 600, 500] as const;

interface MetLayer {
  layer: string;
  heightM: number;
  pressureHpa: number;
  tempC: number;
  rhPct: number;
  windMs: number;
  windDirDeg: number;
  densityKgM3: number;
  soundMs: number;
}

interface MetReport {
  lat: number;
  lon: number;
  elevationM: number;
  observedAt: string;
  timezone: string;
  surfaceTempC: number;
  surfaceRhPct: number;
  dewPointC: number;
  surfacePressureHpa: number;
  mslPressureHpa: number;
  surfaceWindMs: number;
  surfaceWindDirDeg: number;
  surfaceGustMs: number;
  surfaceDensityKgM3: number;
  surfaceSoundMs: number;
  layers: MetLayer[];
}

function calcSatVaporHpa(tempC: number): number {
  return 6.112 * Math.exp((17.67 * tempC) / (tempC + 243.5));
}

function calcDewPointC(tempC: number, rhPct: number): number {
  const rh = Math.max(1, Math.min(100, rhPct)) / 100;
  const gamma = (17.67 * tempC) / (tempC + 243.5) + Math.log(rh);
  return (243.5 * gamma) / (17.67 - gamma);
}

function calcAirDensity(pressureHpa: number, tempC: number, rhPct: number): number {
  const pPa = pressureHpa * 100;
  const tK = tempC + 273.15;
  const esHpa = calcSatVaporHpa(tempC);
  const pvPa = (Math.max(0, Math.min(100, rhPct)) / 100) * esHpa * 100;
  const pdPa = Math.max(0, pPa - pvPa);
  return pdPa / (287.058 * tK) + pvPa / (461.495 * tK);
}

function calcSpeedOfSound(tempC: number, rhPct: number, pressureHpa: number): number {
  const esHpa = calcSatVaporHpa(tempC);
  const eHpa = (Math.max(0, Math.min(100, rhPct)) / 100) * esHpa;
  // Humid air adjustment using vapor pressure ratio
  return 331.3 + 0.606 * tempC + 0.0124 * (eHpa / Math.max(1, pressureHpa / 1013.25));
}

function barometricPressure(p0Hpa: number, heightDeltaM: number, tempC: number): number {
  const tK = tempC + 273.15;
  const factor = Math.max(0.1, 1 - (0.0065 * heightDeltaM) / tK);
  return p0Hpa * factor ** 5.25588;
}

function degToMils(deg: number): number {
  return (((deg % 360) + 360) % 360) * (6400 / 360);
}

function pickHourIndex(times: string[], currentTime: string): number {
  if (!times.length) return 0;
  const curHour = currentTime.slice(0, 13); // "YYYY-MM-DDTHH"
  const exact = times.findIndex((t) => t.startsWith(curHour));
  return exact >= 0 ? exact : 0;
}

function asNum(v: unknown, fallback = 0): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function buildApiUrl(lat: number, lon: number): string {
  const hourlyParts = [
    'temperature_80m',
    'temperature_120m',
    'wind_speed_80m',
    'wind_direction_80m',
    'wind_speed_120m',
    'wind_direction_120m',
    'wind_speed_180m',
    'wind_direction_180m',
    ...PRESSURE_LEVELS.flatMap((p) => [
      `temperature_${p}hPa`,
      `relative_humidity_${p}hPa`,
      `wind_speed_${p}hPa`,
      `wind_direction_${p}hPa`,
      `geopotential_height_${p}hPa`,
    ]),
  ];
  return (
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}` +
    `&current=temperature_2m,relative_humidity_2m,surface_pressure,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m` +
    `&hourly=${hourlyParts.join(',')}` +
    `&wind_speed_unit=ms&forecast_days=1&timezone=auto`
  );
}

function loadCached(): { lat: string; lon: string; report: MetReport | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { lat: '23.8103', lon: '90.4125', report: null };
    const parsed = JSON.parse(raw);
    return {
      lat: typeof parsed.lat === 'string' ? parsed.lat : '23.8103',
      lon: typeof parsed.lon === 'string' ? parsed.lon : '90.4125',
      report: parsed.report ?? null,
    };
  } catch {
    return { lat: '23.8103', lon: '90.4125', report: null };
  }
}

export function MetDataTab() {
  const initial = loadCached();
  const [latStr, setLatStr] = useState(initial.lat);
  const [lonStr, setLonStr] = useState(initial.lon);
  const [report, setReport] = useState<MetReport | null>(initial.report);
  const [loading, setLoading] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState(false);
  const didAutoFetch = useRef(false);

  const fetchMet = useCallback(async (lat: number, lon: number) => {
    setLoading(true);
    setStatus('লাইভ আবহাওয়া ও উচ্চতাভিত্তিক Met Data আনা হচ্ছে...');
    try {
      const res = await fetch(buildApiUrl(lat, lon));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const cur = data.current ?? {};
      const hourly = data.hourly ?? {};
      const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
      const curTime: string = typeof cur.time === 'string' ? cur.time : times[0] ?? '';
      const idx = pickHourIndex(times, curTime);

      const elev = asNum(data.elevation, 0);
      const tSurf = asNum(cur.temperature_2m, 20);
      const rhSurf = asNum(cur.relative_humidity_2m, 60);
      const pSurf = asNum(cur.surface_pressure, 1013.25);
      const pMsl = asNum(cur.pressure_msl, pSurf);
      const wSurf = asNum(cur.wind_speed_10m, 0);
      const wdSurf = asNum(cur.wind_direction_10m, 0);
      const gustSurf = asNum(cur.wind_gusts_10m, wSurf);

      const layers: MetLayer[] = [];

      // Surface 10m
      layers.push({
        layer: '10 m (Surface)',
        heightM: elev + 10,
        pressureHpa: barometricPressure(pSurf, 10, tSurf),
        tempC: tSurf,
        rhPct: rhSurf,
        windMs: wSurf,
        windDirDeg: wdSurf,
        densityKgM3: calcAirDensity(barometricPressure(pSurf, 10, tSurf), tSurf, rhSurf),
        soundMs: calcSpeedOfSound(tSurf, rhSurf, barometricPressure(pSurf, 10, tSurf)),
      });

      // 80m, 120m, 180m AGL
      const t80 = asNum(hourly.temperature_80m?.[idx], tSurf - 0.5);
      const p80 = barometricPressure(pSurf, 80, tSurf);
      layers.push({
        layer: '80 m AGL',
        heightM: elev + 80,
        pressureHpa: p80,
        tempC: t80,
        rhPct: rhSurf,
        windMs: asNum(hourly.wind_speed_80m?.[idx], wSurf),
        windDirDeg: asNum(hourly.wind_direction_80m?.[idx], wdSurf),
        densityKgM3: calcAirDensity(p80, t80, rhSurf),
        soundMs: calcSpeedOfSound(t80, rhSurf, p80),
      });

      const t120 = asNum(hourly.temperature_120m?.[idx], tSurf - 0.8);
      const p120 = barometricPressure(pSurf, 120, tSurf);
      layers.push({
        layer: '120 m AGL',
        heightM: elev + 120,
        pressureHpa: p120,
        tempC: t120,
        rhPct: rhSurf,
        windMs: asNum(hourly.wind_speed_120m?.[idx], wSurf),
        windDirDeg: asNum(hourly.wind_direction_120m?.[idx], wdSurf),
        densityKgM3: calcAirDensity(p120, t120, rhSurf),
        soundMs: calcSpeedOfSound(t120, rhSurf, p120),
      });

      const t180 = t120 - 0.39;
      const p180 = barometricPressure(pSurf, 180, tSurf);
      layers.push({
        layer: '180 m AGL',
        heightM: elev + 180,
        pressureHpa: p180,
        tempC: t180,
        rhPct: rhSurf,
        windMs: asNum(hourly.wind_speed_180m?.[idx], wSurf),
        windDirDeg: asNum(hourly.wind_direction_180m?.[idx], wdSurf),
        densityKgM3: calcAirDensity(p180, t180, rhSurf),
        soundMs: calcSpeedOfSound(t180, rhSurf, p180),
      });

      // Upper-air pressure levels (1000 hPa to 500 hPa)
      for (const p of PRESSURE_LEVELS) {
        const gh = hourly[`geopotential_height_${p}hPa`]?.[idx];
        const tp = hourly[`temperature_${p}hPa`]?.[idx];
        const rh = hourly[`relative_humidity_${p}hPa`]?.[idx];
        const ws = hourly[`wind_speed_${p}hPa`]?.[idx];
        const wd = hourly[`wind_direction_${p}hPa`]?.[idx];
        if (typeof gh !== 'number' || typeof tp !== 'number') continue;
        // Skip levels underground
        if (gh < elev) continue;
        const rhVal = asNum(rh, rhSurf);
        layers.push({
          layer: `${p} hPa`,
          heightM: gh,
          pressureHpa: p,
          tempC: tp,
          rhPct: rhVal,
          windMs: asNum(ws, 0),
          windDirDeg: asNum(wd, 0),
          densityKgM3: calcAirDensity(p, tp, rhVal),
          soundMs: calcSpeedOfSound(tp, rhVal, p),
        });
      }

      const nextReport: MetReport = {
        lat,
        lon,
        elevationM: elev,
        observedAt: curTime,
        timezone: typeof data.timezone === 'string' ? data.timezone : 'Local',
        surfaceTempC: tSurf,
        surfaceRhPct: rhSurf,
        dewPointC: calcDewPointC(tSurf, rhSurf),
        surfacePressureHpa: pSurf,
        mslPressureHpa: pMsl,
        surfaceWindMs: wSurf,
        surfaceWindDirDeg: wdSurf,
        surfaceGustMs: gustSurf,
        surfaceDensityKgM3: calcAirDensity(pSurf, tSurf, rhSurf),
        surfaceSoundMs: calcSpeedOfSound(tSurf, rhSurf, pSurf),
        layers,
      };

      setReport(nextReport);
      setLatStr(lat.toFixed(6));
      setLonStr(lon.toFixed(6));
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ lat: lat.toFixed(6), lon: lon.toFixed(6), report: nextReport })
        );
      } catch {
        // Ignore storage quota errors
      }
      const bdLabel = isInBangladesh(lat, lon) ? 'Bangladesh ✓' : 'Live Data ✓';
      setStatus(`✓ লাইভ Met Data আপডেট হয়েছে (${bdLabel}, সময়: ${curTime.replace('T', ' ')})`);
    } catch {
      setStatus('ইন্টারনেট সংযোগ বা সার্ভার পাওয়া যায়নি। পূর্বের সেভ করা ডেটা দেখানো হচ্ছে।');
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-load once on open if no cached report
  useEffect(() => {
    if (didAutoFetch.current) return;
    didAutoFetch.current = true;
    if (!initial.report) {
      const la = Number(initial.lat);
      const lo = Number(initial.lon);
      if (Number.isFinite(la) && Number.isFinite(lo)) {
        void fetchMet(la, lo);
      }
    }
  }, [fetchMet, initial.lat, initial.lon, initial.report]);

  const handleManualFetch = () => {
    const la = Number(latStr.trim().replace(/,/g, '.'));
    const lo = Number(lonStr.trim().replace(/,/g, '.'));
    if (!Number.isFinite(la) || !Number.isFinite(lo) || la < -90 || la > 90 || lo < -180 || lo > 180) {
      setStatus('সঠিক Latitude ও Longitude দিন।');
      return;
    }
    void fetchMet(la, lo);
  };

  const handleGpsFetch = () => {
    if (!navigator.geolocation) {
      setStatus('এই ডিভাইসে GPS সাপোর্ট নেই।');
      return;
    }
    if (gpsBusy || loading) return;
    setGpsBusy(true);
    setStatus('নতুন লাইভ GPS লোকেশন নেওয়া হচ্ছে...');

    const startedAt = Date.now();
    let done = false;
    let watchId: number | null = null;
    let timerId: number | null = null;
    let bestFresh: GeolocationPosition | null = null;

    const cleanup = () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (timerId !== null) window.clearTimeout(timerId);
    };

    const finish = (pos: GeolocationPosition) => {
      if (done) return;
      done = true;
      cleanup();
      setGpsBusy(false);
      void fetchMet(pos.coords.latitude, pos.coords.longitude);
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (pos.timestamp < startedAt - 1500) return;
        if (!bestFresh || pos.coords.accuracy < bestFresh.coords.accuracy) {
          bestFresh = pos;
        }
        if (pos.coords.accuracy <= 30) finish(pos);
      },
      () => {
        if (done) return;
        done = true;
        cleanup();
        setGpsBusy(false);
        setStatus('GPS লোকেশন পাওয়া যায়নি। ম্যানুয়ালি Lat/Lon দিয়ে Fetch চাপুন।');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    timerId = window.setTimeout(() => {
      if (done) return;
      if (bestFresh) finish(bestFresh);
      else {
        done = true;
        cleanup();
        setGpsBusy(false);
        setStatus('GPS টাইমআউট হয়েছে। ম্যানুয়ালি Lat/Lon দিয়ে চেষ্টা করুন।');
      }
    }, 15000);
  };

  const buildCopyReport = () => {
    if (!report) return '';
    const [e, n] = convertLatLonToGrid(report.lat, report.lon, GULSHAN_SYSTEM);
    const lines = [
      `Met Data Report (${report.observedAt.replace('T', ' ')} ${report.timezone})`,
      `Lat/Lon: ${report.lat.toFixed(5)}, ${report.lon.toFixed(5)} | Elev: ${report.elevationM.toFixed(1)} m`,
      `Gulshan 303: E=${e.toFixed(1)} m, N=${n.toFixed(1)} m`,
      `Surface Temp: ${report.surfaceTempC.toFixed(1)} °C | RH: ${report.surfaceRhPct.toFixed(0)}% | Dew Pt: ${report.dewPointC.toFixed(1)} °C`,
      `Pressure: ${report.surfacePressureHpa.toFixed(1)} hPa (MSL ${report.mslPressureHpa.toFixed(1)} hPa)`,
      `Surface Wind: ${report.surfaceWindMs.toFixed(2)} m/s (${(report.surfaceWindMs * 3.6).toFixed(1)} km/h) @ ${report.surfaceWindDirDeg.toFixed(0)}° (${degToMils(report.surfaceWindDirDeg).toFixed(0)} Mils)`,
      `Air Density: ${report.surfaceDensityKgM3.toFixed(4)} kg/m³ | Sound Speed: ${report.surfaceSoundMs.toFixed(1)} m/s`,
      '',
      'Altitude Profile (Layer | Height | Wind m/s | Dir °/Mils | Temp °C | P hPa | RH% | Density kg/m³ | Sound m/s):',
      ...report.layers.map(
        (l) =>
          `${l.layer} | ${l.heightM.toFixed(0)} m | ${l.windMs.toFixed(2)} m/s | ${l.windDirDeg.toFixed(0)}°/${degToMils(l.windDirDeg).toFixed(0)}mils | ${l.tempC.toFixed(1)}°C | ${l.pressureHpa.toFixed(1)} hPa | ${l.rhPct.toFixed(0)}% | ${l.densityKgM3.toFixed(4)} | ${l.soundMs.toFixed(1)}`
      ),
    ];
    return lines.join('\n');
  };

  const copyReport = async () => {
    const txt = buildCopyReport();
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = txt;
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

  const gridEn = report ? convertLatLonToGrid(report.lat, report.lon, GULSHAN_SYSTEM) : null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-[#1E3A8A]">Met Data (আবহাওয়া ও উচ্চতাভিত্তিক ডেটা)</h2>
        <p className="text-xs text-[#475569] mt-0.5">
          লাইভ বাতাসের গতি ও দিক (6400 Mils), চাপ, তাপ, আর্দ্রতা, ঘনত্ব (kg/m³) ও শব্দের গতি
        </p>
      </div>

      {/* Location & Refresh Controls */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-[#155E75]">Latitude</span>
            <input
              type="text"
              inputMode="decimal"
              value={latStr}
              onChange={(e) => setLatStr(e.target.value)}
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
              className="w-full h-10 px-2.5 rounded-lg bg-[#F5F3FF] border border-[#C4B5FD] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#6D28D9]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={gpsBusy || loading}
            onClick={handleGpsFetch}
            className="h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {gpsBusy ? 'GPS লোড হচ্ছে...' : '📍 Live GPS Met'}
          </button>
          <button
            type="button"
            disabled={loading || gpsBusy}
            onClick={handleManualFetch}
            className="h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
          >
            {loading ? 'লোড হচ্ছে...' : 'Refresh Met Data'}
          </button>
        </div>
      </div>

      {status && (
        <p className="text-xs font-medium text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] rounded-lg px-3 py-2">
          {status}
        </p>
      )}

      {report && (
        <>
          {/* Location meta */}
          <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-[11px] font-semibold text-[#1E3A8A] flex flex-wrap justify-between gap-1">
            <span>
              Elev: {report.elevationM.toFixed(1)} m · Gulshan 303: E={gridEn?.[0].toFixed(0)}, N={gridEn?.[1].toFixed(0)}
            </span>
            <span>Time: {report.observedAt.replace('T', ' ')}</span>
          </div>

          {/* Surface Metrics Grid */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-[#FDA4AF] bg-[#FFF1F2] p-3">
              <div className="text-[11px] font-semibold text-[#9F1239]">তাপমাত্রা (Temp)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfaceTempC.toFixed(1)} °C</div>
              <div className="text-[11px] text-[#9F1239]">
                {((report.surfaceTempC * 9) / 5 + 32).toFixed(1)} °F · {(report.surfaceTempC + 273.15).toFixed(1)} K
              </div>
            </div>

            <div className="rounded-lg border border-[#67E8F9] bg-[#ECFEFF] p-3">
              <div className="text-[11px] font-semibold text-[#155E75]">আর্দ্রতা (Humidity)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfaceRhPct.toFixed(0)}%</div>
              <div className="text-[11px] text-[#155E75]">Dew Pt: {report.dewPointC.toFixed(1)} °C</div>
            </div>

            <div className="rounded-lg border border-[#C4B5FD] bg-[#F5F3FF] p-3">
              <div className="text-[11px] font-semibold text-[#5B21B6]">বায়ুচাপ (Pressure)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfacePressureHpa.toFixed(1)} hPa</div>
              <div className="text-[11px] text-[#5B21B6]">
                MSL: {report.mslPressureHpa.toFixed(1)} · {(report.surfacePressureHpa * 0.02953).toFixed(2)} inHg
              </div>
            </div>

            <div className="rounded-lg border border-[#6EE7B7] bg-[#ECFDF5] p-3">
              <div className="text-[11px] font-semibold text-[#065F46]">বাতাস (Wind 10m)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfaceWindMs.toFixed(2)} m/s</div>
              <div className="text-[11px] text-[#065F46]">
                {(report.surfaceWindMs * 3.6).toFixed(1)} km/h · {(report.surfaceWindMs * 1.94384).toFixed(1)} kt
              </div>
              <div className="text-[11px] font-semibold text-[#047857]">
                দিক: {report.surfaceWindDirDeg.toFixed(0)}° ({degToMils(report.surfaceWindDirDeg).toFixed(0)} Mils) · দমকা: {report.surfaceGustMs.toFixed(1)} m/s
              </div>
            </div>

            <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3">
              <div className="text-[11px] font-semibold text-[#92400E]">বায়ুর ঘনত্ব (Density ρ)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfaceDensityKgM3.toFixed(4)}</div>
              <div className="text-[11px] text-[#92400E]">
                kg/m³ ({((report.surfaceDensityKgM3 / 1.225) * 100).toFixed(1)}% of ISA)
              </div>
            </div>

            <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] p-3">
              <div className="text-[11px] font-semibold text-[#1E40AF]">শব্দের গতি (Sound)</div>
              <div className="text-lg font-bold text-[#0F172A]">{report.surfaceSoundMs.toFixed(1)} m/s</div>
              <div className="text-[11px] text-[#1E40AF]">Halo / Acoustic রেফারেন্স</div>
            </div>
          </div>

          {/* Altitude-wise Sounding Profile Table */}
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-bold text-[#1E3A8A]">
              উচ্চতাভিত্তিক আবহাওয়া ও ঘনত্ব (Altitude Profile)
            </h3>
            <div className="overflow-x-auto rounded-lg border border-[#DCE6F5]">
              <table className="w-full min-w-[620px] text-xs border-collapse">
                <thead>
                  <tr className="bg-[#1E3A8A] text-white text-left">
                    <th className="px-2.5 py-2 font-semibold">লেয়ার</th>
                    <th className="px-2 py-2 font-semibold">উচ্চতা (m)</th>
                    <th className="px-2 py-2 font-semibold">বাতাস (m/s)</th>
                    <th className="px-2 py-2 font-semibold">দিক (° / Mils)</th>
                    <th className="px-2 py-2 font-semibold">তাপ (°C)</th>
                    <th className="px-2 py-2 font-semibold">চাপ (hPa)</th>
                    <th className="px-2 py-2 font-semibold">RH%</th>
                    <th className="px-2 py-2 font-semibold">ঘনত্ব (kg/m³)</th>
                    <th className="px-2 py-2 font-semibold">শব্দ (m/s)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.layers.map((l, i) => (
                    <tr
                      key={l.layer}
                      className={i % 2 === 0 ? 'bg-white text-[#0F172A]' : 'bg-[#F8FAFC] text-[#0F172A]'}
                    >
                      <td className="px-2.5 py-1.5 font-bold text-[#1E3A8A] whitespace-nowrap">{l.layer}</td>
                      <td className="px-2 py-1.5 font-mono">{l.heightM.toFixed(0)}</td>
                      <td className="px-2 py-1.5 font-mono font-semibold text-[#047857]">
                        {l.windMs.toFixed(2)} <span className="text-[10px] text-[#64748B]">({(l.windMs * 3.6).toFixed(1)})</span>
                      </td>
                      <td className="px-2 py-1.5 font-mono whitespace-nowrap">
                        {l.windDirDeg.toFixed(0)}° / {degToMils(l.windDirDeg).toFixed(0)}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[#BE123C]">{l.tempC.toFixed(1)}</td>
                      <td className="px-2 py-1.5 font-mono text-[#6D28D9]">{l.pressureHpa.toFixed(1)}</td>
                      <td className="px-2 py-1.5 font-mono text-[#0E7490]">{l.rhPct.toFixed(0)}%</td>
                      <td className="px-2 py-1.5 font-mono font-bold text-[#B45309]">{l.densityKgM3.toFixed(4)}</td>
                      <td className="px-2 py-1.5 font-mono text-[#1E40AF]">{l.soundMs.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#DCE6F5] rounded-lg px-3 py-2">
              তথ্যসূত্র: Open-Meteo রিয়েল-টাইম মডেল ডেটা (বন্ধনীতে বাতাসের গতি km/h)। ঘনত্ব আর্দ্র আদর্শ গ্যাস সূত্র (Magnus-Tetens) দিয়ে প্রতিটি উচ্চতায় হিসাব করা হয়েছে।
            </p>
          </div>

          <button
            type="button"
            onClick={copyReport}
            className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium cursor-pointer"
          >
            {copied ? 'Copied ✓' : 'Copy Full Met Data Report'}
          </button>
        </>
      )}
    </div>
  );
}

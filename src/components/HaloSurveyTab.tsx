import { useEffect, useMemo, useRef, useState } from 'react';
import { convertLatLonToGrid, isInBangladesh } from '../utils/geodesy';

const STORAGE_KEY = 'locating_halo_survey_v1';
const GULSHAN_SYSTEM = 'Gulshan 303 Dhaka (EPSG:3106)';

type StationId = 'mic1' | 'mic2' | 'mic3' | 'met';

interface StationMeta {
  id: StationId;
  title: string;
  shortLabel: string;
  badge: string;
  toneBorder: string;
  toneHeader: string;
  toneBg: string;
  toneBtn: string;
}

const STATIONS: StationMeta[] = [
  {
    id: 'mic1',
    title: '1. Mic-1 (Master)',
    shortLabel: 'Mic-1',
    badge: 'MASTER',
    toneBorder: 'border-[#93C5FD]',
    toneHeader: 'bg-[#EFF6FF] text-[#1E3A8A]',
    toneBg: 'bg-white',
    toneBtn: 'bg-[#1D4ED8] hover:bg-[#1E40AF]',
  },
  {
    id: 'mic2',
    title: '2. Mic-2',
    shortLabel: 'Mic-2',
    badge: 'MIC 2',
    toneBorder: 'border-[#6EE7B7]',
    toneHeader: 'bg-[#ECFDF5] text-[#065F46]',
    toneBg: 'bg-white',
    toneBtn: 'bg-[#047857] hover:bg-[#065F46]',
  },
  {
    id: 'mic3',
    title: '3. Mic-3',
    shortLabel: 'Mic-3',
    badge: 'MIC 3',
    toneBorder: 'border-[#FCD34D]',
    toneHeader: 'bg-[#FFFBEB] text-[#92400E]',
    toneBg: 'bg-white',
    toneBtn: 'bg-[#B45309] hover:bg-[#92400E]',
  },
  {
    id: 'met',
    title: '4. Met Sensor',
    shortLabel: 'Met Sensor',
    badge: 'MET',
    toneBorder: 'border-[#C4B5FD]',
    toneHeader: 'bg-[#F5F3FF] text-[#5B21B6]',
    toneBg: 'bg-white',
    toneBtn: 'bg-[#6D28D9] hover:bg-[#5B21B6]',
  },
];

interface StationData {
  e: string;
  n: string;
  ht: string;
  lat?: string;
  lon?: string;
  savedAt?: string;
}

interface HaloState {
  stations: Record<StationId, StationData>;
  fromId: StationId;
  toId: StationId;
}

const DEFAULT_STATE: HaloState = {
  stations: {
    mic1: { e: '', n: '', ht: '' },
    mic2: { e: '', n: '', ht: '' },
    mic3: { e: '', n: '', ht: '' },
    met: { e: '', n: '', ht: '' },
  },
  fromId: 'mic1',
  toId: 'mic3',
};

function loadState(): HaloState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<HaloState>;
    const merged: Record<StationId, StationData> = {
      mic1: { ...DEFAULT_STATE.stations.mic1, ...(parsed.stations?.mic1 ?? {}) },
      mic2: { ...DEFAULT_STATE.stations.mic2, ...(parsed.stations?.mic2 ?? {}) },
      mic3: { ...DEFAULT_STATE.stations.mic3, ...(parsed.stations?.mic3 ?? {}) },
      met: { ...DEFAULT_STATE.stations.met, ...(parsed.stations?.met ?? {}) },
    };
    const validIds: StationId[] = ['mic1', 'mic2', 'mic3', 'met'];
    return {
      stations: merged,
      fromId: parsed.fromId && validIds.includes(parsed.fromId) ? parsed.fromId : 'mic1',
      toId: parsed.toId && validIds.includes(parsed.toId) ? parsed.toId : 'mic3',
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function parseCoord(value: string): number | null {
  const cleaned = value.trim().replace(/,/g, '.');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function fmtNum(v: number, digits = 3): string {
  return Number.isFinite(v) ? v.toFixed(digits) : '—';
}

function fmtMils(v: number): string {
  return Number.isFinite(v) ? v.toFixed(2) : '—';
}

interface LegResult {
  de: number;
  dn: number;
  dht: number;
  distance: number;
  bearingMils: number;
}

function computeLeg(from: StationData, to: StationData): LegResult | null {
  const e1 = parseCoord(from.e);
  const n1 = parseCoord(from.n);
  const e2 = parseCoord(to.e);
  const n2 = parseCoord(to.n);
  if (e1 === null || n1 === null || e2 === null || n2 === null) return null;

  const ht1 = parseCoord(from.ht) ?? 0;
  const ht2 = parseCoord(to.ht) ?? 0;

  const de = e2 - e1;
  const dn = n2 - n1;
  const dht = ht2 - ht1;
  const distance = Math.hypot(de, dn);
  const bearingDeg = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
  const bearingMils = bearingDeg * (6400 / 360);

  return { de, dn, dht, distance, bearingMils };
}

function getStationName(id: StationId): string {
  return STATIONS.find((s) => s.id === id)?.shortLabel ?? id;
}

function nowStamp(): string {
  try {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Saved';
  }
}

export function HaloSurveyTab() {
  const [state, setState] = useState<HaloState>(() => loadState());
  const [gpsLoading, setGpsLoading] = useState<StationId | null>(null);
  const [statusMap, setStatusMap] = useState<Partial<Record<StationId, string>>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;

  // Auto-save everything to localStorage whenever state changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const updateStationField = (id: StationId, field: 'e' | 'n' | 'ht', value: string) => {
    setState((prev) => ({
      ...prev,
      stations: {
        ...prev.stations,
        [id]: {
          ...prev.stations[id],
          [field]: value,
          savedAt: nowStamp(),
        },
      },
    }));
  };

  const clearStation = (id: StationId) => {
    setState((prev) => ({
      ...prev,
      stations: {
        ...prev.stations,
        [id]: { e: '', n: '', ht: '' },
      },
    }));
    setStatusMap((prev) => ({ ...prev, [id]: 'ক্লিয়ার করা হয়েছে।' }));
  };

  const fetchGpsForStation = (id: StationId) => {
    if (!navigator.geolocation) {
      setStatusMap((prev) => ({ ...prev, [id]: 'এই ডিভাইসে GPS সাপোর্ট নেই।' }));
      return;
    }
    if (gpsLoading !== null) return;
    setGpsLoading(id);
    setStatusMap((prev) => ({ ...prev, [id]: 'নতুন লাইভ GPS লোকেশন নেওয়া হচ্ছে...' }));

    const startedAt = Date.now();
    let done = false;
    let watchId: number | null = null;
    let timerId: number | null = null;
    let bestFresh: GeolocationPosition | null = null;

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

    const commitFix = (pos: GeolocationPosition) => {
      if (done) return;
      done = true;
      cleanup();

      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      const alt = pos.coords.altitude;
      const acc = pos.coords.accuracy;
      const [east, north] = convertLatLonToGrid(lat, lon, GULSHAN_SYSTEM);
      const bdStatus = isInBangladesh(lat, lon)
        ? 'Gulshan 303 ✓'
        : 'Outside BD';

      // Compare against all other saved stations to catch accidental same-spot captures
      let closestOther: { name: string; dist: number } | null = null;
      const curStations = stateRef.current.stations;
      for (const other of STATIONS) {
        if (other.id === id) continue;
        const oe = parseCoord(curStations[other.id].e);
        const on = parseCoord(curStations[other.id].n);
        if (oe !== null && on !== null) {
          const d = Math.hypot(east - oe, north - on);
          if (!closestOther || d < closestOther.dist) {
            closestOther = { name: other.shortLabel, dist: d };
          }
        }
      }

      const hasAlt = alt !== null && Number.isFinite(alt);
      const nextStation: StationData = {
        e: east.toFixed(3),
        n: north.toFixed(3),
        ht: hasAlt ? alt.toFixed(2) : curStations[id].ht || '0.00',
        lat: lat.toFixed(6),
        lon: lon.toFixed(6),
        savedAt: nowStamp(),
      };

      setState((prev) => ({
        ...prev,
        stations: {
          ...prev.stations,
          [id]: nextStation,
        },
      }));

      const htNote = hasAlt ? '' : ' (HT ম্যানুয়ালি দিন)';
      if (closestOther && closestOther.dist < 0.5) {
        setStatusMap((prev) => ({
          ...prev,
          [id]: `⚠ সেভ হয়েছে, তবে এটি ${closestOther.name}-এর প্রায় একই জায়গা (দূরত্ব ${closestOther.dist.toFixed(2)} m)! আলাদা জায়গায় গিয়ে আবার GPS নিন।${htNote}`,
        }));
      } else {
        const distNote = closestOther ? `, ${closestOther.name} থেকে ${closestOther.dist.toFixed(1)} m` : '';
        setStatusMap((prev) => ({
          ...prev,
          [id]: `✓ নতুন লাইভ GPS সেভ হয়েছে (${bdStatus}, ±${acc.toFixed(1)} m${distNote})${htNote}`,
        }));
      }
      setGpsLoading(null);
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (pos.timestamp < startedAt - 1000) return;
        if (!bestFresh || pos.coords.accuracy < bestFresh.coords.accuracy) {
          bestFresh = pos;
        }
        if (pos.coords.accuracy <= 20) {
          commitFix(pos);
        }
      },
      (err) => {
        if (done) return;
        done = true;
        cleanup();
        setStatusMap((prev) => ({
          ...prev,
          [id]:
            err.code === err.PERMISSION_DENIED
              ? 'লোকেশন অনুমতি দিন এবং আবার চেষ্টা করুন।'
              : 'নতুন লাইভ GPS পাওয়া যায়নি। খোলা জায়গায় চেষ্টা করুন।',
        }));
        setGpsLoading(null);
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    );

    timerId = window.setTimeout(() => {
      if (done) return;
      if (bestFresh) {
        commitFix(bestFresh);
      } else {
        done = true;
        cleanup();
        setStatusMap((prev) => ({
          ...prev,
          [id]: 'নতুন লাইভ GPS সিগন্যাল পাওয়া যায়নি (টাইমআউট)। খোলা জায়গায় গিয়ে আবার চেষ্টা করুন।',
        }));
        setGpsLoading(null);
      }
    }, 20000);
  };

  const selectedLeg = useMemo(
    () => computeLeg(state.stations[state.fromId], state.stations[state.toId]),
    [state.stations, state.fromId, state.toId]
  );

  const mic1ToMic2 = useMemo(
    () => computeLeg(state.stations.mic1, state.stations.mic2),
    [state.stations.mic1, state.stations.mic2]
  );

  const mic1ToMic3 = useMemo(
    () => computeLeg(state.stations.mic1, state.stations.mic3),
    [state.stations.mic1, state.stations.mic3]
  );

  const angleInfo = useMemo(() => {
    if (!mic1ToMic2 || !mic1ToMic3) return null;
    const b1 = mic1ToMic2.bearingMils;
    const b2 = mic1ToMic3.bearingMils;
    const rawDiff = b1 - b2;
    const wrappedDiff = ((rawDiff % 6400) + 6400) % 6400;
    const includedAngle = wrappedDiff > 3200 ? 6400 - wrappedDiff : wrappedDiff;
    const inRange = includedAngle >= 900 && includedAngle <= 1300;
    return { b1, b2, rawDiff, wrappedDiff, includedAngle, inRange };
  }, [mic1ToMic2, mic1ToMic3]);

  const copyText = async (text: string, key: string) => {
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
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1500);
  };

  const buildBearingResultText = () => {
    if (!selectedLeg) return '';
    return [
      `Halo Survey — Bearing & Distance (${GULSHAN_SYSTEM})`,
      `From ${getStationName(state.fromId)} To ${getStationName(state.toId)}`,
      `ΔE = ${fmtNum(selectedLeg.de)} m`,
      `ΔN = ${fmtNum(selectedLeg.dn)} m`,
      `ΔHT = ${fmtNum(selectedLeg.dht, 2)} m`,
      `Distance = ${fmtNum(selectedLeg.distance)} m`,
      `Bearing = ${fmtMils(selectedLeg.bearingMils)} Mils (6400)`,
    ].join('\n');
  };

  const buildAngleResultText = () => {
    if (!angleInfo) return '';
    return [
      'Bearing To Angle Calculation (6400 Mils)',
      `1. Master Mic-1 To Mic-2 = ${fmtMils(angleInfo.b1)} Mils`,
      `2. Master Mic-1 To Mic-3 = ${fmtMils(angleInfo.b2)} Mils`,
      `1 − 2 = ${fmtMils(angleInfo.rawDiff)} Mils`,
      `মধ্যবর্তী Angle = ${fmtMils(angleInfo.includedAngle)} Mils`,
      `Status = ${angleInfo.inRange ? 'সঠিক (900–1300 Mils)' : 'সতর্কতা: 900–1300 Mils এর বাইরে'}`,
    ].join('\n');
  };

  const buildFullReport = () => {
    const lines: string[] = [`Halo Survey — ${GULSHAN_SYSTEM}`];
    for (const meta of STATIONS) {
      const s = state.stations[meta.id];
      lines.push(`${meta.title}: E=${s.e || '—'}, N=${s.n || '—'}, HT=${s.ht || '—'}`);
    }
    const legText = buildBearingResultText();
    if (legText) {
      lines.push('');
      lines.push(legText);
    }
    const angText = buildAngleResultText();
    if (angText) {
      lines.push('');
      lines.push(angText);
    }
    return lines.join('\n');
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-[#1E3A8A]">5. Halo Survey</h2>
        <p className="text-xs text-[#475569] mt-0.5">
          {GULSHAN_SYSTEM} · সব মান স্বয়ংক্রিয়ভাবে সেভ থাকে
        </p>
      </div>

      {/* 4 Station Cards: Mic-1, Mic-2, Mic-3, Met Sensor */}
      <div className="flex flex-col gap-3">
        {STATIONS.map((meta) => {
          const st = state.stations[meta.id];
          const hasCoords = parseCoord(st.e) !== null && parseCoord(st.n) !== null;
          const isLoading = gpsLoading === meta.id;
          const msg = statusMap[meta.id];

          return (
            <div
              key={meta.id}
              className={`rounded-xl border ${meta.toneBorder} ${meta.toneBg} overflow-hidden shadow-xs`}
            >
              <div className={`flex items-center justify-between gap-2 px-3 py-2 ${meta.toneHeader}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-bold truncate">{meta.title}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-current/20">
                    {meta.badge}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {hasCoords && (
                    <span className="text-[11px] font-semibold text-[#047857]">
                      Saved ✓{st.savedAt ? ` (${st.savedAt})` : ''}
                    </span>
                  )}
                </div>
              </div>

              <div className="p-3 flex flex-col gap-2.5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={gpsLoading !== null}
                    onClick={() => fetchGpsForStation(meta.id)}
                    className={`flex-1 h-9 rounded-lg text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${meta.toneBtn}`}
                  >
                    {isLoading ? 'GPS লোড হচ্ছে...' : 'Get GPS Fix (Gulshan 303)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => clearStation(meta.id)}
                    className="h-9 px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold cursor-pointer"
                  >
                    Clear
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-[#1E40AF]">E (Easting)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={st.e}
                      onChange={(e) => updateStationField(meta.id, 'e', e.target.value)}
                      placeholder="542300.607"
                      className="w-full h-10 px-2.5 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1D4ED8] focus:ring-1 focus:ring-[#1D4ED8]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-[#065F46]">N (Northing)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={st.n}
                      onChange={(e) => updateStationField(meta.id, 'n', e.target.value)}
                      placeholder="2632990.310"
                      className="w-full h-10 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#047857] focus:ring-1 focus:ring-[#047857]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-[#92400E]">HT (Height)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={st.ht}
                      onChange={(e) => updateStationField(meta.id, 'ht', e.target.value)}
                      placeholder="14.00"
                      className="w-full h-10 px-2.5 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-xs sm:text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#B45309] focus:ring-1 focus:ring-[#B45309]"
                    />
                  </label>
                </div>

                {(msg || (st.lat && st.lon)) && (
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#475569]">
                    {msg && <span className="font-medium text-[#065F46]">{msg}</span>}
                    {st.lat && st.lon && (
                      <span className="font-mono text-[#64748B]">
                        Lat {st.lat}, Lon {st.lon}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <hr className="border-t border-[#DCE6F5]" />

      {/* Bearing & Distance (6400 Mils) */}
      <div className="flex flex-col gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1E3A8A]">
            Bearing &amp; Distance (6400 Mils)
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            যেমন: From Mic-1 → To Mic-3 স্বয়ংক্রিয়ভাবে 6400 Mils-এ বের হবে
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#1E40AF]">From Station</span>
            <select
              value={state.fromId}
              onChange={(e) => setState((prev) => ({ ...prev, fromId: e.target.value as StationId }))}
              className="w-full h-11 px-3 rounded-lg bg-[#ECFEFF] border border-[#67E8F9] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#0E7490]"
            >
              {STATIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  From {s.shortLabel}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#9F1239]">To Station</span>
            <select
              value={state.toId}
              onChange={(e) => setState((prev) => ({ ...prev, toId: e.target.value as StationId }))}
              className="w-full h-11 px-3 rounded-lg bg-[#FFF1F2] border border-[#FDA4AF] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#BE123C]"
            >
              {STATIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  To {s.shortLabel}
                </option>
              ))}
            </select>
          </label>
        </div>

        {selectedLeg ? (
          <>
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 text-[#1E3A8A] text-sm sm:text-base font-semibold leading-7 whitespace-pre-line">
              {`From ${getStationName(state.fromId)} → To ${getStationName(state.toId)}\nΔE = ${fmtNum(selectedLeg.de)} m\nΔN = ${fmtNum(selectedLeg.dn)} m\nΔHT = ${fmtNum(selectedLeg.dht, 2)} m\nDistance = ${fmtNum(selectedLeg.distance)} m\nBearing = ${fmtMils(selectedLeg.bearingMils)} Mils (6400)`}
            </div>
            <button
              type="button"
              onClick={() => copyText(buildBearingResultText(), 'leg')}
              className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {copiedKey === 'leg' ? 'Copied ✓' : 'Copy Bearing & Distance'}
            </button>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-[#93C5FD] bg-[#F8FAFC] px-3.5 py-3 text-xs font-medium text-[#475569]">
            {getStationName(state.fromId)} এবং {getStationName(state.toId)} এর E ও N মান দিলে স্বয়ংক্রিয়ভাবে Bearing (6400 Mils) ও Distance চলে আসবে।
          </div>
        )}

        <p className="text-xs leading-5 text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2 font-medium">
          Formula: ΔE = E₂ − E₁, ΔN = N₂ − N₁, Distance = √(ΔE² + ΔN²), Bearing (Mils) = atan2(ΔE, ΔN) × (6400 ÷ 2π)
        </p>
      </div>

      <hr className="border-t border-[#DCE6F5]" />

      {/* Bearing To Angle Calculation */}
      <div className="flex flex-col gap-3">
        <div>
          <h3 className="text-base font-semibold text-[#1E3A8A]">
            Bearing To Angle Calculation
          </h3>
          <p className="text-xs text-[#475569] mt-0.5">
            Master Mic-1 থেকে Mic-2 এবং Mic-3 এর বিয়ারিং ও মধ্যবর্তী কোণ (স্বয়ংক্রিয়ভাবে আপডেট ও সেভ হয়)
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-[#6EE7B7] bg-[#ECFDF5] px-3.5 py-3">
            <div className="text-xs font-semibold text-[#065F46]">
              1. Master Mic-1 To Mic-2
            </div>
            <div className="text-lg font-bold text-[#0F172A] mt-1">
              {mic1ToMic2 ? `${fmtMils(mic1ToMic2.bearingMils)} Mils` : '—'}
            </div>
            {mic1ToMic2 && (
              <div className="text-[11px] font-medium text-[#047857] mt-0.5">
                Distance: {fmtNum(mic1ToMic2.distance)} m
              </div>
            )}
          </div>

          <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-3">
            <div className="text-xs font-semibold text-[#92400E]">
              2. Master Mic-1 To Mic-3
            </div>
            <div className="text-lg font-bold text-[#0F172A] mt-1">
              {mic1ToMic3 ? `${fmtMils(mic1ToMic3.bearingMils)} Mils` : '—'}
            </div>
            {mic1ToMic3 && (
              <div className="text-[11px] font-medium text-[#B45309] mt-0.5">
                Distance: {fmtNum(mic1ToMic3.distance)} m
              </div>
            )}
          </div>
        </div>

        {angleInfo ? (
          <>
            <div
              className={`rounded-lg border px-3.5 py-3 text-sm sm:text-base font-semibold leading-7 ${
                angleInfo.inRange
                  ? 'border-[#6EE7B7] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              <div>1 − 2 (বিয়ারিং বিয়োগ) = {fmtMils(angleInfo.rawDiff)} Mils</div>
              <div className="text-base sm:text-lg font-bold">
                মধ্যবর্তী Angle = {fmtMils(angleInfo.includedAngle)} Mils (6400)
              </div>
              <div className="text-xs font-bold mt-1">
                {angleInfo.inRange
                  ? '✓ সঠিক: মধ্যবর্তী কোণ ৯০০–১৩০০ মিলসের মধ্যে আছে।'
                  : '⚠ সতর্কতা: মধ্যবর্তী কোণ ৯০০–১৩০০ মিলসের বাইরে আছে!'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => copyText(buildAngleResultText(), 'angle')}
              className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {copiedKey === 'angle' ? 'Copied ✓' : 'Copy Angle Result'}
            </button>
          </>
        ) : (
          <div className="rounded-lg border border-dashed border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-3 text-xs font-medium text-[#991B1B]">
            Mic-1, Mic-2 এবং Mic-3 এর E ও N মান দিলে স্বয়ংক্রিয়ভাবে বিয়ারিং ও মধ্যবর্তী Angle বের হবে।
          </div>
        )}

        <p className="text-xs leading-5 text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 font-semibold">
          নোট: এর মধ্যবর্তী কোণ অবশ্যই ৯০০–১৩০০ মিলস (900–1300 Mils) হতে হবে।
        </p>

        <button
          type="button"
          onClick={() => copyText(buildFullReport(), 'all')}
          className="w-full h-11 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
        >
          {copiedKey === 'all' ? 'All Saved Halo Data Copied ✓' : 'Copy All Halo Survey Data'}
        </button>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';

interface IOSDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

interface IOSDeviceOrientationStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function fmtDms(degVal: number): string {
  const x = norm360(degVal);
  let d = Math.floor(x);
  const mf = (x - d) * 60;
  let m = Math.floor(mf);
  let s = (mf - m) * 60;
  if (s >= 59.995) {
    s = 0;
    m += 1;
  }
  if (m >= 60) {
    m = 0;
    d = (d + 1) % 360;
  }
  return `${d}° ${String(m).padStart(2, '0')}′ ${s.toFixed(1).padStart(4, '0')}″`;
}

function cardinalInfo(degVal: number): { en: string; bn: string } {
  const d = norm360(degVal);
  if (d >= 337.5 || d < 22.5) return { en: 'N', bn: 'উত্তর' };
  if (d < 67.5) return { en: 'NE', bn: 'উত্তর-পূর্ব' };
  if (d < 112.5) return { en: 'E', bn: 'পূর্ব' };
  if (d < 157.5) return { en: 'SE', bn: 'দক্ষিণ-পূর্ব' };
  if (d < 202.5) return { en: 'S', bn: 'দক্ষিণ' };
  if (d < 247.5) return { en: 'SW', bn: 'দক্ষিণ-পশ্চিম' };
  if (d < 292.5) return { en: 'W', bn: 'পশ্চিম' };
  return { en: 'NW', bn: 'উত্তর-পশ্চিম' };
}

function parseDeclination(s: string): number {
  const n = Number(s.trim().replace(/,/g, '.'));
  return Number.isFinite(n) ? n : 0;
}

const MAJOR_LABELS: { deg: number; text: string; isNorth?: boolean }[] = [
  { deg: 0, text: 'N', isNorth: true },
  { deg: 30, text: '30' },
  { deg: 60, text: '60' },
  { deg: 90, text: 'E' },
  { deg: 120, text: '120' },
  { deg: 150, text: '150' },
  { deg: 180, text: 'S' },
  { deg: 210, text: '210' },
  { deg: 240, text: '240' },
  { deg: 270, text: 'W' },
  { deg: 300, text: '300' },
  { deg: 330, text: '330' },
];

export function CompassTab() {
  const [rawHeading, setRawHeading] = useState(0);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorStatus, setSensorStatus] = useState(
    'লাইভ কম্পাস চালু করতে "Start Live Compass" চাপুন (ডেস্কটপে নিচের স্লাইডার দিয়েও ব্যবহার করতে পারবেন)।'
  );
  const [frozen, setFrozen] = useState(false);
  const [declinationStr, setDeclinationStr] = useState('0');
  const [copied, setCopied] = useState(false);

  const smoothRef = useRef<number | null>(null);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  const applyHeading = (deg: number) => {
    if (frozenRef.current) return;
    const next = norm360(deg);
    if (smoothRef.current === null) {
      smoothRef.current = next;
    } else {
      let delta = next - smoothRef.current;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      smoothRef.current = norm360(smoothRef.current + delta * 0.25);
    }
    setRawHeading(smoothRef.current);
  };

  const startCompass = async () => {
    stopRef.current?.();
    stopRef.current = null;

    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorStatus('এই ব্রাউজারে কম্পাস সেন্সর সাপোর্ট নেই। নিচের স্লাইডার ব্যবহার করুন।');
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as IOSDeviceOrientationStatic;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') {
          setSensorStatus('কম্পাস / মোশন সেন্সরের অনুমতি দেওয়া হয়নি।');
          return;
        }
      } catch {
        setSensorStatus('কম্পাস অনুমতি নিতে সমস্যা হয়েছে।');
        return;
      }
    }

    let gotReading = false;
    let gotAbsolute = false;
    let fallbackAllowed = false;

    const extractHeading = (ev: Event): { heading: number; isAbsolute: boolean } | null => {
      const e = ev as IOSDeviceOrientationEvent;
      if (typeof e.webkitCompassHeading === 'number' && Number.isFinite(e.webkitCompassHeading)) {
        return { heading: norm360(e.webkitCompassHeading), isAbsolute: true };
      }
      if (typeof e.alpha === 'number' && Number.isFinite(e.alpha)) {
        const isAbs = ev.type === 'deviceorientationabsolute' || e.absolute === true;
        const screenAngle =
          typeof window.screen?.orientation?.angle === 'number'
            ? window.screen.orientation.angle
            : 0;
        // W3C alpha increases counter-clockwise; clockwise heading from North = (360 - alpha + screenAngle) % 360
        return { heading: norm360(360 - e.alpha + screenAngle), isAbsolute: isAbs };
      }
      return null;
    };

    const handleEvent = (ev: Event) => {
      const res = extractHeading(ev);
      if (!res) return;
      if (res.isAbsolute) {
        gotAbsolute = true;
        gotReading = true;
        applyHeading(res.heading);
      } else if (!gotAbsolute && fallbackAllowed) {
        gotReading = true;
        applyHeading(res.heading);
      }
    };

    const supportsAbsolute = 'ondeviceorientationabsolute' in window;
    if (supportsAbsolute) {
      window.addEventListener('deviceorientationabsolute', handleEvent, true);
    }
    window.addEventListener('deviceorientation', handleEvent, true);

    const fallbackTimer = window.setTimeout(() => {
      if (!gotAbsolute) {
        fallbackAllowed = true;
      }
    }, 800);

    const noSignalTimer = window.setTimeout(() => {
      if (!gotReading) {
        setSensorStatus('এই ডিভাইসে হার্ডওয়্যার ম্যাগনেটোমিটার সিগন্যাল পাওয়া যায়নি। ফোনে ব্যবহার করুন অথবা নিচের স্লাইডার চালান।');
      } else if (!gotAbsolute) {
        setSensorStatus('সতর্কতা: ডিভাইসটি Relative মোডে চলছে (True North নয়)। সঠিক কম্পাসের জন্য Android APK অথবা iPhone Safari ব্যবহার করুন।');
      }
    }, 2500);

    stopRef.current = () => {
      window.clearTimeout(fallbackTimer);
      window.clearTimeout(noSignalTimer);
      if (supportsAbsolute) {
        window.removeEventListener('deviceorientationabsolute', handleEvent, true);
      }
      window.removeEventListener('deviceorientation', handleEvent, true);
    };

    setSensorActive(true);
    setSensorStatus('লাইভ কম্পাস চালু আছে — সঠিক মানের জন্য ফোন সমতল রেখে "8" আকারে ঘুরিয়ে ক্যালিব্রেট করুন।');
  };

  const stopCompass = () => {
    stopRef.current?.();
    stopRef.current = null;
    setSensorActive(false);
    setSensorStatus('কম্পাস বন্ধ করা হয়েছে।');
  };

  const declination = parseDeclination(declinationStr);
  const heading = norm360(rawHeading + declination);
  const mils6400 = heading * (6400 / 360);
  const roughs6000 = heading * (6000 / 360);
  const backBearingDeg = norm360(heading + 180);
  const backBearingMils = backBearingDeg * (6400 / 360);
  const card = cardinalInfo(heading);

  const reportText = [
    'Compass Reading (Locating Surveying)',
    `Direction: ${card.en} (${card.bn})`,
    `Bearing (Degree): ${heading.toFixed(1)}° (${fmtDms(heading)})`,
    `Bearing (Mils 6400): ${mils6400.toFixed(2)} Mils`,
    `Bearing (Roughs 6000): ${roughs6000.toFixed(2)} Roughs`,
    `Back Bearing: ${backBearingDeg.toFixed(1)}° / ${backBearingMils.toFixed(2)} Mils`,
    declination !== 0 ? `Declination Applied: ${declination}°` : 'Declination: 0° (Magnetic)',
  ].join('\n');

  const copyReading = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = reportText;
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

  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-base font-bold text-[#1E3A8A]">Compass (কম্পাস)</h2>
        <p className="text-xs text-[#475569] mt-0.5">
          ডিগ্রি, 6400 Mils ও 6000 Roughs-এ লাইভ দিক ও ব্যাক বিয়ারিং
        </p>
      </div>

      {/* Controls */}
      <div className="flex gap-2">
        {!sensorActive ? (
          <button
            type="button"
            onClick={startCompass}
            className="flex-1 h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Start Live Compass
          </button>
        ) : (
          <button
            type="button"
            onClick={stopCompass}
            className="flex-1 h-10 rounded-full bg-[#475569] hover:bg-[#334155] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Stop Compass
          </button>
        )}
        <button
          type="button"
          onClick={() => setFrozen((f) => !f)}
          className={`h-10 px-4 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${
            frozen
              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
              : 'bg-[#EFF6FF] text-[#1E3A8A] border-[#93C5FD]'
          }`}
        >
          {frozen ? 'Locked ✓' : 'Hold'}
        </button>
      </div>

      <p className="text-[11px] leading-4 text-[#065F46] bg-[#ECFDF5] border border-[#6EE7B7] rounded-lg px-3 py-2 font-medium">
        {sensorStatus}
      </p>

      {/* Big Live Compass Dial */}
      <div className="flex flex-col items-center justify-center py-2">
        <div className="relative w-64 h-64 sm:w-72 sm:h-72 select-none">
          {/* Fixed red lubber pointer at top */}
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[16px] border-t-[#DC2626] drop-shadow-sm" />

          <svg viewBox="0 0 260 260" className="w-full h-full drop-shadow-sm">
            {/* Outer navy bezel */}
            <circle cx="130" cy="130" r="122" fill="#1E3A8A" stroke="#DC2626" strokeWidth="4" />
            <circle cx="130" cy="130" r="112" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />

            {/* Rotating dial */}
            <g transform={`rotate(${-heading} 130 130)`}>
              {ticks.map((deg) => {
                const isMajor = deg % 30 === 0;
                const isMid = deg % 15 === 0;
                const rad = ((deg - 90) * Math.PI) / 180;
                const rOuter = 109;
                const rInner = isMajor ? 95 : isMid ? 100 : 104;
                const x1 = 130 + Math.cos(rad) * rOuter;
                const y1 = 130 + Math.sin(rad) * rOuter;
                const x2 = 130 + Math.cos(rad) * rInner;
                const y2 = 130 + Math.sin(rad) * rInner;
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={deg === 0 ? '#DC2626' : isMajor ? '#1E3A8A' : '#94A3B8'}
                    strokeWidth={deg === 0 ? 3.5 : isMajor ? 2.2 : 1}
                  />
                );
              })}

              {MAJOR_LABELS.map((item) => {
                const rad = ((item.deg - 90) * Math.PI) / 180;
                const rText = 80;
                const x = 130 + Math.cos(rad) * rText;
                const y = 130 + Math.sin(rad) * rText;
                const isCard = ['N', 'E', 'S', 'W'].includes(item.text);
                return (
                  <text
                    key={item.deg}
                    x={x}
                    y={y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    transform={`rotate(${heading} ${x} ${y})`}
                    fill={item.isNorth ? '#DC2626' : isCard ? '#1E3A8A' : '#475569'}
                    fontSize={isCard ? '15' : '10'}
                    fontWeight={isCard ? '800' : '600'}
                  >
                    {item.text}
                  </text>
                );
              })}

              {/* Classic north/south needle */}
              <polygon points="130,68 121,130 139,130" fill="#DC2626" />
              <polygon points="130,192 121,130 139,130" fill="#1E3A8A" />
            </g>

            {/* Center hub + crosshair */}
            <circle cx="130" cy="130" r="34" fill="#F8FAFC" stroke="#BFDBFE" strokeWidth="1.5" />
            <text
              x="130"
              y="124"
              textAnchor="middle"
              fill="#DC2626"
              fontSize="15"
              fontWeight="800"
            >
              {card.en}
            </text>
            <text
              x="130"
              y="142"
              textAnchor="middle"
              fill="#1E3A8A"
              fontSize="13"
              fontWeight="700"
            >
              {heading.toFixed(1)}°
            </text>
          </svg>
        </div>
      </div>

      {/* Primary Readouts: Degree, Mils 6400, Roughs 6000, Back Bearing */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] p-3">
          <div className="text-[11px] font-semibold text-[#1E40AF]">Degree &amp; DMS</div>
          <div className="text-lg font-bold text-[#0F172A] mt-0.5">{heading.toFixed(1)}°</div>
          <div className="text-xs font-medium text-[#1E3A8A]">{fmtDms(heading)}</div>
        </div>

        <div className="rounded-lg border border-[#FDA4AF] bg-[#FFF1F2] p-3">
          <div className="text-[11px] font-semibold text-[#9F1239]">Mils (6400)</div>
          <div className="text-lg font-bold text-[#0F172A] mt-0.5">{mils6400.toFixed(2)}</div>
          <div className="text-xs font-medium text-[#9F1239]">
            {card.en} · {card.bn}
          </div>
        </div>

        <div className="rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3">
          <div className="text-[11px] font-semibold text-[#92400E]">Roughs (6000)</div>
          <div className="text-lg font-bold text-[#0F172A] mt-0.5">{roughs6000.toFixed(2)}</div>
          <div className="text-xs font-medium text-[#92400E]">Full circle 6000</div>
        </div>

        <div className="rounded-lg border border-[#C4B5FD] bg-[#F5F3FF] p-3">
          <div className="text-[11px] font-semibold text-[#5B21B6]">Back Bearing (+180°)</div>
          <div className="text-lg font-bold text-[#0F172A] mt-0.5">{backBearingDeg.toFixed(1)}°</div>
          <div className="text-xs font-medium text-[#5B21B6]">{backBearingMils.toFixed(2)} Mils</div>
        </div>
      </div>

      {/* Declination / Grid Correction */}
      <label className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-[#065F46]">
          Magnetic Declination / Grid Correction (°) — ঐচ্ছিক
        </span>
        <input
          type="text"
          inputMode="decimal"
          value={declinationStr}
          onChange={(e) => setDeclinationStr(e.target.value)}
          placeholder="0"
          className="w-full h-10 px-3 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#047857]"
        />
      </label>

      {/* Manual slider fallback for preview / desktop */}
      <div className="rounded-lg border border-[#DCE6F5] bg-[#F8FAFC] px-3 py-2.5">
        <div className="flex items-center justify-between text-xs font-semibold text-[#475569] mb-1.5">
          <span>Manual Dial / Preview</span>
          <span>{rawHeading.toFixed(1)}°</span>
        </div>
        <input
          type="range"
          min={0}
          max={360}
          step={0.5}
          value={rawHeading}
          onChange={(e) => {
            if (!frozen) {
              const v = Number(e.target.value);
              smoothRef.current = v;
              setRawHeading(v);
            }
          }}
          className="w-full accent-[#DC2626]"
        />
      </div>

      <button
        type="button"
        onClick={copyReading}
        className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors cursor-pointer"
      >
        {copied ? 'Copied ✓' : 'Copy Compass Reading'}
      </button>
    </div>
  );
}

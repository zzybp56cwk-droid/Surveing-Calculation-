import { useState } from 'react';

/**
 * Exact 1:1 port of com.eidul.locatingsurveying.MainActivity.kt
 * Styled with a crisp red & blue color scheme per user request.
 * Zero changes to labels, defaults, formulas, order, or copy.
 */

const TABS = [
  'Travers',
  'Bearing & Distance',
  'Coordinate Converter',
  'Triangulation',
] as const;

function num(s: string): number {
  const cleaned = s.trim().replace(/,/g, '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && cleaned !== '' ? parsed : 0.0;
}

function dms(d: string, m: string, s: string): number {
  return num(d) + num(m) / 60.0 + num(s) / 3600.0;
}

function fmt(v: number): string {
  return Number.isFinite(v) ? v.toFixed(3) : '—';
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

function toDegrees(rad: number): number {
  return (rad * 180.0) / Math.PI;
}

function dmsText(v: number): string {
  const x = ((v % 360.0) + 360.0) % 360.0;
  let deg = Math.floor(x);
  const mf = (x - deg) * 60;
  let min = Math.floor(mf);
  let sec = (mf - min) * 60;
  if (sec >= 59.995) {
    sec = 0.0;
    min++;
  }
  if (min >= 60) {
    min = 0;
    deg = (deg + 1) % 360;
  }
  const minStr = String(min).padStart(2, '0');
  const secStr = sec.toFixed(2).padStart(5, '0');
  return `${deg}° ${minStr}′ ${secStr}″`;
}

function tm(
  latDeg: number,
  lonDeg: number,
  centralMeridian: number,
  falseNorthing: number
): [number, number] {
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const lat = toRadians(latDeg);
  const lon = toRadians(lonDeg);
  const lon0 = toRadians(centralMeridian);
  const n = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const t = Math.tan(lat) ** 2;
  const c = ep2 * Math.cos(lat) ** 2;
  const aa = Math.cos(lat) * (lon - lon0);
  const m =
    a *
    ((1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256) * lat -
      ((3 * e2) / 8 + (3 * e2 ** 2) / 32 + (45 * e2 ** 3) / 1024) * Math.sin(2 * lat) +
      ((15 * e2 ** 2) / 256 + (45 * e2 ** 3) / 1024) * Math.sin(4 * lat) -
      ((35 * e2 ** 3) / 3072) * Math.sin(6 * lat));
  const east =
    500000 +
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

export default function App() {
  const [page, setPage] = useState(0);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FB] text-[#0F172A]">
      <header className="sticky top-0 z-20 w-full h-16 bg-[#DC2626] shadow-sm flex items-center justify-center px-4">
        <div className="max-w-2xl w-full mx-auto">
          <h1 className="text-[17px] sm:text-[22px] leading-tight font-semibold tracking-wide text-white text-center whitespace-nowrap">
            LOCATING SURVEYING CALCULATION
          </h1>
        </div>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-4 pb-20">
        <div
          className="flex flex-row gap-[6px] overflow-x-auto pb-1"
          role="tablist"
          aria-label="Calculation tabs"
        >
          {TABS.map((t, i) => {
            const selected = page === i;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setPage(i)}
                className={`h-9 px-4 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#1D4ED8] text-white border border-[#1D4ED8] shadow-xs'
                    : 'bg-white text-[#1E3A8A] border border-[#BFDBFE] hover:bg-[#EFF6FF] hover:border-[#93C5FD]'
                }`}
              >
                {t}
              </button>
            );
          })}
        </div>

        <div className="h-3" />

        <div className="bg-white border border-[#DCE6F5] rounded-xl p-4 sm:p-5 shadow-xs">
          {page === 0 && <TraversScreen />}
          {page === 1 && <BearingScreen />}
          {page === 2 && <ConverterScreen />}
          {page === 3 && <TriangulationScreen />}
        </div>
      </main>

      <footer className="sticky bottom-0 z-20 w-full h-16 bg-[#1E3A8A] flex items-center justify-center px-4">
        <div className="max-w-2xl w-full mx-auto text-center">
          <div className="text-sm font-semibold leading-5 tracking-[0.2px] text-white">
            LCPL-(TA)-EIDUL ISLAM
          </div>
          <div className="text-xs font-medium leading-4 tracking-[0.6px] text-[#DBEAFE] mt-0.5">
            46 DIV LOCATING
          </div>
        </div>
      </footer>
    </div>
  );
}

type FieldTone =
  | 'blue'
  | 'green'
  | 'amber'
  | 'rose'
  | 'purple'
  | 'cyan'
  | 'orange'
  | 'indigo';

const FIELD_TONES: Record<
  FieldTone,
  { bg: string; border: string; focus: string; label: string; ring: string }
> = {
  blue: {
    bg: '#EFF6FF',
    border: '#93C5FD',
    focus: '#1D4ED8',
    label: '#1E40AF',
    ring: 'rgba(29, 78, 216, 0.18)',
  },
  green: {
    bg: '#ECFDF5',
    border: '#6EE7B7',
    focus: '#047857',
    label: '#065F46',
    ring: 'rgba(4, 120, 87, 0.18)',
  },
  amber: {
    bg: '#FFFBEB',
    border: '#FCD34D',
    focus: '#B45309',
    label: '#92400E',
    ring: 'rgba(180, 83, 9, 0.18)',
  },
  rose: {
    bg: '#FFF1F2',
    border: '#FDA4AF',
    focus: '#BE123C',
    label: '#9F1239',
    ring: 'rgba(190, 18, 60, 0.18)',
  },
  purple: {
    bg: '#F5F3FF',
    border: '#C4B5FD',
    focus: '#6D28D9',
    label: '#5B21B6',
    ring: 'rgba(109, 40, 217, 0.18)',
  },
  cyan: {
    bg: '#ECFEFF',
    border: '#67E8F9',
    focus: '#0E7490',
    label: '#155E75',
    ring: 'rgba(14, 116, 144, 0.18)',
  },
  orange: {
    bg: '#FFF7ED',
    border: '#FDBA74',
    focus: '#C2410C',
    label: '#9A3412',
    ring: 'rgba(194, 65, 12, 0.18)',
  },
  indigo: {
    bg: '#EEF2FF',
    border: '#A5B4FC',
    focus: '#4338CA',
    label: '#3730A3',
    ring: 'rgba(67, 56, 202, 0.18)',
  },
};

function Field({
  label,
  value,
  onChange,
  tone = 'blue',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  tone?: FieldTone;
}) {
  const palette = FIELD_TONES[tone];
  const cssVars = {
    '--field-bg': palette.bg,
    '--field-focus': palette.focus,
    '--field-label': palette.label,
    '--field-ring': palette.ring,
  } as React.CSSProperties;

  return (
    <div className="relative w-full mt-3.5 mb-2" style={cssVars}>
      <input
        type="text"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder=" "
        style={{
          backgroundColor: palette.bg,
          borderColor: palette.border,
        }}
        className="m3-field-input peer w-full h-13 px-4 rounded-lg border-[1.5px] text-base font-medium text-[#0F172A] tabular-nums focus:outline-none transition-shadow"
      />
      <label className="m3-field-label pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-[#475569] leading-none transition-all">
        {label}
      </label>
    </div>
  );
}

function DmsFields({
  prefix,
  d,
  m,
  s,
  onD,
  onM,
  onS,
  tones = ['purple', 'cyan', 'orange'],
}: {
  prefix: string;
  d: string;
  m: string;
  s: string;
  onD: (v: string) => void;
  onM: (v: string) => void;
  onS: (v: string) => void;
  tones?: [FieldTone, FieldTone, FieldTone];
}) {
  return (
    <div className="mt-5">
      <div className="text-sm font-semibold tracking-[0.1px] text-[#1E3A8A] mb-2.5">
        {prefix}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Degree" value={d} onChange={onD} tone={tones[0]} />
        <Field label="Minute" value={m} onChange={onM} tone={tones[1]} />
        <Field label="Second" value={s} onChange={onS} tone={tones[2]} />
      </div>
    </div>
  );
}

function ResultBox({ text }: { text: string }) {
  if (!text) return null;
  return (
    <pre className="w-full my-3 px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] font-sans text-base font-semibold leading-7 text-[#1E3A8A] whitespace-pre-wrap tabular-nums">
      {text}
    </pre>
  );
}

function CopyResult({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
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

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] text-white text-sm font-medium tracking-[0.1px] transition-colors cursor-pointer"
    >
      {copied ? 'Copied' : 'Copy Result'}
    </button>
  );
}

function TraversScreen() {
  const [e, setE] = useState('12345');
  const [n, setN] = useState('67890');
  const [h, setH] = useState('18');
  const [dist, setDist] = useState('50');
  const [bd, setBd] = useState('320');
  const [bm, setBm] = useState('20');
  const [bs, setBs] = useState('20');
  const [vd, setVd] = useState('0');
  const [vm, setVm] = useState('1');
  const [vs, setVs] = useState('1');
  const [sign, setSign] = useState(true);
  const [result, setResult] = useState('');
  const [e2, setE2] = useState(0.0);
  const [n2, setN2] = useState(0.0);
  const [h2, setH2] = useState(0.0);

  const calculate = () => {
    const az = toRadians(dms(bd, bm, bs));
    const va = toRadians(dms(vd, vm, vs));
    const de = num(dist) * Math.sin(az);
    const dn = num(dist) * Math.cos(az);
    const nextE = num(e) + de;
    const nextN = num(n) + dn;
    const nextH = num(h) + (sign ? 1 : -1) * num(dist) * Math.tan(va);
    setE2(nextE);
    setN2(nextN);
    setH2(nextH);
    setResult(`E2 = ${fmt(nextE)}\nN2 = ${fmt(nextN)}\nH2 = ${fmt(nextH)}`);
  };

  return (
    <div className="flex flex-col">
      <div className="text-base font-semibold tracking-[0.15px] text-[#1E3A8A] mb-2.5">
        Starting Coordinate
      </div>
      <Field label="Easting (E1)" value={e} onChange={setE} tone="blue" />
      <Field label="Northing (N1)" value={n} onChange={setN} tone="green" />
      <Field label="Height (H1)" value={h} onChange={setH} tone="amber" />
      <Field label="Distance" value={dist} onChange={setDist} tone="rose" />

      <DmsFields
        prefix="Bearing (Clockwise from North)"
        d={bd}
        m={bm}
        s={bs}
        onD={setBd}
        onM={setBm}
        onS={setBs}
        tones={['purple', 'cyan', 'orange']}
      />
      <DmsFields
        prefix="Vertical Angle"
        d={vd}
        m={vm}
        s={vs}
        onD={setVd}
        onM={setVm}
        onS={setVs}
        tones={['indigo', 'rose', 'green']}
      />

      <div className="flex flex-row items-center py-2.5">
        <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-[#0F172A]">
          <input
            type="radio"
            name="travers-sign"
            checked={sign}
            onChange={() => setSign(true)}
            className="w-4 h-4 accent-[#DC2626]"
          />
          <span>Add height</span>
        </label>
        <div className="w-5" />
        <label className="inline-flex items-center gap-2 cursor-pointer text-sm font-medium text-[#0F172A]">
          <input
            type="radio"
            name="travers-sign"
            checked={!sign}
            onChange={() => setSign(false)}
            className="w-4 h-4 accent-[#DC2626]"
          />
          <span>Subtract height</span>
        </label>
      </div>

      <button
        type="button"
        onClick={calculate}
        className="w-full h-11 mt-1 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Calculate
      </button>

      <ResultBox text={result} />

      {result.trim() !== '' && (
        <div className="flex flex-col gap-2">
          <CopyResult text={result} />
          <button
            type="button"
            onClick={() => {
              setE(fmt(e2));
              setN(fmt(n2));
              setH(fmt(h2));
            }}
            className="w-full h-10 rounded-full bg-white border border-[#DC2626] hover:bg-[#FEF2F2] text-[#B91C1C] text-sm font-medium tracking-[0.1px] transition-colors cursor-pointer"
          >
            পরবর্তী হিসাবের জন্য ফলাফল বসান
          </button>
        </div>
      )}
    </div>
  );
}

function BearingScreen() {
  const [n1, setN1] = useState('12345');
  const [e1, setE1] = useState('14578');
  const [n2, setN2] = useState('6578');
  const [e2, setE2] = useState('65474');
  const [result, setResult] = useState('');

  const calculate = () => {
    const dn = num(n1) - num(n2);
    const de = num(e1) - num(e2);
    const distance = Math.hypot(dn, de);
    const bearing = (toDegrees(Math.atan2(de, dn)) + 360.0) % 360.0;
    setResult(
      `ΔN = ${fmt(dn)}\nΔE = ${fmt(de)}\nDistance = ${fmt(distance)}\nBearing = ${dmsText(bearing)} (${fmt(bearing)}°)`
    );
  };

  return (
    <div className="flex flex-col">
      <div className="text-base font-semibold tracking-[0.15px] text-[#1E3A8A] mb-2.5">
        Coordinate 1 − Coordinate 2
      </div>
      <Field label="Northing 1" value={n1} onChange={setN1} tone="blue" />
      <Field label="Easting 1" value={e1} onChange={setE1} tone="green" />
      <Field label="Northing 2" value={n2} onChange={setN2} tone="amber" />
      <Field label="Easting 2" value={e2} onChange={setE2} tone="rose" />

      <button
        type="button"
        onClick={calculate}
        className="w-full h-11 mt-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Calculate
      </button>

      <ResultBox text={result} />
      {result.trim() !== '' && <CopyResult text={result} />}
    </div>
  );
}

const SYSTEMS = [
  'BUTM (WGS84)',
  'WGS 84 / UTM Zone 46N',
  'WGS 84 / UTM Zone 45N',
] as const;

function ConverterScreen() {
  const [lat, setLat] = useState('23.8103');
  const [lon, setLon] = useState('90.4125');
  const [system, setSystem] = useState<string>('WGS 84 / UTM Zone 46N');
  const [result, setResult] = useState('');

  const convert = () => {
    const la = num(lat);
    const lo = num(lon);
    if (la < -80.0 || la > 84.0 || lo < -180.0 || lo > 180.0) {
      setResult('Invalid Latitude / Longitude');
      return;
    }
    const zone = system.includes('46N')
      ? 93.0
      : system.includes('45N')
      ? 87.0
      : 90.0;
    const fn = system.startsWith('BUTM') ? 0.0 : 0.0;
    const [east, north] = tm(la, lo, zone, fn);
    setResult(`Easting = ${fmt(east)} m\nNorthing = ${fmt(north)} m\nSystem = ${system}`);
  };

  return (
    <div className="flex flex-col">
      <div className="text-base font-semibold text-[#1E3A8A] mb-2.5">
        Latitude / Longitude to Easting / Northing
      </div>
      <Field label="Latitude (Decimal Degree)" value={lat} onChange={setLat} tone="cyan" />
      <Field label="Longitude (Decimal Degree)" value={lon} onChange={setLon} tone="purple" />

      <div className="flex flex-col py-2 gap-1">
        {SYSTEMS.map((it) => (
          <label
            key={it}
            className="inline-flex items-center gap-2.5 py-1 cursor-pointer text-sm font-medium text-[#0F172A]"
          >
            <input
              type="radio"
              name="coord-system"
              checked={system === it}
              onChange={() => setSystem(it)}
              className="w-4 h-4 accent-[#DC2626]"
            />
            <span>{it}</span>
          </label>
        ))}
      </div>

      <button
        type="button"
        onClick={convert}
        className="w-full h-11 mt-1 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Convert
      </button>

      <ResultBox text={result} />
      {result.trim() !== '' && <CopyResult text={result} />}

      <p className="mt-3 text-xs leading-5 text-[#475569] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
        Note: BUTM (WGS84) এখানে Central Meridian 90°, Scale 0.9996, False Easting 500000 m ও False Northing 0 m ব্যবহার করে। এটি Everest datum-ভিত্তিক পুরোনো BTM নয়।
      </p>
    </div>
  );
}

function TriangulationScreen() {
  const [side, setSide] = useState('100');
  const [ad, setAd] = useState('20');
  const [am, setAm] = useState('20');
  const [ass, setAss] = useState('20');
  const [bd, setBd] = useState('40');
  const [bm, setBm] = useState('20');
  const [bs, setBs] = useState('20');
  const [result, setResult] = useState('');

  const calculate = () => {
    const a = dms(ad, am, ass);
    const b = dms(bd, bm, bs);
    if (a <= 0 || a >= 180 || b <= 0 || b >= 180 || Math.sin(toRadians(a)) === 0.0) {
      setResult('Angle must be between 0° and 180°');
      return;
    }
    const x = (num(side) * Math.sin(toRadians(b))) / Math.sin(toRadians(a));
    setResult(`Required Side = ${fmt(x)}`);
  };

  return (
    <div className="flex flex-col">
      <Field label="Known Side" value={side} onChange={setSide} tone="amber" />
      <DmsFields
        prefix="Angle A"
        d={ad}
        m={am}
        s={ass}
        onD={setAd}
        onM={setAm}
        onS={setAss}
        tones={['blue', 'cyan', 'indigo']}
      />
      <DmsFields
        prefix="Angle B"
        d={bd}
        m={bm}
        s={bs}
        onD={setBd}
        onM={setBm}
        onS={setBs}
        tones={['rose', 'orange', 'green']}
      />

      <button
        type="button"
        onClick={calculate}
        className="w-full h-11 mt-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Calculate
      </button>

      <ResultBox text={result} />
      {result.trim() !== '' && <CopyResult text={result} />}

      <p className="mt-3 text-xs leading-5 text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2 font-medium">
        Formula: Required Side = Known Side ÷ sin(A) × sin(B)
      </p>
    </div>
  );
}

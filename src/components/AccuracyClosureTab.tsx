import { useState } from 'react';

function num(s: string): number {
  const cleaned = s.trim().replace(/,/g, '.');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && cleaned !== '' ? parsed : 0.0;
}

function fmt(v: number): string {
  return Number.isFinite(v) ? v.toFixed(3) : '—';
}

function floorToHundred(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.floor(v / 100) * 100;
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
  blue: { bg: '#EFF6FF', border: '#93C5FD', focus: '#1D4ED8', label: '#1E40AF', ring: 'rgba(29, 78, 216, 0.18)' },
  green: { bg: '#ECFDF5', border: '#6EE7B7', focus: '#047857', label: '#065F46', ring: 'rgba(4, 120, 87, 0.18)' },
  amber: { bg: '#FFFBEB', border: '#FCD34D', focus: '#B45309', label: '#92400E', ring: 'rgba(180, 83, 9, 0.18)' },
  rose: { bg: '#FFF1F2', border: '#FDA4AF', focus: '#BE123C', label: '#9F1239', ring: 'rgba(190, 18, 60, 0.18)' },
  purple: { bg: '#F5F3FF', border: '#C4B5FD', focus: '#6D28D9', label: '#5B21B6', ring: 'rgba(109, 40, 217, 0.18)' },
  cyan: { bg: '#ECFEFF', border: '#67E8F9', focus: '#0E7490', label: '#155E75', ring: 'rgba(14, 116, 144, 0.18)' },
  orange: { bg: '#FFF7ED', border: '#FDBA74', focus: '#C2410C', label: '#9A3412', ring: 'rgba(194, 65, 12, 0.18)' },
  indigo: { bg: '#EEF2FF', border: '#A5B4FC', focus: '#4338CA', label: '#3730A3', ring: 'rgba(67, 56, 202, 0.18)' },
};

function ColorField({
  label,
  value,
  onChange,
  tone,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  tone: FieldTone;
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
        style={{ backgroundColor: palette.bg, borderColor: palette.border }}
        className="m3-field-input peer w-full h-13 px-4 rounded-lg border-[1.5px] text-base font-medium text-[#0F172A] tabular-nums focus:outline-none transition-shadow"
      />
      <label className="m3-field-label pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-[#475569] leading-none transition-all">
        {label}
      </label>
    </div>
  );
}

function ResultAndCopy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  if (!text) return null;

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
    <div className="flex flex-col gap-2">
      <pre className="w-full mt-3 px-4 py-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] font-sans text-base font-semibold leading-7 text-[#1E3A8A] whitespace-pre-wrap tabular-nums">
        {text}
      </pre>
      <button
        type="button"
        onClick={handleCopy}
        className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] text-white text-sm font-medium tracking-[0.1px] transition-colors cursor-pointer"
      >
        {copied ? 'Copied' : 'Copy Result'}
      </button>
    </div>
  );
}

export function AccuracyClosureTab() {
  // Section 1: Radial Error of Closure & Accuracy Ratio
  const [inputMode, setInputMode] = useState<'error' | 'coords'>('coords');
  const [e1, setE1] = useState('12345.25');
  const [e2, setE2] = useState('12345.00');
  const [n1, setN1] = useState('67890.30');
  const [n2, setN2] = useState('67890.00');
  const [eErr, setEErr] = useState('0.25');
  const [nErr, setNErr] = useState('0.30');
  const [totalLen, setTotalLen] = useState('1512.50');
  const [accyResult, setAccyResult] = useState('');

  // Section 2: Comparative Accuracy (default matches IMG_9498 example)
  const [avgDist, setAvgDist] = useState('357.80');
  const [diff, setDiff] = useState('0.08');
  const [compResult, setCompResult] = useState('');

  const calculateClosure = () => {
    const ee = inputMode === 'coords' ? num(e1) - num(e2) : num(eErr);
    const en = inputMode === 'coords' ? num(n1) - num(n2) : num(nErr);
    const radial = Math.hypot(ee, en);
    const len = num(totalLen);

    if (len <= 0) {
      setAccyResult('Total length of traverse শূন্যের বেশি দিন।');
      return;
    }

    if (radial === 0) {
      setAccyResult(
        `ইষ্টিং এর ভুল (eE) = ${fmt(ee)}\nনর্দিং এর ভুল (eN) = ${fmt(en)}\nRadial Error of Closure = 0.000\nAccy ratio = Perfect (কোনো ভুল নেই)`
      );
      return;
    }

    const denom = len / radial;
    const roundedDenom = floorToHundred(denom);
    const ratioRounded = roundedDenom > 0 ? `1 / ${roundedDenom}` : `1 / ${Math.floor(denom)}`;
    setAccyResult(
      `ইষ্টিং এর ভুল (eE) = ${fmt(ee)}\nনর্দিং এর ভুল (eN) = ${fmt(en)}\nRadial Error of Closure = ${fmt(radial)}\nExact Accy ratio = 1 / ${fmt(denom)}\nনিকটতম নিম্ন শতকে = ${ratioRounded}`
    );
  };

  const calculateComparative = () => {
    const d = num(avgDist);
    const p = Math.abs(num(diff));
    if (d <= 0) {
      setCompResult('গড় দূরত্ব শূন্যের বেশি দিন।');
      return;
    }
    if (p === 0) {
      setCompResult('পার্থক্য 0 হওয়ায় কম্পারেটিভ এ্যাকুরেসী অসীম (Perfect)।');
      return;
    }
    const denom = d / p;
    const roundedDenom = floorToHundred(denom);
    const ratioRounded = roundedDenom > 0 ? `1 / ${roundedDenom}` : `1 / ${Math.floor(denom)}`;
    setCompResult(
      `গড় দূরত্ব ÷ পার্থক্য = ${fmt(denom)}\nকম্পারেটিভ এ্যাকুরেসী = 1 / ${fmt(denom)}\nনিকটতম নিম্ন শতকে = ${ratioRounded}`
    );
  };

  return (
    <div className="flex flex-col">
      {/* Section 1: Accuracy Ratio & Radial Error of Closure */}
      <div className="text-base font-semibold text-[#1E3A8A] mb-2">
        Accuracy Ratio &amp; Radial Error of Closure
      </div>

      <div className="flex flex-row gap-2 mb-2">
        <button
          type="button"
          onClick={() => setInputMode('coords')}
          className={`flex-1 h-9 rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
            inputMode === 'coords'
              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
              : 'bg-white text-[#1E3A8A] border-[#BFDBFE] hover:bg-[#EFF6FF]'
          }`}
        >
          ক্লোজিং পয়েন্ট (E₁, E₂, N₁, N₂)
        </button>
        <button
          type="button"
          onClick={() => setInputMode('error')}
          className={`flex-1 h-9 rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
            inputMode === 'error'
              ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
              : 'bg-white text-[#1E3A8A] border-[#BFDBFE] hover:bg-[#EFF6FF]'
          }`}
        >
          সরাসরি ভুল (eE, eN)
        </button>
      </div>

      {inputMode === 'coords' ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Easting 1 (E₁)" value={e1} onChange={setE1} tone="blue" />
            <ColorField label="Easting 2 (E₂)" value={e2} onChange={setE2} tone="cyan" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Northing 1 (N₁)" value={n1} onChange={setN1} tone="green" />
            <ColorField label="Northing 2 (N₂)" value={n2} onChange={setN2} tone="amber" />
          </div>
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <ColorField label="ইষ্টিং এর ভুল (eE)" value={eErr} onChange={setEErr} tone="blue" />
          <ColorField label="নর্দিং এর ভুল (eN)" value={nErr} onChange={setNErr} tone="green" />
        </div>
      )}

      <ColorField
        label="Total length of traverse"
        value={totalLen}
        onChange={setTotalLen}
        tone="purple"
      />

      <button
        type="button"
        onClick={calculateClosure}
        className="w-full h-11 mt-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Calculate
      </button>

      <ResultAndCopy text={accyResult} />

      <div className="mt-3 text-xs leading-5 text-[#1E3A8A] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg px-3 py-2 space-y-0.5">
        <div>ক। ইষ্টিং এর ভুল (eE) = ইষ্টিং এর পার্থক্য</div>
        <div>খ। নর্দিং এর ভুল (eN) = নর্দিং এর পার্থক্য</div>
        <div>গ। রেডিয়াল এ্যারোর অব ক্লোজার = √((eE)² + (eN)²)</div>
        <div>ঘ। Accy ratio = 1 ÷ (Total length of traverse ÷ Radial error of closure)</div>
        <div className="text-[#991B1B] font-medium">
          নোট: প্রাপ্ত মানকে নিকটতম সর্ব নিম্ন শতকে প্রকাশ করা হয় (যেমন: 1/3873 → 1/3800)।
        </div>
      </div>

      <hr className="my-6 border-t border-[#DCE6F5]" />

      {/* Section 2: Comparative Accuracy */}
      <div className="text-base font-semibold text-[#1E3A8A] mb-2">
        কম্পারেটিভ এ্যাকুরেসী (Comparative Accuracy)
      </div>

      <ColorField
        label="গড় দূরত্ব (Average Distance)"
        value={avgDist}
        onChange={setAvgDist}
        tone="rose"
      />
      <ColorField
        label="পার্থক্য (Difference)"
        value={diff}
        onChange={setDiff}
        tone="orange"
      />

      <button
        type="button"
        onClick={calculateComparative}
        className="w-full h-11 mt-2 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-white text-sm font-semibold tracking-[0.2px] transition-colors cursor-pointer"
      >
        Calculate
      </button>

      <ResultAndCopy text={compResult} />

      <p className="mt-3 text-xs leading-5 text-[#475569] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 font-medium">
        সূত্র: কম্পারেটিভ এ্যাকুরেসী = ১ ÷ (গড় দূরত্ব ÷ পার্থক্য) — যেমন: ১ ÷ (৩৫৭.৮০ ÷ ০.০৮)
      </p>
    </div>
  );
}

import { useMemo, useState } from 'react';

interface UnitDef {
  id: string;
  label: string;
  short: string;
  toBase: number; // Multiply by this to convert to base unit (Meter for length, Sq. Meter for area)
  bg: string;
  border: string;
  text: string;
}

const LENGTH_UNITS: UnitDef[] = [
  { id: 'm', label: 'মিটার (Meter)', short: 'm', toBase: 1, bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]', text: 'text-[#1E40AF]' },
  { id: 'ft', label: 'ফুট (Feet)', short: 'ft', toBase: 0.3048, bg: 'bg-[#ECFDF5]', border: 'border-[#6EE7B7]', text: 'text-[#065F46]' },
  { id: 'in', label: 'ইঞ্চি (Inch)', short: 'in', toBase: 0.0254, bg: 'bg-[#FFFBEB]', border: 'border-[#FCD34D]', text: 'text-[#92400E]' },
  { id: 'cm', label: 'সেন্টিমিটার (cm)', short: 'cm', toBase: 0.01, bg: 'bg-[#FFF1F2]', border: 'border-[#FDA4AF]', text: 'text-[#9F1239]' },
  { id: 'mm', label: 'মিলিমিটার (mm)', short: 'mm', toBase: 0.001, bg: 'bg-[#F5F3FF]', border: 'border-[#C4B5FD]', text: 'text-[#5B21B6]' },
  { id: 'yd', label: 'গজ (Yard)', short: 'yd', toBase: 0.9144, bg: 'bg-[#ECFEFF]', border: 'border-[#67E8F9]', text: 'text-[#155E75]' },
  { id: 'hath', label: 'হাত (Hath · 18 in)', short: 'হাত', toBase: 0.4572, bg: 'bg-[#FFF7ED]', border: 'border-[#FDBA74]', text: 'text-[#9A3412]' },
  { id: 'chain', label: 'চেইন (Chain · 66 ft)', short: 'ch', toBase: 20.1168, bg: 'bg-[#EEF2FF]', border: 'border-[#A5B4FC]', text: 'text-[#3730A3]' },
  { id: 'link', label: 'লিংক (Link · 0.66 ft)', short: 'lk', toBase: 0.201168, bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]', text: 'text-[#1E40AF]' },
  { id: 'km', label: 'কিলোমিটার (km)', short: 'km', toBase: 1000, bg: 'bg-[#ECFDF5]', border: 'border-[#6EE7B7]', text: 'text-[#065F46]' },
  { id: 'mi', label: 'মাইল (Mile)', short: 'mi', toBase: 1609.344, bg: 'bg-[#FFFBEB]', border: 'border-[#FCD34D]', text: 'text-[#92400E]' },
];

const SQ_FT_TO_M2 = 0.09290304;

const AREA_UNITS: UnitDef[] = [
  { id: 'm2', label: 'বর্গমিটার (Sq. Meter)', short: 'm²', toBase: 1, bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]', text: 'text-[#1E40AF]' },
  { id: 'ft2', label: 'বর্গফুট (Sq. Feet)', short: 'sq ft', toBase: SQ_FT_TO_M2, bg: 'bg-[#ECFDF5]', border: 'border-[#6EE7B7]', text: 'text-[#065F46]' },
  { id: 'shotok', label: 'শতাংশ / ডেসিমেল (Shotok)', short: 'শতাংশ', toBase: 435.6 * SQ_FT_TO_M2, bg: 'bg-[#FFFBEB]', border: 'border-[#FCD34D]', text: 'text-[#92400E]' },
  { id: 'katha', label: 'কাঠা (Katha · 720 sq ft)', short: 'কাঠা', toBase: 720 * SQ_FT_TO_M2, bg: 'bg-[#FFF1F2]', border: 'border-[#FDA4AF]', text: 'text-[#9F1239]' },
  { id: 'bigha', label: 'বিঘা (Bigha · 20 কাঠা)', short: 'বিঘা', toBase: 14400 * SQ_FT_TO_M2, bg: 'bg-[#F5F3FF]', border: 'border-[#C4B5FD]', text: 'text-[#5B21B6]' },
  { id: 'acre', label: 'একর (Acre · 100 শতাংশ)', short: 'একর', toBase: 43560 * SQ_FT_TO_M2, bg: 'bg-[#ECFEFF]', border: 'border-[#67E8F9]', text: 'text-[#155E75]' },
  { id: 'hectare', label: 'হেক্টর (Hectare)', short: 'ha', toBase: 10000, bg: 'bg-[#FFF7ED]', border: 'border-[#FDBA74]', text: 'text-[#9A3412]' },
  { id: 'chotak', label: 'ছটাক (Chotak · 45 sq ft)', short: 'ছটাক', toBase: 45 * SQ_FT_TO_M2, bg: 'bg-[#EEF2FF]', border: 'border-[#A5B4FC]', text: 'text-[#3730A3]' },
  { id: 'ojutangsho', label: 'অজুতাংশ (1/100 শতাংশ)', short: 'অজু.', toBase: 4.356 * SQ_FT_TO_M2, bg: 'bg-[#EFF6FF]', border: 'border-[#93C5FD]', text: 'text-[#1E40AF]' },
  { id: 'yd2', label: 'বর্গগজ (Sq. Yard)', short: 'sq yd', toBase: 0.83612736, bg: 'bg-[#ECFDF5]', border: 'border-[#6EE7B7]', text: 'text-[#065F46]' },
  { id: 'in2', label: 'বর্গইঞ্চি (Sq. Inch)', short: 'sq in', toBase: 0.00064516, bg: 'bg-[#FFFBEB]', border: 'border-[#FCD34D]', text: 'text-[#92400E]' },
];

function parseInput(s: string): number {
  const cleaned = s.trim().replace(/,/g, '.');
  if (cleaned === '') return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function fmtVal(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const abs = Math.abs(v);
  if (abs >= 1000000 || abs < 0.0001) return v.toExponential(4);
  return v.toFixed(4).replace(/\.?0+$/, '');
}

function fmtFeetInch(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '—';
  const totalInches = meters / 0.0254;
  let feet = Math.floor(totalInches / 12);
  let inches = totalInches - feet * 12;
  if (inches >= 11.995) {
    inches = 0;
    feet += 1;
  }
  return `${feet} ফুট ${inches.toFixed(2)} ইঞ্চি`;
}

export function UnitConverterTab() {
  const [lengthVal, setLengthVal] = useState('1');
  const [lengthUnit, setLengthUnit] = useState('m');

  const [areaVal, setAreaVal] = useState('1');
  const [areaUnit, setAreaUnit] = useState('shotok');

  const [plotL, setPlotL] = useState('10');
  const [plotW, setPlotW] = useState('5');
  const [plotUnit, setPlotUnit] = useState<'m' | 'ft'>('m');

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const lengthBaseMeters = useMemo(() => {
    const n = parseInput(lengthVal);
    const u = LENGTH_UNITS.find((x) => x.id === lengthUnit) ?? LENGTH_UNITS[0];
    return Number.isFinite(n) ? n * u.toBase : NaN;
  }, [lengthVal, lengthUnit]);

  const areaBaseM2 = useMemo(() => {
    const n = parseInput(areaVal);
    const u = AREA_UNITS.find((x) => x.id === areaUnit) ?? AREA_UNITS[2];
    return Number.isFinite(n) ? n * u.toBase : NaN;
  }, [areaVal, areaUnit]);

  const plotM2 = useMemo(() => {
    const l = parseInput(plotL);
    const w = parseInput(plotW);
    if (!Number.isFinite(l) || !Number.isFinite(w) || l < 0 || w < 0) return NaN;
    const factor = plotUnit === 'm' ? 1 : SQ_FT_TO_M2;
    return l * w * factor;
  }, [plotL, plotW, plotUnit]);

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

  const buildLengthReport = () => {
    const src = LENGTH_UNITS.find((x) => x.id === lengthUnit) ?? LENGTH_UNITS[0];
    return [
      `দৈর্ঘ্য রূপান্তর: ${lengthVal} ${src.label}`,
      `ফুট ও ইঞ্চি: ${fmtFeetInch(lengthBaseMeters)}`,
      ...LENGTH_UNITS.map((u) => `${u.label} = ${fmtVal(lengthBaseMeters / u.toBase)} ${u.short}`),
    ].join('\n');
  };

  const buildAreaReport = () => {
    const src = AREA_UNITS.find((x) => x.id === areaUnit) ?? AREA_UNITS[2];
    return [
      `ক্ষেত্রফল ও জমির পরিমাপ রূপান্তর: ${areaVal} ${src.label}`,
      ...AREA_UNITS.map((u) => `${u.label} = ${fmtVal(areaBaseM2 / u.toBase)} ${u.short}`),
    ].join('\n');
  };

  const buildPlotReport = () => {
    if (!Number.isFinite(plotM2)) return '';
    return [
      `জমির মাপ: ${plotL} ${plotUnit} × ${plotW} ${plotUnit}`,
      `বর্গমিটার = ${fmtVal(plotM2)} m²`,
      `বর্গফুট = ${fmtVal(plotM2 / SQ_FT_TO_M2)} sq ft`,
      `শতাংশ / ডেসিমেল = ${fmtVal(plotM2 / (435.6 * SQ_FT_TO_M2))} শতাংশ`,
      `কাঠা = ${fmtVal(plotM2 / (720 * SQ_FT_TO_M2))} কাঠা`,
      `বিঘা = ${fmtVal(plotM2 / (14400 * SQ_FT_TO_M2))} বিঘা`,
      `একর = ${fmtVal(plotM2 / (43560 * SQ_FT_TO_M2))} একর`,
    ].join('\n');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Length Converter */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1E3A8A]">
            দৈর্ঘ্য রূপান্তর (মিটার ↔ ফুট, ইঞ্চি, গজ, হাত, চেইন)
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            যেকোনো এককে মান দিন, বাকি সব এককে সাথে সাথে রূপান্তর হবে
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#1E40AF]">মান (Value)</span>
            <input
              type="text"
              inputMode="decimal"
              value={lengthVal}
              onChange={(e) => setLengthVal(e.target.value)}
              placeholder="1"
              className="w-full h-11 px-3 rounded-lg bg-[#EFF6FF] border border-[#93C5FD] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#065F46]">একক নির্বাচন করুন (From Unit)</span>
            <select
              value={lengthUnit}
              onChange={(e) => setLengthUnit(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#ECFDF5] border border-[#6EE7B7] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#047857]"
            >
              {LENGTH_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {Number.isFinite(lengthBaseMeters) && lengthBaseMeters >= 0 && (
          <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] px-3.5 py-2.5 text-sm font-bold text-[#1E3A8A]">
            ফুট ও ইঞ্চিতে: {fmtFeetInch(lengthBaseMeters)}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {LENGTH_UNITS.map((u) => {
            const converted = Number.isFinite(lengthBaseMeters) ? lengthBaseMeters / u.toBase : NaN;
            return (
              <div
                key={u.id}
                className={`rounded-lg border ${u.border} ${u.bg} px-3 py-2 flex flex-col gap-0.5`}
              >
                <span className={`text-[11px] font-semibold ${u.text}`}>{u.label}</span>
                <span className="text-sm font-bold text-[#0F172A] break-all">
                  {fmtVal(converted)} {u.short}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => copyText(buildLengthReport(), 'length')}
          className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          {copiedKey === 'length' ? 'Copied ✓' : 'Copy Length Results'}
        </button>
      </div>

      <hr className="border-t border-[#DCE6F5]" />

      {/* 2. Area & Bangladesh Land Unit Converter */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1E3A8A]">
            জমি ও ক্ষেত্রফল রূপান্তর (শতাংশ, কাঠা, বিঘা, একর, বর্গমিটার)
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            বাংলাদেশের প্রমিত মাপ: ১ শতাংশ = ৪৩৫.৬ বর্গফুট · ১ কাঠা = ৭২০ বর্গফুট · ১ বিঘা = ২০ কাঠা
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#92400E]">মান (Value)</span>
            <input
              type="text"
              inputMode="decimal"
              value={areaVal}
              onChange={(e) => setAreaVal(e.target.value)}
              placeholder="1"
              className="w-full h-11 px-3 rounded-lg bg-[#FFFBEB] border border-[#FCD34D] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#B45309]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#9F1239]">একক নির্বাচন করুন (From Unit)</span>
            <select
              value={areaUnit}
              onChange={(e) => setAreaUnit(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#FFF1F2] border border-[#FDA4AF] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#BE123C]"
            >
              {AREA_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {AREA_UNITS.map((u) => {
            const converted = Number.isFinite(areaBaseM2) ? areaBaseM2 / u.toBase : NaN;
            return (
              <div
                key={u.id}
                className={`rounded-lg border ${u.border} ${u.bg} px-3 py-2 flex flex-col gap-0.5`}
              >
                <span className={`text-[11px] font-semibold ${u.text}`}>{u.label}</span>
                <span className="text-sm font-bold text-[#0F172A] break-all">
                  {fmtVal(converted)} {u.short}
                </span>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => copyText(buildAreaReport(), 'area')}
          className="w-full h-10 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors cursor-pointer"
        >
          {copiedKey === 'area' ? 'Copied ✓' : 'Copy Land / Area Results'}
        </button>
      </div>

      <hr className="border-t border-[#DCE6F5]" />

      {/* 3. Quick Length × Width → Shotok / Katha / Bigha / Acre */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-base font-bold text-[#1E3A8A]">
              দৈর্ঘ্য × প্রস্থ → শতাংশ / কাঠা হিসাব
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              মিটার বা ফুটে দৈর্ঘ্য ও প্রস্থ দিয়ে সরাসরি জমির পরিমাণ বের করুন
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[#BFDBFE] overflow-hidden">
            <button
              type="button"
              onClick={() => setPlotUnit('m')}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                plotUnit === 'm' ? 'bg-[#1D4ED8] text-white' : 'bg-[#EFF6FF] text-[#1E3A8A]'
              }`}
            >
              মিটার (m)
            </button>
            <button
              type="button"
              onClick={() => setPlotUnit('ft')}
              className={`px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                plotUnit === 'ft' ? 'bg-[#1D4ED8] text-white' : 'bg-[#EFF6FF] text-[#1E3A8A]'
              }`}
            >
              ফুট (ft)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#155E75]">
              দৈর্ঘ্য ({plotUnit === 'm' ? 'মিটার' : 'ফুট'})
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={plotL}
              onChange={(e) => setPlotL(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#ECFEFF] border border-[#67E8F9] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#0E7490]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#5B21B6]">
              প্রস্থ ({plotUnit === 'm' ? 'মিটার' : 'ফুট'})
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={plotW}
              onChange={(e) => setPlotW(e.target.value)}
              className="w-full h-11 px-3 rounded-lg bg-[#F5F3FF] border border-[#C4B5FD] text-sm font-semibold text-[#0F172A] focus:outline-none focus:border-[#6D28D9]"
            />
          </label>
        </div>

        {Number.isFinite(plotM2) && (
          <>
            <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-3 text-sm font-semibold text-[#1E3A8A] leading-7 whitespace-pre-line">
              {`বর্গমিটার = ${fmtVal(plotM2)} m²\nবর্গফুট = ${fmtVal(plotM2 / SQ_FT_TO_M2)} sq ft\nশতাংশ / ডেসিমেল = ${fmtVal(plotM2 / (435.6 * SQ_FT_TO_M2))} শতাংশ\nকাঠা = ${fmtVal(plotM2 / (720 * SQ_FT_TO_M2))} কাঠা\nবিঘা = ${fmtVal(plotM2 / (14400 * SQ_FT_TO_M2))} বিঘা\nএকর = ${fmtVal(plotM2 / (43560 * SQ_FT_TO_M2))} একর`}
            </div>
            <button
              type="button"
              onClick={() => copyText(buildPlotReport(), 'plot')}
              className="w-full h-10 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {copiedKey === 'plot' ? 'Copied ✓' : 'Copy Plot Calculation'}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

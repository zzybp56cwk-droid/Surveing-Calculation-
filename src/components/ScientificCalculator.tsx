import { useState } from 'react';

/**
 * Pure recursive-descent scientific expression evaluator (no eval / Function).
 * Supports +, -, *, /, ^, %, parentheses, constants (pi, e),
 * and functions: sin, cos, tan, asin, acos, atan, sqrt, log (base 10), ln.
 */
function evaluateScientific(rawExpr: string, useDeg: boolean): number {
  const s = rawExpr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi')
    .replace(/√\(/g, 'sqrt(')
    .replace(/\s+/g, '');

  if (!s) return NaN;

  let pos = 0;

  const peek = () => (pos < s.length ? s[pos] : '');
  const consume = () => s[pos++];

  const toRad = (v: number) => (useDeg ? (v * Math.PI) / 180.0 : v);
  const fromRad = (v: number) => (useDeg ? (v * 180.0) / Math.PI : v);

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseUnary();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parseUnary();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseUnary(): number {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePower();
  }

  function parsePower(): number {
    const base = parsePostfix();
    if (peek() === '^') {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '%') {
      consume();
      val = val / 100.0;
    }
    return val;
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }

    // Read identifier (function name or constant)
    if (/[a-zA-Z]/.test(peek())) {
      let name = '';
      while (/[a-zA-Z]/.test(peek())) name += consume();
      const lower = name.toLowerCase();

      if (lower === 'pi') return Math.PI;
      if (lower === 'e') return Math.E;

      // Expect function argument in parentheses (or unary primary)
      const arg = parsePrimary();
      switch (lower) {
        case 'sin': {
          const r = Math.sin(toRad(arg));
          return Math.abs(r) < 1e-12 ? 0 : r;
        }
        case 'cos': {
          const r = Math.cos(toRad(arg));
          return Math.abs(r) < 1e-12 ? 0 : r;
        }
        case 'tan': {
          const c = Math.cos(toRad(arg));
          if (Math.abs(c) < 1e-12) return NaN;
          const r = Math.tan(toRad(arg));
          return Math.abs(r) < 1e-12 ? 0 : r;
        }
        case 'asin':
          return fromRad(Math.asin(arg));
        case 'acos':
          return fromRad(Math.acos(arg));
        case 'atan':
          return fromRad(Math.atan(arg));
        case 'sqrt':
          return Math.sqrt(arg);
        case 'log':
          return Math.log10(arg);
        case 'ln':
          return Math.log(arg);
        default:
          return NaN;
      }
    }

    // Read numeric literal
    let numStr = '';
    while (/[0-9.]/.test(peek())) numStr += consume();
    if (!numStr) return NaN;
    const parsed = Number(numStr);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  // Auto-close any unmatched opening parentheses for ergonomic typing
  const openCount = (s.match(/\(/g) || []).length;
  const closeCount = (s.match(/\)/g) || []).length;
  if (openCount > closeCount) {
    return evaluateScientific(rawExpr + ')'.repeat(openCount - closeCount), useDeg);
  }

  const value = parseExpression();
  if (pos !== s.length) return NaN;
  return value;
}

function formatCalcResult(val: number): string {
  if (!Number.isFinite(val)) return 'Error';
  if (Math.abs(val) < 1e-12) return '0';
  const rounded = Number(val.toPrecision(12));
  return String(rounded);
}

export function ScientificCalculator() {
  const [expr, setExpr] = useState('');
  const [history, setHistory] = useState('');
  const [useDeg, setUseDeg] = useState(true);
  const [lastResult, setLastResult] = useState('');
  const [copied, setCopied] = useState(false);

  const append = (token: string) => {
    setExpr((prev) => (prev === 'Error' ? token : prev + token));
  };

  const handleBackspace = () => {
    setExpr((prev) => (prev === 'Error' ? '' : prev.slice(0, -1)));
  };

  const handleClear = () => {
    setExpr('');
    setHistory('');
    setLastResult('');
  };

  const handleToggleSign = () => {
    if (!expr || expr === 'Error') return;
    if (expr.startsWith('-')) {
      setExpr(expr.slice(1));
    } else {
      setExpr(`-${expr}`);
    }
  };

  const handleEquals = () => {
    if (!expr.trim()) return;
    const val = evaluateScientific(expr, useDeg);
    const out = formatCalcResult(val);
    setHistory(`${expr} =`);
    setExpr(out);
    setLastResult(out === 'Error' ? '' : out);
  };

  const handleSquare = () => {
    if (!expr.trim() || expr === 'Error') return;
    const val = evaluateScientific(expr, useDeg);
    if (!Number.isFinite(val)) {
      setHistory(`(${expr})² =`);
      setExpr('Error');
      setLastResult('');
      return;
    }
    const out = formatCalcResult(val * val);
    setHistory(`(${expr})² =`);
    setExpr(out);
    setLastResult(out === 'Error' ? '' : out);
  };

  const handleReciprocal = () => {
    if (!expr.trim() || expr === 'Error') return;
    const val = evaluateScientific(expr, useDeg);
    if (!Number.isFinite(val) || val === 0) {
      setHistory(`1/(${expr}) =`);
      setExpr('Error');
      setLastResult('');
      return;
    }
    const out = formatCalcResult(1 / val);
    setHistory(`1/(${expr}) =`);
    setExpr(out);
    setLastResult(out === 'Error' ? '' : out);
  };

  const handleCopy = async () => {
    const toCopy = lastResult || expr;
    if (!toCopy || toCopy === 'Error') return;
    try {
      await navigator.clipboard.writeText(toCopy);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = toCopy;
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

  const sciButtons: { label: string; onClick: () => void; cls: string }[] = [
    { label: 'sin', onClick: () => append('sin('), cls: 'bg-[#F5F3FF] border-[#C4B5FD] text-[#5B21B6]' },
    { label: 'cos', onClick: () => append('cos('), cls: 'bg-[#F5F3FF] border-[#C4B5FD] text-[#5B21B6]' },
    { label: 'tan', onClick: () => append('tan('), cls: 'bg-[#F5F3FF] border-[#C4B5FD] text-[#5B21B6]' },
    { label: '√', onClick: () => append('√('), cls: 'bg-[#ECFEFF] border-[#67E8F9] text-[#155E75]' },
    { label: 'sin⁻¹', onClick: () => append('asin('), cls: 'bg-[#EEF2FF] border-[#A5B4FC] text-[#3730A3]' },
    { label: 'cos⁻¹', onClick: () => append('acos('), cls: 'bg-[#EEF2FF] border-[#A5B4FC] text-[#3730A3]' },
    { label: 'tan⁻¹', onClick: () => append('atan('), cls: 'bg-[#EEF2FF] border-[#A5B4FC] text-[#3730A3]' },
    { label: 'x²', onClick: handleSquare, cls: 'bg-[#ECFEFF] border-[#67E8F9] text-[#155E75]' },
    { label: 'log', onClick: () => append('log('), cls: 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]' },
    { label: 'ln', onClick: () => append('ln('), cls: 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]' },
    { label: 'xʸ', onClick: () => append('^'), cls: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
    { label: '1/x', onClick: handleReciprocal, cls: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]' },
    { label: '(', onClick: () => append('('), cls: 'bg-[#FFF7ED] border-[#FDBA74] text-[#9A3412]' },
    { label: ')', onClick: () => append(')'), cls: 'bg-[#FFF7ED] border-[#FDBA74] text-[#9A3412]' },
    { label: 'π', onClick: () => append('π'), cls: 'bg-[#FFF1F2] border-[#FDA4AF] text-[#9F1239]' },
    { label: 'e', onClick: () => append('e'), cls: 'bg-[#FFF1F2] border-[#FDA4AF] text-[#9F1239]' },
  ];

  const mainButtons: { label: string; onClick: () => void; cls: string }[] = [
    { label: 'C', onClick: handleClear, cls: 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C] font-bold' },
    { label: '⌫', onClick: handleBackspace, cls: 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E] font-bold' },
    { label: '%', onClick: () => append('%'), cls: 'bg-[#EFF6FF] border-[#93C5FD] text-[#1E40AF] font-semibold' },
    { label: '÷', onClick: () => append('÷'), cls: 'bg-[#1D4ED8] border-[#1D4ED8] text-white font-bold text-lg' },
    { label: '7', onClick: () => append('7'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '8', onClick: () => append('8'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '9', onClick: () => append('9'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '×', onClick: () => append('×'), cls: 'bg-[#1D4ED8] border-[#1D4ED8] text-white font-bold text-lg' },
    { label: '4', onClick: () => append('4'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '5', onClick: () => append('5'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '6', onClick: () => append('6'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '−', onClick: () => append('−'), cls: 'bg-[#1D4ED8] border-[#1D4ED8] text-white font-bold text-lg' },
    { label: '1', onClick: () => append('1'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '2', onClick: () => append('2'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '3', onClick: () => append('3'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '+', onClick: () => append('+'), cls: 'bg-[#1D4ED8] border-[#1D4ED8] text-white font-bold text-lg' },
    { label: '+/−', onClick: handleToggleSign, cls: 'bg-[#F1F5F9] border-[#CBD5E1] text-[#334155] font-semibold' },
    { label: '0', onClick: () => append('0'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-semibold' },
    { label: '.', onClick: () => append('.'), cls: 'bg-white border-[#CBD5E1] text-[#0F172A] font-bold text-lg' },
    { label: '=', onClick: handleEquals, cls: 'bg-[#DC2626] border-[#DC2626] text-white font-bold text-xl' },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-base font-semibold text-[#1E3A8A]">
          Scientific Calculator
        </div>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE]">
          <button
            type="button"
            onClick={() => setUseDeg(true)}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              useDeg ? 'bg-[#1D4ED8] text-white' : 'text-[#1E3A8A]'
            }`}
          >
            DEG
          </button>
          <button
            type="button"
            onClick={() => setUseDeg(false)}
            className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              !useDeg ? 'bg-[#1D4ED8] text-white' : 'text-[#1E3A8A]'
            }`}
          >
            RAD
          </button>
        </div>
      </div>

      {/* Display panel */}
      <div className="w-full rounded-xl bg-[#EFF6FF] border-[1.5px] border-[#93C5FD] px-4 py-3 text-right min-h-[84px] flex flex-col justify-between overflow-x-auto">
        <div className="text-xs text-[#475569] min-h-[18px] tabular-nums whitespace-nowrap">
          {history || (useDeg ? 'Mode: Degree' : 'Mode: Radian')}
        </div>
        <div className="text-3xl font-bold text-[#1E3A8A] tabular-nums whitespace-nowrap">
          {expr || '0'}
        </div>
      </div>

      {/* Scientific functions grid */}
      <div className="grid grid-cols-4 gap-2">
        {sciButtons.map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={btn.onClick}
            className={`h-11 rounded-lg border-[1.5px] text-sm font-semibold active:scale-[0.97] transition-transform cursor-pointer ${btn.cls}`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Main numeric & operator keypad */}
      <div className="grid grid-cols-4 gap-2">
        {mainButtons.map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={btn.onClick}
            className={`h-12 rounded-lg border-[1.5px] text-base active:scale-[0.97] transition-transform cursor-pointer ${btn.cls}`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={!expr || expr === 'Error'}
        onClick={handleCopy}
        className="w-full h-10 mt-1 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] disabled:opacity-40 text-white text-sm font-medium tracking-[0.1px] transition-colors cursor-pointer"
      >
        {copied ? 'Copied' : 'Copy Result'}
      </button>
    </div>
  );
}

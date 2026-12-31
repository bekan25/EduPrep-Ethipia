import { useState } from 'react';
import { BookOpen, Calculator, Delete, X } from 'lucide-react';
import { SUBJECT_FORMULA_SHEETS } from '../shared/curriculum.ts';

interface ExamToolsDrawerProps {
  mode: 'calculator' | 'formulas' | null;
  subjectId: string;
  onSwitchMode: (mode: 'calculator' | 'formulas' | null) => void;
}

// Safe math expression evaluator without eval/Function
function evaluateMath(expr: string): string {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\s+/g, '');
  if (!cleaned) return '0';

  const degToRad = (x: number) => (x * Math.PI) / 180;

  let pos = 0;
  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  function parseNumber(): number {
    let start = pos;
    if (peek() === '.') pos++;
    while (pos < cleaned.length && /[0-9.]/.test(cleaned[pos])) pos++;
    const num = Number(cleaned.slice(start, pos));
    if (Number.isNaN(num)) throw new Error('Invalid number');
    return num;
  }

  function parseFactor(): number {
    const ch = peek();
    if (ch === '+') {
      consume();
      return parseFactor();
    }
    if (ch === '-') {
      consume();
      return -parseFactor();
    }
    if (ch === '(') {
      consume();
      const val = parseExpression();
      if (peek() !== ')') throw new Error('Unmatched (');
      consume();
      return val;
    }
    if (/[a-zA-Z]/.test(ch || '')) {
      const start = pos;
      while (pos < cleaned.length && /[a-zA-Z]/.test(cleaned[pos])) pos++;
      const fn = cleaned.slice(start, pos).toLowerCase();
      if (peek() === '(') {
        consume();
        const arg = parseExpression();
        if (peek() !== ')') throw new Error('Missing )');
        consume();
        switch (fn) {
          case 'sin':
            return Math.sin(degToRad(arg));
          case 'cos':
            return Math.cos(degToRad(arg));
          case 'tan':
            return Math.tan(degToRad(arg));
          case 'sqrt':
            if (arg < 0) throw new Error('Domain');
            return Math.sqrt(arg);
          case 'log':
            if (arg <= 0) throw new Error('Domain');
            return Math.log10(arg);
          case 'ln':
            if (arg <= 0) throw new Error('Domain');
            return Math.log(arg);
          default:
            throw new Error('Unknown fn');
        }
      }
      throw new Error('Expected (');
    }
    return parseNumber();
  }

  function parsePower(): number {
    let base = parseFactor();
    while (peek() === '^') {
      consume();
      base = Math.pow(base, parsePower());
    }
    return base;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePower();
      if (op === '*') val *= right;
      else {
        if (right === 0) throw new Error('Div by 0');
        val /= right;
      }
    }
    return val;
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  try {
    const result = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(result)) return 'Error';
    return Number(result.toFixed(8)).toString();
  } catch {
    return 'Error';
  }
}

const CALC_KEYS = [
  ['sin(', 'cos(', 'tan(', 'sqrt('],
  ['log(', 'ln(', '(', ')'],
  ['7', '8', '9', '÷'],
  ['4', '5', '6', '×'],
  ['1', '2', '3', '-'],
  ['0', '.', '^', '+'],
  ['π', 'C', 'DEL', '='],
];

export function ExamToolsDrawer({ mode, subjectId, onSwitchMode }: ExamToolsDrawerProps) {
  const [expr, setExpr] = useState('');
  const [displayResult, setDisplayResult] = useState('0');
  const [formulaSubject, setFormulaSubject] = useState(
    SUBJECT_FORMULA_SHEETS[subjectId] ? subjectId : 'all',
  );

  if (!mode) return null;

  const handleKey = (key: string) => {
    if (key === 'C') {
      setExpr('');
      setDisplayResult('0');
    } else if (key === 'DEL') {
      setExpr((prev) => prev.slice(0, -1));
    } else if (key === '=') {
      const res = evaluateMath(expr);
      setDisplayResult(res);
      if (res !== 'Error') setExpr(res);
    } else {
      setExpr((prev) => prev + key);
    }
  };

  const activeSheet = SUBJECT_FORMULA_SHEETS[formulaSubject] || SUBJECT_FORMULA_SHEETS.all;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:inset-auto sm:bottom-6 sm:right-6 sm:p-0"
      role="dialog"
      aria-label={mode === 'calculator' ? 'Scientific Calculator' : 'Formula Sheet'}
    >
      <div className="glass-popover animate-slide-up w-full max-w-sm overflow-hidden rounded-[var(--radius-xl)]">
        {/* Header tabs */}
        <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3 dark:border-white/10">
          <div className="neu-well inline-flex rounded-xl p-1">
            <button
              type="button"
              onClick={() => onSwitchMode('calculator')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'calculator'
                  ? 'pill-glow-active'
                  : 'text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Calculator</span>
            </button>
            <button
              type="button"
              onClick={() => onSwitchMode('formulas')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                mode === 'formulas'
                  ? 'pill-glow-active'
                  : 'text-slate-600 dark:text-[#94A3B8]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Formulas</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => onSwitchMode(null)}
            aria-label="Close exam tool"
            className="btn-neu-secondary rounded-xl p-1.5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {mode === 'calculator' ? (
          <div className="p-4">
            <div className="neu-well mb-3 rounded-2xl px-4 py-3 text-right">
              <p className="min-h-[18px] truncate font-mono text-xs text-slate-500 dark:text-[#94A3B8]">
                {expr || 'DEG'}
              </p>
              <p className="font-mono text-2xl font-bold text-slate-950 dark:text-[#F8FAFC] tabular-nums">
                {displayResult}
              </p>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {CALC_KEYS.flat().map((key) => {
                const isEq = key === '=';
                const isDanger = key === 'C';
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKey(key)}
                    className={`flex min-h-[44px] items-center justify-center rounded-xl font-mono text-xs font-bold transition-transform active:scale-95 ${
                      isEq
                        ? 'btn-neu-primary'
                        : isDanger
                          ? 'border border-rose-400/40 bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'btn-neu-secondary'
                    }`}
                  >
                    {key === 'DEL' ? <Delete className="h-4 w-4" aria-hidden="true" /> : key}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="max-h-[60vh] space-y-3 overflow-y-auto p-4">
            <div className="flex flex-wrap gap-1.5">
              {Object.keys(SUBJECT_FORMULA_SHEETS).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFormulaSubject(key)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold capitalize transition-all ${
                    formulaSubject === key
                      ? 'pill-glow-active'
                      : 'btn-neu-secondary'
                  }`}
                >
                  {key === 'all' ? 'Constants' : key}
                </button>
              ))}
            </div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-[#34D399]">
              {activeSheet.title}
            </p>
            <div className="space-y-2">
              {activeSheet.items.map((item) => (
                <div key={item.label} className="neu-well rounded-xl px-3.5 py-2.5">
                  <p className="text-[11px] text-slate-500 dark:text-[#94A3B8]">{item.label}</p>
                  <p className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {item.formula}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

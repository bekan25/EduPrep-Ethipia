import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Languages } from 'lucide-react';
import { LANGUAGE_LABELS } from '../i18n/translations.ts';
import type { Language } from '../shared/types.ts';

interface LanguageSelectorProps {
  value: Language;
  onChange: (lang: Language) => void;
  allowedLanguages?: Language[];
  disabledTitle?: string;
  compact?: boolean;
}

const ORDER: Language[] = ['om', 'am', 'en'];

export function LanguageSelector({
  value,
  onChange,
  allowedLanguages,
  disabledTitle = 'Approved translation unavailable',
  compact = true,
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = LANGUAGE_LABELS[value];

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const chooseLanguage = (code: Language) => {
    if (allowedLanguages && !allowedLanguages.includes(code)) return;
    onChange(code);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="language-select relative shrink-0">
      <button
        type="button"
        aria-label={`Choose language. Current language: ${selected.native}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="language-select-trigger inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)] shadow-sm transition-colors hover:bg-[var(--bg-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
      >
        <Languages size={17} aria-hidden="true" className="text-[var(--text-accent)]" />
        <span>{compact ? selected.short : selected.native}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`text-[var(--text-muted)] transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Choose app language"
          className="language-select-menu absolute right-0 top-[calc(100%+8px)] z-[80] w-48 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1 shadow-xl"
        >
          {ORDER.map((code) => {
            const isAllowed = !allowedLanguages || allowedLanguages.includes(code);
            const isActive = value === code;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={isActive}
                disabled={!isAllowed}
                title={!isAllowed ? disabledTitle : LANGUAGE_LABELS[code].native}
                onClick={() => chooseLanguage(code)}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:cursor-not-allowed disabled:opacity-40 ${
                  isActive
                    ? 'bg-emerald-500/10 font-semibold text-[var(--text-accent)]'
                    : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <span>{LANGUAGE_LABELS[code].native}</span>
                <span className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  {LANGUAGE_LABELS[code].short}
                  {isActive && <Check size={15} className="text-[var(--text-accent)]" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

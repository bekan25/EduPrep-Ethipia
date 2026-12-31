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
  return (
    <div
      role="group"
      aria-label="Language selector"
      className="neu-well inline-flex items-center gap-1 rounded-xl p-1 shrink-0"
    >
      {ORDER.map((code) => {
        const isAllowed = !allowedLanguages || allowedLanguages.includes(code);
        const isActive = value === code;
        return (
          <button
            key={code}
            type="button"
            disabled={!isAllowed}
            title={!isAllowed ? disabledTitle : LANGUAGE_LABELS[code].native}
            onClick={() => isAllowed && onChange(code)}
            aria-pressed={isActive}
            className={`min-h-[32px] px-3 py-1 text-xs font-semibold rounded-lg transition-all duration-200 whitespace-nowrap shrink-0 active:scale-[0.97] ${
              isActive
                ? 'pill-glow-active'
                : isAllowed
                  ? 'text-slate-700 hover:text-slate-950 hover:bg-white/70 dark:text-[#94A3B8] dark:hover:text-[#F8FAFC] dark:hover:bg-white/[0.06]'
                  : 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-45'
            }`}
          >
            {compact ? LANGUAGE_LABELS[code].short : LANGUAGE_LABELS[code].native}
          </button>
        );
      })}
    </div>
  );
}

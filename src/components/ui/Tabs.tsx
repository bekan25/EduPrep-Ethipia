import type { ReactNode } from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface TabsProps<T extends string> {
  items: TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  className?: string;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className = '',
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-1 border border-[var(--border-subtle)] ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 whitespace-nowrap ${
              fullWidth ? 'flex-1' : ''
            } ${
              active
                ? 'pill-glow-active shadow-[var(--shadow-sm)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon && <span className="shrink-0">{item.icon}</span>}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                className={`tabular-nums text-[11px] ${
                  active ? 'text-[#041016]/80' : 'text-[var(--text-muted)]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

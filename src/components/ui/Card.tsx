import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'default' | 'muted' | 'interactive' | 'accent';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)]',
  muted: 'bg-[var(--bg-surface-muted)] border border-[var(--border-subtle)]',
  interactive:
    'bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--shadow-sm)] transition-all duration-200 hover:border-emerald-500/60 hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5',
  accent:
    'bg-[var(--bg-surface)] border border-emerald-500/40 shadow-[var(--shadow-sm)]',
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-4 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export function Card({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-lg)] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-2 ${className}`} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <h3 className={`text-base font-semibold leading-snug text-[var(--text-primary)] ${className}`}>
      {children}
    </h3>
  );
}

export function CardDescription({
  className = '',
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <p className={`mt-1 text-sm text-[var(--text-muted)] ${className}`}>
      {children}
    </p>
  );
}

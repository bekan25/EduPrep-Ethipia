import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor: string;
  helperText?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  htmlFor,
  helperText,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-[var(--text-primary)]"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
          {error}
        </p>
      ) : (
        helperText && (
          <p className="text-xs text-[var(--text-muted)]">{helperText}</p>
        )
      )}
    </div>
  );
}

export function Input({
  className = '',
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`neu-input min-h-[44px] w-full rounded-[var(--radius-md)] px-3.5 py-2 text-sm ${className}`}
      {...props}
    />
  );
}

export function Textarea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`neu-input w-full rounded-[var(--radius-md)] px-3.5 py-2.5 text-sm leading-relaxed ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = '',
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`neu-input min-h-[44px] w-full rounded-[var(--radius-md)] px-3 py-2 text-sm ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

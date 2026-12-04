'use client';

import { useFormStatus } from 'react-dom';

const STYLES = {
  primary: 'bg-brand text-white hover:bg-brand-600 active:bg-brand-900',
  secondary: 'border border-line bg-white text-ink hover:border-brand hover:bg-lavender active:bg-line',
  danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50 active:bg-red-100',
} as const;

export function SubmitButton({ children, variant = 'primary' }: { children: React.ReactNode; variant?: keyof typeof STYLES }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`btn ${STYLES[variant]}`}>
      {pending ? 'Working…' : children}
    </button>
  );
}

import type { ReactNode } from 'react';

export function TagChip({ label, tone, optional, onInfo, children }: {
  label: string; tone?: '' | 'g' | 'k' | 'f'; optional?: boolean; onInfo?: () => void; children?: ReactNode;
}) {
  return (
    <span className={`chip ${tone ?? ''} ${optional ? 'opt' : ''}`}>
      {label}
      {children}
      {onInfo && (
        <button type="button" className="i" aria-label={`Detalles de ${label}`} onClick={e => { e.stopPropagation(); onInfo(); }}>
          <span>i</span>
        </button>
      )}
    </span>
  );
}

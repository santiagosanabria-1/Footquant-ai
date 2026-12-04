import type { DataKind } from '@footquant/types';
import { DATA_KIND_META } from '@footquant/ui/lib/data-kind';
import { cn } from '@footquant/ui/lib/utils';

const STYLES: Record<DataKind, string> = {
  observed: 'border-primary/30 bg-success-soft text-primary',
  estimate: 'border-info/30 bg-info-soft text-info-strong',
  simulation: 'border-border bg-muted text-foreground',
  synthetic: 'border-warning/40 bg-warning-soft text-warning-strong',
};

/** Rótulo obligatorio del tipo de dato de una cifra o bloque (ADR-0008). */
export function DataKindBadge({ kind, className }: { kind: DataKind; className?: string }) {
  const meta = DATA_KIND_META[kind];
  return (
    <span
      title={meta.description}
      className={cn(
        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs font-medium leading-none',
        STYLES[kind],
        className,
      )}
    >
      {meta.label}
      <span className="sr-only">: {meta.description}</span>
    </span>
  );
}

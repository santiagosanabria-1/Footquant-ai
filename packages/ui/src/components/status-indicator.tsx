import { cn } from '@footquant/ui/lib/utils';

type Status = 'up' | 'down' | 'unknown';

const LABELS: Record<Status, string> = {
  up: 'Operativo',
  down: 'No disponible',
  unknown: 'Desconocido',
};

const DOT: Record<Status, string> = {
  up: 'bg-primary',
  down: 'bg-destructive',
  unknown: 'bg-input',
};

/** Indicador de estado con texto: el color nunca es la única señal (WCAG 1.4.1). */
export function StatusIndicator({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', className)}>
      <span aria-hidden className={cn('size-2 rounded-full', DOT[status])} />
      <span className={status === 'down' ? 'text-destructive-strong' : 'text-foreground'}>
        {LABELS[status]}
      </span>
    </span>
  );
}

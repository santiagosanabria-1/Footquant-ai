import type { ReactNode } from 'react';
import { AlertTriangle, CircleSlash, Database } from 'lucide-react';
import { cn } from '@footquant/ui/lib/utils';

type Variant = 'empty' | 'insufficient' | 'error';

const ICONS = { empty: CircleSlash, insufficient: Database, error: AlertTriangle } as const;

interface StateMessageProps {
  variant: Variant;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Estados vacíos, de datos insuficientes y de error. Nunca se sustituye un dato
 * ausente por un valor inventado: se muestra este estado.
 */
export function StateMessage({ variant, title, description, action, className }: StateMessageProps) {
  const Icon = ICONS[variant];
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex flex-col items-start gap-2 rounded-lg border border-dashed px-4 py-5 text-sm',
        variant === 'error' ? 'border-destructive/40 bg-destructive-soft' : 'bg-card',
        className,
      )}
    >
      <div className="flex items-center gap-2 font-medium">
        <Icon
          aria-hidden
          className={cn('size-4', variant === 'error' ? 'text-destructive' : 'text-muted-foreground')}
        />
        <span className={variant === 'error' ? 'text-destructive-strong' : 'text-foreground'}>
          {title}
        </span>
      </div>
      {description ? <p className="text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}

import { connection } from 'next/server';
import { Badge } from '@footquant/ui/components/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@footquant/ui/components/card';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { StateMessage } from '@footquant/ui/components/state-message';
import { StatusIndicator } from '@footquant/ui/components/status-indicator';
import { fetchReadiness } from '@/lib/api.server';
import { formatTime } from '@/lib/format';

const COMPONENT_LABELS: Record<string, string> = {
  database: 'Base de datos (PostgreSQL)',
  redis: 'Caché y colas (Redis)',
  analyticsEngine: 'Motor estadístico',
};

export async function SystemStatus() {
  // Estado en tiempo real: nunca se sirve desde caché.
  await connection();
  const result = await fetchReadiness();

  if (!result.ok) {
    return (
      <StateMessage
        variant="error"
        title="No se pudo contactar con la API"
        description={
          result.reason === 'unreachable'
            ? 'La API no responde. Comprueba que esté en ejecución (pnpm dev).'
            : 'La API respondió con un formato inesperado.'
        }
      />
    );
  }

  const { report } = result;
  const entries = Object.entries(report.components);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>Estado de los servicios</CardTitle>
          <CardDescription>
            Comprobado a las <span className="tabular">{formatTime(report.checkedAt) ?? '—'}</span>{' '}
            (hora de Bogotá)
          </CardDescription>
        </div>
        <Badge variant={report.status === 'ok' ? 'default' : 'destructive'}>
          {report.status === 'ok' ? 'Todo operativo' : 'Degradado'}
        </Badge>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {entries.map(([name, health]) => (
            <li
              key={name}
              className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4"
            >
              <span className="font-medium">{COMPONENT_LABELS[name] ?? name}</span>
              <span className="flex items-center justify-between gap-4 sm:justify-end">
                <span className="tabular text-muted-foreground sm:w-16 sm:text-right">
                  {health.latencyMs} ms
                </span>
                <StatusIndicator status={health.status} className="sm:w-28" />
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SystemStatusSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Cargando estado de los servicios">
      <CardHeader>
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="h-5 w-full" />
      </CardContent>
    </Card>
  );
}

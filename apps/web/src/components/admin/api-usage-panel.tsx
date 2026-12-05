import type { ReactNode } from 'react';
import { Badge } from '@footquant/ui/components/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@footquant/ui/components/card';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { StateMessage } from '@footquant/ui/components/state-message';
import { cn } from '@footquant/ui/lib/utils';
import { apiUsageSchema, type ApiUsage, type SyncRunSummary } from '@footquant/validation';
import { redirect } from 'next/navigation';
import { apiGet, type ApiFailure } from '@/lib/api.server';
import { DISPLAY_LOCALE, formatDateTime } from '@/lib/format';
import { CIRCUIT_LABELS, SYNC_KIND_LABELS, SYNC_STATUS_LABELS } from '@/lib/sync-labels';

const FAILURE_COPY: Record<
  Exclude<ApiFailure, 'unauthenticated'>,
  { title: string; description: string }
> = {
  forbidden: {
    title: 'Sin acceso a la administración',
    description:
      'Tu rol no incluye el permiso admin:health:read. Pide acceso a quien administra el espacio.',
  },
  unreachable: {
    title: 'No se pudo contactar con la API',
    description: 'La API no responde. Comprueba que esté en ejecución e inténtalo de nuevo.',
  },
  'invalid-response': {
    title: 'Respuesta inesperada',
    description:
      'La API respondió con un formato que no se reconoce. No se muestran cifras para no presentar información incorrecta.',
  },
  'server-error': {
    title: 'Error al cargar el consumo',
    description: 'La API devolvió un error. Inténtalo de nuevo en unos minutos.',
  },
};

const RUN_STATUS_TONE: Record<SyncRunSummary['status'], string> = {
  running: 'border-info/40 bg-info-soft text-info-strong',
  succeeded: 'border-border bg-secondary text-secondary-foreground',
  partial: 'border-warning/40 bg-warning-soft text-warning-strong',
  failed: 'border-destructive/40 bg-destructive-soft text-destructive-strong',
  skipped_quota: 'border-warning/40 bg-warning-soft text-warning-strong',
};

const number = (value: number) => value.toLocaleString(DISPLAY_LOCALE);

export async function ApiUsagePanel() {
  const result = await apiGet('/admin/api-usage', apiUsageSchema);
  if (!result.ok) {
    if (result.reason === 'unauthenticated') redirect('/login');
    const copy = FAILURE_COPY[result.reason];
    return <StateMessage variant="error" title={copy.title} description={copy.description} />;
  }

  const usage = result.data;
  return (
    <div className="space-y-6">
      <ConfigurationNotices usage={usage} />
      <QuotaCard usage={usage} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Last24hCard last24h={usage.last24h} />
        <HistoryCard history={usage.history} />
      </div>
      <RecentRunsCard runs={usage.recentRuns} />
      <p className="text-xs text-muted-foreground">
        Actualizado: {formatDateTime(usage.generatedAt) ?? 'No disponible'} (hora de Bogotá).
      </p>
    </div>
  );
}

function ConfigurationNotices({ usage }: { usage: ApiUsage }) {
  if (usage.apiKeyConfigured && usage.syncEnabled) return null;
  return (
    <div className="space-y-3">
      {!usage.apiKeyConfigured ? (
        <Notice title="Integración sin configurar">
          Falta la clave del proveedor (variable <code className="font-mono">API_FOOTBALL_KEY</code>{' '}
          en <code className="font-mono">.env</code> de la API). Sin ella no se consulta la fuente
          ni se sincronizan datos.
        </Notice>
      ) : null}
      {!usage.syncEnabled ? (
        <Notice title="Sincronización programada desactivada">
          Los jobs periódicos no se ejecutan (<code className="font-mono">SYNC_ENABLED=false</code>
          ). Las sincronizaciones manuales desde la CLI siguen disponibles.
        </Notice>
      ) : null}
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="note"
      className="rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm"
    >
      <p className="font-medium text-warning-strong">{title}</p>
      <p className="mt-1 text-warning-strong">{children}</p>
    </div>
  );
}

function QuotaCard({ usage }: { usage: ApiUsage }) {
  const { quota } = usage;
  const ceilingNormal = Math.max(0, quota.limit - quota.reserved);
  const pct = quota.limit > 0 ? Math.min(100, (quota.used / quota.limit) * 100) : 0;
  const reservePct = quota.limit > 0 ? (ceilingNormal / quota.limit) * 100 : 100;
  const tone =
    quota.used >= quota.limit
      ? 'bg-destructive'
      : quota.used >= ceilingNormal
        ? 'bg-warning'
        : 'bg-primary';

  return (
    <section aria-labelledby="cuota">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cuota">Cuota de hoy</h2>
            <span className="inline-flex items-center gap-2 text-sm font-normal text-muted-foreground">
              Proveedor
              <Badge
                variant="outline"
                className={cn(
                  usage.circuit !== 'closed' &&
                    'border-warning/40 bg-warning-soft text-warning-strong',
                )}
              >
                {CIRCUIT_LABELS[usage.circuit]}
              </Badge>
            </span>
          </CardTitle>
          <CardDescription>
            Día {quota.day} contado en UTC; la hora exacta de reinicio del proveedor no está
            documentada. Fuente: {usage.provider}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="tabular text-3xl font-semibold">
            {number(quota.used)}
            <span className="text-base font-normal text-muted-foreground">
              {' '}
              / {number(quota.limit)} solicitudes
            </span>
          </p>
          <div
            role="meter"
            aria-label="Solicitudes usadas hoy"
            aria-valuemin={0}
            aria-valuemax={quota.limit}
            aria-valuenow={Math.min(quota.used, quota.limit)}
            aria-valuetext={`${number(quota.used)} de ${number(quota.limit)}`}
            className="relative h-3 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className={cn('h-full rounded-full', tone)} style={{ width: `${pct}%` }} />
            {quota.reserved > 0 ? (
              <div
                aria-hidden
                className="absolute inset-y-0 w-0.5 bg-foreground/60"
                style={{ left: `${reservePct}%` }}
              />
            ) : null}
          </div>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <QuotaFact label="Disponibles (normal)" value={quota.remainingNormal} />
            <QuotaFact label="Disponibles (alta prioridad)" value={quota.remainingHigh} />
            <QuotaFact label="Reserva de seguridad" value={quota.reserved} />
          </dl>
          <p className="text-xs text-muted-foreground">
            Los jobs programados no usan la reserva (marca vertical); solo las tareas de alta
            prioridad pueden consumirla.
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

function QuotaFact({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2 rounded-md border px-3 py-2 sm:flex-col sm:items-start">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular font-semibold">{number(value)}</dd>
    </div>
  );
}

function Last24hCard({ last24h }: { last24h: ApiUsage['last24h'] }) {
  return (
    <section aria-labelledby="ultimas-24h">
      <Card className="h-full gap-4">
        <CardHeader>
          <CardTitle>
            <h2 id="ultimas-24h">Últimas 24 horas</h2>
          </CardTitle>
          <CardDescription>
            Intentos hacia el proveedor, aciertos de caché y errores por endpoint.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <SmallStat label="Intentos" value={last24h.attempts} />
            <SmallStat label="Caché" value={last24h.cacheHits} />
            <SmallStat label="Errores" value={last24h.errors} />
            <SmallStat label="Cuota" value={last24h.quotaCost} />
          </dl>
          {last24h.byEndpoint.length === 0 ? (
            <StateMessage
              variant="empty"
              title="Sin peticiones registradas"
              description="No hubo consultas al proveedor en las últimas 24 horas."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Consumo por endpoint en las últimas 24 horas</caption>
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      Endpoint
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      Intentos
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      Caché
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      Errores
                    </th>
                    <th scope="col" className="py-2 pl-2 text-right font-medium">
                      Cuota
                    </th>
                  </tr>
                </thead>
                <tbody className="tabular">
                  {last24h.byEndpoint.map((row) => (
                    <tr key={row.endpoint} className="border-b last:border-0">
                      <th scope="row" className="py-2 pr-3 text-left font-mono text-xs font-normal">
                        {row.endpoint}
                      </th>
                      <td className="px-2 py-2 text-right">{number(row.attempts)}</td>
                      <td className="px-2 py-2 text-right">{number(row.cacheHits)}</td>
                      <td
                        className={cn(
                          'px-2 py-2 text-right',
                          row.errors > 0 && 'text-destructive-strong',
                        )}
                      >
                        {number(row.errors)}
                      </td>
                      <td className="py-2 pl-2 text-right">{number(row.quotaCost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function SmallStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular text-lg font-semibold">{number(value)}</dd>
    </div>
  );
}

function HistoryCard({ history }: { history: ApiUsage['history'] }) {
  return (
    <section aria-labelledby="historial">
      <Card className="h-full gap-4">
        <CardHeader>
          <CardTitle>
            <h2 id="historial">Consumo por día</h2>
          </CardTitle>
          <CardDescription>Últimos días con consumo registrado (días UTC).</CardDescription>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <StateMessage
              variant="empty"
              title="Sin historial"
              description="Todavía no se ha registrado consumo de cuota."
            />
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Solicitudes usadas por día</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    Día
                  </th>
                  <th scope="col" className="py-2 pl-2 text-right font-medium">
                    Usadas / límite
                  </th>
                </tr>
              </thead>
              <tbody className="tabular">
                {history.map((day) => (
                  <tr key={day.day} className="border-b last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal">
                      {day.day}
                    </th>
                    <td className="py-2 pl-2 text-right">
                      {number(day.used)} / {number(day.limit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

function RecentRunsCard({ runs }: { runs: SyncRunSummary[] }) {
  return (
    <section aria-labelledby="ejecuciones">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle>
            <h2 id="ejecuciones">Sincronizaciones recientes</h2>
          </CardTitle>
          <CardDescription>Últimas ejecuciones de los jobs, con hora de Bogotá.</CardDescription>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <StateMessage
              variant="empty"
              title="Sin ejecuciones"
              description="Aún no se ha ejecutado ninguna sincronización."
            />
          ) : (
            <ul className="divide-y">
              {runs.map((run) => (
                <li key={run.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{SYNC_KIND_LABELS[run.kind] ?? run.kind}</span>
                    <Badge variant="outline" className={RUN_STATUS_TONE[run.status]}>
                      {SYNC_STATUS_LABELS[run.status]}
                    </Badge>
                  </div>
                  <p className="tabular text-xs text-muted-foreground">
                    {formatDateTime(run.startedAt) ?? 'Fecha no disponible'} ·{' '}
                    {number(run.requestsUsed)}{' '}
                    {run.requestsUsed === 1 ? 'solicitud' : 'solicitudes'} ·{' '}
                    {number(run.recordsUpserted)}{' '}
                    {run.recordsUpserted === 1 ? 'registro' : 'registros'}
                  </p>
                  {run.error ? (
                    <p
                      className="line-clamp-2 break-words text-xs text-muted-foreground"
                      title={run.error}
                    >
                      {run.error}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

export function ApiUsagePanelSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando el consumo de la API">
      <Skeleton className="h-48 w-full" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

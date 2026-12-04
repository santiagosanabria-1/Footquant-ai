import { Card, CardContent } from '@footquant/ui/components/card';
import { DataKindBadge } from '@footquant/ui/components/data-kind-badge';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { StateMessage } from '@footquant/ui/components/state-message';
import { dashboardOverviewSchema } from '@footquant/validation';
import { redirect } from 'next/navigation';
import { apiGet, type ApiFailure } from '@/lib/api.server';
import { FixtureList } from './fixture-list';

const FAILURE_COPY: Record<Exclude<ApiFailure, 'unauthenticated'>, { title: string; description: string }> = {
  forbidden: {
    title: 'Sin acceso a los datos deportivos',
    description: 'Tu rol no incluye el permiso para consultar partidos. Pide acceso a quien administra el espacio.',
  },
  unreachable: {
    title: 'No se pudo contactar con la API',
    description: 'La API no responde. Comprueba que esté en ejecución e inténtalo de nuevo.',
  },
  'invalid-response': {
    title: 'Respuesta inesperada',
    description: 'La API respondió con un formato que no se reconoce. No se muestran datos para no presentar información incorrecta.',
  },
  'server-error': {
    title: 'Error al cargar el panel',
    description: 'La API devolvió un error. Inténtalo de nuevo en unos minutos.',
  },
};

export async function DashboardOverview() {
  const result = await apiGet('/dashboard/overview', dashboardOverviewSchema);
  if (!result.ok) {
    if (result.reason === 'unauthenticated') redirect('/login');
    const copy = FAILURE_COPY[result.reason];
    return <StateMessage variant="error" title={copy.title} description={copy.description} />;
  }

  const overview = result.data;
  return (
    <div className="space-y-6">
      {overview.containsSynthetic ? <SyntheticNotice /> : null}

      <section aria-labelledby="totales">
        <h2 id="totales" className="sr-only">
          Datos almacenados
        </h2>
        <Card className="py-4">
          <CardContent>
            <dl className="grid grid-cols-3 divide-x">
              <Stat label="Competiciones" value={overview.totals.competitions} />
              <Stat label="Equipos" value={overview.totals.teams} />
              <Stat label="Partidos" value={overview.totals.fixtures} />
            </dl>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <FixtureList
          title="Próximos partidos"
          description={`Próximos ${overview.windowDays} días · hora de Bogotá`}
          fixtures={overview.upcoming}
          empty={{
            title: 'Sin partidos próximos',
            description: 'No hay partidos programados en los datos sincronizados para los próximos días.',
          }}
        />
        <FixtureList
          title="Resultados recientes"
          description={`Últimos ${overview.windowDays} días · hora de Bogotá`}
          fixtures={overview.recent}
          empty={{
            title: 'Sin resultados recientes',
            description: 'No hay partidos con marcador almacenado en los últimos días.',
          }}
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1 px-3 first:pl-0 last:pr-0 sm:px-6">
      <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
      <dd className="tabular text-xl font-semibold sm:text-2xl">{value.toLocaleString('es-CO')}</dd>
    </div>
  );
}

function SyntheticNotice() {
  return (
    <div
      role="note"
      className="flex flex-col gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-sm sm:flex-row sm:items-center sm:gap-3"
    >
      <DataKindBadge kind="synthetic" className="self-start sm:self-auto" />
      <p className="text-warning-strong">
        Estos datos son de demostración: equipos, competiciones y partidos ficticios. No representan
        información real; los datos reales llegarán con la integración deportiva.
      </p>
    </div>
  );
}

export function DashboardOverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Cargando el panel">
      <Skeleton className="h-20 w-full" />
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((key) => (
          <Card key={key} className="gap-4">
            <CardContent className="space-y-4">
              <Skeleton className="h-5 w-40" />
              {[0, 1, 2].map((row) => (
                <div key={row} className="space-y-2">
                  <Skeleton className="h-3 w-48" />
                  <Skeleton className="h-4 w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

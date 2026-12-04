import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DashboardOverview, DashboardOverviewSkeleton } from '@/components/dashboard/dashboard-overview';
import { SystemStatus, SystemStatusSkeleton } from '@/components/system-status';

export const metadata: Metadata = { title: 'Panel' };

export default function DashboardPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Panel</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Resumen de los datos almacenados. Las cifras indican su origen; nada se presenta como garantía.
        </p>
      </header>

      <Suspense fallback={<DashboardOverviewSkeleton />}>
        <DashboardOverview />
      </Suspense>

      <section aria-labelledby="estado" className="space-y-3">
        <h2 id="estado" className="text-base font-semibold">
          Estado del sistema
        </h2>
        <Suspense fallback={<SystemStatusSkeleton />}>
          <SystemStatus />
        </Suspense>
      </section>

      <footer className="border-t pt-4 text-xs text-muted-foreground">
        Las estimaciones estadísticas no son garantías de resultados. FootQuant AI no ofrece
        recomendaciones de apuesta.
      </footer>
    </div>
  );
}

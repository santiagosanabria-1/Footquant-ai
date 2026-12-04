import Link from 'next/link';
import { Suspense } from 'react';
import { SystemStatus, SystemStatusSkeleton } from '@/components/system-status';

export default function HomePage() {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <p className="text-sm font-medium text-primary">FootQuant AI · Fase 1</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Inteligencia estadística de fútbol
        </h1>
        <p className="max-w-prose text-muted-foreground">
          Base técnica en construcción. Los módulos de partidos, competiciones, jugadores y Model Lab
          llegarán en las siguientes fases.
        </p>
      </header>

      <section aria-labelledby="estado" className="space-y-3">
        <h2 id="estado" className="sr-only">
          Estado del sistema
        </h2>
        <Suspense fallback={<SystemStatusSkeleton />}>
          <SystemStatus />
        </Suspense>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-sm text-muted-foreground">
        <span>Las estimaciones estadísticas no son garantías de resultados.</span>
        <Link href="/sistema-diseno" className="font-medium text-info-strong underline-offset-4 hover:underline">
          Ver sistema de diseño
        </Link>
      </footer>
    </main>
  );
}

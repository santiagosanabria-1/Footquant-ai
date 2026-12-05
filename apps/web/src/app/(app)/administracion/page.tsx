import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ApiUsagePanel, ApiUsagePanelSkeleton } from '@/components/admin/api-usage-panel';

export const metadata: Metadata = { title: 'Administración' };

export default function AdministrationPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Administración</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Consumo del proveedor de datos deportivos y estado de las sincronizaciones. Las cifras son
          observadas: proceden del registro de peticiones y del contador de cuota.
        </p>
      </header>

      <Suspense fallback={<ApiUsagePanelSkeleton />}>
        <ApiUsagePanel />
      </Suspense>
    </div>
  );
}

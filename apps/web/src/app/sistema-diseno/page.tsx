import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@footquant/ui/components/badge';
import { Button } from '@footquant/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@footquant/ui/components/card';
import { DataKindBadge } from '@footquant/ui/components/data-kind-badge';
import { Separator } from '@footquant/ui/components/separator';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { StateMessage } from '@footquant/ui/components/state-message';
import { StatusIndicator } from '@footquant/ui/components/status-indicator';

export const metadata: Metadata = { title: 'Sistema de diseño' };

const PALETTE = [
  { name: 'Background', token: '--background', hex: '#F5F7FA', className: 'bg-background' },
  { name: 'Surface', token: '--card', hex: '#FFFFFF', className: 'bg-card' },
  { name: 'Texto principal', token: '--foreground', hex: '#102A43', className: 'bg-foreground' },
  { name: 'Marca', token: '--primary', hex: '#047857', className: 'bg-primary' },
  { name: 'Secundario', token: '--info', hex: '#2563EB', className: 'bg-info' },
  { name: 'Texto atenuado', token: '--muted-foreground', hex: '#5F6E82', className: 'bg-muted-foreground' },
  { name: 'Borde', token: '--border', hex: '#E2E8F0', className: 'bg-border' },
  { name: 'Aviso', token: '--warning', hex: '#D97706', className: 'bg-warning' },
  { name: 'Error', token: '--destructive', hex: '#DC2626', className: 'bg-destructive' },
] as const;

export default function DesignSystemPage() {
  return (
    <main id="contenido" className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <Link href="/" className="text-sm font-medium text-info-strong underline-offset-4 hover:underline">
          ← Inicio
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Sistema de diseño</h1>
        <p className="max-w-prose text-muted-foreground">
          Referencia viva de tokens y componentes base. Todo componente nuevo debe construirse sobre
          estas piezas.
        </p>
      </header>

      <section aria-labelledby="paleta" className="space-y-3">
        <h2 id="paleta" className="text-lg font-semibold">
          Paleta
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {PALETTE.map((color) => (
            <li key={color.token} className="overflow-hidden rounded-lg border bg-card">
              <div className={`h-12 border-b ${color.className}`} aria-hidden />
              <div className="space-y-0.5 p-2.5 text-xs">
                <p className="font-medium text-foreground">{color.name}</p>
                <p className="font-mono text-muted-foreground">{color.hex}</p>
                <p className="font-mono text-muted-foreground">{color.token}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Separator />

      <section aria-labelledby="tipos-dato" className="space-y-3">
        <h2 id="tipos-dato" className="text-lg font-semibold">
          Tipos de dato
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Toda cifra indica su origen. Los datos sintéticos de demostración siempre se rotulan.
        </p>
        <div className="flex flex-wrap gap-2">
          <DataKindBadge kind="observed" />
          <DataKindBadge kind="estimate" />
          <DataKindBadge kind="simulation" />
          <DataKindBadge kind="synthetic" />
        </div>
      </section>

      <Separator />

      <section aria-labelledby="controles" className="space-y-3">
        <h2 id="controles" className="text-lg font-semibold">
          Controles
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button>Principal</Button>
          <Button variant="outline">Secundaria</Button>
          <Button variant="secondary">Neutra</Button>
          <Button variant="ghost">Fantasma</Button>
          <Button variant="destructive">Destructiva</Button>
          <Button disabled>Deshabilitada</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Marca</Badge>
          <Badge variant="secondary">Neutra</Badge>
          <Badge variant="outline">Contorno</Badge>
          <Badge variant="destructive">Error</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <StatusIndicator status="up" />
          <StatusIndicator status="down" />
          <StatusIndicator status="unknown" />
        </div>
      </section>

      <Separator />

      <section aria-labelledby="estados" className="space-y-3">
        <h2 id="estados" className="text-lg font-semibold">
          Estados
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          <StateMessage
            variant="empty"
            title="Sin partidos hoy"
            description="No hay encuentros programados para las competiciones seguidas."
          />
          <StateMessage
            variant="insufficient"
            title="Datos insuficientes"
            description="Se necesitan al menos 10 partidos para calcular esta métrica."
          />
          <StateMessage
            variant="error"
            title="Proveedor no disponible"
            description="Se muestran los últimos datos sincronizados."
          />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Carga</CardTitle>
            <CardDescription>Skeletons con la forma del contenido final.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </CardContent>
        </Card>
      </section>
    </main>
  );
}

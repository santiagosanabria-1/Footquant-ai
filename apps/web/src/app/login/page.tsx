import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@footquant/ui/components/card';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = { title: 'Iniciar sesión' };

export default function LoginPage() {
  return (
    <main id="contenido" className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1 text-center">
          <p className="text-sm font-semibold tracking-tight text-primary">FootQuant AI</p>
          <p className="text-sm text-muted-foreground">Inteligencia estadística de fútbol</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>
              <h1 className="text-lg font-semibold">Iniciar sesión</h1>
            </CardTitle>
            <CardDescription>Usa la cuenta que te asignaron. No hay registro abierto.</CardDescription>
          </CardHeader>
          <CardContent>
            {/* useSearchParams lee la URL en el cliente: necesita un límite de Suspense. */}
            <Suspense fallback={<LoginFormSkeleton />}>
              <LoginForm />
            </Suspense>
          </CardContent>
        </Card>
        <p className="text-center text-xs text-muted-foreground">
          Las estimaciones estadísticas no son garantías de resultados.
        </p>
      </div>
    </main>
  );
}

function LoginFormSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

import { Suspense } from 'react';
import { Separator } from '@footquant/ui/components/separator';
import { SidebarTrigger } from '@footquant/ui/components/sidebar';
import { Skeleton } from '@footquant/ui/components/skeleton';
import { getCurrentUser } from '@/lib/auth.server';
import { UserMenu } from './user-menu';

export function AppHeader() {
  return (
    <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-3 sm:px-4">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 data-[orientation=vertical]:h-5" />
      <span className="text-sm font-medium text-muted-foreground">Espacio personal</span>
      <div className="ml-auto">
        {/* La sesión se lee en cada petición: va detrás de Suspense (cacheComponents). */}
        <Suspense fallback={<Skeleton className="h-9 w-9 rounded-full sm:w-36" aria-label="Cargando usuario" />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function CurrentUserMenu() {
  const user = await getCurrentUser();
  return <UserMenu user={user} />;
}

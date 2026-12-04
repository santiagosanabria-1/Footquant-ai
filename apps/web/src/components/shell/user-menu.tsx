'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Button } from '@footquant/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@footquant/ui/components/dropdown-menu';
import type { CurrentUser } from '@footquant/validation';
import { apiPost } from '@/lib/api.client';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase() || '?';
}

export function UserMenu({ user }: { user: CurrentUser }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await apiPost('/auth/logout');
      router.replace('/login');
      router.refresh();
    } catch {
      setError('No se pudo cerrar la sesión. Inténtalo de nuevo.');
      setPending(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive-strong">
          {error}
        </p>
      ) : null}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* Nombre accesible = texto visible + prefijo solo para lectores (WCAG 2.5.3). */}
          <Button variant="ghost" className="h-9 gap-2 px-2">
            <span className="sr-only">Menú de usuario:</span>
            <span
              aria-hidden
              className="flex size-7 items-center justify-center rounded-full bg-sidebar-accent text-xs font-semibold text-sidebar-accent-foreground"
            >
              {initials(user.user.displayName)}
            </span>
            <span className="sr-only max-w-40 truncate text-sm font-medium sm:not-sr-only">{user.user.displayName}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="space-y-0.5 font-normal">
            <p className="truncate text-sm font-medium">{user.user.displayName}</p>
            <p className="truncate text-xs text-muted-foreground">{user.user.email}</p>
            <p className="text-xs text-muted-foreground">
              {user.role.name} · {user.organization.name}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            onSelect={(event) => {
              event.preventDefault();
              void signOut();
            }}
          >
            <LogOut aria-hidden />
            {pending ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

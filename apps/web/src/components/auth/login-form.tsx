'use client';

import { type FormEvent, useId, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@footquant/ui/components/button';
import { Input } from '@footquant/ui/components/input';
import { Label } from '@footquant/ui/components/label';
import { currentUserSchema, loginRequestSchema } from '@footquant/validation';
import { ApiError, apiPost } from '@/lib/api.client';
import { safeNextPath } from '@/lib/safe-redirect';

type FieldErrors = Partial<Record<'email' | 'password', string>>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = loginRequestSchema.safeParse({ email: data.get('email'), password: data.get('password') });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if ((field === 'email' || field === 'password') && !errors[field]) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      setError(null);
      return;
    }

    setFieldErrors({});
    setError(null);
    setPending(true);
    try {
      currentUserSchema.parse(await apiPost('/auth/login', parsed.data));
      router.replace(safeNextPath(searchParams.get('next')));
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'No se pudo iniciar sesión. Comprueba tu conexión e inténtalo de nuevo.',
      );
      setPending(false);
    }
  }

  const emailError = `${id}-email-error`;
  const passwordError = `${id}-password-error`;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-describedby={error ? `${id}-error` : undefined}>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-email`}>Email</Label>
        <Input
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="username"
          inputMode="email"
          required
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? emailError : undefined}
        />
        {fieldErrors.email ? (
          <p id={emailError} className="text-sm text-destructive-strong">
            {fieldErrors.email}
          </p>
        ) : null}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-password`}>Contraseña</Label>
        <Input
          id={`${id}-password`}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? passwordError : undefined}
        />
        {fieldErrors.password ? (
          <p id={passwordError} className="text-sm text-destructive-strong">
            {fieldErrors.password}
          </p>
        ) : null}
      </div>
      <div aria-live="polite">
        {error ? (
          <p
            id={`${id}-error`}
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive-soft px-3 py-2 text-sm text-destructive-strong"
          >
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? 'Iniciando sesión…' : 'Iniciar sesión'}
      </Button>
    </form>
  );
}

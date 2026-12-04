import type { CurrentUser } from '@footquant/validation';

/** Identidad autenticada de una petición. */
export interface Principal {
  readonly sessionId: string;
  readonly userId: string;
  readonly email: string;
  readonly displayName: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly role: { readonly key: string; readonly name: string };
  readonly permissions: ReadonlySet<string>;
}

export function toCurrentUser(principal: Principal): CurrentUser {
  return {
    user: { id: principal.userId, email: principal.email, displayName: principal.displayName },
    organization: { id: principal.organizationId, name: principal.organizationName },
    role: principal.role,
    permissions: [...principal.permissions].sort(),
  };
}

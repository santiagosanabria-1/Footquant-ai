import { z } from 'zod';

/** Email normalizado (minúsculas, sin espacios), máximo 254 caracteres (RFC 5321). */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Máximo 254 caracteres')
  .pipe(z.email({ message: 'Email no válido' }));

/**
 * Credenciales de inicio de sesión. La política de contraseñas (longitud mínima,
 * lista de comunes) se aplica al crearlas, no al iniciar sesión.
 */
export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Introduce la contraseña').max(128, 'Máximo 128 caracteres'),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

/** Usuario autenticado tal como lo ve el cliente (sin datos sensibles). */
export const currentUserSchema = z.object({
  user: z.object({
    id: z.uuid(),
    email: z.string(),
    displayName: z.string(),
  }),
  organization: z.object({ id: z.uuid(), name: z.string() }),
  role: z.object({ key: z.string(), name: z.string() }),
  permissions: z.array(z.string()),
});
export type CurrentUser = z.infer<typeof currentUserSchema>;

export const csrfTokenResponseSchema = z.object({ csrfToken: z.string().min(32) });

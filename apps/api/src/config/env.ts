import { z } from 'zod';

/**
 * Variables de entorno de apps/api. El proceso no arranca si alguna es inválida
 * (fail fast); los mensajes nunca incluyen los valores, solo los nombres.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.url(),
    /**
     * Valor de `trust proxy` de Express: qué proxies pueden fijar X-Forwarded-For.
     * Por defecto solo loopback (el proxy de Next en local). Ver docs de Express.
     */
    TRUST_PROXY: z.string().min(1).default('loopback'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    DATABASE_URL: z
      .url()
      .refine((u) => u.startsWith('postgresql://') || u.startsWith('postgres://'), {
        message: 'debe ser una URL postgresql://',
      }),
    REDIS_URL: z.url().refine((u) => u.startsWith('redis://') || u.startsWith('rediss://'), {
      message: 'debe ser una URL redis:// o rediss://',
    }),
    ANALYTICS_ENGINE_URL: z.url(),
    ANALYTICS_ENGINE_TOKEN: z.string().min(32, 'mínimo 32 caracteres'),
    // Opcional hasta la Fase 3 (integración deportiva).
    API_FOOTBALL_KEY: z.string().optional(),
    /** Solicitudes por día del plan contratado (Free: 100). Se reconcilia con `/status`. */
    API_FOOTBALL_DAILY_LIMIT: z.coerce.number().int().min(1).default(100),
    /** Reserva de seguridad: solo los jobs de prioridad alta pueden consumirla. */
    API_FOOTBALL_QUOTA_RESERVE: z.coerce.number().int().min(0).default(15),
    /**
     * Techo propio de solicitudes por minuto. El límite real del plan no está documentado por
     * plan (❓); se baja automáticamente si `X-RateLimit-Limit` informa uno menor.
     */
    API_FOOTBALL_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).default(10),
    /**
     * Activa los jobs programados de sincronización (BullMQ). Desactivado por defecto: solo se
     * enciende con la API key configurada y las competiciones a seguir dadas de alta.
     */
    SYNC_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
  })
  .refine((env) => env.API_FOOTBALL_QUOTA_RESERVE < env.API_FOOTBALL_DAILY_LIMIT, {
    message: 'debe ser menor que API_FOOTBALL_DAILY_LIMIT',
    path: ['API_FOOTBALL_QUOTA_RESERVE'],
  });

export type Env = z.infer<typeof envSchema>;

export class InvalidEnvironmentError extends Error {
  constructor(readonly issues: ReadonlyArray<{ variable: string; message: string }>) {
    super(
      `Configuración de entorno inválida: ${issues
        .map((i) => `${i.variable} (${i.message})`)
        .join(', ')}`,
    );
    this.name = 'InvalidEnvironmentError';
  }
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  // Las variables vacías se tratan como ausentes para que apliquen los valores por defecto.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new InvalidEnvironmentError(
      result.error.issues.map((issue) => ({
        variable: issue.path.join('.') || '(raíz)',
        message: issue.message,
      })),
    );
  }
  return result.data;
}

/** Token de inyección de la configuración validada. */
export const ENV = Symbol('ENV');

/** Zona horaria de presentación (ADR-0007). Los datos llegan siempre en UTC. */
export const DISPLAY_TIME_ZONE = 'America/Bogota';
export const DISPLAY_LOCALE = 'es-CO';

const dateTimeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  timeZone: DISPLAY_TIME_ZONE,
  dateStyle: 'medium',
  timeStyle: 'short',
});

const timeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  timeZone: DISPLAY_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Formatea un instante ISO-8601 (UTC) en hora de Bogotá. Devuelve null si no es válido. */
export function formatDateTime(isoUtc: string): string | null {
  const date = new Date(isoUtc);
  return Number.isNaN(date.getTime()) ? null : dateTimeFormatter.format(date);
}

export function formatTime(isoUtc: string): string | null {
  const date = new Date(isoUtc);
  return Number.isNaN(date.getTime()) ? null : timeFormatter.format(date);
}

/** Día calendario (YYYY-MM-DD) de un instante en hora de Bogotá. */
export function bogotaCalendarDate(isoUtc: string): string | null {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DISPLAY_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
  return parts;
}

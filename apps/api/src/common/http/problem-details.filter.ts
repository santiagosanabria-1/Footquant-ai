import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ProblemDetails } from '@footquant/types';
import type { Request, Response } from 'express';

const TITLES: Partial<Record<number, string>> = {
  400: 'Solicitud inválida',
  401: 'No autenticado',
  403: 'Acceso denegado',
  404: 'Recurso no encontrado',
  409: 'Conflicto',
  422: 'Entidad no procesable',
  429: 'Demasiadas solicitudes',
  503: 'Servicio no disponible',
};

/**
 * Traduce cualquier excepción a application/problem+json (RFC 9457).
 * Los errores inesperados devuelven un 500 genérico; el detalle solo va al log.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: unknown }>();
    const res = http.getResponse<Response>();
    const requestId = typeof req.id === 'string' || typeof req.id === 'number' ? String(req.id) : undefined;

    const problem = toProblem(exception, req.originalUrl, requestId);
    if (problem.status >= 500) {
      this.logger.error({ err: exception, requestId }, 'Error no controlado');
    }

    res.status(problem.status).type('application/problem+json').send(problem);
  }
}

export function toProblem(exception: unknown, instance: string, requestId?: string): ProblemDetails {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const detail =
      typeof body === 'string'
        ? body
        : typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
          ? body.message
          : undefined;
    const errors = status < 500 ? validationErrors(body) : undefined;
    return {
      type: 'about:blank',
      title: TITLES[status] ?? exception.name,
      status,
      code: codeFor(status),
      instance,
      ...(detail !== undefined && status < 500 ? { detail } : {}),
      ...(errors ? { errors } : {}),
      ...(requestId ? { requestId } : {}),
    };
  }

  return {
    type: 'about:blank',
    title: 'Error interno',
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    instance,
    ...(requestId ? { requestId } : {}),
  };
}

/** Extrae errores de campo con forma `{ path, message }` (los genera ZodValidationPipe). */
function validationErrors(body: unknown): Array<{ path: string; message: string }> | undefined {
  if (typeof body !== 'object' || body === null || !('errors' in body) || !Array.isArray(body.errors)) {
    return undefined;
  }
  return body.errors.filter(
    (e: unknown): e is { path: string; message: string } =>
      typeof e === 'object' &&
      e !== null &&
      'path' in e &&
      typeof e.path === 'string' &&
      'message' in e &&
      typeof e.message === 'string',
  );
}

function codeFor(status: number): string {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 429:
      return 'RATE_LIMITED';
    case 503:
      return 'SERVICE_UNAVAILABLE';
    default:
      return status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR';
  }
}

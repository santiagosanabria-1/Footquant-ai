import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type {
  ApiRequestLog,
  ApiRequestLogEntry,
} from '../../application/ports/api-request-log.port.js';

const MAX_ENDPOINT = 128;
const MAX_ERROR_CODE = 64;

@Injectable()
export class PrismaApiRequestLog implements ApiRequestLog {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: ApiRequestLogEntry): Promise<void> {
    if (!/^[0-9a-f]{64}$/.test(entry.paramsHash)) {
      throw new RangeError('paramsHash debe ser SHA-256 hex (64 caracteres)');
    }
    await this.prisma.apiRequestLog.create({
      data: {
        provider: entry.provider,
        // El endpoint es una ruta sin query: los parámetros solo se guardan como hash.
        endpoint: entry.endpoint.slice(0, MAX_ENDPOINT),
        paramsHash: entry.paramsHash,
        statusCode: entry.statusCode,
        durationMs: Math.max(0, Math.round(entry.durationMs)),
        fromCache: entry.fromCache,
        quotaCost: entry.quotaCost,
        errorCode: entry.errorCode?.slice(0, MAX_ERROR_CODE) ?? null,
        requestedAt: entry.requestedAt,
      },
    });
  }
}

import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { toProblem } from './problem-details.filter.js';

describe('toProblem', () => {
  it('mapea excepciones HTTP con código estable y detalle', () => {
    const problem = toProblem(new BadRequestException('fecha inválida'), '/v1/fixtures', 'req-1');
    expect(problem).toEqual({
      type: 'about:blank',
      title: 'Solicitud inválida',
      status: 400,
      code: 'BAD_REQUEST',
      instance: '/v1/fixtures',
      detail: 'fecha inválida',
      requestId: 'req-1',
    });
  });

  it('usa títulos en español para 404', () => {
    expect(toProblem(new NotFoundException(), '/x').title).toBe('Recurso no encontrado');
  });

  it('no expone el detalle de errores 5xx', () => {
    const problem = toProblem(new ServiceUnavailableException('host interno 10.0.0.5'), '/x');
    expect(problem.status).toBe(503);
    expect(problem.detail).toBeUndefined();
  });

  it('convierte errores inesperados en 500 genérico sin filtrar el mensaje', () => {
    const problem = toProblem(new Error('password=secreto'), '/x');
    expect(problem).toMatchObject({ status: 500, code: 'INTERNAL_ERROR', title: 'Error interno' });
    expect(JSON.stringify(problem)).not.toContain('secreto');
  });
});

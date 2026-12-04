import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { resolveRequestId } from './request-id.js';

function call(header?: string) {
  const req = { headers: header === undefined ? {} : { 'x-request-id': header } } as IncomingMessage;
  const setHeader = vi.fn();
  const id = resolveRequestId(req, { setHeader } as unknown as ServerResponse);
  return { id, setHeader };
}

describe('resolveRequestId', () => {
  it('reutiliza un id entrante con formato válido', () => {
    const { id, setHeader } = call('abc-12345');
    expect(id).toBe('abc-12345');
    expect(setHeader).toHaveBeenCalledWith('x-request-id', 'abc-12345');
  });

  it('descarta ids con caracteres peligrosos y genera uno nuevo', () => {
    const { id } = call('x\n{"level":"fatal"}');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('genera un id cuando no llega ninguno', () => {
    expect(call().id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

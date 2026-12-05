import { UnrecoverableError } from 'bullmq';
import { describe, expect, it } from 'vitest';
import { SYNC_KINDS, type SyncRunResult } from '../../domain/sync.js';
import { processSyncJob, SYNC_SCHEDULES } from './sync.scheduler.js';

const ok: SyncRunResult = { status: 'succeeded', requestsUsed: 1, recordsUpserted: 2, error: null };

describe('processSyncJob', () => {
  it('ejecuta el tipo del job y devuelve el resultado', async () => {
    const kinds: string[] = [];
    const result = await processSyncJob(
      { name: 'standings' },
      { run: async (kind) => (kinds.push(kind), ok) },
    );
    expect(kinds).toEqual(['standings']);
    expect(result).toBe(ok);
  });

  it('cuota agotada no falla el job', async () => {
    const skipped = { ...ok, status: 'skipped_quota' as const };
    await expect(processSyncJob({ name: 'standings' }, { run: async () => skipped })).resolves.toBe(
      skipped,
    );
  });

  it('un fallo marca el job sin reintento de BullMQ', async () => {
    const failed = { ...ok, status: 'failed' as const, error: 'boom' };
    await expect(
      processSyncJob({ name: 'standings' }, { run: async () => failed }),
    ).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('rechaza tipos desconocidos', async () => {
    await expect(processSyncJob({ name: 'otro' }, { run: async () => ok })).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it('hay programación para cada tipo de sincronización', () => {
    expect(Object.keys(SYNC_SCHEDULES).sort()).toEqual([...SYNC_KINDS].sort());
  });
});

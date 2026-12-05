import type { SyncKind, SyncRunResult } from '../../domain/sync.js';

export const SYNC_RUN_RECORDER = Symbol('SYNC_RUN_RECORDER');

/** Persistencia de `sync_job`/`sync_run`: cada ejecución queda registrada. */
export interface SyncRunRecorder {
  start(kind: SyncKind): Promise<string>;
  finish(runId: string, result: SyncRunResult): Promise<void>;
}

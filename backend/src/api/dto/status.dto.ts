import type { SystemStatus } from '../../domain/value-objects/system-status.value-object';

/** The answer of `GET /api/status` (R8.8). */
export interface StatusResponse {
  readonly scheduler: { readonly dueCount: number; readonly lagSeconds: number };
  readonly llm: { readonly callsToday: number; readonly dailyCap: number };
}

export function toStatusResponse(status: SystemStatus): StatusResponse {
  return {
    scheduler: {
      dueCount: status.scheduler.dueCount,
      lagSeconds: status.scheduler.lagSeconds,
    },
    llm: { callsToday: status.llm.callsToday, dailyCap: status.llm.dailyCap },
  };
}

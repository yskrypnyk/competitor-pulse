/** The state of the background work (R8.8). */
export interface SystemStatus {
  readonly scheduler: {
    /** The competitors that are due (R2.2) and have no poll in progress. */
    readonly dueCount: number;
    /** The current time minus the earliest due time of those competitors. 0 if none. */
    readonly lagSeconds: number;
  };
  readonly llm: {
    /** The LLM calls of the current UTC day (R6.10). */
    readonly callsToday: number;
    readonly dailyCap: number;
  };
}

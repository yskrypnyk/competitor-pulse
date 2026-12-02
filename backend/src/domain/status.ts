/**
 * The lag of the scheduler (R8.8): the current time minus the earliest due time of the due
 * competitors, in whole seconds. It is 0 if no competitor is due (`earliestDueAt` is `null`).
 */
export function schedulerLagSeconds(now: Date, earliestDueAt: Date | null): number {
  if (earliestDueAt === null) {
    return 0;
  }
  return Math.max(0, Math.floor((now.getTime() - earliestDueAt.getTime()) / 1000));
}

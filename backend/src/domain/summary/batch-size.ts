/**
 * Refuses a batch size or a batch that this build cannot handle.
 * This build has the format for a batch size of 1 only (R6.9b, R6.14). The JSON format for a
 * larger batch (R6.15 to R6.17) is not in this build yet.
 */
export function assertSingleBatch(batchLength: number, batchSize: number): void {
  if (batchSize !== 1) {
    throw new RangeError(`A batch size of ${batchSize} is not supported. The supported size is 1.`);
  }
  if (batchLength !== 1) {
    throw new RangeError(`A batch for the size 1 has 1 snapshot, not ${batchLength}.`);
  }
}

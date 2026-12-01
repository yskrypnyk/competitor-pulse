/**
 * Waits until `condition` is true. It examines the condition every few milliseconds of real time.
 * A test uses it for the result of database or network work, whose end the fake clock cannot give.
 * It fails after `timeoutMs`.
 */
export async function waitFor(
  condition: () => boolean | Promise<boolean>,
  description = 'the condition',
  timeoutMs = 5000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await condition()) {
      return;
    }
    if (Date.now() > deadline) {
      throw new Error(`Waited ${timeoutMs} ms for ${description}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

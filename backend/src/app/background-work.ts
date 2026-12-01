/** If the background loops of the backend start with the application. */
export interface BackgroundWorkOptions {
  readonly startBackgroundWork: boolean;
}

/** Injection token for the `BackgroundWorkOptions`. */
export const BACKGROUND_WORK = Symbol('BACKGROUND_WORK');

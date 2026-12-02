/** If the background loops of the backend start with the application. */
export interface BackgroundWorkOptions {
  readonly startBackgroundWork: boolean;
}

export const BACKGROUND_WORK = Symbol('BACKGROUND_WORK');

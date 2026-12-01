import type { ErrorKind } from '../enums';

/**
 * A request that the rules of the service refuse.
 * The message is for the user of the API.
 */
export abstract class DomainError extends Error {
  abstract readonly kind: ErrorKind;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

import { ErrorKind } from './enums';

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

/** R1.5: the system already tracks the id of an add request. */
export class CompetitorAlreadyTrackedError extends DomainError {
  readonly kind = ErrorKind.CONFLICT;

  constructor() {
    super('This competitor is already tracked.');
  }
}

/** R1.19: the system does not track the id of the request. */
export class CompetitorNotFoundError extends DomainError {
  readonly kind = ErrorKind.NOT_FOUND;

  constructor() {
    super('The system does not track this competitor.');
  }
}

/** R1.4: the id of an add request is not valid. */
export class InvalidCompetitorIdError extends DomainError {
  readonly kind = ErrorKind.INVALID_INPUT;

  constructor() {
    super('The id is not valid.');
  }
}

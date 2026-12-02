import { ErrorKind } from './enums';

/** The message is for the user of the API. */
export abstract class DomainError extends Error {
  abstract readonly kind: ErrorKind;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class CompetitorAlreadyTrackedError extends DomainError {
  readonly kind = ErrorKind.CONFLICT;

  constructor() {
    super('This competitor is already tracked.');
  }
}

export class CompetitorNotFoundError extends DomainError {
  readonly kind = ErrorKind.NOT_FOUND;

  constructor() {
    super('The system does not track this competitor.');
  }
}

export class InvalidCompetitorIdError extends DomainError {
  readonly kind = ErrorKind.INVALID_INPUT;

  constructor() {
    super('The id is not valid.');
  }
}

import { ErrorKind } from '../enums';
import { DomainError } from './domain.error';

/** R1.5: the system already tracks the id of an add request. */
export class CompetitorAlreadyTrackedError extends DomainError {
  readonly kind = ErrorKind.CONFLICT;

  constructor() {
    super('This competitor is already tracked.');
  }
}

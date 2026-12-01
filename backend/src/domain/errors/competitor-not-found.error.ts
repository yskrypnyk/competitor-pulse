import { ErrorKind } from '../enums';
import { DomainError } from './domain.error';

/** R1.19: the system does not track the id of the request. */
export class CompetitorNotFoundError extends DomainError {
  readonly kind = ErrorKind.NOT_FOUND;

  constructor() {
    super('The system does not track this competitor.');
  }
}

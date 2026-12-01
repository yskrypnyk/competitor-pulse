import { ErrorKind } from '../enums';
import { DomainError } from './domain.error';

/** R1.4: the id of an add request is not valid. */
export class InvalidCompetitorIdError extends DomainError {
  readonly kind = ErrorKind.INVALID_INPUT;

  constructor() {
    super('The id is not valid.');
  }
}

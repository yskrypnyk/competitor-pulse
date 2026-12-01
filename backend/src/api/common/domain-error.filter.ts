import {
  type ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { ErrorKind } from '../../domain/enums';
import { DomainError } from '../../domain/errors/domain.error';

/** The HTTP answer of each error kind. This is the one place that maps them. */
function toHttpException(error: DomainError): HttpException {
  switch (error.kind) {
    case ErrorKind.INVALID_INPUT:
      return new BadRequestException(error.message);
    case ErrorKind.NOT_FOUND:
      return new NotFoundException(error.message);
    case ErrorKind.CONFLICT:
      return new ConflictException(error.message);
  }
}

/**
 * Turns an error of the service rules into its HTTP answer (`400`, `404` or `409`).
 * The body has the same form as the other error answers of the API:
 * `{ statusCode, error, message }`.
 */
@Catch(DomainError)
export class DomainErrorFilter extends BaseExceptionFilter {
  override catch(error: DomainError, host: ArgumentsHost): void {
    super.catch(toHttpException(error), host);
  }
}

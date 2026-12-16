/**
 * Base class for errors that travel inside a Result.
 * It does not extend Error on purpose: domain errors are values, not exceptions.
 */
export abstract class DomainError {
  abstract readonly code: string;
  readonly message: string;

  protected constructor(message: string) {
    this.message = message;
  }

  toJSON(): { code: string; message: string } {
    return { code: this.code, message: this.message };
  }
}

/** No response, timeout or 5xx. */
export class NetworkError extends DomainError {
  readonly code = 'NETWORK_ERROR';

  constructor(message = 'No se pudo conectar con el servidor. Inténtalo de nuevo.') {
    super(message);
  }
}

/** HTTP 404 or a missing resource. */
export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';

  constructor(message = 'El recurso solicitado no existe.') {
    super(message);
  }
}

/** Any failure that is not a network or not-found error. */
export class UnexpectedError extends DomainError {
  readonly code = 'UNEXPECTED_ERROR';

  constructor(message = 'Ocurrió un error inesperado.') {
    super(message);
  }
}

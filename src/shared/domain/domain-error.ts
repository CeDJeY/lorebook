/**
 * Base class for domain-specific errors. Each module defines concrete
 * subclasses (e.g. `DocumentNotFoundError`) with a stable `code`.
 *
 * Domain errors are mapped to user-visible messages by the CLI presenter.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = this.constructor.name;
  }
}

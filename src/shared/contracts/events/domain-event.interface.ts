/**
 * Shape of a domain event flowing through the event publisher. Concrete
 * event classes live in the module that owns the source aggregate, but
 * their *shape* must satisfy this interface so subscribers in other
 * modules can consume them without importing internals.
 */
export interface DomainEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> {
  readonly aggregateId: string;
  readonly eventType: string;
  readonly occurredAt: Date;
  readonly version: number;
  readonly payload: TPayload;
}

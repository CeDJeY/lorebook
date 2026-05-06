/**
 * Port for publishing cross-module events. Modules import this port via
 * the `@/shared/contracts` barrel and inject by Symbol token. The concrete
 * implementation is provided by `@/shared/infrastructure`.
 *
 * Cross-module communication MUST go through this port — no direct service
 * imports between modules. See CLAUDE.md "Architectural rules".
 */
export interface EventPublisher {
  publish<TPayload extends Record<string, unknown>>(eventName: string, payload: TPayload): Promise<void>;
}

export const EVENT_PUBLISHER = Symbol('EventPublisher');

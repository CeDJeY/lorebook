import { Injectable, Logger } from '@nestjs/common';
import { EventPublisher } from '@/shared/contracts';

/**
 * Default publisher for v1. Logs events at debug level and drops them.
 *
 * v1 has no cross-module subscribers yet, so a real fan-out is not needed.
 * The port is in place so when a module first needs to react to another
 * module's events, the seam is already there — only this implementation
 * has to grow (e.g., into an EventEmitter-backed dispatcher).
 */
@Injectable()
export class InMemoryEventPublisher implements EventPublisher {
  private readonly logger = new Logger(InMemoryEventPublisher.name);

  publish<TPayload extends Record<string, unknown>>(eventName: string, payload: TPayload): Promise<void> {
    this.logger.debug(`Event ${eventName}`, payload);
    return Promise.resolve();
  }
}

import { ulid } from 'ulid';

/** Factory for sortable, opaque domain identifiers. */
export const idFactory = (): string => ulid();

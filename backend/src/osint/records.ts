import type { CollectedObservation } from './types.js';
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Provider returned malformed records.');
  return value as Record<string, unknown>;
}
export function text(value: unknown, max = 2000): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}
export function date(value: unknown): string | undefined {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}
export function observation(
  type: string,
  value: string,
  source: string,
  entityType: string,
  entityValue: string,
  metadata: CollectedObservation['metadata'],
  sourceUrl?: string,
): CollectedObservation {
  return {
    type,
    value,
    source,
    entityType,
    entityValue,
    metadata,
    sourceUrl,
    relation: 'observed_at',
    verificationStatus: 'observed',
    collectedAt: new Date().toISOString(),
  };
}

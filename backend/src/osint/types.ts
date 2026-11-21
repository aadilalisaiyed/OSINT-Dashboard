import type { Target } from '../validation.js';
export interface CollectedObservation {
  type: string;
  value: string;
  entityType: string;
  entityValue: string;
  relation: string;
  source: string;
  sourceUrl?: string;
  verificationStatus: 'observed' | 'historical' | 'unverified';
  observedAt?: string;
  collectedAt: string;
  metadata: Record<string, string | number | boolean>;
}
export interface SourceResult {
  observations: CollectedObservation[];
  warning?: string;
}
export interface SourceAdapter {
  name: string;
  collect: (target: Target, signal: AbortSignal) => Promise<SourceResult>;
}

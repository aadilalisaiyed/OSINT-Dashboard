import { createHash } from 'node:crypto';
import type { CollectedObservation } from './types.js';
export function normalizeObservation(item: CollectedObservation): CollectedObservation {
  const normalize = [
    'domain',
    'subdomain',
    'email_domain',
    'nameserver',
    'mailserver',
  ].includes(item.entityType);
  return {
    ...item,
    entityValue: normalize
      ? item.entityValue.toLowerCase().replace(/\.$/, '')
      : item.entityValue,
    type: item.type.toUpperCase(),
  };
}
export function fingerprint(item: CollectedObservation): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        item.type,
        item.value,
        item.source,
        item.entityType,
        item.entityValue,
        item.metadata,
      ]),
    )
    .digest('hex');
}
export function deduplicate(items: CollectedObservation[]): CollectedObservation[] {
  return [
    ...new Map(
      items.map((raw) => {
        const item = normalizeObservation(raw);
        return [fingerprint(item), item];
      }),
    ).values(),
  ];
}
export function relationshipFor(item: CollectedObservation): string {
  // The adapter supplies a narrow, documented relationship; no identity inference.
  const allowed = [
    'resolves_to',
    'subdomain_of',
    'certificate_references',
    'observed_at',
    'possible_profile_match',
    'email_domain',
  ];
  return allowed.includes(item.relation) ? item.relation : 'observed_at';
}
export function classify(item: CollectedObservation) {
  const category =
    item.entityType === 'subdomain'
      ? 'Asset Discovery'
      : item.entityType === 'certificate'
        ? 'Certificate Information'
        : item.entityType === 'profile'
          ? 'Public Profile Reference'
          : 'DNS Information';
  return {
    category,
    title:
      item.entityType === 'profile'
        ? 'Possible public profile match'
        : `${item.type} observed`,
    severity: 'Informational',
    confidence: item.verificationStatus === 'unverified' ? 'Unverified' : 'Source-observed',
    description:
      item.entityType === 'profile'
        ? 'A public username matches the query. This does not verify the identity or ownership of the account.'
        : item.verificationStatus === 'historical'
          ? 'A certificate transparency record references this asset. Historical inclusion does not prove the host is currently active.'
          : 'Public DNS information was collected. Public availability alone is not a vulnerability.',
  };
}

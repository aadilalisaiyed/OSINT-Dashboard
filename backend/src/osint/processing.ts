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
        Object.fromEntries(
          Object.entries(item.metadata).sort(([left], [right]) => left.localeCompare(right)),
        ),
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
    'reported_indicator',
  ];
  return allowed.includes(item.relation) ? item.relation : 'observed_at';
}
export function classify(item: CollectedObservation) {
  if (item.entityType === 'mail_security')
    return {
      category: 'Email Security',
      title: `${item.type} configuration`,
      severity: 'Informational',
      confidence: 'Source-observed',
      description:
        'Checked public mail-domain configuration. A missing policy is not automatically a vulnerability; mailbox existence and service registration are unknown.',
    };
  if (item.entityType === 'registration')
    return {
      category: 'Domain Information',
      title: 'Public registration information',
      severity: 'Informational',
      confidence: 'Registry-reported',
      description:
        'Public RDAP data from the IANA-selected registry. Privacy-redacted registration fields are not retrieved.',
    };
  if (item.entityType === 'threat_report')
    return {
      category: 'Threat Intelligence',
      title: 'Public threat-intelligence reference',
      severity: 'Informational',
      confidence: 'Provider-reported',
      description:
        'The provider reported this domain indicator. Preserve its publication time and provider status; a historical report does not prove current compromise.',
    };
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
export interface ComparableObservation {
  id: string;
  fingerprint: string;
  type: string;
  entity: { type: string; normalizedValue: string };
}
export function compareObservation(
  item: CollectedObservation,
  baseline: ComparableObservation[] | undefined,
) {
  if (!baseline) return { changeStatus: 'baseline', previousObservationId: undefined };
  const related = baseline.filter(
    (previous) =>
      previous.type === item.type &&
      previous.entity.type === item.entityType &&
      previous.entity.normalizedValue === item.entityValue,
  );
  const exact = related.find((previous) => previous.fingerprint === fingerprint(item));
  return {
    changeStatus: exact ? 'unchanged' : related.length ? 'changed' : 'new',
    previousObservationId: (exact ?? related[0])?.id,
  };
}

import { describe, it, expect, vi } from 'vitest';
import { normalizeDomain, validateTarget } from '../src/validation.js';
import { classify, deduplicate, relationshipFor } from '../src/osint/processing.js';
import { dnsSource, parseCertificateRecords } from '../src/osint/sources.js';
import { providerJson, isPublicAddress } from '../src/osint/http.js';
import type { CollectedObservation } from '../src/osint/types.js';
export const observation: CollectedObservation = {
  type: 'a',
  value: '192.0.2.1',
  entityType: 'ip',
  entityValue: '192.0.2.1',
  relation: 'resolves_to',
  source: 'Fixture DNS (test only)',
  verificationStatus: 'observed',
  collectedAt: '2026-01-01T00:00:00Z',
  metadata: { fixture: true },
};
describe('validation and evidence processing', () => {
  it('normalizes domains and international labels', () => {
    expect(normalizeDomain('EXAMPLE.COM.')).toBe('example.com');
    expect(normalizeDomain('bücher.de')).toBe('xn--bcher-kva.de');
  });
  it.each([
    'http://example.com',
    '127.0.0.1',
    'example.com/path',
    'a.local',
    'test.internal',
    'a..com',
    '-a.com',
    'a.com:80',
  ])('rejects invalid or internal target %s', (value) =>
    expect(() => normalizeDomain(value)).toThrow(),
  );
  it('validates email without altering the case-sensitive local part', () => {
    expect(
      validateTarget({ targetType: 'email', target: 'Name@EXAMPLE.COM', authorized: true })
        .target,
    ).toBe('Name@example.com');
  });
  it('requires explicit scope confirmation', () =>
    expect(() =>
      validateTarget({ targetType: 'domain', target: 'example.com', authorized: false }),
    ).toThrow());
  it('rejects invalid usernames', () =>
    expect(() =>
      validateTarget({ targetType: 'username', target: '../../admin', authorized: true }),
    ).toThrow());
  it('preserves independent sources while removing identical observations', () => {
    expect(
      deduplicate([
        observation,
        { ...observation },
        { ...observation, source: 'Second fixture' },
      ]),
    ).toHaveLength(2);
  });
  it('restricts relationships and never attributes identity', () => {
    expect(relationshipFor({ ...observation, relation: 'same_person' })).toBe('observed_at');
    expect(relationshipFor({ ...observation, relation: 'possible_profile_match' })).toBe(
      'possible_profile_match',
    );
  });
  it('classifies public DNS as informational', () => {
    expect(classify(observation)).toMatchObject({
      category: 'DNS Information',
      severity: 'Informational',
    });
  });
  it('keeps profile matches unverified', () => {
    expect(
      classify({ ...observation, entityType: 'profile', verificationStatus: 'unverified' }),
    ).toMatchObject({ confidence: 'Unverified', severity: 'Informational' });
  });
  it('rejects arbitrary HTTP destinations before fetching', async () => {
    await expect(
      providerJson(new URL('http://127.0.0.1/'), new AbortController().signal),
    ).rejects.toThrow('not allowed');
  });
  it('handles missing DNS records independently of transport errors', async () => {
    const { Resolver } = await import('node:dns/promises');
    const mock = vi
      .spyOn(Resolver.prototype, 'resolve')
      .mockRejectedValueOnce(Object.assign(new Error(), { code: 'ENODATA' }))
      .mockRejectedValueOnce(Object.assign(new Error(), { code: 'ETIMEOUT' }));
    const target = {
      targetType: 'domain' as const,
      target: 'example.com',
      authorized: true as const,
    };
    expect(await dnsSource('A').collect(target, new AbortController().signal)).toEqual({
      observations: [],
    });
    await expect(dnsSource('A').collect(target, new AbortController().signal)).rejects.toThrow(
      'unavailable',
    );
    mock.mockRestore();
  });
  it('reports malformed CT responses instead of inventing evidence', () => {
    expect(() => parseCertificateRecords({ error: 'unavailable' }, 'example.com')).toThrow(
      'malformed',
    );
  });
  it('bounds CT names to the target domain and preserves historical timestamps', () => {
    const result = parseCertificateRecords(
      [
        {
          id: 42,
          name_value: '*.EXAMPLE.COM\napi.example.com\nevil-example.com\nexample.com.evil.org',
          entry_timestamp: '2020-01-01T00:00:00',
        },
      ],
      'example.com',
    );
    expect(
      result.observations
        .filter((item) => item.entityType === 'subdomain')
        .map((item) => item.entityValue),
    ).toEqual(['api.example.com']);
    expect(result.observations[0].observedAt).toBe('2020-01-01T00:00:00.000Z');
  });
  it.each([
    '127.0.0.1',
    '10.2.3.4',
    '169.254.169.254',
    '192.168.1.1',
    '172.16.2.1',
    '::1',
    'fc00::1',
    '::ffff:127.0.0.1',
  ])('blocks private provider address %s', (address) =>
    expect(isPublicAddress(address)).toBe(false),
  );
  it('permits public provider IPs', () => expect(isPublicAddress('1.1.1.1')).toBe(true));
});

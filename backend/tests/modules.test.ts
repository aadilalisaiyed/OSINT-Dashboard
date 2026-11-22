import { describe, it, expect, vi, afterEach } from 'vitest';
import { parseRdap, rdapBaseFor, rdapSource } from '../src/osint/rdap.js';
import { analyzeMailRecords, emailSecuritySource } from '../src/osint/emailSecurity.js';
import { parseGitlab, gitlabSource } from '../src/osint/gitlab.js';
import { parseUrlhaus, threatSource } from '../src/osint/threat.js';
import {
  compareObservation,
  fingerprint,
  normalizeObservation,
  classify,
} from '../src/osint/processing.js';
import {
  githubSource,
  dnsIntelligenceSource,
  certificateSource,
} from '../src/osint/sources.js';
import { env } from '../src/config.js';
import * as http from '../src/osint/http.js';
import { Resolver } from 'node:dns/promises';
import type { CollectedObservation } from '../src/osint/types.js';
import { parseCertSpotter } from '../src/osint/certificateFallback.js';
afterEach(() => vi.restoreAllMocks());
const target = {
  targetType: 'domain' as const,
  target: 'example.com',
  authorized: true as const,
};
const signal = () => new AbortController().signal;
const registration = {
  objectClassName: 'domain',
  ldhName: 'EXAMPLE.COM',
  status: ['active'],
  events: [{ eventAction: 'registration', eventDate: '2000-01-01T00:00:00Z' }],
  nameservers: [{ ldhName: 'NS.EXAMPLE.COM' }],
  entities: [
    { roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Example Registrar']]] },
    {
      roles: ['registrant'],
      vcardArray: ['vcard', [['fn', {}, 'text', 'Private Registrant']]],
    },
  ],
};
describe('distinct V2 modules and comparisons', () => {
  it('runs mail-security DNS collection and handles explicit null MX', async () => {
    vi.spyOn(Resolver.prototype, 'resolveTxt')
      .mockResolvedValueOnce([['v=spf1 -all']])
      .mockResolvedValueOnce([['v=DMARC1; p=reject']]);
    vi.spyOn(Resolver.prototype, 'resolveMx').mockResolvedValue([
      { exchange: '', priority: 0 },
    ]);
    const result = await emailSecuritySource.collect(target, signal());
    expect(result.observations[2].metadata.nullMx).toBe(true);
    expect(result.observations[2].value).toContain('does not accept mail');
  });
  it('uses the authorized URLhaus host query without exposing a key in observations', async () => {
    const before = env.URLHAUS_AUTH_KEY;
    env.URLHAUS_AUTH_KEY = 'fixture-key';
    try {
      const mock = vi
        .spyOn(http, 'providerJson')
        .mockResolvedValue({ query_status: 'no_results' });
      const result = await threatSource.collect(target, signal());
      expect(result.outcome).toBe('empty');
      expect(mock.mock.calls[0][2]?.body).toBe('host=example.com');
      expect(JSON.stringify(result)).not.toContain('fixture-key');
    } finally {
      env.URLHAUS_AUTH_KEY = before;
    }
  });
  it('keeps fallback certificate provenance, validity metadata, and exact hostname scope', () => {
    const result = parseCertSpotter(
      [
        {
          id: '42',
          dns_names: ['api.example.com', 'unrelated.org'],
          not_before: '2026-01-01T00:00:00Z',
        },
      ],
      'example.com',
      'https://api.certspotter.com/v1/issuances?domain=example.com',
    );
    expect(result.observations).toHaveLength(2);
    expect(result.warning).toContain('Partial');
    expect(result.observations[0].metadata.hostname).toBe('api.example.com');
    expect(result.observations[0].observedAt).toBeUndefined();
    expect(() => parseCertSpotter({}, 'example.com', '')).toThrow();
  });
  it('selects only HTTPS RDAP bootstrap registries for a matching suffix', () => {
    expect(
      rdapBaseFor({ services: [[['com'], ['https://registry.example/rdap/']]] }, 'example.com')
        .href,
    ).toBe('https://registry.example/rdap/');
    expect(() =>
      rdapBaseFor({ services: [[['com'], ['http://127.0.0.1/']]] }, 'example.com'),
    ).toThrow();
  });
  it('parses RDAP dates/status/registrar and omits registrant contacts', () => {
    const result = parseRdap(
      registration,
      'example.com',
      'https://registry.example/domain/example.com',
    );
    expect(result.observations.some((item) => item.value === 'Example Registrar')).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Private Registrant');
    expect(
      result.observations.find((item) => item.type === 'RDAP_REGISTRATION')?.observedAt,
    ).toBe('2000-01-01T00:00:00.000Z');
  });
  it('rejects mismatched and malformed RDAP records', () => {
    expect(() =>
      parseRdap({ ...registration, ldhName: 'unrelated.org' }, 'example.com', ''),
    ).toThrow();
    expect(() => parseRdap(null, 'example.com', '')).toThrow();
  });
  it('queries the IANA-selected RDAP endpoint through the pinned transport', async () => {
    const mock = vi
      .spyOn(http, 'providerJson')
      .mockResolvedValueOnce({ services: [[['com'], ['https://registry.example/rdap/']]] })
      .mockResolvedValueOnce(registration);
    expect((await rdapSource.collect(target, signal())).observations.length).toBeGreaterThan(
      0,
    );
    expect(mock.mock.calls[1][0].href).toBe(
      'https://registry.example/rdap/domain/example.com',
    );
  });
  it('reports SPF and DMARC without implying mailbox existence or vulnerability', () => {
    const result = analyzeMailRecords(
      'example.com',
      ['v=spf1 -all'],
      ['v=DMARC1; p=reject'],
      ['mx.example.com'],
    );
    expect(result.observations[0].metadata.present).toBe(true);
    expect(classify(result.observations[1]).severity).toBe('Informational');
    expect(
      analyzeMailRecords('example.com', [], [], []).observations[1].metadata.present,
    ).toBe(false);
  });
  it('does not translate DNS transport failure into an absent policy', async () => {
    vi.spyOn(Resolver.prototype, 'resolveTxt').mockRejectedValue(
      Object.assign(new Error(), { code: 'ETIMEOUT' }),
    );
    await expect(emailSecuritySource.collect(target, signal())).rejects.toThrow();
  });
  it('uses only exact GitLab matches and labels identity unverified', () => {
    const result = parseGitlab(
      [
        { username: 'sample_user', name: 'Sample', bio: 'Public biography' },
        { username: 'other' },
      ],
      'sample_user',
    );
    expect(result.observations).toHaveLength(1);
    expect(result.observations[0].verificationStatus).toBe('unverified');
    expect(result.observations[0].metadata.biography).toBe('Public biography');
    expect(parseGitlab([], 'nobody').observations).toHaveLength(0);
    expect(() => parseGitlab({}, 'sample_user')).toThrow();
  });
  it('runs the GitLab adapter through the documented username query', async () => {
    const before = env.ENABLE_GITLAB;
    env.ENABLE_GITLAB = 'true';
    try {
      const mock = vi
        .spyOn(http, 'providerJson')
        .mockResolvedValue([{ username: 'sample_user' }]);
      expect(
        (
          await gitlabSource.collect(
            { targetType: 'username', target: 'sample_user', authorized: true },
            signal(),
          )
        ).observations,
      ).toHaveLength(1);
      expect(mock.mock.calls[0][0].searchParams.get('username')).toBe('sample_user');
    } finally {
      env.ENABLE_GITLAB = before;
    }
  });
  it('retains useful GitHub public metadata without identity attribution', async () => {
    const before = env.ENABLE_GITHUB;
    env.ENABLE_GITHUB = 'true';
    try {
      vi.spyOn(http, 'providerJson').mockResolvedValue({
        login: 'sample',
        name: 'Sample',
        bio: 'Public bio',
        public_repos: 4,
        followers: 3,
      });
      const result = await githubSource.collect(
        { targetType: 'username', target: 'sample', authorized: true },
        signal(),
      );
      expect(result.observations[0].metadata).toMatchObject({
        publicRepositories: 4,
        publicFollowers: 3,
        identityVerified: false,
      });
    } finally {
      env.ENABLE_GITHUB = before;
    }
  });
  it('keeps source disabled separate from network failure', async () => {
    const before = env.ENABLE_GITHUB;
    env.ENABLE_GITHUB = 'false';
    try {
      expect((await githubSource.collect(target, signal())).outcome).toBe('disabled');
    } finally {
      env.ENABLE_GITHUB = before;
    }
    vi.spyOn(http, 'providerJson').mockRejectedValue(new Error('Provider timed out'));
    await expect(certificateSource.collect(target, signal())).rejects.toThrow('timed out');
  });
  it('groups DNS types into one module and keeps partial record failures explicit', async () => {
    vi.spyOn(Resolver.prototype, 'resolve')
      .mockResolvedValueOnce(['192.0.2.1'])
      .mockRejectedValue(Object.assign(new Error(), { code: 'ETIMEOUT' }));
    const result = await dnsIntelligenceSource.collect(target, signal());
    expect(result.observations).toHaveLength(1);
    expect(result.warning).toContain('query unavailable');
  });
  it('gates URLhaus behind a key and keeps only non-sensitive report metadata', async () => {
    const before = env.URLHAUS_AUTH_KEY;
    env.URLHAUS_AUTH_KEY = '';
    try {
      expect((await threatSource.collect(target, signal())).outcome).toBe('disabled');
    } finally {
      env.URLHAUS_AUTH_KEY = before;
    }
    const result = parseUrlhaus(
      {
        query_status: 'ok',
        urls: [
          {
            url: 'http://example.com/payload',
            urlhaus_reference: 'https://urlhaus.abuse.ch/url/42/',
            threat: 'malware_download',
            url_status: 'offline',
            date_added: '2020-01-01 00:00:00 UTC',
          },
        ],
      },
      'example.com',
    );
    expect(JSON.stringify(result)).not.toContain('payload');
    expect(result.observations[0].observedAt).toBe('2020-01-01T00:00:00.000Z');
    expect(result.observations[0].metadata.currentCompromiseVerified).toBe(false);
    expect(parseUrlhaus({ query_status: 'no_results' }, 'example.com').outcome).toBe('empty');
    expect(() => parseUrlhaus({}, 'example.com')).toThrow();
  });
  it('compares stable source evidence without inventing disappearances', () => {
    const item: CollectedObservation = normalizeObservation({
      type: 'spf',
      value: 'v=spf1 -all',
      entityType: 'mail_security',
      entityValue: 'example.com:SPF',
      relation: 'observed_at',
      source: 'Email Domain Security',
      verificationStatus: 'observed',
      collectedAt: new Date().toISOString(),
      metadata: { domain: 'example.com', check: 'SPF' },
    });
    const baseline = [
      {
        id: 'old',
        fingerprint: fingerprint(item),
        type: item.type,
        entity: { type: item.entityType, normalizedValue: item.entityValue },
      },
    ];
    expect(compareObservation(item, undefined).changeStatus).toBe('baseline');
    expect(compareObservation(item, []).changeStatus).toBe('new');
    expect(compareObservation(item, baseline).changeStatus).toBe('unchanged');
    expect(compareObservation({ ...item, value: 'v=spf1 ~all' }, baseline)).toEqual({
      changeStatus: 'changed',
      previousObservationId: 'old',
    });
    expect(fingerprint({ ...item, metadata: { check: 'SPF', domain: 'example.com' } })).toBe(
      fingerprint(item),
    );
  });
});

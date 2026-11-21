import { Resolver } from 'node:dns/promises';
import { isIP } from 'node:net';
import { env } from '../config.js';
import { normalizeDomain } from '../validation.js';
import type { Target } from '../validation.js';
import type { SourceAdapter, SourceResult, CollectedObservation } from './types.js';
import { providerJson } from './http.js';

export function dnsSource(recordType: string): SourceAdapter {
  return {
    name: `DNS ${recordType}`,
    async collect(target, signal) {
      const domain =
        target.targetType === 'email' ? target.target.split('@')[1] : target.target;
      const resolver = new Resolver({ timeout: 4000, tries: 1 });
      const cancel = () => resolver.cancel();
      signal.addEventListener('abort', cancel, { once: true });
      try {
        const answer = await resolver.resolve(domain, recordType);
        const records: unknown[] = Array.isArray(answer) ? answer : [answer];
        const observations: CollectedObservation[] = records.slice(0, 100).map((record) => {
          const value = typeof record === 'string' ? record : JSON.stringify(record);
          const obj =
            typeof record === 'object' && !Array.isArray(record)
              ? (record as Record<string, unknown>)
              : {};
          const entityValue =
            recordType === 'MX'
              ? String(obj.exchange)
              : recordType === 'TXT' && Array.isArray(record)
                ? record.join('')
                : value;
          const entityType = isIP(entityValue)
            ? 'ip'
            : recordType === 'NS'
              ? 'nameserver'
              : recordType === 'MX'
                ? 'mailserver'
                : 'dns_record';
          return {
            type: recordType,
            value: recordType === 'TXT' ? entityValue : value,
            entityType,
            entityValue,
            relation: entityType === 'ip' ? 'resolves_to' : 'observed_at',
            source: `DNS ${recordType}`,
            verificationStatus: 'observed',
            collectedAt: new Date().toISOString(),
            metadata: { query: domain, recordType },
          };
        });
        return {
          observations,
          warning:
            records.length > 100
              ? 'DNS records capped at 100; results are partial.'
              : undefined,
        };
      } catch (error) {
        if (['ENODATA', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? ''))
          return { observations: [] };
        throw new Error('DNS lookup unavailable or timed out.');
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
  };
}

export const certificateSource: SourceAdapter = {
  name: 'Certificate Transparency',
  async collect(target, signal) {
    const url = new URL('https://crt.sh/');
    url.searchParams.set('q', `%.${target.target}`);
    url.searchParams.set('output', 'json');
    return parseCertificateRecords(await providerJson(url, signal), target.target);
  },
};
export function parseCertificateRecords(result: unknown, domain: string): SourceResult {
  if (!Array.isArray(result))
    throw new Error('Provider returned malformed certificate records.');
  const observations: CollectedObservation[] = [];
  for (const row of result.slice(0, 500)) {
    if (
      !row ||
      typeof row !== 'object' ||
      typeof row.name_value !== 'string' ||
      !/^\d+$/.test(String(row.id))
    )
      continue;
    const sourceUrl = `https://crt.sh/?id=${row.id}`;
    for (const raw of row.name_value.split('\n').slice(0, 30)) {
      let hostname: string;
      try {
        hostname = normalizeDomain(raw.replace(/^\*\./, ''));
      } catch {
        continue;
      }
      if (hostname !== domain && !hostname.endsWith('.' + domain)) continue;
      const timestamp =
        typeof row.entry_timestamp === 'string'
          ? Date.parse(
              /Z$|[+-]\d\d:\d\d$/.test(row.entry_timestamp)
                ? row.entry_timestamp
                : row.entry_timestamp + 'Z',
            )
          : NaN;
      const base = {
        source: 'Certificate Transparency',
        sourceUrl,
        verificationStatus: 'historical' as const,
        collectedAt: new Date().toISOString(),
        observedAt: Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined,
        metadata: { certificateId: String(row.id), hostname },
      };
      observations.push({
        ...base,
        type: 'certificate',
        value: String(row.id),
        entityType: 'certificate',
        entityValue: String(row.id),
        relation: 'certificate_references',
      });
      if (hostname !== domain)
        observations.push({
          ...base,
          type: 'subdomain',
          value: hostname,
          entityType: 'subdomain',
          entityValue: hostname,
          relation: 'subdomain_of',
        });
      if (observations.length >= 500)
        return {
          observations,
          warning: 'Certificate observations capped at 500; results are partial.',
        };
    }
  }
  return {
    observations,
    warning:
      result.length > 500
        ? 'Certificate records capped at 500; results are partial.'
        : undefined,
  };
}
export const githubSource: SourceAdapter = {
  name: 'GitHub Public API',
  async collect(target, signal): Promise<SourceResult> {
    if (env.ENABLE_GITHUB !== 'true')
      throw new Error(
        'GitHub integration disabled. Set ENABLE_GITHUB=true to enable this permitted public API.',
      );
    const data = await providerJson(
      new URL('https://api.github.com/users/' + encodeURIComponent(target.target)),
      signal,
    );
    if (
      !data ||
      typeof data !== 'object' ||
      !('login' in data) ||
      typeof data.login !== 'string'
    )
      throw new Error('Malformed GitHub response.');
    const url = 'https://github.com/' + encodeURIComponent(data.login);
    return {
      observations: [
        {
          type: 'public_profile',
          value: url,
          entityType: 'profile',
          entityValue: url,
          relation: 'possible_profile_match',
          source: 'GitHub Public API',
          sourceUrl: url,
          verificationStatus: 'unverified',
          collectedAt: new Date().toISOString(),
          metadata: {
            platform: 'GitHub',
            matchStatus: 'Possible Match',
            identityVerified: false,
          },
        },
      ],
    };
  },
};
export function sourcesFor(target: Target): SourceAdapter[] {
  if (target.targetType === 'username') return [githubSource];
  const dns = ['A', 'AAAA', 'MX', 'NS', 'TXT', 'CNAME', 'SOA'].map(dnsSource);
  return target.targetType === 'domain' ? [...dns, certificateSource] : dns;
}

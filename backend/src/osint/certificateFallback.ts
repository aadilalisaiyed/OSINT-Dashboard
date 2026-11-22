import { providerJson } from './http.js';
import { observation, object, text } from './records.js';
import { normalizeDomain } from '../validation.js';
import type { CollectedObservation, SourceResult } from './types.js';
const cache = new Map<string, { expires: number; result: SourceResult }>();
let nextQueryAt = 0;
export function parseCertSpotter(
  raw: unknown,
  domain: string,
  sourceUrl: string,
): SourceResult {
  if (!Array.isArray(raw)) throw new Error('Cert Spotter returned malformed records.');
  const observations: CollectedObservation[] = [];
  for (const value of raw.slice(0, 100)) {
    const row = object(value);
    if (!Array.isArray(row.dns_names) || !/^\d+$/.test(String(row.id))) continue;
    for (const rawName of row.dns_names.slice(0, 30)) {
      let hostname: string;
      try {
        hostname = normalizeDomain(String(rawName).replace(/^\*\./, ''));
      } catch {
        continue;
      }
      if (hostname !== domain && !hostname.endsWith('.' + domain)) continue;
      const id = 'certspotter:' + String(row.id);
      const metadata = {
        hostname,
        certificateId: id,
        provider: 'SSLMate Cert Spotter',
        validFrom: text(row.not_before, 60),
        validUntil: text(row.not_after, 60),
      };
      observations.push({
        ...observation(
          'CERTIFICATE',
          id,
          'Certificate Transparency',
          'certificate',
          id,
          metadata,
          sourceUrl,
        ),
        verificationStatus: 'historical',
        relation: 'certificate_references',
      });
      if (hostname !== domain)
        observations.push({
          ...observation(
            'SUBDOMAIN',
            hostname,
            'Certificate Transparency',
            'subdomain',
            hostname,
            metadata,
            sourceUrl,
          ),
          verificationStatus: 'historical',
          relation: 'subdomain_of',
        });
      if (observations.length >= 500) break;
    }
    if (observations.length >= 500) break;
  }
  return {
    observations: observations.slice(0, 500),
    warning:
      'crt.sh unavailable; using the first Cert Spotter evaluation page only. Partial, non-exhaustive certificate references; not proof of active infrastructure.',
  };
}
export async function certificateFallback(
  domain: string,
  signal: AbortSignal,
): Promise<SourceResult> {
  const cached = cache.get(domain);
  if (cached && cached.expires > Date.now())
    return {
      ...cached.result,
      observations: cached.result.observations.map((item) => ({
        ...item,
        collectedAt: new Date().toISOString(),
      })),
      warning: cached.result.warning + ' Cached provider data (up to 10 minutes old).',
    };
  if (Date.now() < nextQueryAt)
    throw new Error('Certificate fallback evaluation rate limit: try again later.');
  nextQueryAt = Date.now() + 6 * 60000;
  const url = new URL('https://api.certspotter.com/v1/issuances');
  url.searchParams.set('domain', domain);
  url.searchParams.set('include_subdomains', 'true');
  url.searchParams.set('expand', 'dns_names');
  const result = parseCertSpotter(await providerJson(url, signal), domain, url.href);
  if (cache.size >= 20) cache.delete(cache.keys().next().value!);
  cache.set(domain, { expires: Date.now() + 600000, result });
  return result;
}

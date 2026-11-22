import { env } from '../config.js';
import { providerJson } from './http.js';
import { object, text, date, observation } from './records.js';
import type { SourceAdapter, SourceResult } from './types.js';
export function parseUrlhaus(raw: unknown, domain: string): SourceResult {
  const data = object(raw);
  if (data.query_status === 'no_results')
    return {
      observations: [],
      outcome: 'empty',
      message: 'No matching URLhaus reports returned. This is not a clean bill of health.',
    };
  if (data.query_status !== 'ok' || !Array.isArray(data.urls))
    throw new Error('URLhaus query unavailable or malformed.');
  const observations = [];
  for (const rawRow of data.urls.slice(0, 100)) {
    const row = object(rawRow);
    let indicator:string;
    try{indicator=new URL(text(row.url)).hostname.toLowerCase();}catch{continue;}
    if(indicator!==domain&&!indicator.endsWith('.'+domain))continue;
    const reference = text(row.urlhaus_reference);
    let url: URL;
    try {
      url = new URL(reference);
    } catch {
      continue;
    }
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'urlhaus.abuse.ch' ||
      !/^\/url\/\d+\/$/.test(url.pathname)
    )
      continue;
    // Store the report reference, never fetch or expose a clickable malware URL.
    observations.push({
      ...observation(
        'THREAT_REPORT',
        reference,
        'URLhaus',
        'threat_report',
        reference,
        {
          indicator,
          classification: text(row.threat, 100),
          providerStatus: text(row.url_status, 100),
          confidence: 'Provider-reported',
          currentCompromiseVerified: false,
        },
        reference,
      ),
      relation: 'reported_indicator',
      verificationStatus: 'historical' as const,
      observedAt: date(text(row.date_added).replace(' UTC', 'Z').replace(' ', 'T')),
    });
  }
  return {
    observations,
    warning:
      data.urls.length > 100 ? 'Report list capped at 100; results are partial.' : undefined,
  };
}
export const threatSource: SourceAdapter = {
  name: 'URLhaus',
  async collect(target, signal) {
    if (!env.URLHAUS_AUTH_KEY)
      return {
        observations: [],
        outcome: 'disabled',
        message: 'URLhaus requires an authorized Auth-Key. No threat query was sent.',
      };
    const domain = target.targetType === 'email' ? target.target.split('@')[1] : target.target;
    return parseUrlhaus(
      await providerJson(new URL('https://urlhaus-api.abuse.ch/v1/host/'), signal, {
        headers: { 'Auth-Key': env.URLHAUS_AUTH_KEY },
        body: new URLSearchParams({ host: domain }).toString(),
      }),
      domain,
    );
  },
};

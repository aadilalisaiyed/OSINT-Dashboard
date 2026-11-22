import { providerJson, ProviderError } from './http.js';
import { object, text, date, observation } from './records.js';
import type { SourceAdapter, SourceResult, CollectedObservation } from './types.js';
let bootstrapCache: { expires: number; data: unknown } | undefined;
export function rdapBaseFor(data: unknown, domain: string): URL {
  const services = object(data).services;
  if (!Array.isArray(services))
    throw new Error('IANA returned malformed RDAP bootstrap data.');
  const tld = domain.split('.').at(-1);
  for (const entry of services) {
    if (
      !Array.isArray(entry) ||
      !Array.isArray(entry[0]) ||
      !entry[0].includes(tld) ||
      !Array.isArray(entry[1])
    )
      continue;
    for (const raw of entry[1]) {
      try {
        const url = new URL(String(raw));
        if (url.protocol === 'https:' && !url.port && !url.username && !url.password) {
          if (!url.pathname.endsWith('/')) url.pathname += '/';
          return url;
        }
      } catch {
        continue;
      }
    }
  }
  throw new Error('No HTTPS RDAP registry is published by IANA for this domain suffix.');
}
export function parseRdap(raw: unknown, domain: string, url: string): SourceResult {
  const data = object(raw);
  if (data.objectClassName !== 'domain' || text(data.ldhName).toLowerCase() !== domain)
    throw new Error('Registry response did not match the queried domain.');
  const items: CollectedObservation[] = [];
  const add = (kind: string, value: string, observedAt?: string) => {
    if (value)
      items.push({
        ...observation(
          'RDAP_' + kind,
          value,
          'Domain Registration',
          'registration',
          domain + ':' + kind,
          { domain, field: kind },
          url,
        ),
        observedAt,
      });
  };
  if (Array.isArray(data.status))
    add('STATUS', data.status.filter((item) => typeof item === 'string').join(', '));
  if (Array.isArray(data.events))
    for (const event of data.events.slice(0, 20)) {
      if (!event || typeof event !== 'object') continue;
      const row = object(event);
      if (
        ![
          'registration',
          'expiration',
          'last changed',
          'transfer',
          'reregistration',
          'reinstantiation',
        ].includes(text(row.eventAction).toLowerCase())
      )
        continue;
      const time = date(row.eventDate);
      if (time) add(text(row.eventAction, 60).toUpperCase(), time, time);
    }
  if (Array.isArray(data.nameservers))
    for (const item of data.nameservers.slice(0, 30)) {
      if (item && typeof item === 'object')
        add('NAMESERVER', text(object(item).ldhName).toLowerCase());
    }
  if (Array.isArray(data.entities))
    for (const entity of data.entities.slice(0, 30)) {
      if (!entity || typeof entity !== 'object') continue;
      const row = object(entity);
      if (!Array.isArray(row.roles) || !row.roles.includes('registrar')) continue;
      const card = row.vcardArray;
      if (!Array.isArray(card) || !Array.isArray(card[1])) continue;
      for (const field of card[1])
        if (Array.isArray(field) && field[0] === 'fn') add('REGISTRAR', text(field[3]));
    }
  // Do not retain registrant vCards, addresses, contacts, or redacted personal fields.
  return { observations: items };
}
export const rdapSource: SourceAdapter = {
  name: 'Domain Registration',
  timeoutMs: 30000,
  async collect(target, signal) {
    if (!bootstrapCache || bootstrapCache.expires < Date.now()) {
      const data = await providerJson(new URL('https://data.iana.org/rdap/dns.json'), signal);
      rdapBaseFor(data, target.target);
      bootstrapCache = { data, expires: Date.now() + 86400000 };
    }
    const base = rdapBaseFor(bootstrapCache.data, target.target);
    const url = new URL('domain/' + encodeURIComponent(target.target), base);
    try {
      return parseRdap(
        await providerJson(url, signal, { rdapBase: base }),
        target.target,
        url.href,
      );
    } catch (error) {
      if (error instanceof ProviderError && error.status === 404)
        return {
          observations: [],
          outcome: 'empty',
          message:
            'No public RDAP record returned for this exact domain. Try the registered root domain.',
        };
      throw error;
    }
  },
};

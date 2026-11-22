import { Resolver } from 'node:dns/promises';
import { observation } from './records.js';
import type { SourceAdapter, SourceResult } from './types.js';
export function analyzeMailRecords(
  domain: string,
  txt: string[],
  dmarc: string[],
  mx: string[],
): SourceResult {
  const spf = txt.filter((value) => /^v=spf1(?:\s|$)/i.test(value));
  const policies = dmarc.filter((value) => /^v=DMARC1\s*;/i.test(value));
  const nullMx = mx.some((value) => value === '' || value === '.');
  const items = [
    observation(
      'SPF',
      spf.join(' | ') || 'No SPF policy returned by the checked DNS query.',
      'Email Domain Security',
      'mail_security',
      domain + ':SPF',
      { domain, present: spf.length > 0, check: 'SPF' },
    ),
    observation(
      'DMARC',
      policies.join(' | ') || 'No DMARC policy returned by the checked DNS query.',
      'Email Domain Security',
      'mail_security',
      domain + ':DMARC',
      { domain, present: policies.length > 0, check: 'DMARC' },
    ),
    observation(
      'MAIL_ROUTING',
      nullMx
        ? 'Null MX published: this domain explicitly does not accept mail.'
        : mx.join(', ') || 'No MX record returned by the checked DNS query.',
      'Email Domain Security',
      'mail_security',
      domain + ':MX',
      { domain, present: mx.length > 0, nullMx, check: 'MX' },
    ),
  ];
  return { observations: items };
}
export const emailSecuritySource: SourceAdapter = {
  name: 'Email Domain Security',
  async collect(target, signal) {
    const domain = target.targetType === 'email' ? target.target.split('@')[1] : target.target;
    const resolver = new Resolver({ timeout: 4000, tries: 1 });
    const cancel = () => resolver.cancel();
    signal.addEventListener('abort', cancel, { once: true });
    async function txt(name: string) {
      try {
        return (await resolver.resolveTxt(name)).map((parts) => parts.join(''));
      } catch (error) {
        if (['ENODATA', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? ''))
          return [];
        throw error;
      }
    }
    try {
      // Deliberately sequential: every module consumes one bounded source-worker slot.
      const records = await txt(domain);
      const dmarc = await txt('_dmarc.' + domain);
      let mx: string[] = [];
      try {
        mx = (await resolver.resolveMx(domain)).map((record) => record.exchange);
      } catch (error) {
        if (!['ENODATA', 'ENOTFOUND'].includes((error as NodeJS.ErrnoException).code ?? ''))
          throw error;
      }
      return analyzeMailRecords(domain, records, dmarc, mx);
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  },
};

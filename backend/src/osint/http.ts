import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { env } from '../config.js';

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['2001:db8::', 32],
] as const)
  blocked.addSubnet(network, prefix, 'ipv6');
export function isPublicAddress(address: string): boolean {
  // Mapped IPv4 addresses must be checked using IPv4 network rules as well.
  if (address.toLowerCase().startsWith('::ffff:')) return isPublicAddress(address.slice(7));
  const family = isIP(address);
  return family !== 0 && !blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}
export class ProviderError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
interface RequestOptions {
  // Only RDAP uses a base URL obtained from IANA's HTTPS bootstrap registry.
  rdapBase?: URL;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}
export async function providerJson(
  url: URL,
  signal: AbortSignal,
  options: RequestOptions = {},
): Promise<unknown> {
  const rdapAllowed =
    options.rdapBase?.protocol === 'https:' &&
    url.origin === options.rdapBase.origin &&
    url.pathname.startsWith(options.rdapBase.pathname + 'domain/');
  if (
    url.protocol !== 'https:' ||
    (![
      'crt.sh',
      'api.github.com',
      'gitlab.com',
      'data.iana.org',
      'urlhaus-api.abuse.ch',
      'api.certspotter.com',
    ].includes(url.hostname) &&
      !rdapAllowed) ||
    url.port ||
    url.username ||
    url.password
  )
    throw new Error('Provider is not allowed.');
  signal.throwIfAborted();
  const addresses = await lookup(url.hostname, { all: true });
  if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address)))
    throw new Error('Provider resolved to a non-public destination.');
  signal.throwIfAborted();
  // Pin the checked IP for the connection. This avoids a DNS-rebinding gap between
  // validation and fetching, while TLS still validates the provider hostname.
  const destination = addresses.find((item) => item.family === 4) ?? addresses[0];
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        signal,
        agent: false,
        family: destination.family,
        method: options.body ? 'POST' : 'GET',
        lookup: (_hostname, _options, callback) =>
          callback(null, destination.address, destination.family),
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'identity',
          'User-Agent': env.OSINT_USER_AGENT,
          ...options.headers,
          ...(options.body
            ? {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': String(Buffer.byteLength(options.body)),
              }
            : {}),
        },
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.destroy();
          reject(
            new ProviderError(
              response.statusCode ?? 502,
              `Provider returned HTTP ${response.statusCode}; no redirects are followed.`,
            ),
          );
          return;
        }
        const parts: Buffer[] = [];
        let size = 0;
        response.on('data', (part: Buffer) => {
          size += part.length;
          if (size > 2_000_000) {
            req.destroy(new Error('Provider response exceeded 2 MB limit.'));
            return;
          }
          parts.push(part);
        });
        response.on('error', reject);
        response.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown);
          } catch {
            reject(new Error('Provider returned malformed JSON.'));
          }
        });
      },
    );
    req.setTimeout(Math.min(options.timeoutMs ?? 12000, 25000), () =>
      req.destroy(new Error('Provider request timed out.')),
    );
    req.on('error', (error) =>
      reject(
        new Error(
          error.name === 'AbortError'
            ? 'Provider request was interrupted.'
            : 'Provider request unavailable or timed out.',
        ),
      ),
    );
    req.end(options.body);
  });
}

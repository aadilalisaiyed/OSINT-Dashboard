import { domainToASCII } from 'node:url';
import { isIP } from 'node:net';
import { z } from 'zod';
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export function normalizeDomain(value: string): string {
  if (/[\s/\\:@?#%]/.test(value.trim()))
    throw new ApiError(400, 'INVALID_TARGET', 'Enter a domain without a URL, path, or port.');
  const domain = domainToASCII(value.trim().replace(/\.$/, '').toLowerCase());
  const labels = domain.split('.');
  if (
    domain.length > 253 ||
    labels.length < 2 ||
    isIP(domain) ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
    !/^[a-z]{2,63}$/.test(labels.at(-1) ?? '') ||
    /\.(localhost|local|internal|test|invalid|onion|arpa)$/.test(domain)
  ) {
    throw new ApiError(
      400,
      'INVALID_TARGET',
      'Enter a public domain name, without a URL, path, or port.',
    );
  }
  return domain;
}
export const createSchema = z
  .object({
    targetType: z.enum(['domain', 'email', 'username']),
    target: z.string().trim().min(1).max(254),
    authorized: z.literal(true),
  })
  .strict();
export type Target = {
  targetType: 'domain' | 'email' | 'username';
  target: string;
  authorized: true;
};
export function validateTarget(input: unknown): Target {
  const data = createSchema.parse(input);
  if (data.targetType === 'domain') data.target = normalizeDomain(data.target);
  if (data.targetType === 'email') {
    z.string().email().max(254).parse(data.target);
    const [local, domain] = data.target.split('@');
    data.target = local + '@' + normalizeDomain(domain);
  }
  if (
    data.targetType === 'username' &&
    !/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/.test(data.target)
  )
    throw new ApiError(
      400,
      'INVALID_TARGET',
      'Use a GitHub-compatible username: 1–39 letters, digits, or internal hyphens.',
    );
  return data;
}
export const idSchema = z.string().uuid();
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(100000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

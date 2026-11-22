import { env } from '../config.js';
import { providerJson } from './http.js';
import { object, text, observation } from './records.js';
import type { SourceAdapter, SourceResult } from './types.js';
export function parseGitlab(raw: unknown, username: string): SourceResult {
  if (!Array.isArray(raw))
    throw new Error('GitLab returned malformed public-profile records.');
  const matches = raw
    .slice(0, 20)
    .filter(
      (row) =>
        row &&
        typeof row === 'object' &&
        text(object(row).username).toLowerCase() === username.toLowerCase(),
    );
  return {
    observations: matches.map((raw) => {
      const row = object(raw);
      const name = text(row.username, 100);
      const url = 'https://gitlab.com/' + encodeURIComponent(name);
      return {
        ...observation(
          'PUBLIC_PROFILE',
          url,
          'GitLab Public API',
          'profile',
          url,
          {
            platform: 'GitLab',
            username: name,
            displayName: text(row.name, 200),
            biography: text(row.bio),
            identityVerified: false,
            matchStatus: 'Possible Match',
          },
          url,
        ),
        verificationStatus: 'unverified' as const,
        relation: 'possible_profile_match',
      };
    }),
  };
}
export const gitlabSource: SourceAdapter = {
  name: 'GitLab Public API',
  async collect(target, signal) {
    if (env.ENABLE_GITLAB !== 'true')
      return {
        observations: [],
        outcome: 'disabled',
        message: 'GitLab is disabled in configuration.',
      };
    const url = new URL('https://gitlab.com/api/v4/users');
    url.searchParams.set('username', target.target);
    url.searchParams.set('per_page', '20');
    return parseGitlab(
      await providerJson(url, signal, {
        headers: env.GITLAB_TOKEN ? { 'PRIVATE-TOKEN': env.GITLAB_TOKEN } : {},
      }),
      target.target,
    );
  },
};

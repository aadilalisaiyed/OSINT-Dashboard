import { env } from '../config.js';
export function capabilities() {
  const modules = [
    {
      id: 'dns',
      name: 'DNS Intelligence',
      targets: ['domain', 'email'],
      implemented: true,
      enabled: true,
      description: 'A, AAAA, MX, NS, TXT, CNAME, SOA records; one DNS module.',
    },
    {
      id: 'certificates',
      name: 'Certificate Transparency',
      targets: ['domain'],
      implemented: true,
      enabled: true,
      description:
        'crt.sh with a bounded Cert Spotter evaluation fallback. Historical, potentially partial certificate references; availability varies.',
    },
    {
      id: 'rdap',
      name: 'Domain Registration',
      targets: ['domain'],
      implemented: true,
      enabled: true,
      description:
        'IANA-selected public RDAP registry; registrar, dates, status, nameservers; no registrant contacts.',
    },
    {
      id: 'github',
      name: 'GitHub Public API',
      targets: ['username'],
      implemented: true,
      enabled: env.ENABLE_GITHUB === 'true',
      description: 'Public profile metadata only; a match does not establish identity.',
    },
    {
      id: 'gitlab',
      name: 'GitLab Public API',
      targets: ['username'],
      implemented: true,
      enabled: env.ENABLE_GITLAB === 'true',
      description:
        'Exact public username query; authentication/availability depends on the provider. Optional token supported.',
    },
    {
      id: 'mail',
      name: 'Email Domain Security',
      targets: ['domain', 'email'],
      implemented: true,
      enabled: true,
      description:
        'SPF, DMARC, and MX configuration. No DKIM selector guessing and no mailbox-existence check.',
    },
    {
      id: 'threat',
      name: 'URLhaus',
      targets: ['domain', 'email'],
      implemented: true,
      enabled: Boolean(env.URLHAUS_AUTH_KEY),
      description:
        'Provider-reported domain indicators; requires an authorized URLHAUS_AUTH_KEY. Reports do not verify current compromise.',
    },
    {
      id: 'exposure',
      name: 'Authorized Exposure',
      targets: ['email', 'domain'],
      implemented: false,
      enabled: false,
      description:
        'Unavailable: no ownership-verified exposure API/account is configured. Account registration remains unknown.',
    },
  ];
  return {
    modules,
    domain: modules
      .filter((item) => item.enabled && item.targets.includes('domain'))
      .map((item) => item.name),
    email: modules
      .filter((item) => item.enabled && item.targets.includes('email'))
      .map((item) => item.name),
    username: {
      enabled: modules.some((item) => item.enabled && item.targets.includes('username')),
      source: 'GitHub / GitLab public APIs',
      limitation: 'Username matches never establish identity.',
    },
    access: 'Single-user local deployment; no authentication.',
  };
}

import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  Globe2,
  AtSign,
  UserRound,
  Search,
  ShieldCheck,
  Radio,
  Check,
  LoaderCircle,
} from 'lucide-react';
import { api } from '../api';
import type { ModuleCapability } from '../types';
type TargetType = 'domain' | 'email' | 'username';
const modules = {
  domain: {
    label: 'Domain',
    placeholder: 'example.com',
    icon: Globe2,
    description:
      'Discover DNS, certificates, passive hostnames, registration information, and mail-domain security configuration.',
    sources: [
      'DNS: A, AAAA, MX, NS, TXT, CNAME, SOA',
      'Certificate transparency: crt.sh public JSON',
    ],
    note: 'Certificate references may be historical. Passive discovery does not prove a host is active.',
  },
  email: {
    label: 'Email',
    placeholder: 'name@example.com',
    icon: AtSign,
    description:
      'Understand the public mail infrastructure and SPF/DMARC configuration behind an email domain.',
    sources: ['Domain extraction and syntax validation', 'Public DNS and MX records'],
    note: 'Domain-level intelligence only. No mailbox verification, account discovery, or exposure checks.',
  },
  username: {
    label: 'Username',
    placeholder: 'sample-user',
    icon: UserRound,
    description:
      'Look for exact public username matches through the configured GitHub and GitLab APIs.',
    sources: ['GitHub public profile API (opt-in)'],
    note: 'Matches remain unverified. A matching username does not establish ownership or identity.',
  },
};
export function NewInvestigation() {
  const [type, setType] = useState<TargetType>('domain');
  const [target, setTarget] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [github, setGithub] = useState<boolean>();
  const [capabilities, setCapabilities] = useState<ModuleCapability[]>([]);
  const navigate = useNavigate();
  useEffect(() => {
    api<{ username: { enabled: boolean }; modules?: ModuleCapability[] }>('/capabilities')
      .then((data) => {
        setGithub(data.username.enabled);
        setCapabilities(data.modules ?? []);
      })
      .catch(() => setGithub(undefined));
  }, []);
  const module = modules[type];
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!authorized) {
      setError('Confirm that you own this target or have permission to investigate it.');
      return;
    }
    if (!target.trim()) {
      setError('Enter a target identifier.');
      return;
    }
    if (
      type === 'domain' &&
      !/^[a-z0-9\u0080-\uffff.-]+\.[a-z\u0080-\uffff]{2,}\.?$/i.test(target.trim())
    ) {
      setError('Enter a valid domain without a URL, path, or port.');
      return;
    }
    if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError('Enter a valid email address.');
      return;
    }
    if (type === 'username' && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}$/.test(target)) {
      setError(
        'Use 1–64 letters, digits, underscores, dots, or hyphens, starting with a letter or digit.',
      );
      return;
    }
    setBusy(true);
    try {
      const item = await api<{ id: string }>('/investigations', {
        method: 'POST',
        body: JSON.stringify({ targetType: type, target: target.trim(), authorized }),
      });
      navigate('/investigations/' + item.id);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div className="eyebrow">DEFINE YOUR STARTING POINT</div>
        <h1>New investigation</h1>
        <p>Choose a target type and collect information from available public sources.</p>
      </div>
      <div className="new-grid">
        <form className="panel investigation-form" onSubmit={submit} noValidate>
          <h3>What are you investigating?</h3>
          <div className="target-selector" role="group" aria-label="Target type">
            {(Object.keys(modules) as TargetType[]).map((value) => {
              const Icon = modules[value].icon;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={type === value}
                  className={type === value ? 'selected' : ''}
                  onClick={() => {
                    setType(value);
                    setTarget('');
                    setError('');
                  }}
                >
                  <Icon size={20} />
                  {modules[value].label}
                </button>
              );
            })}
          </div>
          <p className="module-description">{module.description}</p>
          <label htmlFor="target">{module.label} identifier</label>
          <div className="input-icon">
            <Search size={18} />
            <input
              id="target"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={module.placeholder}
              autoComplete="off"
              maxLength={254}
              aria-describedby="target-note"
              aria-invalid={Boolean(error)}
            />
          </div>
          <p className="input-help" id="target-note">
            {module.note}
          </p>
          <label className="authorization">
            <input
              type="checkbox"
              checked={authorized}
              onChange={(e) => setAuthorized(e.target.checked)}
            />
            <span>
              I own this target or have permission to investigate it. I understand collection
              is limited to permitted public sources.
            </span>
          </label>
          {error && (
            <div className="inline-error" role="alert">
              {error}
            </div>
          )}
          <button
            type="submit"
            className="button"
            disabled={busy || (type === 'username' && github !== true)}
          >
            {busy ? <LoaderCircle size={17} className="spin" /> : <Search size={17} />}{' '}
            {busy ? 'Creating investigation…' : 'Start investigation'}
          </button>
        </form>
        <div>
          <section className="panel source-panel">
            <div className="eyebrow">
              <Radio size={15} /> AVAILABLE COLLECTION
            </div>
            <h3>Know your sources.</h3>
            {capabilities.length
              ? capabilities
                  .filter((item) => item.targets.includes(type))
                  .map((item) => (
                    <div className="source-item" key={item.id}>
                      <Check size={16} />
                      <div>
                        <strong>
                          {item.name} ·{' '}
                          {item.enabled
                            ? 'Enabled'
                            : item.implemented
                              ? 'Not enabled'
                              : 'Unavailable'}
                        </strong>
                        <p className="input-help">{item.description}</p>
                      </div>
                    </div>
                  ))
              : module.sources.map((source) => (
                  <div className="source-item" key={source}>
                    <Check size={16} />
                    <span>{source}</span>
                  </div>
                ))}
            {type === 'username' && (
              <div className="source-notice">
                {github === true
                  ? 'Public profile collection is enabled. A matching username remains an unverified identity association.'
                  : github === false
                    ? 'Profile collection is disabled. Enable GitHub or GitLab in the backend configuration.'
                    : 'Source availability could not be verified. Check your API connection.'}
              </div>
            )}
            <p className="source-notice">
              Sources can be unavailable or return no records. Each source’s actual outcome is
              recorded.
            </p>
          </section>
          <div className="privacy-note">
            <ShieldCheck size={24} />
            <div>
              <h4>A focused research scope</h4>
              <p>
                No brute-force discovery, private mailbox access, or intrusive account
                enumeration.
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

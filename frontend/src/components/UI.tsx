import { Link } from 'react-router';
import {
  Activity,
  Layers,
  Link2,
  ShieldCheck,
  Telescope,
  LoaderCircle,
  AlertCircle,
  Fingerprint,
} from 'lucide-react';
import type { ReactNode } from 'react';
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="logo" aria-label="AtlasOSINT home">
      <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="m18 3 5 9h-4l-1-2-4 7h10l8 14H20l-2-4h7l-5-9-5 9h-9l4-7H5L0 31h13l5-9"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span>
          Atlas<span className="word-light">OSINT</span>
        </span>
      )}
    </Link>
  );
}
export function Status({ value }: { value: string }) {
  return (
    <span className={'status status-' + value.toLowerCase().replaceAll(' ', '-')}>
      {value.replaceAll('_', ' ')}
    </span>
  );
}
export function Loading() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" />
      <h3>Loading workspace</h3>
      <p>Retrieving your investigation data.</p>
    </div>
  );
}
export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle />
      <div>
        <h3>Unable to load data</h3>
        <p>{message}</p>
        {retry && (
          <button className="button secondary" onClick={retry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
export function Empty({
  title = 'Your next discovery starts here',
  description = 'Start an investigation to collect and explore public-source intelligence.',
  action = true,
}: {
  title?: string;
  description?: string;
  action?: boolean;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Telescope size={32} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && (
        <Link className="button" to="/investigations/new">
          New investigation
        </Link>
      )}
    </div>
  );
}
export function StatCards({
  values,
  labels = ['Investigations', 'Entities', 'Observations', 'Findings'],
}: {
  values: number[];
  labels?: string[];
}) {
  const icons = [Fingerprint, Layers, Activity, ShieldCheck];
  return (
    <div className="stats-grid">
      {labels.map((label, index) => {
        const Icon = icons[index] ?? Link2;
        return (
          <div className="stat-card glass-panel" key={label}>
            <Icon size={22} />
            <div className="stat-value">{values[index].toLocaleString()}</div>
            <span>{label}</span>
          </div>
        );
      })}
    </div>
  );
}
export function Panel({
  title,
  children,
  aside,
  className = '',
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <section className={'panel glass-panel ' + className}>
      <div className="panel-heading">
        <h3>{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}
export function DateText({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
}

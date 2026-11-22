import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  Download,
  RotateCw,
  Trash2,
  ChevronLeft,
  Globe2,
  Search,
  X,
  ExternalLink,
  LoaderCircle,
} from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '../api';
import type { InvestigationDetail, Observation, SourceExecution } from '../types';
import {
  DateText,
  Empty,
  ErrorState,
  Loading,
  Panel,
  StatCards,
  Status,
} from '../components/UI';
const GraphViewer = lazy(() =>
  import('../components/GraphViewer').then((module) => ({ default: module.GraphViewer })),
);
const tabs = ['Overview', 'Graph', 'Timeline', 'Findings', 'Evidence'];
export function InvestigationPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab') ?? 'Overview';
  const tab = tabs.includes(rawTab) ? rawTab : 'Overview';
  const [data, setData] = useState<InvestigationDetail>();
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const modal = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    let progress = '';
    function progressKey(status: string, sources: SourceExecution[]) {
      return (
        status +
        '|' +
        sources
          .map((source) => source.id + ':' + source.status)
          .sort()
          .join('|')
      );
    }
    async function poll() {
      try {
        const status = await api<{ status: string; sources: SourceExecution[] }>(
          '/investigations/' + id + '/status',
        );
        if (!alive) return;
        if (progressKey(status.status, status.sources) !== progress) await load();
        else timer = setTimeout(poll, 1800);
      } catch (error) {
        if (alive) setError((error as Error).message);
      }
    }
    async function load() {
      try {
        const item = await api<InvestigationDetail>('/investigations/' + id);
        if (!alive) return;
        setData(item);
        setError('');
        progress = progressKey(item.status, item.scans[0]?.sources ?? []);
        if (['queued', 'running'].includes(item.status)) timer = setTimeout(poll, 1800);
      } catch (error) {
        if (alive) setError((error as Error).message);
      }
    }
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [id, version]);
  function evidence(observationId: string) {
    setParams({ tab: 'Evidence', evidence: observationId });
  }
  async function rescan() {
    setBusy(true);
    setActionError('');
    try {
      await api('/investigations/' + id + '/scan', { method: 'POST' });
      setVersion((value) => value + 1);
    } catch (error) {
      setActionError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setActionError('');
    try {
      await api('/investigations/' + id, { method: 'DELETE' });
      modal.current?.close();
      navigate('/investigations');
    } catch (error) {
      setActionError((error as Error).message);
      modal.current?.close();
    } finally {
      setBusy(false);
    }
  }
  if (error)
    return <ErrorState message={error} retry={() => setVersion((value) => value + 1)} />;
  if (!data) return <Loading />;
  const running = ['queued', 'running'].includes(data.status);
  const scan = data.scans[0];
  const complete =
    scan?.sources.filter((source) => !['queued', 'running'].includes(source.status)).length ??
    0;
  return (
    <>
      <Link className="back-link" to="/investigations">
        <ChevronLeft size={16} />
        All investigations
      </Link>
      <div className="investigation-heading">
        <div className="investigation-title">
          <div className="target-emblem">
            <Globe2 />
          </div>
          <div>
            <div className="title-row">
              <h1 className="break-anywhere">{data.target}</h1>
              <Status value={data.status} />
            </div>
            <p>
              <span className="capitalize">{data.targetType}</span> investigation · Created{' '}
              <DateText value={data.createdAt} />
            </p>
          </div>
        </div>
        <div className="action-buttons">
          <button
            className="button secondary small"
            onClick={rescan}
            disabled={busy || running}
          >
            <RotateCw size={15} />
            Rescan
          </button>
          <a
            className="button secondary small"
            href={'/api/investigations/' + id + '/export'}
            download
          >
            <Download size={15} />
            Export JSON
          </a>
          <button
            className="icon-button danger"
            aria-label="Delete investigation"
            title="Delete investigation"
            disabled={running || busy}
            onClick={() => modal.current?.showModal()}
          >
            <Trash2 size={17} />
          </button>
        </div>
      </div>
      {actionError && (
        <div className="inline-error" role="alert">
          {actionError}
        </div>
      )}
      {running && (
        <div className="scan-progress" role="status">
          <LoaderCircle size={18} className="spin" />
          <div>
            <strong>Collecting public intelligence</strong>
            <p>
              {complete} of {scan?.sources.length ?? 0} sources finished. Results update
              automatically.
            </p>
          </div>
          <progress value={complete} max={scan?.sources.length || 1} />
        </div>
      )}
      <nav className="workspace-tabs" aria-label="Investigation views">
        {tabs.map((value) => (
          <button
            key={value}
            aria-current={tab === value ? 'page' : undefined}
            className={tab === value ? 'active' : ''}
            onClick={() => setParams({ tab: value })}
          >
            {value}
          </button>
        ))}
      </nav>
      <StatCards
        labels={['Entities', 'Observations', 'Relationships', 'Findings']}
        values={[
          data.entities.length,
          data.observations.length,
          data.relationships.length,
          data.findings.length,
        ]}
      />
      <p className="count-note">
        Unique entities, connections, and entity-category findings across all scans.
        Observations preserve source evidence per scan.
      </p>
      {tab === 'Overview' && <Overview data={data} onEvidence={evidence} />}{' '}
      {tab === 'Graph' && (
        <Panel title="Relationship graph">
          <Suspense fallback={<Loading />}>
            <GraphViewer data={data} onEvidence={evidence} />
          </Suspense>
        </Panel>
      )}{' '}
      {tab === 'Timeline' && <Timeline data={data} onEvidence={evidence} />}{' '}
      {tab === 'Findings' && <Findings data={data} onEvidence={evidence} />}{' '}
      {tab === 'Evidence' && (
        <Evidence
          data={data}
          selected={params.get('evidence') ?? ''}
          onClear={() => setParams({ tab: 'Evidence' })}
        />
      )}
      <dialog ref={modal} className="delete-dialog">
        <form method="dialog">
          <div className="dialog-icon">
            <Trash2 />
          </div>
          <h2>Delete this investigation?</h2>
          <p>
            This permanently deletes {data.target}, all scans, observations, relationships, and
            findings.
          </p>
          <div className="dialog-actions">
            <button className="button secondary" autoFocus>
              Cancel
            </button>
            <button className="button" type="button" onClick={remove} disabled={busy}>
              {busy ? 'Deleting…' : 'Delete investigation'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function Overview({
  data,
  onEvidence,
}: {
  data: InvestigationDetail;
  onEvidence: (id: string) => void;
}) {
  const scan = data.scans[0];
  const distribution = Object.entries(
    data.entities.reduce<Record<string, number>>(
      (counts, entity) => ({ ...counts, [entity.type]: (counts[entity.type] ?? 0) + 1 }),
      {},
    ),
  ).map(([name, value]) => ({ name, value }));
  const colors = ['#ff233e', '#ad1a30', '#e25b6e', '#6f3342', '#c9a3ad', '#7f7f91'];
  return (
    <>
      {data.comparison && (
        <Panel
          title="Changes and scan history"
          aside={<span className="muted">Manual rescans only</span>}
        >
          <div className="panel-pad">
            <p>
              {data.comparison.comparedSources
                ? `${data.comparison.newObservations} new observations · ${data.comparison.changedObservations} changed · ${data.comparison.unchangedObservations} unchanged · ${data.comparison.newEntities} newly discovered entities`
                : 'Baseline scan: run a rescan to compare successful module results.'}
            </p>
            <p className="input-help">{data.comparison.notice}</p>
            <div className="scan-history">
              {data.scans.map((run) => (
                <details key={run.id}>
                  <summary>
                    <DateText value={run.startedAt} /> · {run.status} · {run.id.slice(0, 8)}
                  </summary>
                  {run.sources.map((source) => (
                    <p key={source.id}>
                      {source.sourceName}:{' '}
                      {source.status === 'partial'
                        ? 'partial'
                        : (source.outcome ?? source.status)}
                      {source.baselineScanId
                        ? ` · compared with ${source.baselineScanId.slice(0, 8)}`
                        : ''}
                    </p>
                  ))}
                </details>
              ))}
            </div>
          </div>
        </Panel>
      )}
      <div className="overview-grid">
        <Panel title="Target information">
          <dl className="target-info">
            <dt>Identifier</dt>
            <dd className="mono break-anywhere">{data.target}</dd>
            <dt>Type</dt>
            <dd className="capitalize">{data.targetType}</dd>
            <dt>Status</dt>
            <dd>
              <Status value={data.status} />
            </dd>
            <dt>Created</dt>
            <dd>
              <DateText value={data.createdAt} />
            </dd>
            <dt>Last updated</dt>
            <dd>
              <DateText value={data.updatedAt} />
            </dd>
            <dt>Last scan</dt>
            <dd>{scan ? <DateText value={scan.startedAt} /> : 'Not started'}</dd>
            <dt>Scan history</dt>
            <dd>
              {data.scans.length} execution{data.scans.length === 1 ? '' : 's'} preserved
            </dd>
          </dl>
        </Panel>
        <Panel title="Entity distribution">
          {distribution.length ? (
            <div className="distribution">
              <div className="donut">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={distribution}
                      innerRadius={62}
                      outerRadius={88}
                      dataKey="value"
                      stroke="#111115"
                      strokeWidth={2}
                    >
                      {distribution.map((item, index) => (
                        <Cell key={item.name} fill={colors[index % colors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: '#18181e',
                        borderColor: '#29292f',
                        color: '#f3f3f5',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <strong>{data.entities.length}</strong>
                  <span>Entities</span>
                </div>
              </div>
              <div className="chart-legend">
                {distribution.map((item, index) => (
                  <div key={item.name}>
                    <i style={{ background: colors[index % colors.length] }} />
                    <span>{item.name.replaceAll('_', ' ')}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <Empty
              title="Awaiting discoveries"
              description="Entity categories will appear as source observations arrive."
              action={false}
            />
          )}
        </Panel>
      </div>
      <Panel title="Source execution" aside={<span className="muted">Latest scan</span>}>
        {scan ? (
          <div className="sources-grid">
            {scan.sources.map((source) => (
              <div className="source-result" key={source.id}>
                <div>
                  <strong>{source.sourceName}</strong>
                  <Status
                    value={
                      source.status === 'partial'
                        ? 'partial'
                        : (source.outcome ?? source.status)
                    }
                  />
                </div>
                <p>
                  {source.errorMessage ??
                    (source.status === 'completed'
                      ? 'Source query completed.'
                      : source.status === 'running'
                        ? 'Collecting public records…'
                        : 'Waiting for execution.')}
                </p>
                {source.completedAt && (
                  <p>
                    Last checked <DateText value={source.completedAt} />
                  </p>
                )}
                {source.changeSummary && source.baselineScanId && (
                  <p>
                    {source.changeSummary.new ?? 0} new · {source.changeSummary.changed ?? 0}{' '}
                    changed · {source.changeSummary.unchanged ?? 0} unchanged
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="panel-pad">No scan has started.</p>
        )}
      </Panel>
      <Panel
        title="Recent observations"
        aside={<span className="muted">Latest 8 across all scans</span>}
      >
        {data.observations.length ? (
          <div className="observation-list">
            {data.observations.slice(0, 8).map((item) => (
              <button key={item.id} onClick={() => onEvidence(item.id)}>
                <div>
                  <span className="status">{item.type}</span>
                  {item.changeStatus && <Status value={item.changeStatus} />}
                  <span className="mono break-anywhere">{item.value}</span>
                </div>
                <span>
                  {item.source} · <DateText value={item.collectedAt} />
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty
            title="No evidence collected yet"
            description="Check source outcomes above for availability and collection status."
            action={false}
          />
        )}
      </Panel>
    </>
  );
}

function Timeline({
  data,
  onEvidence,
}: {
  data: InvestigationDetail;
  onEvidence: (id: string) => void;
}) {
  const [filter, setFilter] = useState('');
  const events = data.events.filter((event) => !filter || event.type === filter);
  return (
    <Panel
      title="Investigation timeline"
      aside={
        <select
          aria-label="Filter timeline"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="">All event types</option>
          {[...new Set(data.events.map((event) => event.type))].map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
      }
    >
      <div className="timeline">
        {events.map((event) => (
          <article key={event.id}>
            <span className="timeline-dot" />
            <div className="timeline-heading">
              <h4>{event.title}</h4>
              <span className="status">{event.type}</span>
            </div>
            <p className="break-anywhere">{event.description}</p>
            <div className="timeline-meta">
              <DateText value={event.eventTime} />
              {event.source && <span>{event.source}</span>}
              {event.observationId && (
                <button className="text-link" onClick={() => onEvidence(event.observationId!)}>
                  View evidence
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!events.length && (
        <Empty
          title="No matching events"
          description="Choose a different event type."
          action={false}
        />
      )}
    </Panel>
  );
}
function Findings({
  data,
  onEvidence,
}: {
  data: InvestigationDetail;
  onEvidence: (id: string) => void;
}) {
  return (
    <Panel
      title="Classified findings"
      aside={<span className="muted">Transparent, informational rules</span>}
    >
      {data.findings.length ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Finding / reasoning</th>
                <th>Category</th>
                <th>Severity</th>
                <th>Confidence</th>
                <th>Status</th>
                <th>Evidence</th>
              </tr>
            </thead>
            <tbody>
              {data.findings.map((finding) => (
                <tr key={finding.id}>
                  <td>
                    <strong>{finding.title}</strong>
                    <p className="finding-reason">{finding.description}</p>
                  </td>
                  <td>{finding.category}</td>
                  <td>
                    <Status value={finding.severity} />
                  </td>
                  <td>{finding.confidence}</td>
                  <td>{finding.status}</td>
                  <td>
                    {finding.evidence.map((link) => (
                      <button
                        key={link.observationId}
                        className="evidence-link"
                        onClick={() => onEvidence(link.observationId)}
                      >
                        {data.observations.find((item) => item.id === link.observationId)
                          ?.source ?? 'Evidence'}{' '}
                        · {link.observationId.slice(0, 8)}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title="No classified findings"
          description="Findings are created only when collected observations support a classification rule."
          action={false}
        />
      )}
    </Panel>
  );
}
function SafeSourceLink({ url }: { url?: string }) {
  if (!url) return <span className="muted">Native DNS resolver</span>;
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== 'https:' ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      !/^[a-z0-9.-]+$/i.test(parsed.hostname)
    )
      return <span className="muted">Reference unavailable</span>;
  } catch {
    return null;
  }
  return (
    <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">
      Source <ExternalLink size={12} />
    </a>
  );
}
function Evidence({
  data,
  selected,
  onClear,
}: {
  data: InvestigationDetail;
  selected: string;
  onClear: () => void;
}) {
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [type, setType] = useState('');
  const [verification, setVerification] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: Observation[]; total: number }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      const query = new URLSearchParams({
        page: String(page),
        limit: '25',
        ...(search ? { search } : {}),
        ...(source ? { source } : {}),
        ...(type ? { type } : {}),
        ...(verification ? { verificationStatus: verification } : {}),
      });
      api<{ items: Observation[]; total: number }>(
        `/investigations/${data.id}/observations?${query}`,
      )
        .then((result) => {
          if (live) {
            setResult(result);
            setError('');
          }
        })
        .catch((error) => {
          if (live) setError(error.message);
        });
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [data.id, data.observations.length, search, source, type, verification, page]);
  const selectedItem = data.observations.find((item) => item.id === selected);
  return (
    <Panel
      title="Evidence explorer"
      aside={<span className="muted">Original provenance, preserved</span>}
    >
      <div className="evidence-filters">
        <div className="input-icon">
          <Search size={16} />
          <input
            aria-label="Search evidence"
            placeholder="Search observations…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        {[
          {
            label: 'Source',
            value: source,
            set: setSource,
            options: [...new Set(data.observations.map((item) => item.source))],
          },
          {
            label: 'Type',
            value: type,
            set: setType,
            options: [...new Set(data.observations.map((item) => item.type))],
          },
          {
            label: 'Verification',
            value: verification,
            set: setVerification,
            options: ['observed', 'historical', 'unverified'],
          },
        ].map((filter) => (
          <select
            key={filter.label}
            aria-label={'Filter ' + filter.label}
            value={filter.value}
            onChange={(event) => {
              filter.set(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All {filter.label.toLowerCase()}s</option>
            {filter.options.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        ))}
      </div>
      {selectedItem && (
        <div className="selected-evidence">
          <button
            className="icon-button"
            onClick={onClear}
            aria-label="Close evidence details"
          >
            <X size={17} />
          </button>
          <div className="eyebrow">EVIDENCE REFERENCE · {selectedItem.id.slice(0, 8)}</div>
          <h4 className="break-anywhere">{selectedItem.value}</h4>
          <p>
            {selectedItem.source} · <Status value={selectedItem.verificationStatus} />
          </p>
          <p>
            Collected <DateText value={selectedItem.collectedAt} />
            {selectedItem.observedAt && (
              <>
                {' '}
                · Original source event <DateText value={selectedItem.observedAt} />
              </>
            )}
          </p>
          <SafeSourceLink url={selectedItem.sourceUrl} />
          <pre>{JSON.stringify(selectedItem.metadata, null, 2)}</pre>
        </div>
      )}
      {error ? (
        <ErrorState message={error} />
      ) : !result ? (
        <Loading />
      ) : result.items.length ? (
        <>
          <div className="table-scroll">
            <table className="evidence-table">
              <thead>
                <tr>
                  <th>Observation / value</th>
                  <th>Source</th>
                  <th>Collected</th>
                  <th>Verification</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {result.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span className="status">{item.type}</span>
                      {item.changeStatus && <Status value={item.changeStatus} />}
                      <p className="mono break-anywhere">{item.value}</p>
                      <span className="small-muted">Scan {item.scanRunId.slice(0, 8)}</span>
                      {item.previousObservationId && (
                        <p className="small-muted">
                          Previous evidence {item.previousObservationId.slice(0, 8)}
                        </p>
                      )}
                    </td>
                    <td>{item.source}</td>
                    <td>
                      <DateText value={item.collectedAt} />
                      {item.observedAt && (
                        <p className="small-muted">
                          Source event: <DateText value={item.observedAt} />
                        </p>
                      )}
                    </td>
                    <td>
                      <Status value={item.verificationStatus} />
                    </td>
                    <td>
                      <SafeSourceLink url={item.sourceUrl} />
                      <details>
                        <summary>Metadata</summary>
                        <pre>{JSON.stringify(item.metadata, null, 2)}</pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <button
              className="button secondary small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>
              {result.total} observations · Page {page}
            </span>
            <button
              className="button secondary small"
              disabled={page * 25 >= result.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      ) : (
        <Empty
          title="No matching evidence"
          description="Adjust your filters or inspect source outcomes in Overview."
          action={false}
        />
      )}
    </Panel>
  );
}

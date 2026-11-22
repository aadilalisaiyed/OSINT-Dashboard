import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Globe2, AtSign, UserRound, FolderSearch } from 'lucide-react';
import { api } from '../api';
import type { Investigation, Summary } from '../types';
import {
  DateText,
  Empty,
  ErrorState,
  Loading,
  Panel,
  StatCards,
  Status,
} from '../components/UI';
export function InvestigationTable({ items }: { items: Investigation[] }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Target</th>
            <th>Type</th>
            <th>Status</th>
            <th>Created</th>
            <th>Last updated</th>
            <th>
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const Icon =
              item.targetType === 'domain'
                ? Globe2
                : item.targetType === 'email'
                  ? AtSign
                  : UserRound;
            return (
              <tr key={item.id}>
                <td>
                  <Link className="target-link" to={'/investigations/' + item.id}>
                    <Icon size={16} />
                    <span className="mono">{item.target}</span>
                  </Link>
                </td>
                <td className="capitalize">{item.targetType}</td>
                <td>
                  <Status value={item.status} />
                </td>
                <td>
                  <DateText value={item.createdAt} />
                </td>
                <td>
                  <DateText value={item.updatedAt} />
                </td>
                <td>
                  <Link className="text-link" to={'/investigations/' + item.id}>
                    Open
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function Dashboard() {
  const [data, setData] = useState<Summary>();
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    api<Summary>('/dashboard/summary')
      .then((data) => {
        if (live) {
          setData(data);
          setError('');
        }
      })
      .catch((error) => {
        if (live) setError(error.message);
      });
    return () => {
      live = false;
    };
  }, [reload]);
  return (
    <>
      <div className="page-heading">
        <div className="eyebrow">YOUR WORKSPACE, AT A GLANCE</div>
        <h1>Investigation overview</h1>
        <p>Monitor investigations, discovered entities, and intelligence findings.</p>
      </div>
      {error ? (
        <ErrorState message={error} retry={() => setReload(reload + 1)} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <StatCards
            values={[data.investigations, data.entities, data.observations, data.findings]}
          />
          <Panel
            title="Recent investigations"
            aside={
              <Link className="text-link" to="/investigations">
                View all
              </Link>
            }
          >
            {data.recent.length ? <InvestigationTable items={data.recent} /> : <Empty />}
          </Panel>
          {Boolean(data.sourceStatuses?.length) && (
            <Panel title="Recorded source outcomes">
              <div className="sources-grid">
                {data.sourceStatuses?.map((source, index) => (
                  <div className="source-result" key={index}>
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
                    <p>{source._count._all} recorded executions</p>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          <div className="dashboard-bottom">
            <Panel title="A clear chain of evidence">
              <div className="info-block">
                <FolderSearch />
                <p>
                  Every observation retains its source, collection time, and scan reference.
                  Graph connections are backed by recorded evidence.
                </p>
              </div>
            </Panel>
            <Panel title="Research with context">
              <div className="info-block">
                <Globe2 />
                <p>
                  Public data is a starting point. DNS records and certificates are
                  informational; a username match does not establish identity.
                </p>
              </div>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
export function Investigations() {
  const [items, setItems] = useState<Investigation[]>();
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    let live = true;
    api<{ items: Investigation[]; total: number }>(`/investigations?page=${page}`)
      .then((data) => {
        if (live) {
          setItems(data.items);
          setTotal(data.total);
          setError('');
        }
      })
      .catch((error) => {
        if (live) setError(error.message);
      });
    return () => {
      live = false;
    };
  }, [page]);
  return (
    <>
      <div className="page-heading">
        <div className="eyebrow">RESEARCH ARCHIVE</div>
        <h1>Investigations</h1>
        <p>Your targets, evidence, and findings. Ready to revisit.</p>
      </div>
      {error ? (
        <ErrorState message={error} />
      ) : !items ? (
        <Loading />
      ) : (
        <Panel title={`All investigations (${total})`}>
          {items.length ? (
            <>
              <InvestigationTable items={items} />
              <div className="pagination">
                <button
                  className="button secondary small"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {Math.max(1, Math.ceil(total / 25))}
                </span>
                <button
                  className="button secondary small"
                  disabled={page * 25 >= total}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </>
          ) : (
            <Empty />
          )}
        </Panel>
      )}
    </>
  );
}

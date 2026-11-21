import { useEffect, useRef, useState } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import { Plus, Minus, Maximize, RotateCcw, Network } from 'lucide-react';
import type { InvestigationDetail } from '../types';
import { DateText, Empty } from './UI';
export function GraphViewer({
  data,
  onEvidence,
}: {
  data: InvestigationDetail;
  onEvidence: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const graph = useRef<Core | undefined>(undefined);
  const [selection, setSelection] = useState('');
  const selectedEntity = data.entities.find((entity) => entity.id === selection);
  const selectedEdge = data.relationships.find((edge) => edge.id === selection);
  const selected =
    selectedEntity || selectedEdge
      ? { entity: selectedEntity, edge: selectedEdge }
      : undefined;
  useEffect(() => {
    if (!container.current || !data.relationships.length) return;
    const cy = cytoscape({
      container: container.current,
      elements: [
        ...data.entities.map((entity) => ({
          data: {
            id: entity.id,
            label: entity.value.length > 45 ? entity.value.slice(0, 42) + '…' : entity.value,
            type: entity.type,
          },
        })),
        ...data.relationships.map((edge) => ({
          data: {
            id: edge.id,
            source: edge.sourceEntityId,
            target: edge.targetEntityId,
            label: edge.relationshipType,
          },
        })),
      ],
      style: [
        {
          selector: 'node',
          style: {
            'background-color': '#15151c',
            'border-width': 1,
            'border-color': '#4b3740',
            color: '#d8d8e0',
            label: 'data(label)',
            'font-size': 11,
            'text-valign': 'bottom',
            'text-margin-y': 9,
            width: 30,
            height: 30,
          },
        },
        {
          selector: 'node[type="domain"], node[type="email_domain"], node[type="username"]',
          style: {
            'background-color': '#3f0c18',
            'border-color': '#ff233e',
            width: 50,
            height: 50,
            'underlay-color': '#ff233e',
            'underlay-opacity': 0.1,
            'underlay-padding': 10,
          },
        },
        { selector: 'node[type="ip"]', style: { shape: 'hexagon' } },
        { selector: 'node[type="certificate"]', style: { shape: 'diamond' } },
        {
          selector: 'edge',
          style: {
            width: 1,
            'line-color': '#812b3b',
            'target-arrow-color': '#812b3b',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
          },
        },
        {
          selector: ':selected',
          style: {
            'border-color': '#ff233e',
            'border-width': 3,
            'line-color': '#ff233e',
            'target-arrow-color': '#ff233e',
            'underlay-color': '#ff233e',
            'underlay-opacity': 0.12,
            'underlay-padding': 8,
          },
        },
      ],
      layout: {
        name: 'concentric',
        minNodeSpacing: 50,
        concentric: (node) => node.degree(),
        levelWidth: () => 2,
        padding: 55,
      },
      wheelSensitivity: 0.2,
      minZoom: 0.12,
      maxZoom: 3,
    });
    graph.current = cy;
    cy.on('tap', 'node, edge', (event) => setSelection(event.target.id()));
    const resize = new ResizeObserver(() => {
      cy.resize();
    });
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      cy.destroy();
      graph.current = undefined;
    };
  }, [data.id, data.entities.length, data.relationships.length]);
  if (!data.relationships.length)
    return (
      <Empty
        title="No supported relationships yet"
        description="Collected evidence will create connections here when a source supports them."
        action={false}
      />
    );
  const evidence =
    selected?.edge?.evidence ??
    data.observations
      .filter((item) => item.entityId === selected?.entity?.id)
      .map((item) => ({ observationId: item.id }));
  return (
    <div className="graph-layout">
      <div className="graph-canvas">
        <div
          ref={container}
          className="cytoscape"
          role="img"
          aria-label="Interactive evidence-backed relationship graph"
        />
        <div className="graph-label">
          <Network size={16} /> {data.entities.length} entities · {data.relationships.length}{' '}
          supported connections
        </div>
        <div className="graph-controls">
          {[
            {
              label: 'Zoom in',
              icon: Plus,
              action: () => graph.current?.zoom((graph.current?.zoom() ?? 1) * 1.2),
            },
            {
              label: 'Zoom out',
              icon: Minus,
              action: () => graph.current?.zoom((graph.current?.zoom() ?? 1) / 1.2),
            },
            {
              label: 'Fit graph',
              icon: Maximize,
              action: () => graph.current?.fit(undefined, 55),
            },
            {
              label: 'Reset layout',
              icon: RotateCcw,
              action: () => graph.current?.layout({ name: 'concentric', padding: 55 }).run(),
            },
          ].map(({ label, icon: Icon, action }) => (
            <button
              className="icon-button"
              key={label}
              aria-label={label}
              title={label}
              onClick={action}
            >
              <Icon size={17} />
            </button>
          ))}
        </div>
      </div>
      <aside className="graph-details">
        <label className="graph-select-label" htmlFor="graph-inspector">
          Inspect a connection or entity
        </label>
        <select
          id="graph-inspector"
          value={selection}
          onChange={(event) => {
            setSelection(event.target.value);
            graph.current?.elements().unselect();
            graph.current?.getElementById(event.target.value).select();
          }}
        >
          <option value="">Choose an item</option>
          <optgroup label="Entities">
            {data.entities.map((entity) => (
              <option key={entity.id} value={entity.id}>
                {entity.type}: {entity.value}
              </option>
            ))}
          </optgroup>
          <optgroup label="Connections">
            {data.relationships.map((edge) => (
              <option key={edge.id} value={edge.id}>
                {edge.relationshipType}:{' '}
                {data.entities.find((entity) => entity.id === edge.targetEntityId)?.value}
              </option>
            ))}
          </optgroup>
        </select>
        <h3>{selected?.edge ? 'Relationship details' : 'Entity details'}</h3>
        {!selected ? (
          <p>
            Select a node or connection to inspect its evidence. Pan and zoom to explore the
            network.
          </p>
        ) : (
          <>
            {selected.entity && (
              <>
                <strong className="break-anywhere">{selected.entity.value}</strong>
                <dl>
                  <dt>Type</dt>
                  <dd>{selected.entity.type}</dd>
                  <dt>First seen</dt>
                  <dd>
                    <DateText value={selected.entity.firstSeen} />
                  </dd>
                  <dt>Last seen</dt>
                  <dd>
                    <DateText value={selected.entity.lastSeen} />
                  </dd>
                  <dt>Related entities</dt>
                  <dd>
                    {
                      data.relationships.filter(
                        (edge) =>
                          edge.sourceEntityId === selected.entity?.id ||
                          edge.targetEntityId === selected.entity?.id,
                      ).length
                    }
                  </dd>
                  <dt>Sources</dt>
                  <dd>
                    {[
                      ...new Set(
                        data.observations
                          .filter((item) => item.entityId === selected.entity?.id)
                          .map((item) => item.source),
                      ),
                    ].join(', ') || 'Investigation target'}
                  </dd>
                  <dt>Verification</dt>
                  <dd>
                    {[
                      ...new Set(
                        data.observations
                          .filter((item) => item.entityId === selected.entity?.id)
                          .map((item) => item.verificationStatus),
                      ),
                    ].join(', ') || 'User-supplied identifier'}
                  </dd>
                </dl>
              </>
            )}
            {selected.edge && (
              <>
                <strong>{selected.edge.relationshipType}</strong>
                <p>Confidence: {selected.edge.confidence}</p>
              </>
            )}
            <h4>Supporting evidence</h4>
            {evidence.length ? (
              evidence.map((item) => (
                <button
                  className="evidence-link"
                  key={item.observationId}
                  onClick={() => onEvidence(item.observationId)}
                >
                  {data.observations.find(
                    (observation) => observation.id === item.observationId,
                  )?.source ?? 'Observation'}{' '}
                  · {item.observationId.slice(0, 8)}
                </button>
              ))
            ) : (
              <p>Root identifier supplied by the investigator.</p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

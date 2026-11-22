export interface Investigation {
  id: string;
  target: string;
  targetType: 'domain' | 'email' | 'username';
  status: string;
  createdAt: string;
  updatedAt: string;
}
export interface Entity {
  id: string;
  type: string;
  value: string;
  normalizedValue: string;
  firstSeen: string;
  lastSeen: string;
}
export interface Observation {
  id: string;
  entityId: string;
  scanRunId: string;
  type: string;
  value: string;
  source: string;
  sourceUrl?: string;
  collectedAt: string;
  observedAt?: string;
  verificationStatus: string;
  metadata: Record<string, unknown>;
  changeStatus?: string;
  previousObservationId?: string;
  isNewEntity?: boolean;
}
export interface EvidenceLink {
  observationId: string;
}
export interface Relationship {
  id: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationshipType: string;
  confidence: string;
  evidence: EvidenceLink[];
}
export interface Finding {
  id: string;
  title: string;
  category: string;
  severity: string;
  confidence: string;
  description: string;
  status: string;
  evidence: EvidenceLink[];
}
export interface TimelineEvent {
  id: string;
  type: string;
  title: string;
  description: string;
  eventTime: string;
  source?: string;
  scanRunId?: string;
  observationId?: string;
}
export interface SourceExecution {
  id: string;
  sourceName: string;
  status: string;
  errorMessage?: string;
  outcome?: string;
  baselineScanId?: string;
  completedAt?: string;
  changeSummary?: Record<string, number>;
}
export interface Scan {
  id: string;
  status: string;
  startedAt: string;
  completedAt?: string;
  errorMessage?: string;
  sources: SourceExecution[];
}
export interface InvestigationDetail extends Investigation {
  entities: Entity[];
  observations: Observation[];
  relationships: Relationship[];
  findings: Finding[];
  events: TimelineEvent[];
  scans: Scan[];
  comparison?: {
    newEntities: number;
    newObservations: number;
    changedObservations: number;
    unchangedObservations: number;
    comparedSources: number;
    notice: string;
  };
}
export interface Summary {
  investigations: number;
  entities: number;
  observations: number;
  findings: number;
  recent: Investigation[];
  sourceStatuses?: {
    sourceName: string;
    status: string;
    outcome?: string;
    _count: { _all: number };
  }[];
}
export interface ModuleCapability {
  id: string;
  name: string;
  targets: string[];
  implemented: boolean;
  enabled: boolean;
  description: string;
}

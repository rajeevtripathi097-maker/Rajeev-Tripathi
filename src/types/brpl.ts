export type VoltageLevel = 11 | 33 | 66;
export type RiskBand = 'Low' | 'Medium' | 'High' | 'Critical' | 'NA';
export type PriorityLevel = 'P1' | 'P2' | 'P3' | 'P4' | 'DATA';
export type OptionalStatus = '' | 'ok' | 'fail';
export type CrmUnit = 'unknown' | 'uOhm' | 'mOhm' | 'Ohm';
export type ActionStatus = 'Open' | 'In Progress' | 'Awaiting Verification' | 'Closed';
export type PortalTheme = 'executive' | 'dark' | 'graphite';

export type HiParamKey =
  | 'crm'
  | 'timing'
  | 'coil'
  | 'insulation'
  | 'medium'
  | 'mechanical'
  | 'relay'
  | 'physical'
  | 'thermography'
  | 'history'
  | 'ageing'
  | 'visual';

export interface HiParamDef {
  key: HiParamKey;
  label: string;
  original: boolean;
  source?: string;
  detail: string;
}

export interface HiConfig {
  weights: Record<HiParamKey, number>;
  enabled: Record<HiParamKey, boolean>;
  limits: {
    crm: number;
    closing: number;
    opening: number;
  };
  bands: {
    healthy: number;
    watch: number;
    high: number;
  };
  crmVerification: {
    unit: CrmUnit;
    verified: Record<'11' | '33' | '66', boolean>;
  };
}

export interface ExcelAlternative {
  row: number;
  inspection?: string;
  job?: string;
  date?: string;
  values?: Record<string, unknown>;
  checks?: Record<string, unknown>;
}

export interface ExcelMetadata {
  sheet: string;
  row: number;
  inspection: string;
  job: string;
  date: string;
  phase: {
    crm: Array<number | null>;
    tc: Array<number | null>;
    to: Array<number | null>;
  };
  duplicateCount: number;
  conflict: boolean;
  changed: string[];
  alternatives: ExcelAlternative[];
}

export interface RawBreakerRecord {
  v: VoltageLevel;
  eq: string;
  g: string;
  d: string;
  ck: string;
  typ: string;
  tech: string;
  age: number | null;
  hi: number | null;
  bd: string;
  rk: RiskBand;
  crm: number[];
  tc: number[];
  to: number[];
  jaw: number | null;
  bus: number | null;
  oc: number | null;
  ef: number | null;
  rc: string[];
  ac: string[];
  win: string;
  _excel: ExcelMetadata;
}

export interface BreakersDataset {
  year: number;
  source: string;
  raw: number;
  unique: number;
  voltage: Record<string, unknown>;
  recs: RawBreakerRecord[];
}

export interface EvidenceCoverage {
  complete: number;
  present: number;
  gaps: string[];
  label: string;
}

export interface ScorePart {
  name: HiParamKey;
  score: number;
  weight: number;
  weighted: number;
}

export interface GroupScores {
  crm: number | null;
  timing: number | null;
  relay: number | null;
  visual: number | null;
  coil: number | null;
  insulation: number | null;
  medium: number | null;
  mechanical: number | null;
  physical: number | null;
  thermography: number | null;
  history: number | null;
  ageing: number | null;
  close: number | null;
  opening: number | null;
  spreadPen: number;
  crmPeak: number | null;
  closePeak: number | null;
  openPeak: number | null;
  crmVerified: boolean;
}

export interface EditableBreakerValues {
  age: number | null;
  crm: number[];
  tc: number[];
  to: number[];
  jaw: number | null;
  bus: number | null;
  oc: number | null;
  ef: number | null;
  _optional: Partial<Record<HiParamKey, OptionalStatus>>;
  yearlyFaults?: Record<number, number>;
}

export interface ScoredBreaker {
  v: VoltageLevel;
  eq: string;
  g: string;
  d: string;
  ck: string;
  typ: string;
  tech: string;
  age: number | null;
  crm: number[];
  tc: number[];
  to: number[];
  jaw: number | null;
  bus: number | null;
  oc: number | null;
  ef: number | null;
  _optional: Partial<Record<HiParamKey, OptionalStatus>>;
  _original: Omit<EditableBreakerValues, '_optional'>;
  _referenceHI: number | null;
  _referenceRK: RiskBand;
  _excel: ExcelMetadata;

  cm: number | null;
  close: number | null;
  open: number | null;
  evidence: EvidenceCoverage;
  recordedGroups: number;
  fullCoverage: number;
  _group: GroupScores;
  _parts: ScorePart[];
  _coverage: number;
  evidencePercent: number;
  assessmentStatus: string;
  readingAlerts: string[];
  _rawHI: number | null;
  _caps: string[];
  _crmAdvisory?: string;
  hi: number | null;
  rk: RiskBand;
  rc: string[];
  ac: string[];
  priority: PriorityLevel;
  win: string;
  search: string;
}

export interface ScenarioHistoryPoint {
  ts: string;
  values: EditableBreakerValues;
  config: HiConfig;
  hi: number | null;
  coverage: number;
}

export interface SavedScenarioEntry {
  ts: string;
  values: EditableBreakerValues;
  config: HiConfig;
  hi: number | null;
  coverage: number;
  previous: string | null;
  history: ScenarioHistoryPoint[];
}

export interface ActionItem {
  owner: string;
  status: ActionStatus;
  target: string;
  notes: string;
}

export interface VoltageSnapshot {
  all: ScoredBreaker[];
  scored: ScoredBreaker[];
  hi: number | null;
  risk: number;
}

export type AlertKey = 'urgent' | 'watch' | 'high' | 'critical' | 'crm' | 'opening' | 'na';

export interface FleetSnapshot {
  observed: ScoredBreaker[];
  risk: ScoredBreaker[];
  v: Record<VoltageLevel, VoltageSnapshot>;
  ct: Record<AlertKey, number>;
  assessed: number;
  missing: number;
  mean: number | null;
  crm: number;
  open: number;
}

export interface ImpactRow {
  eq: string;
  v: VoltageLevel;
  g: string;
  hi: number | null;
  raw: number | null;
  rk: RiskBand;
  priority: PriorityLevel;
}

export interface ImpactBaseline {
  config: HiConfig;
  rows: ImpactRow[];
  crm: number;
  opening: number;
}

export interface HistoryEvent {
  row: number;
  date: string;
  year: number;
  circle: string;
  grid: string;
  equipment: string;
  trip: string;
  reasonCategory: string;
  reason: string;
  sourceVoltage: string;
  kv: number | string;
  basis: string;
  classification: string;
  cause: string;
  isOther: boolean;
  candidateIds: string[];
  candidateComponent: Array<string | number>;
  matchBasis: string;
  equipmentKV: number | string;
  classificationConflict: boolean;
  equipmentLabelDiff: boolean;
  matchVoltage: number | string;
  validationStatus: string;
}

export interface HistoryReview {
  eq: string;
  note: string;
  ts: string;
}

export type HistoryScope = 'core' | 'inclusive' | 'all';
export type HistoryVoltageMode = 'kv' | 'equipmentKV';
export type HistoryMatchFilter = 'all' | 'candidate' | 'unlinked' | 'disputed' | 'reviewed';
export type HistoryQueueType = 'urgent' | 'candidate' | 'watch' | 'gaps' | 'all';

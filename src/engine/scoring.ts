import datasetJson from '../data/breakers2025.json';
import {
  ActionItem,
  AlertKey,
  BreakersDataset,
  EditableBreakerValues,
  EvidenceCoverage,
  FleetSnapshot,
  GroupScores,
  HiConfig,
  HiParamDef,
  HiParamKey,
  ImpactBaseline,
  PortalTheme,
  PriorityLevel,
  RawBreakerRecord,
  RiskBand,
  SavedScenarioEntry,
  ScoredBreaker,
  VoltageLevel,
} from '../types/brpl';

export const DATASET: BreakersDataset = datasetJson as unknown as BreakersDataset;

export const HI_CFG_STORAGE = 'brpl_2025_hi_engine_excel_v10_age';
export const SC_KEY = 'brpl2025_scenarios_excel_v9';
export const ACTION_KEY = 'brpl2025_action_tracker_v1';
export const THEME_KEY = 'brpl_2025_portal_theme_v1';
export const CUSTOM_BREAKERS_KEY = 'brpl2025_custom_breakers_v1';

export function loadCustomBreakers(): RawBreakerRecord[] {
  try {
    const raw = localStorage.getItem(CUSTOM_BREAKERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as RawBreakerRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomBreakers(items: RawBreakerRecord[]): boolean {
  try {
    localStorage.setItem(CUSTOM_BREAKERS_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function createNewRawBreaker(input: {
  eq: string;
  v: VoltageLevel;
  g: string;
  ck: string;
  tech: string;
  age: number | null;
}): RawBreakerRecord {
  const today = new Date().toISOString().slice(0, 10);
  return {
    v: input.v,
    eq: input.eq.trim().toUpperCase(),
    g: input.g.trim(),
    d: `${input.v} KV NEW TEST ENTRY`,
    ck: input.ck.trim() || 'New Circuit / Bay',
    typ: 'Feeder',
    tech: input.tech || 'Vacuum',
    age: input.age,
    hi: null,
    bd: 'NA',
    rk: 'NA',
    crm: [],
    tc: [],
    to: [],
    jaw: null,
    bus: null,
    oc: null,
    ef: null,
    rc: [],
    ac: [],
    win: 'Test completion',
    _excel: {
      sheet: 'NEW_ENTRY',
      row: 0,
      inspection: 'LOCAL',
      job: 'NEW',
      date: today,
      phase: { crm: [], tc: [], to: [] },
      duplicateCount: 1,
      conflict: false,
      changed: ['New test entry'],
      alternatives: [],
    },
  };
}

export const HI_PARAMS: HiParamDef[] = [
  {
    key: 'crm',
    label: 'Contact Resistance Measurement (CRM)',
    original: true,
    source: 'CRM R/Y/B readings',
    detail: 'R/Y/B contact resistance (µΩ), phase comparison and OEM limit',
  },
  {
    key: 'timing',
    label: 'Breaker Operating Timing (Opening & Closing)',
    original: true,
    source: 'Opening and closing tests',
    detail: 'Opening / closing time (ms), pole simultaneity and timing deviation',
  },
  {
    key: 'coil',
    label: 'Trip & Close Coil Health',
    original: false,
    detail: 'Trip / close coil resistance, control voltage and operation',
  },
  {
    key: 'insulation',
    label: 'Insulation & Dielectric Health',
    original: false,
    detail: 'Insulation resistance (IR), PI and dielectric withstand checks',
  },
  {
    key: 'medium',
    label: 'Interrupting Medium Health (Vacuum / SF₆)',
    original: false,
    detail: 'Vacuum bottle integrity / SF₆ gas density, pressure and leakage',
  },
  {
    key: 'mechanical',
    label: 'Mechanical Condition & Operating Duty',
    original: false,
    detail: 'Operation counter, mechanism, spring charging and lubrication',
  },
  {
    key: 'relay',
    label: 'Protection & Control System (O/C, E/F, Trip Circuit)',
    original: true,
    source: 'O/C + E/F relay checks',
    detail: 'O/C + E/F relay test, trip-circuit continuity and interlocks',
  },
  {
    key: 'physical',
    label: 'Physical Condition & Environment',
    original: false,
    detail: 'O&M checklist covering moisture, corrosion, pests (rats and lizards), space heater, partitions and limb partitions',
  },
  {
    key: 'thermography',
    label: 'Thermography & Hotspot Assessment',
    original: false,
    detail: 'Infrared thermal scan, contact hotspots and temperature rise (ΔT)',
  },
  {
    key: 'history',
    label: 'Historical Fault & Failure Analysis',
    original: false,
    detail: 'Breaker-caused faults, failed operations and repeated tripping',
  },
  {
    key: 'ageing',
    label: 'Ageing & Maintenance History',
    original: false,
    detail: 'Service age, preventive maintenance, repair and overhaul records',
  },
  {
    key: 'visual',
    label: 'Tulip / Jaw Contact Inspection',
    original: true,
    source: 'Jaw + busbar visual checks',
    detail: 'Tulip / jaw wear, alignment, contact pressure and busbar checks',
  },
];

export const EXTRA_PARAMS = HI_PARAMS.filter((p) => !p.original);

export const BASE_CONFIG: HiConfig = {
  weights: {
    crm: 30,
    insulation: 0,
    medium: 0,
    visual: 10,
    timing: 30,
    coil: 0,
    mechanical: 0,
    relay: 20,
    physical: 0,
    thermography: 0,
    history: 0,
    ageing: 10,
  },
  enabled: Object.fromEntries(HI_PARAMS.map((p) => [p.key, p.original || p.key === 'ageing'])) as Record<
    HiParamKey,
    boolean
  >,
  limits: {
    crm: 80,
    closing: 100,
    opening: 60,
  },
  bands: {
    healthy: 85,
    watch: 50,
    high: 35,
  },
  crmVerification: {
    unit: 'unknown',
    verified: { '11': false, '33': false, '66': false },
  },
};

export const ALL_TESTS_100_WEIGHTS: Record<HiParamKey, number> = {
  crm: 15,
  timing: 15,
  relay: 12,
  visual: 8,
  coil: 8,
  insulation: 8,
  medium: 8,
  mechanical: 8,
  physical: 5,
  thermography: 5,
  history: 4,
  ageing: 4,
};

export function buildAllTests100Config(current: HiConfig): HiConfig {
  const next = cloneValue(current);
  for (const p of HI_PARAMS) {
    next.enabled[p.key] = true;
    next.weights[p.key] = ALL_TESTS_100_WEIGHTS[p.key];
  }
  return next;
}

export function normalizeWeightsTo100(current: HiConfig): HiConfig {
  const next = cloneValue(current);
  const activeKeys = HI_PARAMS.map((p) => p.key).filter((k) => next.enabled[k]);
  if (!activeKeys.length) return buildAllTests100Config(current);
  const sum = activeKeys.reduce((s, k) => s + Math.max(0, Number(next.weights[k] || 0)), 0);
  if (sum <= 0) {
    const equal = Math.floor(100 / activeKeys.length);
    let rem = 100 - equal * activeKeys.length;
    for (const k of activeKeys) {
      next.weights[k] = equal + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
    return next;
  }
  let assigned = 0;
  activeKeys.forEach((k, idx) => {
    if (idx === activeKeys.length - 1) {
      next.weights[k] = Math.max(0, Number((100 - assigned).toFixed(1)));
    } else {
      const scaled = Math.round(((Number(next.weights[k] || 0) * 100) / sum) * 10) / 10;
      next.weights[k] = scaled;
      assigned += scaled;
    }
  });
  return next;
}

export const SPEC: Record<VoltageLevel, { crm: number; tim: number; jaw: boolean }> = {
  11: { crm: 3, tim: 3, jaw: true },
  33: { crm: 3, tim: 1, jaw: true },
  66: { crm: 3, tim: 1, jaw: false },
};

export function cloneValue<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export function fmtNum(v: number | null | undefined, d = 2): string {
  if (v == null || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('en-IN', {
    maximumFractionDigits: d,
    minimumFractionDigits: d,
  });
}

export function fmtPercent(n: number, d: number): string {
  return d ? fmtNum((100 * n) / d, 1) + '%' : '—';
}

export function fmtInt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return Number(n).toLocaleString('en-IN');
}

export function checkLabel(v: number | null | undefined): string {
  if (v == null) return 'Not recorded';
  if (Number(v) >= 99) return 'OK';
  if (Number(v) < 50) return 'NOT OK';
  return `Recorded ${fmtNum(v)}`;
}

export function riskLabel(rk: RiskBand): string {
  if (rk === 'Low') return 'Prov. Healthy';
  if (rk === 'Medium') return 'Watch';
  if (rk === 'High') return 'High Risk';
  if (rk === 'Critical') return 'Critical';
  return 'Not Assessable';
}

export const avg = (a: number[]): number | null => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
export const clamp = (v: number, a = 0, b = 100): number => Math.min(b, Math.max(a, v));
export const maxValue = (a: number[]): number | null => (Array.isArray(a) && a.length ? Math.max(...a) : null);

export function numericArray(a: unknown): number[] {
  return Array.isArray(a)
    ? a.filter((v) => v != null && Number.isFinite(Number(v)) && Number(v) > 0).map(Number)
    : [];
}

export function crmIsVerified(v: VoltageLevel, cfg: HiConfig): boolean {
  return (
    cfg.crmVerification?.unit !== 'unknown' &&
    cfg.crmVerification?.verified?.[String(v) as '11' | '33' | '66'] === true
  );
}

export function crmBreached(r: ScoredBreaker, cfg: HiConfig): boolean {
  return r.cm != null && crmIsVerified(r.v, cfg) && r.cm > cfg.limits.crm;
}

export function crmAdvisory(r: ScoredBreaker, cfg: HiConfig): boolean {
  return r.cm != null && !crmIsVerified(r.v, cfg) && r.cm > cfg.limits.crm;
}

export function crmReview(r: ScoredBreaker, cfg: HiConfig): boolean {
  return crmBreached(r, cfg) || crmAdvisory(r, cfg);
}

export function ratioIndex(value: number | null, limit: number): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0 || !(limit > 0)) return null;
  const ratio = Math.max(0, value / limit);
  if (ratio <= 0.5) return 100;
  if (ratio <= 1) return clamp(100 - (35 * (ratio - 0.5)) / 0.5);
  if (ratio <= 1.5) return clamp(65 - (45 * (ratio - 1)) / 0.5);
  return clamp(20 - 20 * Math.min(1, (ratio - 1.5) / 0.5));
}

export function ageIndex(age: number | null, optionalAgeing?: string): number | null {
  if (optionalAgeing === 'fail') return 0;
  if (age == null || !Number.isFinite(Number(age)) || Number(age) < 0) return null;
  return clamp(100 - 2 * Math.max(0, Number(age) - 10));
}

export function evidenceCoverage(
  r: { v: VoltageLevel; crm: number[]; tc: number[]; to: number[]; oc: number | null; ef: number | null; jaw: number | null; bus: number | null },
  cfg: HiConfig
): EvidenceCoverage {
  const spec = SPEC[r.v] || SPEC[11];
  const verified = crmIsVerified(r.v, cfg);
  const groups = [
    {
      name: 'CRM',
      complete: verified && Array.isArray(r.crm) && r.crm.length >= spec.crm,
      present: verified && Array.isArray(r.crm) && r.crm.length > 0,
    },
    {
      name: 'Timing',
      complete: Array.isArray(r.tc) && r.tc.length >= spec.tim && Array.isArray(r.to) && r.to.length >= spec.tim,
      present: (r.tc?.length || 0) > 0 && (r.to?.length || 0) > 0,
    },
    {
      name: 'Protection',
      complete: r.oc != null && r.ef != null,
      present: r.oc != null || r.ef != null,
    },
    {
      name: 'Visual',
      complete: r.bus != null && (!spec.jaw || r.jaw != null),
      present: r.bus != null || (spec.jaw && r.jaw != null),
    },
  ];
  const complete = groups.filter((g) => g.complete).length;
  return {
    complete,
    present: groups.filter((g) => g.present).length,
    gaps: groups.filter((g) => !g.complete).map((g) => g.name),
    label: `${complete}/4`,
  };
}

export function computeGroupScores(
  r: {
    v: VoltageLevel;
    age: number | null;
    crm: number[];
    tc: number[];
    to: number[];
    jaw: number | null;
    bus: number | null;
    oc: number | null;
    ef: number | null;
    _optional: Partial<Record<HiParamKey, string>>;
  },
  cfg: HiConfig
): GroupScores {
  const a = numericArray(r.crm);
  const c = numericArray(r.tc);
  const o = numericArray(r.to);
  const crmPeak = maxValue(a);
  const closePeak = maxValue(c);
  const openPeak = maxValue(o);
  const spread = a.length >= 3 && crmPeak && crmPeak > 0 ? (crmPeak - Math.min(...a)) / crmPeak : null;
  const spreadPen = spread == null ? 0 : Math.min(12, 25 * spread);
  const verified = crmIsVerified(r.v, cfg);
  const crmIdx = ratioIndex(crmPeak, cfg.limits.crm);
  const cr = crmPeak == null || !verified || crmIdx == null ? null : clamp(crmIdx - spreadPen);
  const close = ratioIndex(closePeak, cfg.limits.closing);
  const opening = ratioIndex(openPeak, cfg.limits.opening);
  const timing = avg([close, opening].filter((v): v is number => v != null));
  const relayPoints = [r.oc, r.ef].filter((x): x is number => x != null).map((x) => (Number(x) >= 99 ? 100 : 0));
  const spec = SPEC[r.v] || SPEC[11];
  const visualPoints = (spec.jaw ? [r.jaw, r.bus] : [r.bus])
    .filter((x): x is number => x != null)
    .map((x) => (Number(x) >= 99 ? 100 : 0));
  const relay = relayPoints.length ? avg(relayPoints) : null;
  const visual = visualPoints.length ? avg(visualPoints) : null;

  const optional = Object.fromEntries(
    EXTRA_PARAMS.map((p) => [
      p.key,
      r._optional?.[p.key] === 'ok' ? 100 : r._optional?.[p.key] === 'fail' ? 0 : null,
    ])
  ) as Record<HiParamKey, number | null>;
  optional.ageing = ageIndex(r.age, r._optional?.ageing);

  return {
    crm: cr,
    timing,
    relay,
    visual,
    coil: optional.coil,
    insulation: optional.insulation,
    medium: optional.medium,
    mechanical: optional.mechanical,
    physical: optional.physical,
    thermography: optional.thermography,
    history: optional.history,
    ageing: optional.ageing,
    close,
    opening,
    spreadPen,
    crmPeak,
    closePeak,
    openPeak,
    crmVerified: verified,
  };
}

export function actionPriorityText(r: { hi: number | null; priority: PriorityLevel }): string {
  if (r.hi == null) return 'DATA · Complete and verify missing numeric test records';
  if (r.priority === 'P1') return 'P1 · Urgent engineering verification and safe intervention planning';
  if (r.priority === 'P2') return 'P2 · Repeat abnormal tests / prioritise site inspection';
  if (r.priority === 'P3') return 'P3 · Review next PM / close incomplete evidence';
  return 'P4 · Routine preventive maintenance';
}

export function scoreBreaker(
  sourceRecord: RawBreakerRecord,
  cfg: HiConfig,
  override?: EditableBreakerValues | null
): ScoredBreaker {
  const original: Omit<EditableBreakerValues, '_optional'> = {
    age: sourceRecord.age,
    crm: cloneValue(numericArray(sourceRecord.crm)),
    tc: cloneValue(numericArray(sourceRecord.tc)),
    to: cloneValue(numericArray(sourceRecord.to)),
    jaw: sourceRecord.jaw,
    bus: sourceRecord.bus,
    oc: sourceRecord.oc,
    ef: sourceRecord.ef,
  };

  const age = override ? override.age : original.age;
  const crm = numericArray(override ? override.crm : original.crm);
  const tc = numericArray(override ? override.tc : original.tc);
  const to = numericArray(override ? override.to : original.to);
  const jaw = override ? override.jaw : original.jaw;
  const bus = override ? override.bus : original.bus;
  const oc = override ? override.oc : original.oc;
  const ef = override ? override.ef : original.ef;
  const _optional = cloneValue(override?._optional || {});

  const group = computeGroupScores(
    { v: sourceRecord.v, age, crm, tc, to, jaw, bus, oc, ef, _optional },
    cfg
  );

  const cm = group.crmPeak;
  const close = group.closePeak;
  const open = group.openPeak;
  const spec = SPEC[sourceRecord.v] || SPEC[11];

  const evidence = evidenceCoverage({ v: sourceRecord.v, crm, tc, to, oc, ef, jaw, bus }, cfg);
  const recordedGroups = [
    crm.length >= spec.crm,
    tc.length >= spec.tim && to.length >= spec.tim,
    oc != null && ef != null,
    bus != null && (!spec.jaw || jaw != null),
  ].filter(Boolean).length;

  const fullCoverage =
    evidence.complete +
    EXTRA_PARAMS.filter((p) =>
      p.key === 'ageing'
        ? ageIndex(age, _optional.ageing) != null
        : ['ok', 'fail'].includes(_optional[p.key] || '')
    ).length;

  const present = (Object.entries(cfg.weights) as Array<[HiParamKey, number]>).filter(
    ([k, w]) => cfg.enabled[k] === true && w > 0 && group[k] != null
  );
  const weight = present.reduce((s, [, w]) => s + w, 0);
  const _parts = present.map(([k, w]) => ({
    name: k,
    score: group[k] as number,
    weight: w,
    weighted: (w * (group[k] as number)) / weight,
  }));

  // Evidence percentage
  const coreKeys: HiParamKey[] = ['crm', 'timing', 'relay', 'visual'];
  const coreGapNames = ['CRM', 'Timing', 'Protection', 'Visual'];
  let totalW = 0;
  let doneW = 0;
  for (const p of HI_PARAMS) {
    const w = cfg.enabled[p.key] ? Number(cfg.weights[p.key] || 0) : 0;
    if (!w) continue;
    totalW += w;
    const idx = coreKeys.indexOf(p.key);
    if (idx >= 0) {
      if (!evidence.gaps.includes(coreGapNames[idx])) doneW += w;
    } else if (p.key === 'ageing') {
      if (ageIndex(age, _optional.ageing) != null) doneW += w;
    } else if (['ok', 'fail'].includes(_optional[p.key] || '')) {
      doneW += w;
    }
  }
  const evidencePercent = totalW ? Math.round((100 * doneW) / totalW) : 0;

  const assessmentStatus =
    evidence.complete === 4
      ? 'Full 4-group evidence (OEM validation pending)'
      : 'Provisional · incomplete 4-group evidence';

  const readingAlerts: string[] = [];
  if (sourceRecord._excel?.conflict) {
    readingAlerts.push('Conflicting same-date Excel records: verify source inspection before action');
  }
  if (crm.length < spec.crm) readingAlerts.push(`CRM: ${crm.length}/${spec.crm} required readings`);
  if (tc.length < spec.tim) readingAlerts.push(`Closing: ${tc.length}/${spec.tim} required readings`);
  if (to.length < spec.tim) readingAlerts.push(`Opening: ${to.length}/${spec.tim} required readings`);
  if (!group.crmVerified) readingAlerts.push('CRM unit / applicable limit not confirmed');
  if (oc == null || ef == null) readingAlerts.push('Protection: missing O/C or E/F result');
  if (bus == null || (spec.jaw && jaw == null)) readingAlerts.push('Visual: missing applicable inspection result');

  const _rawHI = weight
    ? present.reduce((s, [k, w]) => s + w * (group[k] as number), 0) / weight
    : null;
  const _caps: string[] = [];
  const numericalBase = close != null && open != null;

  let hi: number | null = null;
  let rk: RiskBand = 'NA';

  if (!numericalBase) {
    _caps.push('Both opening and closing measurements are required for provisional HI');
  } else {
    if (_rawHI != null) {
      if (group.crmVerified && cm != null && cm > cfg.limits.crm * 1.5) {
        _caps.push('Validated-unit CRM >150% of configured criterion: urgent safety review (P1)');
      } else if (group.crmVerified && cm != null && cm > cfg.limits.crm) {
        _caps.push('Validated-unit CRM criterion exceeded: threshold review (no HI cap)');
      }
      if (open != null && open > cfg.limits.opening * 1.5) {
        _caps.push('Severe opening delay >150% of limit: urgent safety review (P1)');
      } else if (open != null && open > cfg.limits.opening) {
        _caps.push('Opening-time breach: threshold review (no HI cap)');
      }
      if (close != null && close > cfg.limits.closing) {
        _caps.push('Closing-time breach: threshold review (no HI cap)');
      }
      if ([oc, ef].some((v) => v != null && Number(v) < 50)) {
        _caps.push('Protection check failed: urgent safety review (P1)');
      }
      if ((spec.jaw ? [jaw, bus] : [bus]).some((v) => v != null && Number(v) < 50)) {
        _caps.push('Visual check failed: threshold review (no HI cap)');
      }
      if (EXTRA_PARAMS.some((p) => cfg.enabled[p.key] && _optional[p.key] === 'fail')) {
        _caps.push('Adverse optional assessment: priority review');
      }
      hi = clamp(_rawHI);
    }
    rk =
      hi == null
        ? 'NA'
        : hi >= cfg.bands.healthy
        ? 'Low'
        : hi >= cfg.bands.watch
        ? 'Medium'
        : hi >= cfg.bands.high
        ? 'High'
        : 'Critical';
  }

  const rc: string[] = [];
  const ac: string[] = [];
  let _crmAdvisory: string | undefined;

  if (readingAlerts.length) rc.push(...readingAlerts);

  const isCrmBreached = cm != null && group.crmVerified && cm > cfg.limits.crm;
  const isCrmAdvisory = cm != null && !group.crmVerified && cm > cfg.limits.crm;

  if (isCrmBreached && cm != null) {
    rc.push(`CRM peak ${fmtNum(cm)} ${cfg.crmVerification.unit} above verified configured criterion ${fmtNum(cfg.limits.crm, 0)}`);
    ac.push('Check contacts/joints and repeat all-phase CRM; verify breaker-specific OEM applicability');
  } else if (isCrmAdvisory && cm != null) {
    _crmAdvisory = `CRM reading ${fmtNum(cm)} exceeds source-header 80 reference (unit/OEM criterion unverified); comparison is advisory, not pass/fail`;
  }

  if (cm != null && !group.crmVerified) {
    _caps.push('CRM excluded: unit or applicable acceptance criterion is not verified');
  } else if (cm == null) {
    _caps.push('No CRM measurement: score is provisional');
  }

  if (close != null && close > cfg.limits.closing) {
    rc.push(`Closing time ${fmtNum(close)} ms exceeds ${fmtNum(cfg.limits.closing, 0)} ms source threshold`);
    ac.push('Check mechanism, spring/actuator, lubrication, control supply; repeat timing test');
  }
  if (open != null && open > cfg.limits.opening) {
    rc.push(`Opening time ${fmtNum(open)} ms exceeds ${fmtNum(cfg.limits.opening, 0)} ms source threshold`);
    ac.push('Inspect trip mechanism/control circuit, relay output and repeat opening test');
  }
  if ([oc, ef].some((v) => v != null && Number(v) < 50)) {
    rc.push('Recorded protection relay check failed');
    ac.push('Confirm secondary injection, trip-circuit health and relay settings with protection team');
  }
  if ((spec.jaw ? [bus, jaw] : [bus]).some((v) => v != null && Number(v) < 50)) {
    rc.push('Visual busbar or jaw check failed');
    ac.push('Inspect connection and contact hardware in approved outage');
  }

  for (const p of EXTRA_PARAMS) {
    if (cfg.enabled[p.key] && _optional[p.key] === 'fail') {
      rc.push(`${p.label}: manual NOT OK assessment recorded`);
      ac.push('Validate the adverse test with engineering/OEM evidence and schedule corrective action');
    }
  }

  if (hi == null) {
    rc.push('Insufficient timing inputs for provisional HI');
    ac.push('Collect test results before assessment');
  }
  if (evidence.complete < 4) {
    rc.push(`Test evidence partially complete: ${evidence.gaps.join(', ')}`);
    ac.push('Complete missing test groups and confirm measurement units');
  }
  if (!rc.length && rk !== 'Low') {
    rc.push('Independent screening HI in review band');
    ac.push('Engineer review and repeat borderline readings');
  }
  if (!ac.length) {
    ac.push('Continue routine PM with OEM-specific acceptance criteria');
  }

  let priority: PriorityLevel;
  if (EXTRA_PARAMS.some((p) => cfg.enabled[p.key] && _optional[p.key] === 'fail')) {
    priority = 'P1';
  } else if (
    [oc, ef].some((v) => v != null && Number(v) < 50) ||
    (open != null && open > cfg.limits.opening * 1.5)
  ) {
    priority = 'P1';
  } else if (rk === 'NA') {
    priority = 'DATA';
  } else if (
    rk === 'Critical' ||
    (isCrmBreached && cm != null && cm > cfg.limits.crm * 1.5) ||
    (open != null && open > cfg.limits.opening * 1.5) ||
    [oc, ef].some((v) => v != null && v < 50)
  ) {
    priority = 'P1';
  } else if (
    rk === 'High' ||
    (spec.jaw ? [jaw, bus] : [bus]).some((v) => v != null && Number(v) < 50) ||
    isCrmBreached ||
    (open != null && open > cfg.limits.opening) ||
    (close != null && close > cfg.limits.closing)
  ) {
    priority = 'P2';
  } else if (rk === 'Medium' || evidence.complete < 4) {
    priority = 'P3';
  } else {
    priority = 'P4';
  }

  const win =
    priority === 'P1'
      ? 'Urgent verification'
      : priority === 'P2'
      ? 'Priority PM'
      : priority === 'DATA'
      ? 'Test completion'
      : priority === 'P3'
      ? 'Next PM review'
      : 'Routine PM';

  const search = [sourceRecord.eq, sourceRecord.g, sourceRecord.ck, sourceRecord.d, rk, priority, rc.join(' ')]
    .join(' ')
    .toLowerCase();

  return {
    v: sourceRecord.v,
    eq: sourceRecord.eq,
    g: sourceRecord.g,
    d: sourceRecord.d,
    ck: sourceRecord.ck,
    typ: sourceRecord.typ,
    tech: sourceRecord.tech,
    age,
    crm,
    tc,
    to,
    jaw,
    bus,
    oc,
    ef,
    _optional,
    _original: original,
    _referenceHI: sourceRecord.hi,
    _referenceRK: sourceRecord.rk,
    _excel: sourceRecord._excel,
    cm,
    close,
    open,
    evidence,
    recordedGroups,
    fullCoverage,
    _group: group,
    _parts,
    _coverage: weight,
    evidencePercent,
    assessmentStatus,
    readingAlerts,
    _rawHI,
    _caps,
    _crmAdvisory,
    hi,
    rk,
    rc,
    ac,
    priority,
    win,
    search,
  };
}

export function scoreFleet(
  cfg: HiConfig,
  scenarios: Record<string, SavedScenarioEntry>,
  customBreakers: RawBreakerRecord[] = []
): ScoredBreaker[] {
  const combined = [...customBreakers, ...DATASET.recs];
  return combined.map((rec) => scoreBreaker(rec, cfg, scenarios[rec.eq]?.values || null));
}

export interface AlertDef {
  key: AlertKey;
  name: string;
  description: string;
  tone: 'urgent' | 'watch' | 'warn';
  note: string;
  match: (r: ScoredBreaker, cfg: HiConfig) => boolean;
}

export const ALERTS: AlertDef[] = [
  {
    key: 'urgent',
    name: 'P1 Safety Priority',
    description: 'Urgent engineering verification',
    tone: 'urgent',
    note: 'Independent of numerical HI band',
    match: (r) => r.priority === 'P1',
  },
  {
    key: 'watch',
    name: 'Watch',
    description: 'Review next PM',
    tone: 'watch',
    note: 'Configured Watch band',
    match: (r) => r.rk === 'Medium',
  },
  {
    key: 'high',
    name: 'High Risk',
    description: 'Priority review',
    tone: 'urgent',
    note: 'Configured High band',
    match: (r) => r.rk === 'High',
  },
  {
    key: 'critical',
    name: 'Critical',
    description: 'Urgent validation',
    tone: 'urgent',
    note: 'Below configured Critical boundary',
    match: (r) => r.rk === 'Critical',
  },
  {
    key: 'crm',
    name: 'CRM Reviews',
    description: 'Unverified values are advisory only',
    tone: 'warn',
    note: 'Source comparison only unless unit and applicable criterion verified',
    match: (r, cfg) => crmReview(r, cfg),
  },
  {
    key: 'opening',
    name: 'Opening Breaches',
    description: 'Above test limit',
    tone: 'warn',
    note: 'Max opening time above editable limit',
    match: (r, cfg) => r.open != null && r.open > cfg.limits.opening,
  },
  {
    key: 'na',
    name: 'Not Assessable',
    description: 'Insufficient timing tests',
    tone: 'warn',
    note: 'Both closing and opening numeric results required',
    match: (r) => r.hi == null,
  },
];

export function calcSnapshot(records: ScoredBreaker[], cfg: HiConfig): FleetSnapshot {
  const observed = records.filter((r) => r.hi != null);
  const risk = records.filter((r) => r.rk === 'Critical' || r.rk === 'High');
  const v = {} as Record<VoltageLevel, { all: ScoredBreaker[]; scored: ScoredBreaker[]; hi: number | null; risk: number }>;
  for (const k of [11, 33, 66] as VoltageLevel[]) {
    const arr = records.filter((r) => r.v === k);
    const sc = arr.filter((r) => r.hi != null);
    v[k] = {
      all: arr,
      scored: sc,
      hi: avg(sc.map((r) => r.hi as number)),
      risk: arr.filter((r) => r.rk === 'Critical' || r.rk === 'High').length,
    };
  }
  const ct = Object.fromEntries(
    ALERTS.map((a) => [a.key, records.filter((r) => a.match(r, cfg)).length])
  ) as Record<AlertKey, number>;
  return {
    observed,
    risk,
    v,
    ct,
    assessed: observed.length,
    missing: records.length - observed.length,
    mean: avg(observed.map((r) => r.hi as number)),
    crm: records.filter((r) => crmReview(r, cfg)).length,
    open: records.filter((r) => r.open != null && r.open > cfg.limits.opening).length,
  };
}

export function captureImpactBaseline(records: ScoredBreaker[], cfg: HiConfig): ImpactBaseline {
  return {
    config: cloneValue(cfg),
    rows: records.map((r) => ({
      eq: r.eq,
      v: r.v,
      g: r.g,
      hi: r.hi,
      raw: r._rawHI,
      rk: r.rk,
      priority: r.priority,
    })),
    crm: records.filter((r) => crmReview(r, cfg)).length,
    opening: records.filter((r) => r.open != null && r.open > cfg.limits.opening).length,
  };
}

export function loadStoredConfig(): { config: HiConfig; loadedFromStorage: boolean } {
  const result = cloneValue(BASE_CONFIG);
  try {
    const raw = localStorage.getItem(HI_CFG_STORAGE);
    if (!raw) return { config: result, loadedFromStorage: false };
    const saved = JSON.parse(raw);
    if (!saved || !['weights', 'limits', 'bands'].every((k) => saved[k] && typeof saved[k] === 'object')) {
      return { config: result, loadedFromStorage: false };
    }
    const candidate = cloneValue(BASE_CONFIG);
    for (const section of ['weights', 'limits', 'bands'] as const) {
      for (const key of Object.keys(candidate[section])) {
        const val = (saved[section] as Record<string, unknown>)[key];
        if (val == null) continue;
        const num = Number(val);
        if (!Number.isFinite(num)) throw new Error('Invalid number');
        (candidate[section] as Record<string, number>)[key] = num;
      }
    }
    if (saved.enabled && typeof saved.enabled === 'object') {
      for (const key of Object.keys(candidate.enabled) as HiParamKey[]) {
        if (typeof saved.enabled[key] === 'boolean') candidate.enabled[key] = saved.enabled[key];
      }
    }
    const w = candidate.weights;
    const b = candidate.bands;
    const l = candidate.limits;
    const validWeights = Object.values(w).every((v) => v >= 0 && v <= 100) && Object.values(w).some((v) => v > 0);
    const validLimits = Object.values(l).every((v) => v > 0 && v <= 100000);
    const validBands = Object.values(b).every((v) => v >= 0 && v <= 100) && b.healthy > b.watch && b.watch > b.high;
    if (!validWeights || !validLimits || !validBands) return { config: result, loadedFromStorage: false };

    if (saved.crmVerification) {
      const cv = saved.crmVerification;
      const permitted = ['unknown', 'uOhm', 'mOhm', 'Ohm'];
      if (permitted.includes(cv.unit) && cv.verified && typeof cv.verified === 'object') {
        candidate.crmVerification.unit = cv.unit;
        for (const kv of ['11', '33', '66'] as const) {
          candidate.crmVerification.verified[kv] = cv.unit !== 'unknown' && cv.verified[kv] === true;
        }
      }
    }
    return { config: candidate, loadedFromStorage: true };
  } catch {
    return { config: result, loadedFromStorage: false };
  }
}

export function saveStoredConfig(cfg: HiConfig): boolean {
  try {
    localStorage.setItem(HI_CFG_STORAGE, JSON.stringify(cfg));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredConfig(): void {
  try {
    localStorage.removeItem(HI_CFG_STORAGE);
  } catch {
    // ignore storage errors
  }
}

export function loadScenarios(): Record<string, SavedScenarioEntry> {
  try {
    const raw = localStorage.getItem(SC_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveScenarios(scenarios: Record<string, SavedScenarioEntry>): boolean {
  try {
    localStorage.setItem(SC_KEY, JSON.stringify(scenarios));
    return true;
  } catch {
    return false;
  }
}

export function loadActions(): Record<string, ActionItem> {
  try {
    const raw = localStorage.getItem(ACTION_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveActions(actions: Record<string, ActionItem>): boolean {
  try {
    localStorage.setItem(ACTION_KEY, JSON.stringify(actions));
    return true;
  } catch {
    return false;
  }
}

export function loadTheme(): PortalTheme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'dark' || t === 'graphite' || t === 'executive') return t;
    return 'executive';
  } catch {
    return 'executive';
  }
}

export function saveTheme(theme: PortalTheme): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function csvQuote(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

export function exportBreakersCsv(
  rows: ScoredBreaker[],
  filename: string,
  cfg: HiConfig,
  actions: Record<string, ActionItem>
): void {
  const hdr = [
    'Equipment ID',
    'Source Year',
    'kV',
    'Grid',
    'Circuit',
    'Equipment Description',
    'Age 2025',
    'Old Reference HI (comparison only)',
    'Independent Test HI',
    'Risk Band',
    'Priority',
    'Weighted HI (unrounded)',
    'CRM Group /100',
    'Timing Group /100',
    'Relay Group /100',
    'Visual Group /100',
    'CRM R/Y/B (µΩ)',
    'CRM eligible for HI',
    'CRM unit verified',
    'Closing R/Y/B ms',
    'Opening R/Y/B ms',
    'Max CRM',
    'Max Opening ms',
    'O/C Relay',
    'E/F Relay',
    'Fixed Jaw',
    'Busbar Condition',
    'Evidence Complete Groups',
    'Evidence Gaps',
    'Safety / Evidence Notes',
    'Flags',
    'Recommended Action',
    'Local Action Owner',
    'Local Action Status',
    'Local Action Target',
    'Closure Notes',
    'RUL',
    'Failure Probability',
    'Model Weights',
    'Model Limits',
    'CRM Verification Configuration',
    'Enabled HI Parameters',
    ...EXTRA_PARAMS.map((p) => `${p.label} · Manual Status`),
  ];

  const records = rows.map((r) => {
    const a = actions[r.eq] || { owner: '', status: 'Open', target: '', notes: '' };
    return [
      r.eq,
      2025,
      r.v,
      r.g,
      r.ck,
      r.d,
      r.age,
      r._referenceHI,
      r.hi,
      r.rk,
      r.priority,
      r._rawHI,
      r._group.crm,
      r._group.timing,
      r._group.relay,
      r._group.visual,
      r.crm.join('/'),
      r._group.crmVerified ? 'Yes' : 'No',
      cfg.crmVerification.unit === 'uOhm' ? 'µΩ' : cfg.crmVerification.unit,
      r.tc.join('/'),
      r.to.join('/'),
      r.cm,
      r.open,
      checkLabel(r.oc),
      checkLabel(r.ef),
      checkLabel(r.jaw),
      checkLabel(r.bus),
      r.evidence.complete,
      r.evidence.gaps.join('; '),
      r._caps.join('; '),
      r.rc.join('; '),
      r.ac.join('; '),
      a.owner || '',
      a.status || 'Open',
      a.target || '',
      a.notes || '',
      'Not estimable',
      'Not validated',
      JSON.stringify(cfg.weights),
      JSON.stringify(cfg.limits),
      JSON.stringify(cfg.crmVerification),
      JSON.stringify(cfg.enabled),
      ...EXTRA_PARAMS.map((p) => r._optional?.[p.key] || 'Not recorded'),
    ];
  });

  const csv = '\ufeff' + [hdr, ...records].map((row) => row.map(csvQuote).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export function gridFlagged(r: ScoredBreaker, cfg: HiConfig): boolean {
  return r.priority === 'P1' || r.priority === 'P2' || crmReview(r, cfg);
}

export const PRIORITY_ORDER: Record<PriorityLevel, number> = {
  P1: 0,
  P2: 1,
  P3: 2,
  DATA: 3,
  P4: 4,
};

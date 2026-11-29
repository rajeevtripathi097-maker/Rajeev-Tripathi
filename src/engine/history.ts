import historyJson from '../data/trippingHistory.json';
import {
  ActionItem,
  HistoryEvent,
  HistoryMatchFilter,
  HistoryQueueType,
  HistoryReview,
  HistoryScope,
  HistoryVoltageMode,
  ScoredBreaker,
} from '../types/brpl';
import { csvQuote } from './scoring';

export const HISTORY_EVENTS: HistoryEvent[] = historyJson as unknown as HistoryEvent[];
export const HISTORY_REVIEW_KEY = 'brpl_bkr_historical_crosswalk_review_v1';
export const HISTORY_YEARS = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026];

export const ABNORMAL_SYMPTOM_CAUSES = [
  'Flash / interrupter / limb damage',
  'Tulip / contact / shutter',
  'Coil / control / delayed operation',
];

export function loadHistoryReviews(): Record<number, HistoryReview> {
  try {
    const raw = localStorage.getItem(HISTORY_REVIEW_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveHistoryReviews(reviews: Record<number, HistoryReview>): boolean {
  try {
    localStorage.setItem(HISTORY_REVIEW_KEY, JSON.stringify(reviews));
    return true;
  } catch {
    return false;
  }
}

export function isInHistoryScope(e: HistoryEvent, scope: HistoryScope): boolean {
  if (scope === 'all') return true;
  return [11, 33, 66].includes(Number(e.kv)) && (scope === 'inclusive' || !e.isOther);
}

export function filterHistoryEvents(
  scope: HistoryScope,
  vmode: HistoryVoltageMode,
  year: string,
  voltage: string,
  circle: string,
  matchFilter: HistoryMatchFilter,
  query: string,
  reviews: Record<number, HistoryReview>
): HistoryEvent[] {
  const q = query.trim().toLowerCase();
  return HISTORY_EVENTS.filter((e) => {
    if (!isInHistoryScope(e, scope)) return false;
    if (year !== 'all' && String(e.year) !== year) return false;
    if (voltage !== 'all' && String(e[vmode]) !== voltage) return false;
    if (circle !== 'all' && e.circle !== circle) return false;
    if (matchFilter === 'candidate' && !e.candidateIds.length) return false;
    if (matchFilter === 'unlinked' && e.candidateIds.length > 0) return false;
    if (matchFilter === 'disputed' && !e.classificationConflict) return false;
    if (matchFilter === 'reviewed' && !reviews[e.row]) return false;
    if (
      q &&
      ![e.row, e.date, e.circle, e.grid, e.equipment, e.reason, e.trip, e.cause, e.candidateIds.join(' ')]
        .join(' ')
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  });
}

export const normLabel = (v: unknown): string =>
  String(v || '')
    .toUpperCase()
    .replace(/[_-]/g, ' ')
    .replace(/\bGRID\b/g, '')
    .replace(/[^A-Z0-9]/g, '');

export interface GroupedEvents {
  key: string;
  rows: HistoryEvent[];
  count: number;
  label: string;
  sub: string;
}

export function computeReliabilityGroups(events: HistoryEvent[]) {
  const groupBy = (keyFn: (e: HistoryEvent) => string) => {
    const map = new Map<string, HistoryEvent[]>();
    for (const e of events) {
      const k = keyFn(e);
      const list = map.get(k);
      if (list) list.push(e);
      else map.set(k, [e]);
    }
    return [...map.entries()]
      .map(([key, rows]) => ({ key, rows, count: rows.length }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  };

  const gridGroups: GroupedEvents[] = groupBy((e) => `${e.circle}|${normLabel(e.grid)}`).map((g) => ({
    ...g,
    label: g.rows[0].grid,
    sub: `${g.rows[0].circle} · ${g.rows.filter((r) => ABNORMAL_SYMPTOM_CAUSES.includes(r.cause)).length} explicit symptom rows`,
  }));

  const repeatGroups: GroupedEvents[] = groupBy(
    (e) => `${e.circle}|${normLabel(e.grid)}|${e.kv}|${normLabel(e.equipment)}`
  )
    .filter((g) => g.count >= 2)
    .map((g) => ({
      ...g,
      label: g.rows[0].equipment,
      sub: `${g.rows[0].grid} · ${g.rows[0].kv} kV · ${[...new Set(g.rows.map((r) => r.year))].join(', ')}`,
    }));

  const symptomGroups: GroupedEvents[] = ABNORMAL_SYMPTOM_CAUSES.map((cause) => {
    const rows = events.filter((e) => e.cause === cause);
    return {
      key: cause,
      rows,
      count: rows.length,
      label: cause,
      sub: `${rows.length} reported event${rows.length === 1 ? '' : 's'}`,
    };
  });

  return { gridGroups, repeatGroups, symptomGroups };
}

export interface JointQueueItem {
  r: ScoredBreaker;
  events: HistoryEvent[];
  cue: string;
}

export function buildJointQueue(
  events: HistoryEvent[],
  breakers: ScoredBreaker[],
  queueType: HistoryQueueType,
  search: string
): JointQueueItem[] {
  const evMap = new Map<string, HistoryEvent[]>();
  for (const e of events) {
    for (const id of e.candidateIds || []) {
      const list = evMap.get(id);
      if (list) list.push(e);
      else evMap.set(id, [e]);
    }
  }

  let items = breakers.map((r) => {
    const ev = evMap.get(r.eq) || [];
    const after = ev.filter((e) => e.year >= 2025).length;
    const high = r.rk === 'Critical' || r.rk === 'High';
    const repeat = ev.length >= 2;
    let cue = 'Check contextual event against breaker bay / serial before attribution';
    if (high && repeat) cue = 'P1/P2 tests + repeated contextual events · validate RCA & bay';
    else if (high) cue = 'Adverse 2025 tests · prioritise OEM retest + field ID verification';
    else if (after) cue = '2025–26 event context · post-test outcome review; verify CB identity';
    else if (repeat) cue = 'Repeated historical label · investigate replacement/closure history';
    return { r, events: ev, cue };
  });

  if (queueType === 'urgent') items = items.filter((x) => x.r.priority === 'P1' || x.r.priority === 'P2');
  else if (queueType === 'candidate') items = items.filter((x) => x.events.length > 0);
  else if (queueType === 'watch') items = items.filter((x) => x.r.priority === 'P3');
  else if (queueType === 'gaps') items = items.filter((x) => x.r.hi == null);

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    items = items.filter((x) => [x.r.eq, x.r.g, x.r.ck, x.r.d].join(' ').toLowerCase().includes(q));
  }

  const order: Record<string, number> = { P1: 0, P2: 1, P3: 2, DATA: 3, P4: 4 };
  return items.sort(
    (a, b) =>
      (order[a.r.priority] ?? 5) - (order[b.r.priority] ?? 5) ||
      (a.r.hi ?? 101) - (b.r.hi ?? 101) ||
      b.events.length - a.events.length ||
      a.r.eq.localeCompare(b.r.eq)
  );
}

export function exportHistoryEventsCsv(
  rows: HistoryEvent[],
  filename: string,
  reviews: Record<number, HistoryReview>
): void {
  const cols: Array<[string, (e: HistoryEvent) => unknown]> = [
    ['Excel Row', (e) => e.row],
    ['Date', (e) => e.date],
    ['Year', (e) => e.year],
    ['Circle', (e) => e.circle],
    ['Grid', (e) => e.grid],
    ['Original Equipment', (e) => e.equipment],
    ['Protection Trip', (e) => e.trip],
    ['Reported Detailed Reason', (e) => e.reason],
    ['Symptom Group', (e) => e.cause],
    ['Source Voltage', (e) => e.sourceVoltage],
    ['Historical Candidate kV', (e) => e.kv],
    ['Equipment-label kV', (e) => e.equipmentKV],
    ['Original Classification', (e) => e.classification],
    ['Other-end CB', (e) => e.isOther],
    ['Proposed kV for mapping', (e) => e.matchVoltage],
    ['kV discrepancy', (e) => e.classificationConflict],
    ['Candidate 2025 Equipment IDs', (e) => e.candidateIds.join('; ')],
    [
      'Link Status',
      (e) => (reviews[e.row] ? 'User review recorded' : e.candidateIds.length ? 'Candidate only' : 'No context match'),
    ],
    ['Review evidence', (e) => reviews[e.row]?.note || ''],
    ['Reviewed breaker ID', (e) => reviews[e.row]?.eq || ''],
  ];
  const csv =
    '\ufeff' +
    [cols.map((c) => c[0]), ...rows.map((r) => cols.map((c) => c[1](r)))]
      .map((a) => a.map(csvQuote).join(','))
      .join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}

export function exportJointQueueCsv(
  items: JointQueueItem[],
  actions: Record<string, ActionItem>
): void {
  const head = [
    'Screen Priority',
    '2025 Breaker ID',
    'Grid',
    'kV',
    'Circuit',
    'Independent HI',
    'HI Risk',
    'Candidate Event Rows',
    'Events 2019–24',
    'Events 2025–26',
    'Source Excel Rows',
    'Maintenance Review',
    'Owner',
    'Status',
    'Target Date',
    'Action Notes',
    'Mapping Confidence',
  ];
  const rows = items.map((x) => {
    const b = x.r;
    const st = actions[b.eq] || { owner: '', status: 'Open', target: '', notes: '' };
    const reviewText = (b.ac || []).join('; ') || b.win || 'Engineering review';
    return [
      b.priority,
      b.eq,
      b.g,
      b.v,
      b.ck,
      b.hi ?? '',
      b.rk,
      x.events.length,
      x.events.filter((e) => e.year <= 2024).length,
      x.events.filter((e) => e.year >= 2025).length,
      x.events.map((e) => e.row).join(';'),
      reviewText,
      st.owner || '',
      st.status || 'Open',
      st.target || '',
      st.notes || '',
      'Contextual only, not CB serial verified',
    ];
  });
  const csv = '\ufeff' + [head, ...rows].map((r) => r.map(csvQuote).join(',')).join('\r\n');
  const u = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = u;
  a.download = 'BRPL_2025_HI_2019_2026_Maintenance_Review.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1200);
}

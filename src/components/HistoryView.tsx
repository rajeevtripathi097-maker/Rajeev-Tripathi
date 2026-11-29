import React, { useMemo, useState } from 'react';
import { Download, Search, ChevronLeft, ChevronRight, X, ArrowUpRight, AlertTriangle } from 'lucide-react';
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
import { fmtInt, fmtNum } from '../engine/scoring';
import {
  ABNORMAL_SYMPTOM_CAUSES,
  buildJointQueue,
  computeReliabilityGroups,
  exportHistoryEventsCsv,
  exportJointQueueCsv,
  filterHistoryEvents,
  HISTORY_EVENTS,
  HISTORY_YEARS,
  isInHistoryScope,
} from '../engine/history';
import { TrippingTrendChart } from './Charts';

interface HistoryViewProps {
  breakers: ScoredBreaker[];
  actions: Record<string, ActionItem>;
  reviews: Record<number, HistoryReview>;
  selectedEventRow: number | null;
  onSelectEventRow: (row: number | null) => void;
  onSaveReview: (row: number, eq: string, note: string) => void;
  onSelectBreaker: (eq: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  breakers,
  actions,
  reviews,
  selectedEventRow,
  onSelectEventRow,
  onSaveReview,
  onSelectBreaker,
}) => {
  const [scope, setScope] = useState<HistoryScope>('core');
  const [vmode, setVmode] = useState<HistoryVoltageMode>('kv');
  const [year, setYear] = useState<string>('all');
  const [voltage, setVoltage] = useState<string>('all');
  const [circle, setCircle] = useState<string>('all');
  const [matchFilter, setMatchFilter] = useState<HistoryMatchFilter>('all');
  const [query, setQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date' | 'year' | 'candidate' | 'grid'>('date');
  const [page, setPage] = useState<number>(0);

  // Joint Maintenance Queue state
  const [queueType, setQueueType] = useState<HistoryQueueType>('urgent');
  const [queueSearch, setQueueSearch] = useState<string>('');
  const [queuePage, setQueuePage] = useState<number>(0);

  // Drilldown sheet for repeated labels / grids / symptoms
  const [groupSheet, setGroupSheet] = useState<{ title: string; subtitle: string; rows: HistoryEvent[] } | null>(
    null
  );

  // Event modal proof notes state
  const [proofMap, setProofMap] = useState<Record<string, string>>({});
  const [proofError, setProofError] = useState<string>('');

  const circles = useMemo(
    () => [...new Set(HISTORY_EVENTS.map((e) => e.circle).filter(Boolean))].sort(),
    []
  );

  const scopeEvents = useMemo(
    () => HISTORY_EVENTS.filter((e) => isInHistoryScope(e, scope)),
    [scope]
  );

  const visibleEvents = useMemo(
    () => filterHistoryEvents(scope, vmode, year, voltage, circle, matchFilter, query, reviews),
    [scope, vmode, year, voltage, circle, matchFilter, query, reviews]
  );

  const sortedEvents = useMemo(() => {
    const arr = [...visibleEvents];
    if (sortBy === 'date') arr.sort((x, y) => y.date.localeCompare(x.date) || x.row - y.row);
    else if (sortBy === 'year') arr.sort((x, y) => x.date.localeCompare(y.date));
    else if (sortBy === 'candidate')
      arr.sort((x, y) => y.candidateIds.length - x.candidateIds.length || y.date.localeCompare(x.date));
    else arr.sort((x, y) => x.grid.localeCompare(y.grid) || y.date.localeCompare(x.date));
    return arr;
  }, [visibleEvents, sortBy]);

  const perPage = 20;
  const totalPages = Math.max(1, Math.ceil(sortedEvents.length / perPage));
  const safePage = Math.min(page, totalPages - 1);
  const eventSlice = sortedEvents.slice(safePage * perPage, (safePage + 1) * perPage);

  const { gridGroups, repeatGroups, symptomGroups } = useMemo(
    () => computeReliabilityGroups(visibleEvents),
    [visibleEvents]
  );

  const jointQueue = useMemo(
    () => buildJointQueue(visibleEvents, breakers, queueType, queueSearch),
    [visibleEvents, breakers, queueType, queueSearch]
  );
  const queuePerPage = 12;
  const queueTotalPages = Math.max(1, Math.ceil(jointQueue.length / queuePerPage));
  const safeQueuePage = Math.min(queuePage, queueTotalPages - 1);
  const queueSlice = jointQueue.slice(safeQueuePage * queuePerPage, (safeQueuePage + 1) * queuePerPage);

  const candidateEvents = visibleEvents.filter((e) => e.candidateIds.length > 0);
  const distinctCandidateIds = useMemo(
    () => [...new Set(candidateEvents.flatMap((e) => e.candidateIds))],
    [candidateEvents]
  );
  const disputedCount = visibleEvents.filter((e) => e.classificationConflict).length;
  const reviewedCount = visibleEvents.filter((e) => Boolean(reviews[e.row])).length;
  const symptomEvents = visibleEvents.filter((e) => ABNORMAL_SYMPTOM_CAUSES.includes(e.cause));

  const matrixCols = useMemo(() => {
    const kvs = [...new Set(visibleEvents.map((e) => String(e[vmode])))].sort((a, b) => Number(a) - Number(b));
    return kvs.length ? kvs : ['11', '33', '66'];
  }, [visibleEvents, vmode]);

  const selectedEvent = useMemo(
    () => (selectedEventRow != null ? HISTORY_EVENTS.find((e) => e.row === selectedEventRow) || null : null),
    [selectedEventRow]
  );

  const breakerMap = useMemo(() => new Map(breakers.map((b) => [b.eq, b])), [breakers]);

  return (
    <div className="flex flex-col gap-5">
      {/* Scope & Filters */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              2019–2026 EHV Tripping & Reliability Intelligence
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Historical records are source context only; 2025 HI never receives an automatic trip penalty.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                exportHistoryEventsCsv(
                  visibleEvents,
                  `BRPL_EHV_2019_2026_Events_${visibleEvents.length}.csv`,
                  reviews
                )
              }
              className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" /> Events CSV
            </button>
            <button
              type="button"
              onClick={() =>
                exportHistoryEventsCsv(
                  HISTORY_EVENTS.filter((e) => e.candidateIds.length > 0 || Boolean(reviews[e.row])),
                  'BRPL_2025_HI_History_Candidate_Crosswalk.csv',
                  reviews
                )
              }
              className="min-h-[42px] px-3 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" /> Crosswalk CSV
            </button>
          </div>
        </div>

        {/* Scope Buttons */}
        <div className="grid grid-cols-3 gap-2">
          {([
            ['core', 'Own 11/33/66 kV (204)'],
            ['inclusive', 'Incl. other-end (224)'],
            ['all', 'All flagged (272)'],
          ] as const).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setScope(val);
                setPage(0);
              }}
              className={`min-h-[44px] px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                scope === val
                  ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                  : 'bg-[var(--surface-subtle)]/40 text-[var(--text-primary)] border-[var(--border-hairline)]'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search grid, equipment, trip reason, row..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-sm"
            />
          </div>

          <select
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(0);
            }}
            aria-label="Filter year"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="all">All years (2019–26)</option>
            {HISTORY_YEARS.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <select
            value={voltage}
            onChange={(e) => {
              setVoltage(e.target.value);
              setPage(0);
            }}
            aria-label="Filter voltage"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="all">All kV</option>
            <option value="11">11 kV</option>
            <option value="33">33 kV</option>
            <option value="66">66 kV</option>
            <option value="220">220 kV</option>
            <option value="400">400 kV</option>
          </select>

          <select
            value={circle}
            onChange={(e) => {
              setCircle(e.target.value);
              setPage(0);
            }}
            aria-label="Filter circle"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="all">All circles</option>
            {circles.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={matchFilter}
            onChange={(e) => {
              setMatchFilter(e.target.value as HistoryMatchFilter);
              setPage(0);
            }}
            aria-label="Filter crosswalk status"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="all">All link statuses</option>
            <option value="candidate">Suggested candidates</option>
            <option value="unlinked">Unlinked rows</option>
            <option value="disputed">kV discrepancy</option>
            <option value="reviewed">User reviewed</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-muted)]">kV basis:</span>
            <button
              type="button"
              onClick={() => setVmode(vmode === 'kv' ? 'equipmentKV' : 'kv')}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] font-semibold text-[var(--brand-primary)]"
            >
              {vmode === 'kv' ? 'Proposed candidate kV' : 'Equipment-label kV'}
            </button>
          </div>
          <span className="text-[var(--text-muted)] font-mono-num">
            Scope pool: {scopeEvents.length} rows · Showing {visibleEvents.length}
          </span>
        </div>
      </section>

      {/* Summary Stat Tiles */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {[
          { label: 'Event rows', val: visibleEvents.length, sub: 'In current filters', filter: 'all' as HistoryMatchFilter },
          {
            label: 'Suggested links',
            val: candidateEvents.length,
            sub: 'Contextual only',
            filter: 'candidate' as HistoryMatchFilter,
          },
          {
            label: 'Possible 2025 IDs',
            val: distinctCandidateIds.length,
            sub: 'Unverified serial',
            filter: 'candidate' as HistoryMatchFilter,
          },
          {
            label: 'Unlinked rows',
            val: visibleEvents.length - candidateEvents.length,
            sub: 'Bay ID needed',
            filter: 'unlinked' as HistoryMatchFilter,
          },
          {
            label: 'kV discrepancy',
            val: disputedCount,
            sub: 'Source vs label',
            filter: 'disputed' as HistoryMatchFilter,
          },
          {
            label: 'Reviewed links',
            val: reviewedCount,
            sub: 'Local field notes',
            filter: 'reviewed' as HistoryMatchFilter,
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => {
              setMatchFilter(card.filter);
              setPage(0);
            }}
            className="p-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-left hover:border-[var(--brand-primary)] min-h-[84px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">{card.label}</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--text-primary)] mt-1">
              {fmtInt(card.val)}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">{card.sub}</div>
          </button>
        ))}
      </section>

      {/* Trend Chart + Annual kV Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Annual Tripping Trajectory (2019–2026)</h3>
            <p className="text-xs text-[var(--text-muted)]">Tap any year on the chart to inspect or filter</p>
          </div>
          <TrippingTrendChart
            events={visibleEvents}
            vmode={vmode}
            onSelectYear={(y) => {
              setYear((prev) => (prev === String(y) ? 'all' : String(y)));
              setPage(0);
            }}
          />
        </section>

        <section className="lg:col-span-5 p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold">Annual kV Matrix</h3>
            <p className="text-xs text-[var(--text-muted)]">Exact recorded event counts by calendar year</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono-num">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                  <th className="py-2 text-left">Year</th>
                  {matrixCols.map((c) => (
                    <th key={c} className="py-2 text-right">
                      {c} kV
                    </th>
                  ))}
                  <th className="py-2 text-right font-bold text-[var(--text-primary)]">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {HISTORY_YEARS.map((y) => {
                  const rowTotal = visibleEvents.filter((e) => e.year === y).length;
                  return (
                    <tr key={y}>
                      <td className="py-1.5 font-semibold">{y}</td>
                      {matrixCols.map((c) => (
                        <td key={c} className="py-1.5 text-right text-[var(--text-secondary)]">
                          {visibleEvents.filter((e) => e.year === y && String(e[vmode]) === c).length}
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-bold">{rowTotal}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-[var(--border-strong)] font-bold">
                <tr>
                  <td className="py-2">Total</td>
                  {matrixCols.map((c) => (
                    <td key={c} className="py-2 text-right">
                      {visibleEvents.filter((e) => String(e[vmode]) === c).length}
                    </td>
                  ))}
                  <td className="py-2 text-right">{visibleEvents.length}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>

      {/* Reliability Intelligence: Repeated Labels, Grid Hotspots, Reported Symptoms */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2.5">
          <div>
            <h3 className="text-sm font-bold">Repeated Equipment Labels</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {repeatGroups.length} repeat groups · {repeatGroups.reduce((s, g) => s + g.count, 0)} rows
            </p>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {repeatGroups.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">No repeated labels for selected filters.</p>
            ) : (
              repeatGroups.slice(0, 5).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() =>
                    setGroupSheet({
                      title: `Repeated Label · ${g.label}`,
                      subtitle: `${g.sub} · physical CB identity unverified`,
                      rows: g.rows,
                    })
                  }
                  className="w-full py-2.5 text-left hover:bg-[var(--surface-subtle)]/50 px-1.5 rounded-lg flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{g.label}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">{g.sub}</div>
                  </div>
                  <strong className="text-sm font-mono-num text-[var(--status-watch)] shrink-0">{g.count}</strong>
                </button>
              ))
            )}
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2.5">
          <div>
            <h3 className="text-sm font-bold">Historical Grid Hotspots</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {gridGroups.filter((g) => g.count >= 2).length} grids with ≥2 event rows (not failure rate)
            </p>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {gridGroups.slice(0, 5).map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() =>
                  setGroupSheet({
                    title: `Grid Hotspot · ${g.label}`,
                    subtitle: `${g.count} recorded event rows · not normalized failure rate`,
                    rows: g.rows,
                  })
                }
                className="w-full py-2.5 text-left hover:bg-[var(--surface-subtle)]/50 px-1.5 rounded-lg flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{g.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">{g.sub}</div>
                </div>
                <strong className="text-sm font-mono-num text-[var(--brand-primary)] shrink-0">{g.count}</strong>
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2.5">
          <div>
            <h3 className="text-sm font-bold">Reported Abnormal Symptoms</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {symptomEvents.length} rows describing flash, contact, or coil symptoms
            </p>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {symptomGroups.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() =>
                  setGroupSheet({
                    title: g.label,
                    subtitle: 'Source-reported symptom text, not confirmed failure root cause',
                    rows: g.rows,
                  })
                }
                className="w-full py-2.5 text-left hover:bg-[var(--surface-subtle)]/50 px-1.5 rounded-lg flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{g.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{g.sub}</div>
                </div>
                <strong className="text-sm font-mono-num text-[var(--status-critical)] shrink-0">{g.count}</strong>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Joint Maintenance Priority Queue */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Joint Maintenance Review Queue (2025 HI + 2019–26 Context)</h3>
            <p className="text-xs text-[var(--text-muted)] font-mono-num">
              {fmtInt(jointQueue.length)} breakers in queue ·{' '}
              {fmtInt(jointQueue.filter((x) => x.events.length > 0).length)} with contextual event links
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportJointQueueCsv(jointQueue, actions)}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" /> Queue CSV
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={queueType}
            onChange={(e) => {
              setQueueType(e.target.value as HistoryQueueType);
              setQueuePage(0);
            }}
            className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="urgent">P1 / P2 urgent & priority</option>
            <option value="candidate">With contextual event links</option>
            <option value="watch">P3 planned review</option>
            <option value="gaps">Not assessable (DATA)</option>
            <option value="all">All 1,075 breakers</option>
          </select>
          <input
            type="search"
            value={queueSearch}
            onChange={(e) => {
              setQueueSearch(e.target.value);
              setQueuePage(0);
            }}
            placeholder="Filter joint queue by ID, grid..."
            className="flex-1 min-w-[200px] min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-xs"
          />
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {queueSlice.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">No breakers in selected queue.</div>
          ) : (
            queueSlice.map(({ r, events, cue }) => {
              const pre = events.filter((e) => e.year <= 2024).length;
              const post = events.filter((e) => e.year >= 2025).length;
              const st = actions[r.eq]?.status || 'Open';
              return (
                <div key={r.eq} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold font-mono-num">
                      <span
                        className={
                          r.priority === 'P1'
                            ? 'text-[var(--status-critical)]'
                            : r.priority === 'P2'
                            ? 'text-[var(--status-watch)]'
                            : 'text-[var(--brand-primary)]'
                        }
                      >
                        {r.priority}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectBreaker(r.eq)}
                        className="text-[var(--text-primary)] hover:text-[var(--brand-primary)] underline-offset-2 hover:underline"
                      >
                        {r.eq}
                      </button>
                      <span className="font-normal text-[var(--text-muted)]">
                        {r.g} · {r.v} kV · HI {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                      {cue} · Status: {st}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono-num">
                    {events.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setGroupSheet({
                            title: `Candidate links · ${r.eq}`,
                            subtitle: `${events.length} historical source events (19–24: ${pre}, 25–26: ${post}) · serial not verified`,
                            rows: events,
                          })
                        }
                        className="min-h-[38px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-[var(--status-watch)] font-semibold"
                      >
                        {events.length} proposed ({pre}/{post})
                      </button>
                    ) : (
                      <span className="text-[var(--text-muted)]">None linked</span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between text-xs pt-1">
          <span className="font-mono-num text-[var(--text-muted)]">
            Page {safeQueuePage + 1}/{queueTotalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safeQueuePage === 0}
              onClick={() => setQueuePage((p) => Math.max(0, p - 1))}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={safeQueuePage >= queueTotalPages - 1}
              onClick={() => setQueuePage((p) => Math.min(queueTotalPages - 1, p + 1))}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Full Source Event Register */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Historical Source Event Register</h3>
            <p className="text-xs text-[var(--text-muted)]">Tap any event row to inspect source details & record field review</p>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort event register"
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="date">Newest date first</option>
            <option value="year">Oldest date first</option>
            <option value="candidate">Most candidate IDs</option>
            <option value="grid">Grid A–Z</option>
          </select>
        </div>

        <div className="divide-y divide-[var(--border-hairline)]">
          {eventSlice.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">No historical events match filters.</div>
          ) : (
            eventSlice.map((e) => {
              const rev = reviews[e.row];
              return (
                <button
                  key={e.row}
                  type="button"
                  onClick={() => {
                    setProofError('');
                    onSelectEventRow(e.row);
                  }}
                  className="w-full py-3 text-left hover:bg-[var(--surface-subtle)]/50 px-1.5 rounded-lg flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold font-mono-num">
                      <span className="text-[var(--brand-primary)]">#{e.row}</span>
                      <span>{e.date}</span>
                      <span className="text-[var(--text-secondary)] font-sans">{e.circle} · {e.grid}</span>
                      <span>
                        {e.sourceVoltage}/{e.kv} kV{e.classificationConflict ? ' ↔' : ''}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] mt-0.5 truncate">
                      {e.equipment} · {e.cause}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] line-clamp-2 mt-0.5">
                      {e.reason || e.trip}
                    </div>
                  </div>
                  <div className="text-right shrink-0 text-[11px] font-semibold">
                    <div className={e.candidateIds.length ? 'text-[var(--status-watch)]' : 'text-[var(--text-muted)]'}>
                      {e.candidateIds.length ? `${e.candidateIds.length} candidate(s)` : 'Unlinked'}
                    </div>
                    <div className={rev ? 'text-[var(--status-healthy)]' : 'text-[var(--text-muted)]'}>
                      {rev ? 'Reviewed' : e.classificationConflict ? 'kV review' : 'Check ID'}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs pt-1">
          <span className="font-mono-num text-[var(--text-muted)]">
            {sortedEvents.length
              ? `${safePage * perPage + 1}–${Math.min(sortedEvents.length, (safePage + 1) * perPage)} of ${sortedEvents.length}`
              : '0 rows'}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40 flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40 flex items-center gap-1"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Group Drilldown Sheet */}
      {groupSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) setGroupSheet(null);
          }}
        >
          <div className="w-full md:max-w-3xl max-h-[88dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="text-base font-bold">{groupSheet.title}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{groupSheet.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setGroupSheet(null)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)] pb-safe">
              {groupSheet.rows.slice(0, 80).map((e) => (
                <button
                  key={e.row}
                  type="button"
                  onClick={() => {
                    setGroupSheet(null);
                    setProofError('');
                    onSelectEventRow(e.row);
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)]/50 flex flex-col gap-1"
                >
                  <div className="text-xs font-bold font-mono-num">
                    Excel #{e.row} · {e.date} · {e.grid} · {e.kv} kV
                  </div>
                  <div className="text-xs text-[var(--text-primary)]">{e.equipment}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">{e.reason || e.cause}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Historical Event Detail & Crosswalk Review Sheet */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={(e) => {
            if (e.target === e.currentTarget) onSelectEventRow(null);
          }}
        >
          <div className="w-full md:max-w-3xl max-h-[92dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
              <div>
                <h3 className="text-base font-bold font-mono-num">
                  Historical Event · Excel Row #{selectedEvent.row}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {selectedEvent.date} · {selectedEvent.circle} · {selectedEvent.grid} · {selectedEvent.classification}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectEventRow(null)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4 pb-safe">
              <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl text-xs">
                {[
                  ['Original equipment', selectedEvent.equipment],
                  ['Protection indication / trip', selectedEvent.trip || '—'],
                  ['Reported detailed reason', selectedEvent.reason || '—'],
                  ['Symptom category', selectedEvent.cause],
                  ['Source / reviewed kV', `${selectedEvent.sourceVoltage} / ${selectedEvent.kv} kV`],
                  ['Proposed match kV / basis', `${selectedEvent.matchVoltage} kV · ${selectedEvent.matchBasis}`],
                ].map(([l, v]) => (
                  <div key={l} className="px-3 py-2 flex flex-col sm:flex-row sm:justify-between gap-1">
                    <span className="text-[var(--text-muted)]">{l}</span>
                    <strong className="text-[var(--text-primary)] sm:text-right">{v}</strong>
                  </div>
                ))}
              </div>

              {selectedEvent.classificationConflict && (
                <div className="p-3 rounded-xl border border-[var(--status-watch)]/40 bg-[var(--status-watch)]/10 text-xs text-[var(--status-watch)] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Different kV references appear in source vs review. This may reflect an 11 kV breaker in a 33/66 kV
                    substation; verify physical bay before attributing.
                  </span>
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  2025 Candidate Crosswalk · {selectedEvent.candidateIds.length} IDs
                </h4>
                {selectedEvent.candidateIds.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] p-3 rounded-xl border border-[var(--border-hairline)]">
                    No safe contextual match identified. Do not attribute from grid name alone; obtain physical bay
                    register and CB serial.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {selectedEvent.candidateIds.map((eq) => {
                      const b = breakerMap.get(eq);
                      const existingReview = reviews[selectedEvent.row]?.eq === eq ? reviews[selectedEvent.row] : null;
                      const draftNote = proofMap[`${selectedEvent.row}:${eq}`] ?? existingReview?.note ?? '';
                      return (
                        <div
                          key={eq}
                          className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/35 flex flex-col gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <strong className="text-sm font-mono-num text-[var(--text-primary)]">{eq}</strong>
                            <button
                              type="button"
                              onClick={() => {
                                onSelectEventRow(null);
                                onSelectBreaker(eq);
                              }}
                              className="min-h-[38px] px-3 rounded-lg bg-[var(--brand-primary)] text-white font-semibold flex items-center gap-1"
                            >
                              Open 2025 HI <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {b && (
                            <div className="text-[var(--text-secondary)]">
                              {b.g} · {b.v} kV · {b.ck} · 2025 HI:{' '}
                              <strong className="font-mono-num">{b.hi == null ? 'N/A' : fmtNum(b.hi, 1)}</strong>
                            </div>
                          )}
                          {existingReview && (
                            <div className="text-[var(--status-healthy)] font-semibold">
                              Recorded local review: {existingReview.note}
                            </div>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2 pt-1">
                            <input
                              type="text"
                              maxLength={180}
                              value={draftNote}
                              onChange={(ev) => {
                                setProofError('');
                                setProofMap((m) => ({ ...m, [`${selectedEvent.row}:${eq}`]: ev.target.value }));
                              }}
                              placeholder="CB serial / bay mapping evidence (min 5 chars)"
                              className="flex-1 min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const trimmed = draftNote.trim();
                                if (trimmed.length < 5) {
                                  setProofError('Enter at least 5 characters of bay / CB serial evidence.');
                                  return;
                                }
                                setProofError('');
                                onSaveReview(selectedEvent.row, eq, trimmed);
                              }}
                              className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] font-semibold whitespace-nowrap shrink-0"
                            >
                              Record field review
                            </button>
                          </div>
                          {proofError && <div className="text-[var(--status-critical)] font-semibold">{proofError}</div>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

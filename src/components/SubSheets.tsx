import React, { useMemo, useState } from 'react';
import { X, Download, Printer, Search, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  ActionItem,
  FleetSnapshot,
  HiConfig,
  PortalTheme,
  ScoredBreaker,
  VoltageLevel,
} from '../types/brpl';
import {
  DATASET,
  exportBreakersCsv,
  fmtInt,
  fmtNum,
  fmtPercent,
  gridFlagged,
  PRIORITY_ORDER,
  riskLabel,
} from '../engine/scoring';
import { HISTORY_EVENTS, HISTORY_YEARS } from '../engine/history';

export type RegisterFilterContext =
  | { kind: 'kpi'; key: 'unique' | 'assessable' | 'mean' | 'healthy'; title: string; subtitle: string }
  | { kind: 'alert'; key: string; title: string; subtitle: string }
  | { kind: 'priority'; level: 'All' | 'P1' | 'P2' | 'P3' | 'DATA'; title: string; subtitle: string }
  | { kind: 'voltage'; voltage: VoltageLevel; title: string; subtitle: string }
  | { kind: 'grid'; grid: string; title: string; subtitle: string }
  | { kind: 'age'; title: string; subtitle: string };

interface RegisterSheetProps {
  context: RegisterFilterContext;
  records: ScoredBreaker[];
  config: HiConfig;
  actions: Record<string, ActionItem>;
  onClose: () => void;
  onSelectBreaker: (eq: string) => void;
  onOpenGridDirectory: () => void;
}

export const BreakerRegisterSheet: React.FC<RegisterSheetProps> = ({
  context,
  records,
  config,
  actions,
  onClose,
  onSelectBreaker,
  onOpenGridDirectory,
}) => {
  const [search, setSearch] = useState('');
  const [kvFilter, setKvFilter] = useState<string>(context.kind === 'voltage' ? String(context.voltage) : '');
  const [riskFilter, setRiskFilter] = useState<string>('');
  const [ageBand, setAgeBand] = useState<string>('');
  const [gridMode, setGridMode] = useState<string>('');
  const [sortBy, setSortBy] = useState<'worst' | 'best' | 'grid' | 'age'>(
    context.kind === 'age' ? 'age' : context.kind === 'kpi' && context.key === 'healthy' ? 'best' : 'worst'
  );
  const [page, setPage] = useState(0);
  const perPage = 50;

  const baseRecords = useMemo(() => {
    if (context.kind === 'kpi') {
      if (context.key === 'assessable' || context.key === 'mean') return records.filter((r) => r.hi != null);
      if (context.key === 'healthy') return records.filter((r) => r.rk === 'Low');
      return records;
    }
    if (context.kind === 'alert') {
      if (context.key === 'urgent') return records.filter((r) => r.priority === 'P1');
      if (context.key === 'watch') return records.filter((r) => r.rk === 'Medium');
      if (context.key === 'high') return records.filter((r) => r.rk === 'High');
      if (context.key === 'critical') return records.filter((r) => r.rk === 'Critical');
      if (context.key === 'opening')
        return records.filter((r) => r.open != null && r.open > config.limits.opening);
      if (context.key === 'na') return records.filter((r) => r.hi == null);
      if (context.key === 'crm') return records.filter((r) => r.cm != null && r.cm > config.limits.crm);
      return records;
    }
    if (context.kind === 'priority') {
      return records.filter(
        (r) =>
          ['P1', 'P2', 'P3', 'DATA'].includes(r.priority) &&
          (context.level === 'All' || r.priority === context.level)
      );
    }
    if (context.kind === 'voltage') {
      return records.filter((r) => r.v === context.voltage);
    }
    if (context.kind === 'grid') {
      return records.filter((r) => (r.g || 'Unknown grid') === context.grid);
    }
    if (context.kind === 'age') {
      return records.filter((r) => r.age != null && r.hi != null);
    }
    return records;
  }, [context, records, config.limits.crm, config.limits.opening]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseRecords
      .filter((r) => {
        if (kvFilter && String(r.v) !== kvFilter) return false;
        if (riskFilter && r.rk !== riskFilter) return false;
        if (context.kind === 'grid' && gridMode) {
          if (gridMode === 'flag' && !gridFlagged(r, config)) return false;
          if (gridMode !== 'flag' && r.priority !== gridMode) return false;
        }
        if (context.kind === 'age' && ageBand) {
          if (r.age == null) return false;
          if (ageBand === '30' && r.age < 30) return false;
          if (ageBand !== '30') {
            const lo = Number(ageBand);
            if (r.age < lo || r.age >= lo + 10) return false;
          }
        }
        if (q && ![r.eq, r.g, r.ck, r.d, r.priority].join(' ').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'best') return (b.hi ?? -1) - (a.hi ?? -1) || a.eq.localeCompare(b.eq);
        if (sortBy === 'grid') return a.g.localeCompare(b.g) || a.eq.localeCompare(b.eq);
        if (sortBy === 'age') return (b.age ?? -1) - (a.age ?? -1) || (a.hi ?? 101) - (b.hi ?? 101);
        return (
          (PRIORITY_ORDER[a.priority] ?? 5) - (PRIORITY_ORDER[b.priority] ?? 5) ||
          (a.hi ?? 101) - (b.hi ?? 101) ||
          a.eq.localeCompare(b.eq)
        );
      });
  }, [baseRecords, kvFilter, riskFilter, gridMode, ageBand, search, sortBy, context.kind, config]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages - 1);
  const slice = filtered.slice(safePage * perPage, (safePage + 1) * perPage);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-4xl max-h-[92dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <span className="w-10 h-1.5 rounded-full bg-[var(--border-strong)]" />
        </div>

        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
          <div className="min-w-0">
            <h2 className="text-base md:text-lg font-bold text-[var(--text-primary)] truncate">
              {context.title} · <span className="font-mono-num">{fmtInt(filtered.length)}</span>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">{context.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close register"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        <div className="p-3 md:px-4 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search equipment ID, grid, circuit..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <select
            value={kvFilter}
            onChange={(e) => {
              setKvFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by voltage"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <option value="">All kV</option>
            <option value="11">11 kV</option>
            <option value="33">33 kV</option>
            <option value="66">66 kV</option>
          </select>

          <select
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by risk band"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <option value="">All bands</option>
            <option value="Critical">Critical</option>
            <option value="High">High Risk</option>
            <option value="Medium">Watch</option>
            <option value="Low">Prov. Healthy</option>
            <option value="NA">Not Assessable</option>
          </select>

          {context.kind === 'age' && (
            <select
              value={ageBand}
              onChange={(e) => {
                setAgeBand(e.target.value);
                setPage(0);
              }}
              aria-label="Filter by age band"
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="">All ages</option>
              <option value="0">0–9 yrs</option>
              <option value="10">10–19 yrs</option>
              <option value="20">20–29 yrs</option>
              <option value="30">30+ yrs</option>
            </select>
          )}

          {context.kind === 'grid' && (
            <>
              <select
                value={gridMode}
                onChange={(e) => {
                  setGridMode(e.target.value);
                  setPage(0);
                }}
                aria-label="Filter grid breakers"
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="">All grid breakers</option>
                <option value="flag">Engineering flags only</option>
                <option value="P1">P1 only</option>
                <option value="P2">P2 only</option>
                <option value="P3">P3 only</option>
              </select>
              <button
                type="button"
                onClick={onOpenGridDirectory}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--brand-primary)] whitespace-nowrap shrink-0"
              >
                All grids
              </button>
            </>
          )}

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort breakers"
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold text-[var(--text-primary)]"
          >
            <option value="worst">Priority / Lowest HI</option>
            <option value="best">Highest HI</option>
            <option value="grid">Grid A–Z</option>
            <option value="age">Oldest first</option>
          </select>

          <button
            type="button"
            onClick={() => exportBreakersCsv(filtered, `BRPL_2025_${context.kind}_${filtered.length}.csv`, config, actions)}
            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)]">
          {slice.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              No breakers match the active filters.
            </div>
          ) : (
            slice.map((r, i) => {
              const st = actions[r.eq]?.status || 'Open';
              const hiTone =
                r.rk === 'Critical'
                  ? 'text-[var(--status-critical)]'
                  : r.rk === 'High'
                  ? 'text-[var(--status-high)]'
                  : r.rk === 'Medium'
                  ? 'text-[var(--status-watch)]'
                  : r.rk === 'Low'
                  ? 'text-[var(--status-healthy)]'
                  : 'text-[var(--status-na)]';

              return (
                <button
                  key={r.eq}
                  type="button"
                  onClick={() => onSelectBreaker(r.eq)}
                  className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)]/70 transition-colors flex items-center justify-between gap-3 min-h-[60px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)] font-mono-num">
                      <span className="text-xs font-normal text-[var(--text-muted)]">#{safePage * perPage + i + 1}</span>
                      <span className="truncate">{r.eq}</span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                      {r.v} kV · {r.g} · {r.ck || r.d}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                      {r.priority} · {riskLabel(r.rk)} · Evidence {r.evidence.label} · {st}
                    </div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <div>
                      <div className={`text-base font-bold font-mono-num ${hiTone}`}>
                        {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                        {r.age != null ? `${r.age}y` : 'Age —'}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--surface-card)] pb-safe flex items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)] font-mono-num">
            {filtered.length
              ? `${safePage * perPage + 1}–${Math.min(filtered.length, (safePage + 1) * perPage)} of ${fmtInt(filtered.length)}`
              : '0 matching'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40 font-semibold flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] disabled:opacity-40 font-semibold flex items-center gap-1"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GridDirectoryProps {
  records: ScoredBreaker[];
  config: HiConfig;
  onClose: () => void;
  onSelectGrid: (grid: string) => void;
}

export const GridDirectorySheet: React.FC<GridDirectoryProps> = ({
  records,
  config,
  onClose,
  onSelectGrid,
}) => {
  const [search, setSearch] = useState('');

  const grids = useMemo(() => {
    const map = new Map<string, ScoredBreaker[]>();
    for (const r of records) {
      const k = r.g || 'Unknown grid';
      const arr = map.get(k);
      if (arr) arr.push(r);
      else map.set(k, [r]);
    }
    return [...map.entries()]
      .map(([name, rows]) => {
        const p1 = rows.filter((r) => r.priority === 'P1').length;
        const p2 = rows.filter((r) => r.priority === 'P2').length;
        const flagged = rows.filter((r) => gridFlagged(r, config)).length;
        return { name, total: rows.length, p1, p2, flagged, pct: (100 * flagged) / rows.length };
      })
      .sort((a, b) => b.flagged - a.flagged || b.p1 - a.p1 || a.name.localeCompare(b.name));
  }, [records, config]);

  const filtered = grids.filter((g) => !search.trim() || g.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-3xl max-h-[90dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base md:text-lg font-bold">Grid-wise Engineering Risk · {grids.length} grids</h2>
            <p className="text-xs text-[var(--text-secondary)]">Select any substation grid to inspect its full breaker register</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center text-xs font-semibold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-[var(--border-hairline)]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter grid name..."
            className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 text-sm"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)] pb-safe">
          {filtered.map((g) => (
            <button
              key={g.name}
              type="button"
              onClick={() => onSelectGrid(g.name)}
              className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)]/60 flex items-center justify-between gap-3 min-h-[56px]"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">{g.name}</div>
                <div className="text-xs text-[var(--text-secondary)] font-mono-num">
                  Total {g.total} · P1 {g.p1} · P2 {g.p2}
                </div>
              </div>
              <div className="text-right shrink-0 flex items-center gap-2 font-mono-num">
                <div>
                  <div className={`text-sm font-bold ${g.flagged > 0 ? 'text-[var(--status-critical)]' : 'text-[var(--text-primary)]'}`}>
                    {g.flagged} flagged
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">{g.pct.toFixed(1)}%</div>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ReconciliationProps {
  records: ScoredBreaker[];
  onClose: () => void;
  onSelectBreaker: (eq: string) => void;
}

export const ReconciliationSheet: React.FC<ReconciliationProps> = ({
  records,
  onClose,
  onSelectBreaker,
}) => {
  const [onlyConflicts, setOnlyConflicts] = useState(false);

  const items = useMemo(
    () =>
      records.filter((r) => {
        if (onlyConflicts) return r._excel.conflict;
        return r._excel.conflict || r._excel.changed.length > 0;
      }),
    [records, onlyConflicts]
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-4xl max-h-[90dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base md:text-lg font-bold">Excel Source Reconciliation</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              2025 · Equipment ID + voltage match · latest PM date, most complete record tie-break
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center text-xs font-semibold"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)] font-mono-num">{fmtInt(DATASET.raw)}</strong> source rows ·{' '}
            <strong className="text-[var(--text-primary)] font-mono-num">{fmtInt(DATASET.unique)}</strong> unique breakers ·{' '}
            <strong className="text-[var(--text-primary)] font-mono-num">
              {records.filter((r) => r._excel.changed.length > 0).length}
            </strong>{' '}
            corrected ·{' '}
            <strong className="text-[var(--status-critical)] font-mono-num">
              {records.filter((r) => r._excel.conflict).length}
            </strong>{' '}
            same-date conflicts
          </span>
          <button
            type="button"
            onClick={() => setOnlyConflicts((v) => !v)}
            className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold ${
              onlyConflicts
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'bg-[var(--surface-card)] border-[var(--border-hairline)] text-[var(--text-primary)]'
            }`}
          >
            {onlyConflicts ? 'Showing conflicts only' : 'Show conflicts only'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)] pb-safe">
          {items.map((r) => (
            <button
              key={r.eq}
              type="button"
              onClick={() => onSelectBreaker(r.eq)}
              className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)]/60 flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold font-mono-num text-[var(--brand-primary)]">{r.eq}</span>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">
                  {r._excel.sheet} · row {r._excel.row}
                </span>
              </div>
              <div className="text-xs text-[var(--text-secondary)]">
                Corrected groups: <strong className="text-[var(--text-primary)]">{r._excel.changed.join(', ') || 'None'}</strong>
              </div>
              {r._excel.conflict && (
                <div className="text-xs text-[var(--status-critical)] font-mono-num">
                  Conflict: {r._excel.alternatives.length} alternate source row(s) on {r._excel.date} — verify before action
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

interface ExecutiveBriefProps {
  records: ScoredBreaker[];
  snapshot: FleetSnapshot;
  config: HiConfig;
  theme: PortalTheme;
  onChangeTheme: (t: PortalTheme) => void;
  onClose: () => void;
  onNavigateTab: (tab: 'overview' | 'breakers' | 'history' | 'actions' | 'model') => void;
}

export const ExecutiveBriefSheet: React.FC<ExecutiveBriefProps> = ({
  records,
  snapshot,
  config,
  theme,
  onChangeTheme,
  onClose,
  onNavigateTab,
}) => {
  const p1 = records.filter((r) => r.priority === 'P1').length;
  const p2 = records.filter((r) => r.priority === 'P2').length;
  const crit = records.filter((r) => r.rk === 'Critical').length;
  const high = records.filter((r) => r.rk === 'High').length;
  const healthy = records.filter((r) => r.rk === 'Low').length;
  const avgEvidence =
    records.reduce((s, r) => s + r.evidencePercent, 0) / Math.max(1, records.length);

  const voltageRows = ([11, 33, 66] as VoltageLevel[]).map((kv) => {
    const v = snapshot.v[kv];
    const rate = v.scored.length ? (100 * v.risk) / v.scored.length : 0;
    return { kv, total: v.all.length, hi: v.hi, risk: v.risk, rate };
  });
  const base11Rate = voltageRows[0].rate || 0;

  const topGrids = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of records) {
      if (r.priority === 'P1' || r.priority === 'P2') {
        const key = `${r.v} kV ${r.g}`;
        m.set(key, (m.get(key) || 0) + 1);
      }
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [records]);

  const ownEvents = useMemo(
    () => HISTORY_EVENTS.filter((e) => [11, 33, 66].includes(Number(e.kv)) && !e.isOther),
    []
  );
  const yearTotals = HISTORY_YEARS.map((y) => ownEvents.filter((e) => e.year === y).length);
  const symptomCount = ownEvents.filter((e) =>
    [
      'Flash / interrupter / limb damage',
      'Tulip / contact / shutter',
      'Coil / control / delayed operation',
    ].includes(e.cause)
  ).length;

  return (
    <div className="fixed inset-0 z-50 bg-[var(--surface-bg)] overflow-y-auto pt-safe pb-safe">
      <div className="max-w-5xl mx-auto px-4 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
              BRPL Engineering Executive Summary
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold text-[var(--text-primary)]">
              HT Breaker Health Index · 11 / 33 / 66 kV
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              onClick={() =>
                onChangeTheme(theme === 'executive' ? 'dark' : theme === 'dark' ? 'graphite' : 'executive')
              }
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
            >
              Theme: {theme === 'executive' ? 'Light' : theme === 'dark' ? 'Dark' : 'Graphite'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold"
            >
              Open Full Analytics →
            </button>
          </div>
        </div>

        <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
          <div className="text-base md:text-lg font-bold text-[var(--text-primary)]">
            <span className="text-[var(--status-critical)] font-mono-num">{p1}</span> urgent P1 and{' '}
            <span className="text-[var(--status-watch)] font-mono-num">{p2}</span> P2 priority reviews, independently
            of numerical HI. Provisional mean fleet HI is{' '}
            <span className="font-mono-num">{fmtNum(snapshot.mean, 1)} / 100</span> across{' '}
            <span className="font-mono-num">{fmtInt(snapshot.assessed)}</span> assessable breakers.
          </div>
          <p className="text-xs md:text-sm text-[var(--text-secondary)] mt-1">
            {fmtInt(snapshot.missing)} assets remain unassessable pending opening/closing timing inputs. Mean configured
            evidence coverage: {fmtNum(avgEvidence, 1)}%. Approval required: engineering verification owners & target dates.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Provisional Fleet HI</div>
            <div className="text-3xl font-extrabold font-mono-num text-[var(--brand-primary)] mt-1">
              {fmtNum(snapshot.mean, 1)}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">out of 100 · {fmtInt(records.length)} registered</div>
          </div>
          <div className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Prov. Healthy (≥ {config.bands.healthy})</div>
            <div className="text-3xl font-extrabold font-mono-num text-[var(--status-healthy)] mt-1">
              {fmtInt(healthy)}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">
              {fmtPercent(healthy, snapshot.assessed)} of {fmtInt(snapshot.assessed)} assessable
            </div>
          </div>
          <div className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Critical + High HI</div>
            <div className="text-3xl font-extrabold font-mono-num text-[var(--status-critical)] mt-1">
              {fmtInt(crit + high)}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">
              {crit} critical · {high} high · bands only
            </div>
          </div>
          <div className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)]">
            <div className="text-xs text-[var(--text-secondary)]">Not Assessable</div>
            <div className="text-3xl font-extrabold font-mono-num text-[var(--text-secondary)] mt-1">
              {fmtInt(snapshot.missing)}
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">incomplete timing inputs</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-bold">Where risk sits</h2>
              <p className="text-xs text-[var(--text-muted)]">Health by voltage level</p>
            </div>
            {voltageRows.map((row) => {
              const hot = row.kv === 33 && base11Rate > 0 && row.rate > base11Rate * 2;
              return (
                <div key={row.kv} className="flex flex-col gap-1">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className={hot ? 'text-[var(--status-critical)]' : ''}>
                      {row.kv} kV · {row.total} breakers
                    </span>
                    <span className={`font-mono-num ${hot ? 'text-[var(--status-critical)]' : ''}`}>
                      {fmtNum(row.hi, 1)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--status-critical)] rounded-full"
                      style={{ width: `${Math.min(100, row.rate)}%` }}
                    />
                  </div>
                  <div className={`text-[11px] ${hot ? 'text-[var(--status-critical)] font-semibold' : 'text-[var(--text-muted)]'}`}>
                    {row.risk} at risk · {fmtNum(row.rate, 1)}%
                    {hot ? ` (${Math.floor(row.rate / base11Rate)}× 11 kV rate)` : ''}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2">
            <div>
              <h2 className="text-sm font-bold">Tripping trajectory</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Own 11/33/66 kV: {yearTotals[0]} (2019) → {yearTotals[yearTotals.length - 1]} (2026)
              </p>
            </div>
            <svg viewBox="0 0 260 120" className="w-full h-auto">
              <line x1="20" y1="95" x2="245" y2="95" stroke="var(--border-hairline)" />
              <line x1="20" y1="55" x2="245" y2="55" stroke="var(--border-hairline)" strokeDasharray="2 2" />
              <polyline
                fill="none"
                stroke="var(--status-critical)"
                strokeWidth="2.5"
                points={yearTotals
                  .map((val, i) => {
                    const x = 28 + i * 30;
                    const y = 95 - (val / Math.max(40, ...yearTotals)) * 75;
                    return `${x},${y.toFixed(1)}`;
                  })
                  .join(' ')}
              />
              {yearTotals.map((val, i) => {
                const x = 28 + i * 30;
                const y = 95 - (val / Math.max(40, ...yearTotals)) * 75;
                return (
                  <g key={HISTORY_YEARS[i]}>
                    <circle cx={x} cy={y} r="3" fill="var(--status-critical)" />
                    {(i === 0 || i === yearTotals.length - 1) && (
                      <text x={x} y={y - 7} textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--text-primary)">
                        {val}
                      </text>
                    )}
                    {(i % 2 === 0 || i === 7) && (
                      <text x={x} y="112" textAnchor="middle" fontSize="9" fill="var(--text-muted)">
                        {String(HISTORY_YEARS[i]).slice(2)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            <p className="text-[11px] text-[var(--text-muted)] mt-auto">
              {ownEvents.length} own-network events · {symptomCount} with flash/contact/coil symptom descriptions.
            </p>
          </div>

          <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2">
            <div>
              <h2 className="text-sm font-bold">Top P1/P2 grids</h2>
              <p className="text-xs text-[var(--text-muted)]">Concentrated verification load</p>
            </div>
            <div className="flex flex-col gap-2 mt-1">
              {topGrids.map(([name, count]) => (
                <div key={name} className="flex items-center justify-between text-xs">
                  <span className="truncate text-[var(--text-primary)]">{name}</span>
                  <strong className="font-mono-num text-[var(--status-critical)]">{count}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2.5">
            <div>
              <h2 className="text-sm font-bold">Decisions & Actions</h2>
              <p className="text-xs text-[var(--text-muted)]">Required operational sign-off</p>
            </div>
            <div className="text-xs">
              <strong className="text-[var(--status-critical)]">1 · {p1} P1 urgent verification</strong>
              <div className="text-[var(--text-secondary)]">Check raw test records & OEM limits first.</div>
            </div>
            <div className="text-xs">
              <strong className="text-[var(--status-watch)]">2 · {p2} P2 priority review</strong>
              <div className="text-[var(--text-secondary)]">
                {snapshot.crm} CRM advisory/breach · {snapshot.open} slow-opening flagged.
              </div>
            </div>
            <div className="text-xs">
              <strong className="text-[var(--text-primary)]">3 · {snapshot.missing} unassessable</strong>
              <div className="text-[var(--text-secondary)]">Complete missing timing inputs.</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateTab('actions');
              }}
              className="mt-auto min-h-[44px] w-full rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold"
            >
              Assign Owners in Action Tracker →
            </button>
          </div>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] border-t border-[var(--border-hairline)] pt-3">
          Test-based screening, not a certified model. Event history gives context only and is not matched to individual
          breaker serial numbers. Source: 2025 OPM tests (1,075 unique breakers) and 2019–2026 EHV event register.
        </p>
      </div>
    </div>
  );
};

interface NewTestEntrySheetProps {
  records: ScoredBreaker[];
  onClose: () => void;
  onSelectExisting: (eq: string, activateAll100: boolean) => void;
  onCreateNew: (
    input: { eq: string; v: VoltageLevel; g: string; ck: string; tech: string; age: number | null },
    activateAll100: boolean
  ) => void;
}

export const NewTestEntrySheet: React.FC<NewTestEntrySheetProps> = ({
  records,
  onClose,
  onSelectExisting,
  onCreateNew,
}) => {
  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [eq, setEq] = useState('');
  const [v, setV] = useState<VoltageLevel>(11);
  const [grid, setGrid] = useState('');
  const [circuit, setCircuit] = useState('');
  const [tech, setTech] = useState('Vacuum');
  const [age, setAge] = useState('');
  const [activateAll100, setActivateAll100] = useState(true);
  const [error, setError] = useState('');
  const [searchExisting, setSearchExisting] = useState('');

  const knownGrids = useMemo(
    () => [...new Set(records.map((r) => r.g).filter(Boolean))].sort(),
    [records]
  );

  const matchingExisting = useMemo(() => {
    const q = searchExisting.trim().toLowerCase();
    if (!q) return records.slice(0, 25);
    return records.filter((r) => [r.eq, r.g, r.ck].join(' ').toLowerCase().includes(q)).slice(0, 30);
  }, [records, searchExisting]);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEq = eq.trim().toUpperCase();
    if (cleanEq.length < 3) {
      setError('Enter an Equipment ID (min 3 characters).');
      return;
    }
    if (!grid.trim()) {
      setError('Enter or select a Substation Grid name.');
      return;
    }
    if (records.some((r) => r.eq === cleanEq)) {
      onSelectExisting(cleanEq, activateAll100);
      return;
    }
    const parsedAge = age.trim() === '' ? null : Number(age);
    if (parsedAge != null && (!Number.isFinite(parsedAge) || parsedAge < 0 || parsedAge > 100)) {
      setError('Service age must be between 0 and 100.');
      return;
    }
    onCreateNew(
      { eq: cleanEq, v, g: grid.trim(), ck: circuit.trim(), tech, age: parsedAge },
      activateAll100
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-2xl max-h-[90dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
          <div>
            <h2 className="text-base md:text-lg font-bold">New Test Entry · All 12 Tests (100% Weightage)</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Create a new breaker test entry or open an existing breaker with 100% test weightage & yearly fault tracking
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setMode('new')}
            className={`flex-1 min-h-[44px] rounded-xl border text-xs font-bold ${
              mode === 'new'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
          >
            Register New Breaker Test
          </button>
          <button
            type="button"
            onClick={() => setMode('existing')}
            className={`flex-1 min-h-[44px] rounded-xl border text-xs font-bold ${
              mode === 'existing'
                ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
          >
            Update Existing Breaker
          </button>
        </div>

        <div className="p-4 overflow-y-auto pb-safe flex-1">
          <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--brand-primary)]/40 bg-[var(--brand-soft)]/25 mb-4 cursor-pointer text-xs">
            <div>
              <div className="font-bold text-[var(--text-primary)]">Enable 100% weightage across all 12 tests</div>
              <div className="text-[var(--text-secondary)]">
                Activates all 12 diagnostic categories (CRM, Timing, Coil, IR, Medium, Mechanical, Relay, Physical,
                Thermography, Historical Faults, Ageing, Visual) summing to 100%
              </div>
            </div>
            <input
              type="checkbox"
              checked={activateAll100}
              onChange={(e) => setActivateAll100(e.target.checked)}
              className="w-5 h-5 accent-[var(--brand-primary)] shrink-0"
            />
          </label>

          {mode === 'new' ? (
            <form onSubmit={handleSubmitNew} className="flex flex-col gap-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Equipment ID *</span>
                  <input
                    type="text"
                    value={eq}
                    onChange={(e) => {
                      setEq(e.target.value);
                      setError('');
                    }}
                    placeholder="e.g. DL-33SWGNEW001"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Voltage Class *</span>
                  <select
                    value={v}
                    onChange={(e) => setV(Number(e.target.value) as VoltageLevel)}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-sm font-semibold"
                  >
                    <option value={11}>11 kV</option>
                    <option value={33}>33 kV</option>
                    <option value={66}>66 kV</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Substation Grid *</span>
                  <input
                    type="text"
                    list="brplKnownGrids"
                    value={grid}
                    onChange={(e) => {
                      setGrid(e.target.value);
                      setError('');
                    }}
                    placeholder="e.g. 66 kV MALVIYA NAGAR GRID"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-sm"
                  />
                  <datalist id="brplKnownGrids">
                    {knownGrids.map((g) => (
                      <option key={g} value={g} />
                    ))}
                  </datalist>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Feeder / Bay Circuit</span>
                  <input
                    type="text"
                    value={circuit}
                    onChange={(e) => setCircuit(e.target.value)}
                    placeholder="e.g. 33KV I/C-1"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-sm"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Interrupting Medium</span>
                  <select
                    value={tech}
                    onChange={(e) => setTech(e.target.value)}
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-sm font-semibold"
                  >
                    <option value="Vacuum">Vacuum</option>
                    <option value="SF6">SF₆</option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-[var(--text-secondary)]">Service Age (yrs)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="Optional"
                    className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num text-sm"
                  />
                </label>
              </div>

              {error && <div className="text-[var(--status-critical)] font-semibold">{error}</div>}

              <button
                type="submit"
                className="min-h-[46px] mt-1 w-full rounded-xl bg-[var(--brand-primary)] text-white text-sm font-bold"
              >
                Continue to 12-Test & Yearly Fault Entry →
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-3">
              <input
                type="search"
                value={searchExisting}
                onChange={(e) => setSearchExisting(e.target.value)}
                placeholder="Search existing breaker ID, grid, or circuit..."
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-sm"
              />
              <div className="max-h-[42dvh] overflow-y-auto divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
                {matchingExisting.map((r) => (
                  <button
                    key={r.eq}
                    type="button"
                    onClick={() => onSelectExisting(r.eq, activateAll100)}
                    className="w-full text-left px-3 py-2.5 hover:bg-[var(--surface-subtle)]/50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold font-mono-num truncate">{r.eq}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {r.v} kV · {r.g} · {r.ck}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[var(--brand-primary)] shrink-0">Enter tests →</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};


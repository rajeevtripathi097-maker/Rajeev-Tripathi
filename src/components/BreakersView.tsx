import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Search, ChevronLeft, ChevronRight, ArrowUpDown, Plus } from 'lucide-react';
import { ActionItem, HiConfig, ScoredBreaker } from '../types/brpl';
import { exportBreakersCsv, fmtInt, fmtNum, riskLabel } from '../engine/scoring';

interface BreakersViewProps {
  records: ScoredBreaker[];
  config: HiConfig;
  actions: Record<string, ActionItem>;
  onSelectBreaker: (eq: string) => void;
  onOpenReconciliation: () => void;
  onOpenNewTestEntry: () => void;
}

type SortField = 'hi' | 'eq' | 'v' | 'g' | 'cm' | 'age' | 'coverage' | 'priority';

export const BreakersView: React.FC<BreakersViewProps> = ({
  records,
  config,
  actions,
  onSelectBreaker,
  onOpenReconciliation,
  onOpenNewTestEntry,
}) => {
  const [query, setQuery] = useState('');
  const [kv, setKv] = useState('');
  const [risk, setRisk] = useState('');
  const [coverage, setCoverage] = useState('');
  const [priority, setPriority] = useState('');
  const [sortField, setSortField] = useState<SortField>('hi');
  const [asc, setAsc] = useState(true);
  const [page, setPage] = useState(0);
  const perPage = 40;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records
      .filter((r) => {
        if (q && !r.search.includes(q)) return false;
        if (kv && String(r.v) !== kv) return false;
        if (risk && r.rk !== risk) return false;
        if (priority && r.priority !== priority) return false;
        if (coverage === 'full' && r.evidence.complete !== 4) return false;
        if (coverage === 'partial' && !(r.evidence.complete > 0 && r.evidence.complete < 4)) return false;
        if (coverage === 'none' && r.evidence.complete !== 0) return false;
        return true;
      })
      .sort((a, b) => {
        const getter = (r: ScoredBreaker): string | number | null => {
          if (sortField === 'coverage') return r.evidence.complete;
          return r[sortField];
        };
        const x = getter(a);
        const y = getter(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const cmp =
          typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y));
        return cmp * (asc ? 1 : -1);
      });
  }, [records, query, kv, risk, priority, coverage, sortField, asc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages - 1);
  const slice = filtered.slice(safePage * perPage, (safePage + 1) * perPage);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setAsc((a) => !a);
    else {
      setSortField(field);
      setAsc(true);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              2025 Breaker Fleet Register
            </h2>
            <p className="text-xs text-[var(--text-secondary)] font-mono-num">
              {fmtInt(filtered.length)} of {fmtInt(records.length)} unique equipment IDs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenNewTestEntry}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              New Test Entry
            </button>
            <button
              type="button"
              onClick={onOpenReconciliation}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[var(--brand-primary)]" />
              Excel reconciliation
            </button>
            <button
              type="button"
              onClick={() =>
                exportBreakersCsv(filtered, `BRPL_2025_IndependentHI_${filtered.length}.csv`, config, actions)
              }
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="relative md:col-span-4">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Search equipment ID, grid, circuit, flag..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-sm"
            />
          </div>

          <select
            value={kv}
            onChange={(e) => {
              setKv(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by voltage"
            className="md:col-span-2 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All voltages</option>
            <option value="11">11 kV</option>
            <option value="33">33 kV</option>
            <option value="66">66 kV</option>
          </select>

          <select
            value={risk}
            onChange={(e) => {
              setRisk(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by risk band"
            className="md:col-span-2 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All risk bands</option>
            <option value="Critical">Critical</option>
            <option value="High">High Risk</option>
            <option value="Medium">Watch</option>
            <option value="Low">Prov. Healthy</option>
            <option value="NA">Not Assessable</option>
          </select>

          <select
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by safety priority"
            className="md:col-span-2 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All priorities</option>
            <option value="P1">P1 · Urgent</option>
            <option value="P2">P2 · Priority</option>
            <option value="P3">P3 · Planned</option>
            <option value="DATA">DATA · Gap</option>
            <option value="P4">P4 · Routine</option>
          </select>

          <select
            value={coverage}
            onChange={(e) => {
              setCoverage(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by evidence coverage"
            className="md:col-span-2 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All evidence</option>
            <option value="full">4/4 groups</option>
            <option value="partial">Partial (1–3/4)</option>
            <option value="none">0/4 groups</option>
          </select>
        </div>

        {/* Mobile sort strip */}
        <div className="flex md:hidden items-center justify-between gap-2 text-xs">
          <span className="text-[var(--text-muted)]">Sort register:</span>
          <div className="flex items-center gap-2">
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as SortField)}
              className="min-h-[40px] px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] font-semibold"
            >
              <option value="hi">HI Score</option>
              <option value="priority">Priority</option>
              <option value="v">Voltage</option>
              <option value="cm">Max CRM</option>
              <option value="age">Age</option>
              <option value="g">Grid</option>
            </select>
            <button
              type="button"
              onClick={() => setAsc((a) => !a)}
              className="min-h-[40px] px-2.5 rounded-lg border border-[var(--border-hairline)] font-semibold flex items-center gap-1"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              {asc ? 'Asc' : 'Desc'}
            </button>
          </div>
        </div>
      </section>

      {/* Mobile Tap List */}
      <section className="md:hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] divide-y divide-[var(--border-hairline)] overflow-hidden">
        {slice.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--text-secondary)]">No matching breakers.</div>
        ) : (
          slice.map((r) => {
            const hiColor =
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
                className="w-full text-left px-4 py-3 hover:bg-[var(--surface-subtle)]/50 flex items-center justify-between gap-3 min-h-[64px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold font-mono-num text-[var(--text-primary)] truncate">
                    {r.eq}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">
                    {r.v} kV · {r.g} · {r.ck || r.d}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono-num mt-0.5">
                    {r.priority} · {riskLabel(r.rk)} · Ev {r.evidence.label} · CRM {fmtNum(r.cm, 0)}
                  </div>
                </div>
                <div className="text-right shrink-0 font-mono-num">
                  <div className={`text-base font-extrabold ${hiColor}`}>
                    {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">{r.age ?? '—'}y</div>
                </div>
              </button>
            );
          })
        )}
      </section>

      {/* Desktop High-Density Table */}
      <section className="hidden md:block rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60 text-[var(--text-secondary)]">
            <tr>
              {[
                ['eq', 'Breaker ID'],
                ['v', 'kV'],
                ['g', 'Grid / Circuit'],
                ['hi', 'HI /100'],
                ['priority', 'Priority'],
                ['cm', 'Max CRM'],
                ['coverage', 'Evidence'],
                ['age', 'Age'],
              ].map(([field, label]) => (
                <th key={field} className="px-3.5 py-3 font-semibold whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => toggleSort(field as SortField)}
                    className="flex items-center gap-1 hover:text-[var(--text-primary)]"
                  >
                    {label}
                    {sortField === field && <span>{asc ? '▲' : '▼'}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {slice.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-sm text-[var(--text-secondary)]">
                  No matching breakers.
                </td>
              </tr>
            ) : (
              slice.map((r) => {
                const hiColor =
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
                  <tr
                    key={r.eq}
                    onClick={() => onSelectBreaker(r.eq)}
                    className="cursor-pointer hover:bg-[var(--surface-subtle)]/50 transition-colors"
                  >
                    <td className="px-3.5 py-2.5 font-mono-num font-bold text-[var(--text-primary)] whitespace-nowrap">
                      {r.eq}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-num font-semibold">{r.v}</td>
                    <td className="px-3.5 py-2.5 max-w-[260px]">
                      <div className="font-semibold text-[var(--text-primary)] truncate">{r.g}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{r.ck}</div>
                    </td>
                    <td className={`px-3.5 py-2.5 font-mono-num font-bold ${hiColor}`}>
                      {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}{' '}
                      <span className="font-normal text-[11px] text-[var(--text-muted)]">· {riskLabel(r.rk)}</span>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-num font-bold">{r.priority}</td>
                    <td className="px-3.5 py-2.5 font-mono-num">{fmtNum(r.cm, 1)}</td>
                    <td className="px-3.5 py-2.5 font-mono-num">{r.evidence.label}</td>
                    <td className="px-3.5 py-2.5 font-mono-num">{r.age ?? '—'}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      {/* Pagination Bar */}
      <div className="flex items-center justify-between gap-2 text-xs px-1">
        <span className="text-[var(--text-secondary)] font-mono-num">
          {filtered.length
            ? `Showing ${safePage * perPage + 1}–${Math.min(filtered.length, (safePage + 1) * perPage)} of ${fmtInt(
                filtered.length
              )} · Page ${safePage + 1}/${totalPages}`
            : '0 matching records'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={safePage === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] disabled:opacity-40 font-semibold flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] disabled:opacity-40 font-semibold flex items-center gap-1"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

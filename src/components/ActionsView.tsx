import React, { useMemo, useState } from 'react';
import { Download, Search, ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import { ActionItem, ActionStatus, HiConfig, ScoredBreaker } from '../types/brpl';
import { exportBreakersCsv, fmtInt, fmtNum } from '../engine/scoring';

interface ActionsViewProps {
  records: ScoredBreaker[];
  config: HiConfig;
  actions: Record<string, ActionItem>;
  focusedEq: string | null;
  onUpdateAction: (eq: string, field: keyof ActionItem, value: string) => void;
  onSelectBreaker: (eq: string) => void;
}

const STATUSES: ActionStatus[] = ['Open', 'In Progress', 'Awaiting Verification', 'Closed'];

export const ActionsView: React.FC<ActionsViewProps> = ({
  records,
  config,
  actions,
  focusedEq,
  onUpdateAction,
  onSelectBreaker,
}) => {
  const [search, setSearch] = useState(focusedEq || '');
  const [level, setLevel] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const perPage = 30;

  const queueAll = useMemo(() => {
    const ord: Record<string, number> = { P1: 0, P2: 1, DATA: 2, P3: 3 };
    return records
      .filter((r) => r.priority !== 'P4')
      .sort(
        (a, b) =>
          (ord[a.priority] ?? 4) - (ord[b.priority] ?? 4) ||
          (a.hi ?? 100) - (b.hi ?? 100) ||
          a.eq.localeCompare(b.eq)
      );
  }, [records]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return queueAll.filter((r) => {
      const a = actions[r.eq] || { owner: '', status: 'Open', target: '', notes: '' };
      if (level && r.priority !== level) return false;
      if (statusFilter && a.status !== statusFilter) return false;
      if (q && ![r.eq, r.g, r.ck, a.owner, a.notes].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [queueAll, actions, search, level, statusFilter]);

  const closedCount = useMemo(
    () => queueAll.filter((r) => (actions[r.eq]?.status || 'Open') === 'Closed').length,
    [queueAll, actions]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
  const safePage = Math.min(page, totalPages - 1);
  const slice = filtered.slice(safePage * perPage, (safePage + 1) * perPage);

  return (
    <div className="flex flex-col gap-4">
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Action Tracker · 2025 Switchgear
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Owner, status, target date and verification notes · saved locally in browser
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              exportBreakersCsv(filtered, 'BRPL_2025_IndependentHI_Action_Tracker.csv', config, actions)
            }
            className="min-h-[44px] px-3.5 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">Action / gap cases</div>
            <div className="text-xl font-extrabold font-mono-num">{fmtInt(queueAll.length)}</div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">Open / active</div>
            <div className="text-xl font-extrabold font-mono-num text-[var(--status-watch)]">
              {fmtInt(queueAll.length - closedCount)}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">Locally closed</div>
            <div className="text-xl font-extrabold font-mono-num text-[var(--status-healthy)]">
              {fmtInt(closedCount)}
            </div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">In current filter</div>
            <div className="text-xl font-extrabold font-mono-num text-[var(--brand-primary)]">
              {fmtInt(filtered.length)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <div className="relative md:col-span-6">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search equipment ID, grid, owner, WO notes..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-sm"
            />
          </div>
          <select
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by priority level"
            className="md:col-span-3 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All actionable (P1/P2/P3/DATA)</option>
            <option value="P1">P1 · Urgent</option>
            <option value="P2">P2 · Priority</option>
            <option value="P3">P3 · Planned</option>
            <option value="DATA">DATA · Gap</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by action status"
            className="md:col-span-3 min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        {slice.length === 0 ? (
          <div className="p-8 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-center text-sm text-[var(--text-secondary)]">
            No actionable items match the selected filters.
          </div>
        ) : (
          slice.map((r) => {
            const act = actions[r.eq] || { owner: '', status: 'Open' as ActionStatus, target: '', notes: '' };
            const priColor =
              r.priority === 'P1'
                ? 'text-[var(--status-critical)]'
                : r.priority === 'P2'
                ? 'text-[var(--status-watch)]'
                : 'text-[var(--brand-primary)]';

            return (
              <div
                key={r.eq}
                className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectBreaker(r.eq)}
                    className="text-left group min-w-0"
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold font-mono-num">
                      <span className={priColor}>{r.priority}</span>
                      <span className="text-[var(--text-primary)] group-hover:text-[var(--brand-primary)] truncate">
                        {r.eq}
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {r.g} · {r.v} kV · HI {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}
                    </div>
                  </button>
                  <span className="text-xs font-mono-num font-semibold text-[var(--text-muted)] shrink-0">
                    {r.evidence.label}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  <label className="flex flex-col gap-1">
                    <span className="text-[var(--text-muted)] font-medium">Owner</span>
                    <input
                      type="text"
                      maxLength={60}
                      value={act.owner}
                      placeholder="Assign engineer"
                      onChange={(e) => onUpdateAction(r.eq, 'owner', e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/35 text-xs"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[var(--text-muted)] font-medium">Target date</span>
                    <input
                      type="date"
                      value={act.target}
                      onChange={(e) => onUpdateAction(r.eq, 'target', e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/35 text-xs font-mono-num"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[var(--text-muted)] font-medium">Status</span>
                    <select
                      value={act.status}
                      onChange={(e) => onUpdateAction(r.eq, 'status', e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[var(--text-muted)] font-medium">WO / Verification proof</span>
                    <input
                      type="text"
                      maxLength={200}
                      value={act.notes}
                      placeholder="Test report / SAP WO no."
                      onChange={(e) => onUpdateAction(r.eq, 'notes', e.target.value)}
                      className="min-h-[42px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/35 text-xs"
                    />
                  </label>
                </div>
              </div>
            );
          })
        )}
      </section>

      <div className="flex items-center justify-between gap-2 text-xs px-1">
        <span className="text-[var(--text-secondary)] font-mono-num">
          {filtered.length
            ? `Showing ${safePage * perPage + 1}–${Math.min(filtered.length, (safePage + 1) * perPage)} of ${fmtInt(
                filtered.length
              )} · Page ${safePage + 1}/${totalPages}`
            : '0 cases'}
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

      <p className="text-[11px] text-[var(--text-muted)] px-1">
        Target dates stay blank until assigned. Local status updates are saved only in this browser and do not represent
        SAP work-order verification.
      </p>
    </div>
  );
};

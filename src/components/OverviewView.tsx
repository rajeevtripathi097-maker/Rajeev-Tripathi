import React, { useMemo } from 'react';
import { ArrowUpRight, ShieldAlert, FileSpreadsheet, Layers, Plus } from 'lucide-react';
import {
  ActionItem,
  FleetSnapshot,
  HiConfig,
  ScoredBreaker,
  VoltageLevel,
} from '../types/brpl';
import {
  ALERTS,
  crmReview,
  DATASET,
  fmtInt,
  fmtNum,
  fmtPercent,
  gridFlagged,
  PRIORITY_ORDER,
} from '../engine/scoring';
import { AgeScatterChart } from './Charts';
import { RegisterFilterContext } from './SubSheets';

interface OverviewViewProps {
  records: ScoredBreaker[];
  snapshot: FleetSnapshot;
  config: HiConfig;
  actions: Record<string, ActionItem>;
  scenarioActive: boolean;
  onOpenRegister: (ctx: RegisterFilterContext) => void;
  onOpenGridDirectory: () => void;
  onOpenReconciliation: () => void;
  onOpenNewTestEntry: () => void;
  onSelectBreaker: (eq: string) => void;
  onNavigateTab: (tab: 'overview' | 'breakers' | 'history' | 'actions' | 'model') => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  records,
  snapshot,
  config,
  actions,
  scenarioActive,
  onOpenRegister,
  onOpenGridDirectory,
  onOpenReconciliation,
  onOpenNewTestEntry,
  onSelectBreaker,
  onNavigateTab,
}) => {
  const crmVerifiedCount = useMemo(
    () => records.filter((r) => r._group.crmVerified && r._group.crm != null).length,
    [records]
  );

  const healthyCount = useMemo(() => records.filter((r) => r.rk === 'Low').length, [records]);
  const fullEvidenceCount = useMemo(
    () => records.filter((r) => r.evidence.complete === 4).length,
    [records]
  );

  const priorityCounts = useMemo(() => {
    const c = { P1: 0, P2: 0, P3: 0, P4: 0, DATA: 0 };
    for (const r of records) c[r.priority] = (c[r.priority] || 0) + 1;
    return c;
  }, [records]);

  const activeP1P2 = useMemo(
    () => records.filter((r) => r.priority === 'P1' || r.priority === 'P2'),
    [records]
  );
  const closedP1P2 = useMemo(
    () => activeP1P2.filter((r) => actions[r.eq]?.status === 'Closed').length,
    [activeP1P2, actions]
  );
  const meanCoverage = useMemo(
    () => records.reduce((s, r) => s + r.evidencePercent, 0) / Math.max(1, records.length),
    [records]
  );

  const topHotspotGrids = useMemo(() => {
    const totals = new Map<string, number>();
    const flagged = new Map<string, { p1: number; p2: number; adv: number; n: number }>();
    for (const r of records) {
      const k = r.g || 'Unknown grid';
      totals.set(k, (totals.get(k) || 0) + 1);
      if (gridFlagged(r, config)) {
        const cur = flagged.get(k) || { p1: 0, p2: 0, adv: 0, n: 0 };
        cur.n += 1;
        if (r.priority === 'P1') cur.p1 += 1;
        else if (r.priority === 'P2') cur.p2 += 1;
        else cur.adv += 1;
        flagged.set(k, cur);
      }
    }
    return [...flagged.entries()]
      .map(([name, g]) => ({ name, ...g, total: totals.get(name) || g.n }))
      .sort((a, b) => b.p1 - a.p1 || b.p2 - a.p2 || b.n - a.n)
      .slice(0, 8);
  }, [records, config]);

  const topWatchlist = useMemo(
    () =>
      records
        .filter((r) => r.priority === 'P1' || r.priority === 'P2')
        .sort(
          (a, b) =>
            PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] ||
            (a.hi ?? Infinity) - (b.hi ?? Infinity) ||
            a.eq.localeCompare(b.eq)
        )
        .slice(0, 8),
    [records]
  );

  const maxGridFlag = Math.max(1, ...topHotspotGrids.map((g) => g.n));

  return (
    <div className="flex flex-col gap-5">
      {/* Executive Screening Status Strip */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--brand-primary)]">
            2025 OPM · {crmVerifiedCount > 0 ? `CRM ENABLED (${config.crmVerification.unit})` : 'CRM VERIFICATION PENDING'}
          </div>
          <div className="text-xs font-semibold text-[var(--text-secondary)]">
            {scenarioActive ? 'WHAT-IF / SAVED CONFIG ACTIVE' : 'ORIGINAL TEST VALUES'}
          </div>
        </div>
        <div className="text-sm text-[var(--text-primary)] leading-relaxed">
          Provisional Fleet HI{' '}
          <strong className="font-mono-num text-[var(--brand-primary)]">{fmtNum(snapshot.mean)} / 100</strong> ·{' '}
          <strong className="font-mono-num text-[var(--status-critical)]">{snapshot.risk.length}</strong> high/critical ·{' '}
          <strong className="font-mono-num">{fmtInt(snapshot.assessed)}</strong> assessable ·{' '}
          <strong className="font-mono-num">{fmtInt(fullEvidenceCount)}</strong> verified 4/4 evidence
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onOpenNewTestEntry}
            className="min-h-[40px] px-3 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            New Test Entry (100% Weightage)
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenRegister({
                kind: 'priority',
                level: 'P1',
                title: 'P1 · Urgent engineering verification',
                subtitle: 'Severe timing, relay, or verified CRM exceptions independent of HI band',
              })
            }
            className="min-h-[40px] px-3 rounded-xl bg-[var(--status-critical)]/10 text-[var(--status-critical)] text-xs font-bold flex items-center gap-1.5"
          >
            <ShieldAlert className="w-4 h-4" />
            P1 urgent safety: {priorityCounts.P1}
          </button>
          <button
            type="button"
            onClick={onOpenReconciliation}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Excel reconciliation
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--brand-primary)] flex items-center gap-1.5"
          >
            <Layers className="w-4 h-4" />
            2019–26 Tripping History (272)
          </button>
        </div>
      </section>

      {/* 4 Tappable Fleet KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            key: 'unique' as const,
            label: 'Unique Breakers',
            val: fmtInt(DATASET.unique),
            sub: '2025 equipment IDs',
            accent: 'text-[var(--brand-primary)]',
            title: 'Unique breakers',
            subtitle: 'Every unique 2025 equipment ID',
          },
          {
            key: 'assessable' as const,
            label: 'Assessable HI',
            val: fmtInt(snapshot.assessed),
            sub: `${fmtPercent(snapshot.assessed, DATASET.unique)} of fleet`,
            accent: 'text-[var(--text-primary)]',
            title: 'Assessable Health Index',
            subtitle: 'Assets passing minimum opening & closing timing evidence gate',
          },
          {
            key: 'mean' as const,
            label: 'Provisional Fleet HI',
            val: fmtNum(snapshot.mean, 1),
            sub: 'Mean of assessable scores',
            accent: 'text-[var(--brand-primary)]',
            title: 'Provisional Fleet HI',
            subtitle: 'Arithmetic fleet mean · not a safety clearance',
          },
          {
            key: 'healthy' as const,
            label: `Prov. Healthy ≥${config.bands.healthy}`,
            val: fmtInt(healthyCount),
            sub: `${fmtPercent(healthyCount, snapshot.assessed)} assessed`,
            accent: 'text-[var(--status-healthy)]',
            title: `Provisionally healthy (≥${config.bands.healthy})`,
            subtitle: 'Provisional numerical screening only',
          },
        ].map((k) => (
          <button
            key={k.key}
            type="button"
            onClick={() => onOpenRegister({ kind: 'kpi', key: k.key, title: k.title, subtitle: k.subtitle })}
            className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-left hover:border-[var(--brand-primary)] transition-colors flex flex-col justify-between min-h-[104px]"
          >
            <div className="flex items-start justify-between gap-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">{k.label}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            </div>
            <div className={`text-2xl md:text-3xl font-extrabold font-mono-num mt-1 ${k.accent}`}>{k.val}</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{k.sub}</div>
          </button>
        ))}
      </section>

      {/* Engineering Safety & Management Priorities */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Engineering Safety & Management Actions
          </h2>
          <span className="text-xs text-[var(--text-muted)]">Independent of numerical HI</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onOpenRegister({
                kind: 'priority',
                level: 'P1',
                title: 'P1 Urgent Verification',
                subtitle: 'Severe timing, protection, or verified CRM breaches',
              })
            }
            className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-left hover:border-[var(--status-critical)] min-h-[82px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">P1 urgent</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--status-critical)]">
              {priorityCounts.P1}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">View list ↗</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenRegister({
                kind: 'priority',
                level: 'P2',
                title: 'P2 Priority Review',
                subtitle: 'High risk HI or threshold breaches',
              })
            }
            className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-left hover:border-[var(--status-watch)] min-h-[82px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">P2 priority</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--status-watch)]">
              {priorityCounts.P2}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">View list ↗</div>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenRegister({
                kind: 'priority',
                level: 'P3',
                title: 'P3 Planned Review',
                subtitle: 'Watch band or incomplete 4-group evidence',
              })
            }
            className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-left hover:border-[var(--brand-primary)] min-h-[82px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">P3 planned</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--text-primary)]">
              {priorityCounts.P3}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">View list ↗</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('actions')}
            className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-left hover:border-[var(--brand-primary)] min-h-[82px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">P1/P2 closure</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--status-healthy)]">
              {closedP1P2}/{activeP1P2.length}
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Local tracker ↗</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('model')}
            className="col-span-2 sm:col-span-1 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-left hover:border-[var(--brand-primary)] min-h-[82px]"
          >
            <div className="text-xs text-[var(--text-secondary)]">Evidence mean</div>
            <div className="text-2xl font-extrabold font-mono-num text-[var(--text-primary)]">
              {meanCoverage.toFixed(1)}%
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">Algorithm & gates ↗</div>
          </button>
        </div>

        <p className="text-[11px] text-[var(--text-muted)]">
          HI bands are screening indicators only; P1/P2 flags may include assets with high HI. Local closure is not SAP
          work-order verification.
        </p>
      </section>

      {/* Exception Radar Tiles */}
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Exception Radar</h2>
          <span className="text-xs text-[var(--text-muted)]">Tap any category to inspect</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {ALERTS.filter((a) => a.key !== 'urgent').map((a) => {
            const count = snapshot.ct[a.key];
            const colorCls =
              a.tone === 'urgent'
                ? 'text-[var(--status-critical)]'
                : a.tone === 'watch'
                ? 'text-[var(--status-watch)]'
                : 'text-[var(--text-primary)]';
            return (
              <button
                key={a.key}
                type="button"
                onClick={() =>
                  onOpenRegister({
                    kind: 'alert',
                    key: a.key,
                    title: a.name,
                    subtitle: `${a.description} · ${a.note}`,
                  })
                }
                className="p-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-left hover:border-[var(--brand-primary)] min-h-[90px] flex flex-col justify-between"
              >
                <div className="text-xs font-semibold text-[var(--text-secondary)]">{a.name}</div>
                <div className={`text-2xl font-extrabold font-mono-num ${colorCls}`}>{fmtInt(count)}</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">{a.description}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voltage Level Health + Grid Hotspots */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Voltage-Level Health</h2>
            <span className="text-xs text-[var(--text-muted)]">Tap kV tier to open list</span>
          </div>
          <div className="flex flex-col gap-3">
            {([11, 33, 66] as VoltageLevel[]).map((kv) => {
              const v = snapshot.v[kv];
              const total = v.all.length;
              const assessed = v.scored.length;
              const cov = total ? (100 * assessed) / total : 0;
              const p1 = v.all.filter((r) => r.priority === 'P1').length;
              const p2 = v.all.filter((r) => r.priority === 'P2').length;
              const p3 = v.all.filter((r) => r.priority === 'P3').length;
              const barColor =
                kv === 11 ? 'var(--kv-11)' : kv === 33 ? 'var(--kv-33)' : 'var(--kv-66)';

              return (
                <button
                  key={kv}
                  type="button"
                  onClick={() =>
                    onOpenRegister({
                      kind: 'voltage',
                      voltage: kv,
                      title: `${kv} kV · All Breakers`,
                      subtitle: `${total} unique breakers · select equipment to inspect`,
                    })
                  }
                  className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/35 hover:border-[var(--brand-primary)] text-left flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold font-mono-num" style={{ color: barColor }}>
                      {kv} kV
                    </span>
                    <span className="text-sm font-bold font-mono-num text-[var(--text-primary)]">
                      {fmtNum(v.hi, 1)} / 100 ↗
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(0, v.hi || 0))}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--text-secondary)] font-mono-num">
                    <span>
                      Total {total} · Assessed {assessed} ({cov.toFixed(1)}%)
                    </span>
                    <span>
                      P1 {p1} · P2 {p2} · P3 {p3}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Grid-Wise Risk Hotspots</h2>
            <button
              type="button"
              onClick={onOpenGridDirectory}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold text-[var(--brand-primary)]"
            >
              All grids ↗
            </button>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {topHotspotGrids.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">
                No P1/P2 or CRM review flags under current settings.
              </p>
            ) : (
              topHotspotGrids.map((g, i) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() =>
                    onOpenRegister({
                      kind: 'grid',
                      grid: g.name,
                      title: `${g.name} · Breakers`,
                      subtitle: `${g.total} breakers at this grid · ${g.n} engineering flags`,
                    })
                  }
                  className="w-full py-2.5 text-left hover:bg-[var(--surface-subtle)]/50 px-1.5 rounded-lg flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="truncate text-[var(--text-primary)]">
                      {i + 1}. {g.name}
                    </span>
                    <span className="font-mono-num text-[var(--status-critical)] shrink-0">{g.n} ↗</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden flex">
                    <div style={{ width: `${(100 * g.p1) / maxGridFlag}%`, backgroundColor: 'var(--status-critical)' }} />
                    <div style={{ width: `${(100 * g.p2) / maxGridFlag}%`, backgroundColor: 'var(--status-watch)' }} />
                    <div style={{ width: `${(100 * g.adv) / maxGridFlag}%`, backgroundColor: 'var(--status-na)' }} />
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono-num">
                    P1 {g.p1} · P2 {g.p2} · CRM adv. {g.adv} · {g.n}/{g.total} ({((100 * g.n) / g.total).toFixed(1)}%)
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Age Scatter Plot & Top P1/P2 Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Health vs Service Age (2025)</h2>
            <p className="text-xs text-[var(--text-muted)]">Age index weight: {config.enabled.ageing ? `${config.weights.ageing}%` : 'OFF'}</p>
          </div>
          <AgeScatterChart
            records={records}
            onSelectBreaker={onSelectBreaker}
            onOpenAgeRegister={() =>
              onOpenRegister({
                kind: 'age',
                title: 'Health vs Asset Age',
                subtitle: 'Plotted 2025 breakers with recorded age and HI',
              })
            }
          />
        </section>

        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">Top P1 / P2 Priority Queue</h2>
              <p className="text-xs text-[var(--text-muted)]">Sorted by priority, then lowest HI</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('actions')}
              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold text-[var(--brand-primary)]"
            >
              Action Tracker →
            </button>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {topWatchlist.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-4">No P1/P2 breakers under active configuration.</p>
            ) : (
              topWatchlist.map((r) => (
                <button
                  key={r.eq}
                  type="button"
                  onClick={() => onSelectBreaker(r.eq)}
                  className="w-full py-2.5 px-1.5 text-left hover:bg-[var(--surface-subtle)]/50 rounded-lg flex items-center justify-between gap-3 min-h-[54px]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold font-mono-num text-[var(--text-primary)] truncate">
                      <span
                        className={
                          r.priority === 'P1' ? 'text-[var(--status-critical)]' : 'text-[var(--status-watch)]'
                        }
                      >
                        {r.priority}
                      </span>{' '}
                      · {r.eq}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {r.g} · {r.v} kV · {r.ac[0] || r.win}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      {r.hi == null ? 'N/A' : fmtNum(r.hi, 1)}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">{r.evidence.label}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

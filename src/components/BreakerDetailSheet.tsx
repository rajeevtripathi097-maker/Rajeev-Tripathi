import React, { useMemo, useState } from 'react';
import {
  X,
  RotateCcw,
  Save,
  FileJson,
  ArrowUpRight,
  AlertTriangle,
  Percent,
  CheckCircle2,
} from 'lucide-react';
import {
  ActionItem,
  EditableBreakerValues,
  HiConfig,
  HiParamKey,
  HistoryEvent,
  HistoryReview,
  OptionalStatus,
  RawBreakerRecord,
  SavedScenarioEntry,
  ScoredBreaker,
} from '../types/brpl';
import {
  actionPriorityText,
  buildAllTests100Config,
  checkLabel,
  cloneValue,
  DATASET,
  EXTRA_PARAMS,
  fmtNum,
  HI_PARAMS,
  normalizeWeightsTo100,
  riskLabel,
  scoreBreaker,
  SPEC,
} from '../engine/scoring';
import { HISTORY_EVENTS, HISTORY_YEARS, normLabel } from '../engine/history';

interface BreakerDetailSheetProps {
  eq: string;
  config: HiConfig;
  customBreakers: RawBreakerRecord[];
  scenarios: Record<string, SavedScenarioEntry>;
  actions: Record<string, ActionItem>;
  reviews: Record<number, HistoryReview>;
  onClose: () => void;
  onUpdateConfig: (next: HiConfig) => void;
  onSaveScenario: (eq: string, values: EditableBreakerValues, hi: number | null, coverage: number) => void;
  onOpenTrackerForBreaker: (eq: string) => void;
  onOpenHistoryEvent: (row: number) => void;
}

const parseNumList = (raw: string): { valid: boolean; values: number[] } => {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true, values: [] };
  if (!/^[\d.,\s-]*$/.test(trimmed)) return { valid: false, values: [] };
  const parts = trimmed
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .map(Number);
  if (parts.some((x) => !Number.isFinite(x) || x <= 0 || x > 1e6)) {
    return { valid: false, values: [] };
  }
  return { valid: true, values: parts };
};

export const BreakerDetailSheet: React.FC<BreakerDetailSheetProps> = ({
  eq,
  config,
  customBreakers,
  scenarios,
  actions,
  reviews,
  onClose,
  onUpdateConfig,
  onSaveScenario,
  onOpenTrackerForBreaker,
  onOpenHistoryEvent,
}) => {
  const rawRec = useMemo(
    () => customBreakers.find((r) => r.eq === eq) || DATASET.recs.find((r) => r.eq === eq),
    [customBreakers, eq]
  );
  const savedEntry = scenarios[eq];

  const baseline = useMemo(() => {
    if (!rawRec) return null;
    return scoreBreaker(rawRec, config, null);
  }, [rawRec, config]);

  const initialValues: EditableBreakerValues = useMemo(() => {
    if (savedEntry?.values) return cloneValue(savedEntry.values);
    if (!rawRec) {
      return {
        age: null,
        crm: [],
        tc: [],
        to: [],
        jaw: null,
        bus: null,
        oc: null,
        ef: null,
        _optional: {},
        yearlyFaults: {},
      };
    }
    return {
      age: rawRec.age,
      crm: [...(rawRec.crm || [])],
      tc: [...(rawRec.tc || [])],
      to: [...(rawRec.to || [])],
      jaw: rawRec.jaw,
      bus: rawRec.bus,
      oc: rawRec.oc,
      ef: rawRec.ef,
      _optional: {},
      yearlyFaults: {},
    };
  }, [rawRec, savedEntry]);

  const [draft, setDraft] = useState<EditableBreakerValues>(initialValues);
  const [ageStr, setAgeStr] = useState<string>(initialValues.age == null ? '' : String(initialValues.age));
  const [crmStr, setCrmStr] = useState<string>(initialValues.crm.join(', '));
  const [tcStr, setTcStr] = useState<string>(initialValues.tc.join(', '));
  const [toStr, setToStr] = useState<string>(initialValues.to.join(', '));
  const [statusMsg, setStatusMsg] = useState<string>(
    savedEntry
      ? `Saved scenario (${savedEntry.ts.slice(0, 10)}) loaded automatically`
      : 'Editing 2025 source & new test entry inputs'
  );

  // Financial consequence calculator
  const [riskMw, setRiskMw] = useState('');
  const [riskHrs, setRiskHrs] = useState('');
  const [riskRate, setRiskRate] = useState('7.4');

  const ageValid = useMemo(() => {
    const t = ageStr.trim();
    if (!t) return true;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 && n <= 100;
  }, [ageStr]);
  const crmParsed = useMemo(() => parseNumList(crmStr), [crmStr]);
  const tcParsed = useMemo(() => parseNumList(tcStr), [tcStr]);
  const toParsed = useMemo(() => parseNumList(toStr), [toStr]);
  const allValid = ageValid && crmParsed.valid && tcParsed.valid && toParsed.valid;

  const liveScored: ScoredBreaker | null = useMemo(() => {
    if (!rawRec) return null;
    return scoreBreaker(rawRec, config, draft);
  }, [rawRec, config, draft]);

  const linkedEvents: HistoryEvent[] = useMemo(
    () => HISTORY_EVENTS.filter((e) => e.candidateIds.includes(eq)),
    [eq]
  );

  const gridEvents: HistoryEvent[] = useMemo(() => {
    if (!rawRec) return [];
    const targetGrid = normLabel(rawRec.g);
    return HISTORY_EVENTS.filter((e) => {
      const g = normLabel(e.grid);
      return g && (targetGrid.includes(g) || g.includes(targetGrid));
    });
  }, [rawRec]);

  const yearlyStats = useMemo(() => {
    return HISTORY_YEARS.map((y) => {
      const linked = linkedEvents.filter((e) => e.year === y).length;
      const grid = gridEvents.filter((e) => e.year === y).length;
      const entered = draft.yearlyFaults?.[y] ?? 0;
      return { year: y, linked, grid, entered, combined: linked + entered };
    });
  }, [linkedEvents, gridEvents, draft.yearlyFaults]);

  const totalLinkedFaults = linkedEvents.length;
  const totalGridFaults = gridEvents.length;
  const totalEnteredFaults = yearlyStats.reduce((s, r) => s + r.entered, 0);
  const maxYearFault = Math.max(1, ...yearlyStats.map((r) => Math.max(r.combined, r.grid)));

  const activeWeightSum = useMemo(
    () =>
      HI_PARAMS.reduce(
        (sum, p) => sum + (config.enabled[p.key] ? Number(config.weights[p.key] || 0) : 0),
        0
      ),
    [config]
  );
  const enabledTestCount = useMemo(
    () => HI_PARAMS.filter((p) => config.enabled[p.key]).length,
    [config]
  );

  if (!rawRec || !baseline || !liveScored) return null;

  const spec = SPEC[liveScored.v] || SPEC[11];
  const act = actions[eq] || { owner: '', status: 'Open', target: '', notes: '' };
  const phaseDisplay = (k: 'crm' | 'tc' | 'to') =>
    liveScored._excel.phase[k].map((x) => (x == null ? 'Not recorded' : fmtNum(x))).join(' / ');

  const deltaHi =
    liveScored.hi != null && baseline.hi != null ? liveScored.hi - baseline.hi : null;

  const hiColor =
    liveScored.rk === 'Critical'
      ? 'var(--status-critical)'
      : liveScored.rk === 'High'
      ? 'var(--status-high)'
      : liveScored.rk === 'Medium'
      ? 'var(--status-watch)'
      : liveScored.rk === 'Low'
      ? 'var(--status-healthy)'
      : 'var(--status-na)';

  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - (liveScored.hi ?? 0) / 100);

  const mwNum = Number(riskMw);
  const hrsNum = Number(riskHrs);
  const rateNum = Number(riskRate);
  const riskValid =
    riskMw !== '' &&
    riskHrs !== '' &&
    riskRate !== '' &&
    [mwNum, hrsNum, rateNum].every((n) => Number.isFinite(n) && n >= 0);

  const restoreValues = (vals: EditableBreakerValues, msg: string) => {
    const cloned = cloneValue(vals);
    setDraft(cloned);
    setAgeStr(cloned.age == null ? '' : String(cloned.age));
    setCrmStr(cloned.crm.join(', '));
    setTcStr(cloned.tc.join(', '));
    setToStr(cloned.to.join(', '));
    setStatusMsg(msg);
  };

  const handleSave = () => {
    if (!allValid) {
      setStatusMsg('Correct invalid numeric fields before saving.');
      return;
    }
    onSaveScenario(eq, cloneValue(draft), liveScored.hi, liveScored.evidencePercent);
    setStatusMsg(`Saved locally (${new Date().toLocaleTimeString('en-IN')}) · Fleet updated`);
  };

  const handleExportAuditJson = () => {
    const data = {
      asset: eq,
      source: liveScored._original,
      current: draft,
      saved: savedEntry || null,
      config,
      yearlyHistoricalFaults: yearlyStats,
      exported: new Date().toISOString(),
    };
    const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = u;
    a.download = `${eq}_audit.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };

  const updateSingleWeight = (key: HiParamKey, val: string) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100) return;
    const next = cloneValue(config);
    next.weights[key] = num;
    if (Object.entries(next.weights).some(([k, w]) => next.enabled[k as HiParamKey] && w > 0)) {
      onUpdateConfig(next);
    }
  };

  const toggleParam = (key: HiParamKey, checked: boolean) => {
    const next = cloneValue(config);
    next.enabled[key] = checked;
    if (checked && next.weights[key] === 0) next.weights[key] = 5;
    if (Object.entries(next.weights).some(([k, w]) => next.enabled[k as HiParamKey] && w > 0)) {
      onUpdateConfig(next);
    }
  };

  const updateYearlyFault = (year: number, rawVal: string) => {
    const num = rawVal === '' ? 0 : Math.max(0, Math.min(99, Math.floor(Number(rawVal) || 0)));
    setDraft((d) => {
      const nextFaults = { ...(d.yearlyFaults || {}), [year]: num };
      const nextTotal = HISTORY_YEARS.reduce((s, y) => s + (nextFaults[y] ?? 0), 0) + totalLinkedFaults;
      return {
        ...d,
        yearlyFaults: nextFaults,
        _optional: {
          ...d._optional,
          history: nextTotal > 0 ? 'fail' : 'ok',
        },
      };
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:max-w-5xl max-h-[94dvh] bg-[var(--surface-card)] border border-[var(--border-hairline)] rounded-t-3xl md:rounded-2xl flex flex-col overflow-hidden">
        <div className="flex justify-center pt-2.5 pb-1 md:hidden">
          <span className="w-10 h-1.5 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-[var(--border-hairline)]">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--brand-primary)] font-mono-num">
              {liveScored.v} kV · {liveScored.g}
            </div>
            <h2 className="text-base md:text-lg font-extrabold text-[var(--text-primary)] font-mono-num truncate">
              {liveScored.eq}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">{liveScored.ck || liveScored.d}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--border-hairline)] flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>

        {/* Scrollable body (div:nth-of-type(3)) */}
        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-5">
          {/* Score Hero */}
          <div className="flex items-center gap-4 p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 84 84" className="w-20 h-20 -rotate-90">
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="7"
                />
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  stroke={hiColor}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={liveScored.hi == null ? ringCircumference : ringOffset}
                />
              </svg>
              <span className="absolute text-base font-extrabold font-mono-num text-[var(--text-primary)]">
                {liveScored.hi == null ? 'N/A' : fmtNum(liveScored.hi, 1)}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold">
                <span style={{ color: hiColor }}>{riskLabel(liveScored.rk)}</span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className="font-mono-num text-[var(--text-primary)]">{liveScored.priority}</span>
                {deltaHi != null && (
                  <>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span
                      className={`font-mono-num text-xs ${
                        deltaHi >= 0 ? 'text-[var(--status-healthy)]' : 'text-[var(--status-critical)]'
                      }`}
                    >
                      Δ {deltaHi >= 0 ? '+' : ''}
                      {fmtNum(deltaHi, 1)}
                    </span>
                  </>
                )}
              </div>
              <div className="text-xs text-[var(--text-secondary)] mt-1 font-mono-num">
                Source HI {fmtNum(baseline.hi, 1)} · Legacy Ref {fmtNum(liveScored._referenceHI, 1)} · Raw{' '}
                {fmtNum(liveScored._rawHI, 2)}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-0.5 font-mono-num">
                {liveScored.evidence.label} evidence · {enabledTestCount}/12 tests active ({fmtNum(activeWeightSum, 1)}% weight)
              </div>
            </div>
          </div>

          {liveScored._excel.conflict && (
            <div className="p-3 rounded-xl border border-[var(--status-critical)]/40 bg-[var(--status-critical)]/10 text-xs text-[var(--status-critical)] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Conflicting same-date Excel records:</strong> {liveScored._excel.alternatives.length} alternate
                row(s) exist on {liveScored._excel.date}. Verify source inspection sheet before action.
              </div>
            </div>
          )}

          {/* NEW TEST ENTRY · 100% ALL-TEST WEIGHTAGE + HISTORICAL FAULT COUNT W.R.T. YEAR */}
          <section className="p-4 rounded-2xl border border-[var(--brand-primary)]/40 bg-[var(--brand-soft)]/25 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                  New Test Entry · 100% All-Test Weightage & Yearly Historical Faults
                </h3>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  All 12 tests enabled sum:{' '}
                  <strong className="font-mono-num text-[var(--text-primary)]">
                    {fmtNum(activeWeightSum, 1)}%
                  </strong>{' '}
                  · {enabledTestCount}/12 active · Year-wise historical fault count tracked 2019–2026
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateConfig(buildAllTests100Config(config))}
                  className="min-h-[42px] px-3 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Enable All 12 Tests (100%)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateConfig(normalizeWeightsTo100(config))}
                  className="min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-card)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Percent className="w-3.5 h-3.5" />
                  Normalize Active = 100%
                </button>
              </div>
            </div>

            {/* 100% All-Tests Weightage Allocation Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {HI_PARAMS.map((p, idx) => {
                const on = config.enabled[p.key];
                const w = config.weights[p.key];
                const normPct = on && activeWeightSum > 0 ? (100 * w) / activeWeightSum : 0;
                return (
                  <div
                    key={p.key}
                    className={`px-3 py-2 rounded-xl border bg-[var(--surface-card)] flex items-center justify-between gap-2 text-xs ${
                      on ? 'border-[var(--border-strong)]' : 'border-[var(--border-hairline)] opacity-65'
                    }`}
                  >
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => toggleParam(p.key, e.target.checked)}
                        className="w-4 h-4 accent-[var(--brand-primary)] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {String(idx + 1).padStart(2, '0')}. {p.label}
                        </div>
                        <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                          Eff. share: {on ? `${fmtNum(normPct, 1)}%` : 'OFF'}
                        </div>
                      </div>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="any"
                        disabled={!on}
                        value={w}
                        aria-label={`${p.label} weight percent`}
                        onChange={(e) => updateSingleWeight(p.key, e.target.value)}
                        className="w-14 min-h-[36px] px-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 font-mono-num text-right font-bold disabled:opacity-40"
                      />
                      <span className="text-[var(--text-muted)] font-mono-num">%</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Historical Fault Count wrt Year (2019–2026) */}
            <div className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Historical Fault Count w.r.t. Year (2019–2026)
                  </h4>
                  <p className="text-[11px] text-[var(--text-secondary)] font-mono-num mt-0.5">
                    Linked CB events: <strong>{totalLinkedFaults}</strong> · Entered new faults:{' '}
                    <strong>{totalEnteredFaults}</strong> · Grid context ({rawRec.g}):{' '}
                    <strong>{totalGridFaults}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const combined = totalLinkedFaults + totalEnteredFaults;
                    setDraft((d) => ({
                      ...d,
                      _optional: {
                        ...d._optional,
                        history: combined > 0 ? 'fail' : 'ok',
                      },
                    }));
                    setStatusMsg(
                      `Synced historical fault count (${combined}) to History test (${combined > 0 ? 'NOT OK' : 'OK'})`
                    );
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold text-[var(--brand-primary)]"
                >
                  Apply Year Faults to HI History
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono-num">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      <th className="py-1.5 text-left font-sans">Year-wise Metric</th>
                      {yearlyStats.map((ys) => (
                        <th key={ys.year} className="py-1.5 text-center px-1">
                          {ys.year}
                        </th>
                      ))}
                      <th className="py-1.5 text-right pl-2">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    <tr>
                      <td className="py-1.5 font-sans text-[var(--text-secondary)] whitespace-nowrap">
                        Linked CB events
                      </td>
                      {yearlyStats.map((ys) => (
                        <td
                          key={ys.year}
                          className={`py-1.5 text-center ${
                            ys.linked > 0 ? 'font-bold text-[var(--status-critical)]' : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {ys.linked}
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-bold">{totalLinkedFaults}</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 font-sans text-[var(--text-secondary)] whitespace-nowrap">
                        Substation grid total
                      </td>
                      {yearlyStats.map((ys) => (
                        <td key={ys.year} className="py-1.5 text-center text-[var(--text-muted)]">
                          {ys.grid}
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-semibold">{totalGridFaults}</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-sans font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        New fault entry
                      </td>
                      {yearlyStats.map((ys) => (
                        <td key={ys.year} className="py-1.5 px-1 text-center">
                          <input
                            type="number"
                            min={0}
                            max={99}
                            value={draft.yearlyFaults?.[ys.year] ?? 0}
                            aria-label={`New fault count for ${ys.year}`}
                            onChange={(e) => updateYearlyFault(ys.year, e.target.value)}
                            className="w-12 min-h-[36px] px-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/50 text-center font-bold"
                          />
                        </td>
                      ))}
                      <td className="py-1.5 text-right font-extrabold text-[var(--brand-primary)]">
                        {totalEnteredFaults}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Compact Visual Bar Strip w.r.t Year */}
              <div className="grid grid-cols-8 gap-1.5 pt-1">
                {yearlyStats.map((ys) => {
                  const barPct = Math.round((100 * Math.max(ys.combined, ys.grid * 0.25)) / maxYearFault);
                  return (
                    <div key={ys.year} className="flex flex-col items-center gap-1">
                      <div className="w-full h-10 rounded-md bg-[var(--surface-subtle)] flex items-end overflow-hidden p-0.5">
                        <div
                          className="w-full rounded-sm transition-all"
                          style={{
                            height: `${ys.combined > 0 ? Math.max(20, barPct) : ys.grid > 0 ? 14 : 0}%`,
                            backgroundColor:
                              ys.combined > 0 ? 'var(--status-critical)' : 'var(--brand-primary)',
                            opacity: ys.combined > 0 ? 1 : 0.4,
                          }}
                        />
                      </div>
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)]">
                        {String(ys.year).slice(2)} ({ys.combined})
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left column: Observed 2025 + What-If / New Test Entry Inputs */}
            <div className="flex flex-col gap-4">
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  Observed 2025 Source Values
                </h3>
                <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl text-xs">
                  {[
                    ['Excel Source', `${liveScored._excel.sheet} · Row ${liveScored._excel.row}`],
                    ['Inspection / Job', `${liveScored._excel.inspection} / ${liveScored._excel.job}`],
                    ['PM Date', liveScored._excel.date || '—'],
                    ['CRM R/Y/B (µΩ)', phaseDisplay('crm')],
                    [liveScored.v === 11 ? 'Closing R/Y/B (ms)' : 'Closing time (ms)', phaseDisplay('tc')],
                    [liveScored.v === 11 ? 'Opening R/Y/B (ms)' : 'Opening time (ms)', phaseDisplay('to')],
                    ['Fixed Jaw / Busbar', `${checkLabel(liveScored._original.jaw)} · ${checkLabel(liveScored._original.bus)}`],
                    ['O/C · E/F Relay', `${checkLabel(liveScored._original.oc)} · ${checkLabel(liveScored._original.ef)}`],
                    [
                      'Service Age (2025)',
                      liveScored._original.age == null ? 'Not recorded' : `${liveScored._original.age} years`,
                    ],
                  ].map(([k, v]) => (
                    <div key={k} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">{k}</span>
                      <strong className="font-mono-num text-right text-[var(--text-primary)]">{v}</strong>
                    </div>
                  ))}
                </div>
              </section>

              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Test Readings Entry · Auto Calculate
                  </h3>
                  <span className="text-[11px] text-[var(--text-muted)]">Comma-separated phases</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">Service age (yrs)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={ageStr}
                      onChange={(e) => {
                        setAgeStr(e.target.value);
                        const t = e.target.value.trim();
                        if (t === '') setDraft((d) => ({ ...d, age: null }));
                        else if (Number.isFinite(Number(t)) && Number(t) >= 0 && Number(t) <= 100) {
                          setDraft((d) => ({ ...d, age: Number(t) }));
                        }
                      }}
                      className={`min-h-[44px] px-3 rounded-xl border font-mono-num text-sm bg-[var(--surface-card)] ${
                        ageValid ? 'border-[var(--border-hairline)]' : 'border-[var(--status-critical)]'
                      }`}
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">CRM R/Y/B (µΩ)</span>
                    <input
                      type="text"
                      value={crmStr}
                      placeholder="e.g. 45, 44, 46"
                      onChange={(e) => {
                        setCrmStr(e.target.value);
                        const p = parseNumList(e.target.value);
                        if (p.valid) setDraft((d) => ({ ...d, crm: p.values }));
                      }}
                      className={`min-h-[44px] px-3 rounded-xl border font-mono-num text-sm bg-[var(--surface-card)] ${
                        crmParsed.valid ? 'border-[var(--border-hairline)]' : 'border-[var(--status-critical)]'
                      }`}
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {liveScored.v === 11 ? 'Closing R/Y/B (ms)' : 'Closing time (ms)'}
                    </span>
                    <input
                      type="text"
                      value={tcStr}
                      placeholder="e.g. 56, 57, 57"
                      onChange={(e) => {
                        setTcStr(e.target.value);
                        const p = parseNumList(e.target.value);
                        if (p.valid) setDraft((d) => ({ ...d, tc: p.values }));
                      }}
                      className={`min-h-[44px] px-3 rounded-xl border font-mono-num text-sm bg-[var(--surface-card)] ${
                        tcParsed.valid ? 'border-[var(--border-hairline)]' : 'border-[var(--status-critical)]'
                      }`}
                    />
                  </label>

                  <label className="flex flex-col gap-1 text-xs">
                    <span className="font-semibold text-[var(--text-secondary)]">
                      {liveScored.v === 11 ? 'Opening R/Y/B (ms)' : 'Opening time (ms)'}
                    </span>
                    <input
                      type="text"
                      value={toStr}
                      placeholder="e.g. 42, 42, 42"
                      onChange={(e) => {
                        setToStr(e.target.value);
                        const p = parseNumList(e.target.value);
                        if (p.valid) setDraft((d) => ({ ...d, to: p.values }));
                      }}
                      className={`min-h-[44px] px-3 rounded-xl border font-mono-num text-sm bg-[var(--surface-card)] ${
                        toParsed.valid ? 'border-[var(--border-hairline)]' : 'border-[var(--status-critical)]'
                      }`}
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {([
                    ['oc', 'O/C Relay'],
                    ['ef', 'E/F Relay'],
                    ['jaw', 'Fixed Jaw'],
                    ['bus', 'Busbar Cond.'],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-1 text-xs">
                      <span className="font-semibold text-[var(--text-secondary)]">{label}</span>
                      <select
                        disabled={key === 'jaw' && !spec.jaw}
                        value={draft[key] == null ? '' : draft[key]! >= 99 ? '100' : '0'}
                        onChange={(e) => {
                          const v = e.target.value === '' ? null : Number(e.target.value);
                          setDraft((d) => ({ ...d, [key]: v }));
                        }}
                        className="min-h-[44px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs font-semibold disabled:opacity-45"
                      >
                        <option value="">Not recorded</option>
                        <option value="100">OK</option>
                        <option value="0">NOT OK</option>
                      </select>
                    </label>
                  ))}
                </div>

                <div className="pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    <span>Additional tests (all 7 categories)</span>
                    {EXTRA_PARAMS.some((p) => !config.enabled[p.key]) && (
                      <button
                        type="button"
                        onClick={() => onUpdateConfig(buildAllTests100Config(config))}
                        className="text-[var(--brand-primary)] underline"
                      >
                        Unlock all (100%)
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {EXTRA_PARAMS.filter((p) => p.key !== 'ageing').map((p) => {
                      const enabled = config.enabled[p.key];
                      return (
                        <label key={p.key} className="flex flex-col gap-1 text-xs">
                          <span className="text-[var(--text-muted)] truncate">
                            {p.label} ({config.weights[p.key]}%)
                          </span>
                          <select
                            disabled={!enabled}
                            value={draft._optional?.[p.key] || ''}
                            onChange={(e) => {
                              const val = e.target.value as OptionalStatus;
                              setDraft((d) => ({
                                ...d,
                                _optional: { ...d._optional, [p.key]: val },
                              }));
                            }}
                            className="min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] text-xs disabled:opacity-40"
                          >
                            <option value="">Not recorded</option>
                            <option value="ok">OK (operator verified)</option>
                            <option value="fail">NOT OK (operator verified)</option>
                          </select>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>

            {/* Right column: Evidence, Breakdown, Actions, Consequence, History */}
            <div className="flex flex-col gap-4">
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  Evidence Coverage & Validation
                </h3>
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-xs flex flex-col gap-2">
                  <div className="font-semibold text-[var(--text-primary)]">{liveScored.assessmentStatus}</div>
                  <div className="text-[var(--text-secondary)] font-mono-num">
                    Scored weight: {liveScored._coverage}% · Evidence: {liveScored.evidencePercent}% ·{' '}
                    {liveScored.recordedGroups}/4 groups · {liveScored.fullCoverage}/12 total
                  </div>
                  <div className="h-2 rounded-full bg-[var(--border-hairline)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--brand-primary)] rounded-full"
                      style={{ width: `${liveScored.evidencePercent}%` }}
                    />
                  </div>
                  <div className="text-[var(--text-muted)]">
                    Alerts: {liveScored.readingAlerts.join('; ') || 'None'}
                  </div>
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  Explainable Independent HI
                </h3>
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] text-xs flex flex-col gap-1.5">
                  <div className="font-mono-num font-bold text-[var(--text-primary)] pb-1.5 border-b border-[var(--border-hairline)]">
                    HI = Σ(weight × group) / Σ available = {fmtNum(liveScored._rawHI, 2)} →{' '}
                    {liveScored.hi == null ? 'N/A' : fmtNum(liveScored.hi, 1)}
                  </div>
                  {HI_PARAMS.filter((p) => p.original || config.enabled[p.key]).map((p) => {
                    const part = liveScored._parts.find((x) => x.name === p.key);
                    const g = liveScored._group[p.key as HiParamKey];
                    return (
                      <div key={p.key} className="flex items-center justify-between gap-2 py-1">
                        <span className="text-[var(--text-secondary)] truncate">
                          {p.label} ({config.weights[p.key]}%)
                        </span>
                        <span className="font-mono-num font-semibold shrink-0 text-[var(--text-primary)]">
                          {!config.enabled[p.key]
                            ? 'OFF'
                            : g == null
                            ? 'No evidence'
                            : `${fmtNum(g, 1)}/100${part ? ` (+${fmtNum(part.weighted, 1)})` : ''}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  Maintenance Priority & Action Tracker
                </h3>
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] text-xs flex flex-col gap-2">
                  <div className="font-bold text-[var(--text-primary)]">{actionPriorityText(liveScored)}</div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                    <span className="text-[var(--text-secondary)]">
                      Status: <strong className="text-[var(--text-primary)]">{act.status}</strong> · Owner:{' '}
                      <strong className="text-[var(--text-primary)]">{act.owner || 'Unassigned'}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenTrackerForBreaker(eq)}
                      className="min-h-[38px] px-3 rounded-lg border border-[var(--border-hairline)] font-semibold text-[var(--brand-primary)] flex items-center gap-1"
                    >
                      Edit in Tracker <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {liveScored.rc.length > 0 && (
                    <ul className="space-y-1.5 pt-1 border-t border-[var(--border-hairline)]">
                      {liveScored.rc.slice(0, 5).map((flag, i) => (
                        <li key={i} className="text-[var(--text-secondary)]">
                          <span className="text-[var(--text-primary)] font-medium">{flag}</span>
                          <div className="text-[11px] text-[var(--brand-primary)]">
                            → {liveScored.ac[Math.min(i, liveScored.ac.length - 1)]}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  2019–2026 Breakdown Context · {linkedEvents.length} proposed link(s)
                </h3>
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] text-xs flex flex-col gap-2">
                  <p className="text-[var(--text-muted)]">
                    {linkedEvents.filter((e) => reviews[e.row]?.eq === eq).length} user-reviewed (local) ·{' '}
                    {linkedEvents.filter((e) => e.year <= 2024).length} dated 2019–24 ·{' '}
                    {linkedEvents.filter((e) => e.year >= 2025).length} dated 2025–26. Not serial-verified; HI stays
                    2025 test-only unless historical fault test enabled.
                  </p>
                  {linkedEvents.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedEvents.slice(0, 9).map((e) => (
                        <button
                          key={e.row}
                          type="button"
                          onClick={() => onOpenHistoryEvent(e.row)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-left font-mono-num text-[11px] hover:border-[var(--brand-primary)]"
                        >
                          #{e.row} · {e.year} · {e.cause}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">
                  Financial Consequence Estimate
                </h3>
                <div className="p-3 rounded-xl border border-[var(--border-hairline)] text-xs flex flex-col gap-2">
                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[var(--text-muted)]">Load (MW)</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={riskMw}
                        onChange={(e) => setRiskMw(e.target.value)}
                        className="min-h-[40px] px-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[var(--text-muted)]">Hours</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={riskHrs}
                        onChange={(e) => setRiskHrs(e.target.value)}
                        className="min-h-[40px] px-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[var(--text-muted)]">₹/kWh</span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={riskRate}
                        onChange={(e) => setRiskRate(e.target.value)}
                        className="min-h-[40px] px-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num"
                      />
                    </label>
                  </div>
                  <div className="font-mono-num text-[var(--text-primary)] font-semibold">
                    {riskValid
                      ? `Scenario energy value: ₹${(mwNum * 1000 * hrsNum * rateNum).toLocaleString('en-IN', {
                          maximumFractionDigits: 2,
                        })} (excludes repair cost)`
                      : 'Enter non-negative load and duration to compute outage energy value.'}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>

        {/* Sticky Footer Action Bar */}
        <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] bg-[var(--surface-card)] pb-safe flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[var(--text-muted)] truncate max-w-full sm:max-w-[260px]">
            {statusMsg}
          </span>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() =>
                restoreValues(
                  {
                    age: liveScored._original.age,
                    crm: [...liveScored._original.crm],
                    tc: [...liveScored._original.tc],
                    to: [...liveScored._original.to],
                    jaw: liveScored._original.jaw,
                    bus: liveScored._original.bus,
                    oc: liveScored._original.oc,
                    ef: liveScored._original.ef,
                    _optional: {},
                    yearlyFaults: {},
                  },
                  'Original source restored (unsaved draft)'
                )
              }
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Restore source
            </button>
            <button
              type="button"
              onClick={handleExportAuditJson}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileJson className="w-3.5 h-3.5" /> Audit JSON
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!allValid}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" /> Save & Update Fleet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { RotateCcw, ShieldCheck, CheckCircle2, AlertTriangle, ExternalLink } from 'lucide-react';
import {
  CrmUnit,
  FleetSnapshot,
  HiConfig,
  HiParamKey,
  ImpactBaseline,
  RiskBand,
  ScoredBreaker,
} from '../types/brpl';
import {
  buildAllTests100Config,
  captureImpactBaseline,
  cloneValue,
  fmtInt,
  fmtNum,
  HI_PARAMS,
  normalizeWeightsTo100,
  riskLabel,
} from '../engine/scoring';

interface ModelViewProps {
  config: HiConfig;
  records: ScoredBreaker[];
  snapshot: FleetSnapshot;
  baseline: ImpactBaseline;
  onUpdateConfig: (next: HiConfig) => void;
  onSetBaseline: (b: ImpactBaseline) => void;
  onResetAllToSource: () => void;
  onSelectBreaker: (eq: string) => void;
}

export const ModelView: React.FC<ModelViewProps> = ({
  config,
  records,
  snapshot,
  baseline,
  onUpdateConfig,
  onSetBaseline,
  onResetAllToSource,
  onSelectBreaker,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [validationError, setValidationError] = useState<string>('');

  const activeWeightTotal = useMemo(
    () =>
      HI_PARAMS.reduce(
        (sum, p) => sum + (config.enabled[p.key] ? Number(config.weights[p.key] || 0) : 0),
        0
      ),
    [config]
  );

  const enabledCount = useMemo(
    () => HI_PARAMS.filter((p) => config.enabled[p.key]).length,
    [config]
  );

  const crmValidatedCount = useMemo(
    () => records.filter((r) => r._group.crmVerified && r._group.crm != null).length,
    [records]
  );

  const updateWeight = (key: HiParamKey, val: string) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setValidationError(`Weight for ${key} must be between 0 and 100.`);
      return;
    }
    const next = cloneValue(config);
    next.weights[key] = num;
    if (!Object.entries(next.weights).some(([k, w]) => next.enabled[k as HiParamKey] && w > 0)) {
      setValidationError('At least one enabled parameter must have weight > 0%.');
      return;
    }
    setValidationError('');
    onUpdateConfig(next);
  };

  const toggleEnabled = (key: HiParamKey, checked: boolean) => {
    const next = cloneValue(config);
    next.enabled[key] = checked;
    if (!Object.entries(next.weights).some(([k, w]) => next.enabled[k as HiParamKey] && w > 0)) {
      setValidationError('Cannot disable all positive-weight scoring parameters.');
      return;
    }
    setValidationError('');
    onUpdateConfig(next);
  };

  const updateLimit = (key: 'crm' | 'closing' | 'opening', val: string) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0 || num > 100000) {
      setValidationError(`Limit ${key} must be between 1 and 100,000.`);
      return;
    }
    const next = cloneValue(config);
    next.limits[key] = num;
    setValidationError('');
    onUpdateConfig(next);
  };

  const updateBand = (key: 'healthy' | 'watch' | 'high', val: string) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0 || num > 100) {
      setValidationError('Risk band thresholds must be 0–100.');
      return;
    }
    const next = cloneValue(config);
    next.bands[key] = num;
    if (!(next.bands.healthy > next.bands.watch && next.bands.watch > next.bands.high)) {
      setValidationError('Risk thresholds must strictly satisfy Healthy > Watch > High.');
      return;
    }
    setValidationError('');
    onUpdateConfig(next);
  };

  const updateCrmUnit = (unit: CrmUnit) => {
    const next = cloneValue(config);
    next.crmVerification.unit = unit;
    if (unit === 'unknown') {
      next.crmVerification.verified = { '11': false, '33': false, '66': false };
    }
    setValidationError('');
    onUpdateConfig(next);
  };

  const toggleCrmVoltage = (kv: '11' | '33' | '66', checked: boolean) => {
    if (checked && config.crmVerification.unit === 'unknown') {
      setValidationError('Select a verified CRM measurement unit before enabling voltage verification.');
      return;
    }
    const next = cloneValue(config);
    next.crmVerification.verified[kv] = checked;
    setValidationError('');
    onUpdateConfig(next);
  };

  // Live Impact Comparison
  const currentCapture = useMemo(() => captureImpactBaseline(records, config), [records, config]);
  const impactStats = useMemo(() => {
    const oldMap = new Map(baseline.rows.map((r) => [r.eq, r]));
    const changed = currentCapture.rows.filter((r) => oldMap.get(r.eq)?.hi !== r.hi);
    const moved = currentCapture.rows.filter((r) => oldMap.get(r.eq)?.rk !== r.rk);
    const priorityMoved = currentCapture.rows.filter((r) => oldMap.get(r.eq)?.priority !== r.priority);
    const bands: RiskBand[] = ['Low', 'Medium', 'High', 'Critical', 'NA'];

    const summarize = (cap: ImpactBaseline) => {
      const scored = cap.rows.filter((r) => r.hi != null);
      const mean = scored.length ? scored.reduce((s, r) => s + (r.hi || 0), 0) / scored.length : null;
      return [
        cap.rows.length,
        scored.length,
        mean,
        ...bands.map((b) => cap.rows.filter((r) => r.rk === b).length),
        cap.crm,
        cap.opening,
      ];
    };
    return { oldMap, changed, moved, priorityMoved, beforeArr: summarize(baseline), afterArr: summarize(currentCapture) };
  }, [baseline, currentCapture]);

  const impactLabels = [
    'Unique breakers',
    'Assessable HI',
    'Mean Fleet HI',
    'Prov. Healthy',
    'Watch',
    'High Risk',
    'Critical',
    'Not Assessable',
    'CRM Review',
    'Opening Exception',
  ];

  const fullEvidence = useMemo(() => records.filter((r) => r.evidence.complete === 4).length, [records]);
  const partialEvidence = useMemo(() => records.filter((r) => r.evidence.complete < 3).length, [records]);

  return (
    <div className="flex flex-col gap-5">
      {/* Live Status + Reset */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              Independent HI Algorithm & Validation Governance
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Changes recalculate all 1,075 breakers immediately and persist locally in your browser.
            </p>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--status-critical)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" /> Restore source defaults
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAllToSource();
                  setConfirmReset(false);
                  setValidationError('');
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-[var(--status-critical)] text-white text-xs font-bold"
              >
                Confirm full reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {validationError && (
          <div className="p-3 rounded-xl border border-[var(--status-critical)]/40 bg-[var(--status-critical)]/10 text-xs text-[var(--status-critical)] flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {validationError}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs font-mono-num">
          {[
            ['CRM scored', `${crmValidatedCount}/${records.length}`],
            ['Fleet HI', fmtNum(snapshot.mean, 2)],
            ['Assessed', fmtInt(snapshot.assessed)],
            ['Watch', fmtInt(snapshot.ct.watch)],
            ['High Risk', fmtInt(snapshot.ct.high)],
            ['Critical', fmtInt(snapshot.ct.critical)],
            ['Not Assess.', fmtInt(snapshot.ct.na)],
          ].map(([k, v]) => (
            <div key={k} className="p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
              <div className="text-[11px] text-[var(--text-muted)] font-sans">{k}</div>
              <div className="text-base font-extrabold text-[var(--text-primary)]">{v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* CRM Verification Gate + Limits + Bands */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="p-4 rounded-2xl border border-[var(--status-watch)]/50 bg-[var(--surface-card)] flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--status-watch)] shrink-0" />
            <h3 className="text-sm font-bold">CRM Engineering Verification Gate</h3>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            CRM stays excluded (0 weight) until measurement unit and OEM applicability are confirmed per voltage class.
          </p>

          <label className="flex flex-col gap-1 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">Verified CRM test unit</span>
            <select
              value={config.crmVerification.unit}
              onChange={(e) => updateCrmUnit(e.target.value as CrmUnit)}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 text-xs font-semibold"
            >
              <option value="unknown">Not verified (CRM excluded)</option>
              <option value="uOhm">µΩ (micro-ohm)</option>
              <option value="mOhm">mΩ (milli-ohm)</option>
              <option value="Ohm">Ω (ohm)</option>
            </select>
          </label>

          <div className="flex flex-col gap-2 pt-1">
            {(['11', '33', '66'] as const).map((kv) => (
              <label
                key={kv}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-[var(--border-hairline)] min-h-[44px] cursor-pointer text-xs"
              >
                <span className="font-semibold">{kv} kV · unit & OEM limit verified</span>
                <input
                  type="checkbox"
                  checked={config.crmVerification.verified[kv]}
                  onChange={(e) => toggleCrmVoltage(kv, e.target.checked)}
                  className="w-5 h-5 accent-[var(--brand-primary)] shrink-0"
                />
              </label>
            ))}
          </div>
        </section>

        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <h3 className="text-sm font-bold">Time Limits & Source CRM Reference</h3>
          <div className="flex flex-col gap-2.5 text-xs">
            {([
              ['crm', 'CRM reference limit (≤)', 'µΩ'],
              ['closing', 'Closing time limit (≤)', 'ms'],
              ['opening', 'Opening time limit (≤)', 'ms'],
            ] as const).map(([key, label, unit]) => (
              <label key={key} className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)] font-medium">{label}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    step="any"
                    value={config.limits[key]}
                    onChange={(e) => updateLimit(key, e.target.value)}
                    className="w-24 min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 font-mono-num text-right font-bold"
                  />
                  <span className="w-6 text-[var(--text-muted)] font-mono-num">{unit}</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-auto">
            CRM 80 is an Excel column reference, not a universal OEM limit. Unverified CRM only triggers advisory counts.
          </p>
        </section>

        <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
          <h3 className="text-sm font-bold">Risk Band Thresholds</h3>
          <div className="flex flex-col gap-2.5 text-xs">
            {([
              ['healthy', 'Prov. Healthy ≥'],
              ['watch', 'Watch ≥'],
              ['high', 'High ≥ (Critical below)'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)] font-medium">{label}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="any"
                    value={config.bands[key]}
                    onChange={(e) => updateBand(key, e.target.value)}
                    className="w-24 min-h-[42px] px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 font-mono-num text-right font-bold"
                  />
                  <span className="w-6 text-[var(--text-muted)] font-mono-num">HI</span>
                </div>
              </label>
            ))}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-auto">
            Classification boundaries never alter raw numeric Health Index scores or P1/P2 safety priority logic.
          </p>
        </section>
      </div>

      {/* 12-Parameter Weights Matrix */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">12-Parameter Breaker Health Assessment</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Enabled: <strong className="font-mono-num">{enabledCount}/12</strong> · Configured weight sum:{' '}
              <strong className="font-mono-num">{fmtNum(activeWeightTotal, 1)}%</strong> (renormalizes over available evidence)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setValidationError('');
                onUpdateConfig(buildAllTests100Config(config));
              }}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--brand-primary)]/40 bg-[var(--brand-soft)]/30 text-xs font-bold text-[var(--brand-primary)]"
            >
              Enable All 12 Tests (100%)
            </button>
            <button
              type="button"
              onClick={() => {
                setValidationError('');
                onUpdateConfig(normalizeWeightsTo100(config));
              }}
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)]"
            >
              Normalize Active = 100%
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {HI_PARAMS.map((p, i) => {
            const on = config.enabled[p.key];
            return (
              <div
                key={p.key}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  on
                    ? 'border-[var(--border-strong)] bg-[var(--surface-subtle)]/35'
                    : 'border-[var(--border-hairline)] opacity-70'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                    <span className="font-mono-num text-[var(--text-muted)]">{String(i + 1).padStart(2, '0')}</span>
                    <span className="truncate">{p.label}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">{p.detail}</div>
                  <div className="text-[11px] text-[var(--brand-primary)] mt-0.5 font-medium">
                    {on ? (p.original ? `ACTIVE · ${p.source}` : 'ENABLED · Per-breaker evidence required') : 'DISABLED'}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="checkbox"
                    checked={on}
                    aria-label={`Enable ${p.label}`}
                    onChange={(e) => toggleEnabled(p.key, e.target.checked)}
                    className="w-5 h-5 accent-[var(--brand-primary)] cursor-pointer"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      disabled={!on}
                      value={config.weights[p.key]}
                      aria-label={`${p.label} weight`}
                      onChange={(e) => updateWeight(p.key, e.target.value)}
                      className="w-16 min-h-[42px] px-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-card)] font-mono-num text-right text-xs font-bold disabled:opacity-40"
                    />
                    <span className="text-xs text-[var(--text-muted)]">%</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Impact Analysis Before vs After */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">Live Weightage Impact · Before vs After</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Comparison against baseline snapshot captured on session open or manual reset
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSetBaseline(captureImpactBaseline(records, config))}
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--brand-primary)]" />
            Set current as baseline
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">HI scores changed</div>
            <div className="text-xl font-extrabold font-mono-num">{impactStats.changed.length}</div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">Risk bands changed</div>
            <div className="text-xl font-extrabold font-mono-num">{impactStats.moved.length}</div>
          </div>
          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40">
            <div className="text-[var(--text-muted)]">Priorities changed</div>
            <div className="text-xl font-extrabold font-mono-num">{impactStats.priorityMoved.length}</div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono-num">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[var(--text-secondary)]">
                <th className="py-2 text-left font-sans">Metric</th>
                <th className="py-2 text-right">Before</th>
                <th className="py-2 text-right">After</th>
                <th className="py-2 text-right">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {impactLabels.map((lbl, i) => {
                const a = impactStats.beforeArr[i];
                const b = impactStats.afterArr[i];
                const diff = a != null && b != null ? b - a : null;
                return (
                  <tr key={lbl}>
                    <td className="py-1.5 font-sans text-[var(--text-primary)]">{lbl}</td>
                    <td className="py-1.5 text-right">{i === 2 ? fmtNum(a, 2) : fmtInt(a)}</td>
                    <td className="py-1.5 text-right">{i === 2 ? fmtNum(b, 2) : fmtInt(b)}</td>
                    <td className="py-1.5 text-right font-bold">
                      {diff == null ? '—' : `${diff > 0 ? '+' : ''}${i === 2 ? diff.toFixed(2) : diff}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {impactStats.moved.length > 0 && (
          <div className="pt-2">
            <div className="text-xs font-semibold mb-1.5">
              Breakers with band change ({impactStats.moved.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {impactStats.moved.slice(0, 15).map((r) => {
                const prev = impactStats.oldMap.get(r.eq);
                return (
                  <button
                    key={r.eq}
                    type="button"
                    onClick={() => onSelectBreaker(r.eq)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-[11px] font-mono-num"
                  >
                    {r.eq}: {prev ? riskLabel(prev.rk) : '—'} → {riskLabel(r.rk)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Method & Data Quality Dossier */}
      <section className="p-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-card)] flex flex-col gap-3 text-xs">
        <h3 className="text-sm font-bold">Method, Data Quality & Standards Context</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] rounded-xl">
            {[
              ['Source workbook', 'Breakers.xls latest for search(20261124-101859).xls'],
              ['11 kV rows / unique', '910 / 858'],
              ['33 kV rows / unique', '153 / 126'],
              ['66 kV rows / unique', '98 / 91'],
              ['Total source rows / unique', '1,161 / 1,075'],
              ['4/4 complete evidence', fmtInt(fullEvidence)],
              ['<3 complete groups', fmtInt(partialEvidence)],
              ['Source baseline (assessed / missing)', '1,014 / 61 (DL-66SWGABSF675852 excluded by timing gate → 1,013 / 62)'],
            ].map(([k, v]) => (
              <div key={k} className="px-3 py-2 flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">{k}</span>
                <strong className="font-mono-num text-right text-[var(--text-primary)]">{v}</strong>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 text-[var(--text-secondary)] leading-relaxed">
            <p>
              <strong className="text-[var(--text-primary)]">Independent equation:</strong> HI = Σ(available weight ×
              group index) / Σ available weights. Ratio-to-limit piecewise curve: ≤0.5× = 100, 1.0× = 65, 1.5× = 20, ≥2.0×
              = 0. Age index = max(0, 100 − 2 × max(0, age − 10)).
            </p>
            <p>
              <strong className="text-[var(--text-primary)]">Standards context (not claimed compliance):</strong> IEC
              62271-100, IEEE C37.09, and CEA safety rules guide engineering verification but do not prescribe this
              screening equation. RUL, failure probabilities, and monetised exposure remain unavailable.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {[
                ['IEC 62271-100', 'https://webstore.iec.ch/en/publication/62785'],
                ['IEEE C37.09', 'https://standards.ieee.org/ieee/C37.09/5676/'],
                ['CEA Safety Rules', 'https://www.cea.nic.in/regulations-subcategory/fcc40554-bd26-40e2-98b3-d5d4c139a4ce?lang=en'],
              ].map(([lbl, href]) => (
                <a
                  key={lbl}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--border-hairline)] text-[var(--brand-primary)] font-semibold inline-flex items-center gap-1"
                >
                  {lbl} <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

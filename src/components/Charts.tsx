import React, { useMemo, useState } from 'react';
import { HistoryEvent, HistoryVoltageMode, ScoredBreaker, VoltageLevel } from '../types/brpl';
import { fmtNum } from '../engine/scoring';
import { HISTORY_YEARS } from '../engine/history';

interface AgeScatterProps {
  records: ScoredBreaker[];
  onSelectBreaker: (eq: string) => void;
  onOpenAgeRegister: () => void;
}

const KV_COLORS: Record<VoltageLevel, string> = {
  11: 'var(--kv-11)',
  33: 'var(--kv-33)',
  66: 'var(--kv-66)',
};

export const AgeScatterChart: React.FC<AgeScatterProps> = ({
  records,
  onSelectBreaker,
  onOpenAgeRegister,
}) => {
  const [visibleKv, setVisibleKv] = useState<Record<VoltageLevel, boolean>>({
    11: true,
    33: true,
    66: true,
  });
  const [selectedPoint, setSelectedPoint] = useState<ScoredBreaker | null>(null);

  const plotted = useMemo(
    () =>
      records.filter(
        (r) =>
          (r.v === 11 || r.v === 33 || r.v === 66) &&
          r.age != null &&
          r.hi != null &&
          Number.isFinite(r.age) &&
          Number.isFinite(r.hi)
      ),
    [records]
  );

  const maxAge = useMemo(
    () => Math.max(45, ...plotted.map((r) => Math.ceil((r.age || 0) / 5) * 5)),
    [plotted]
  );

  const W = 520;
  const H = 240;
  const PAD = { top: 14, right: 18, bottom: 32, left: 38 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const xPos = (age: number) => PAD.left + (Math.min(maxAge, Math.max(0, age)) / maxAge) * innerW;
  const yPos = (hi: number) => PAD.top + (1 - Math.min(100, Math.max(0, hi)) / 100) * innerH;

  const yTicks = [0, 25, 50, 75, 100];
  const xTicks = useMemo(() => {
    const step = maxAge > 50 ? 15 : 10;
    const arr: number[] = [];
    for (let x = 0; x <= maxAge; x += step) arr.push(x);
    return arr;
  }, [maxAge]);

  const activeCount = plotted.filter((r) => visibleKv[r.v]).length;

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([11, 33, 66] as VoltageLevel[]).map((kv) => {
            const on = visibleKv[kv];
            return (
              <button
                key={kv}
                type="button"
                onClick={() => setVisibleKv((prev) => ({ ...prev, [kv]: !prev[kv] }))}
                className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  on
                    ? 'bg-[var(--surface-subtle)] border-[var(--border-strong)] text-[var(--text-primary)]'
                    : 'bg-transparent border-[var(--border-hairline)] text-[var(--text-muted)] opacity-60'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: KV_COLORS[kv] }}
                />
                {kv} kV
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onOpenAgeRegister}
          className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold text-[var(--brand-primary)] hover:bg-[var(--surface-subtle)] whitespace-nowrap shrink-0"
        >
          Age register ({plotted.length}) →
        </button>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" role="img" aria-label="Health Index versus Service Age scatter plot">
          {yTicks.map((y) => {
            const py = yPos(y);
            return (
              <g key={y}>
                <line
                  x1={PAD.left}
                  y1={py}
                  x2={W - PAD.right}
                  y2={py}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 6}
                  y={py + 3}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {y}
                </text>
              </g>
            );
          })}
          {xTicks.map((x) => {
            const px = xPos(x);
            return (
              <g key={x}>
                <line
                  x1={px}
                  y1={PAD.top}
                  x2={px}
                  y2={H - PAD.bottom}
                  stroke="var(--border-hairline)"
                  strokeWidth="1"
                  strokeDasharray={x === 0 ? undefined : '2 3'}
                />
                <text
                  x={px}
                  y={H - PAD.bottom + 14}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {x}y
                </text>
              </g>
            );
          })}
          <text
            x={PAD.left + innerW / 2}
            y={H - 3}
            textAnchor="middle"
            fill="var(--text-secondary)"
            fontSize="10"
            fontWeight="600"
          >
            Service age in 2025 (years) · {activeCount} plotted
          </text>

          {plotted.map((r) => {
            if (!visibleKv[r.v] || r.age == null || r.hi == null) return null;
            const cx = xPos(r.age);
            const cy = yPos(r.hi);
            const isSelected = selectedPoint?.eq === r.eq;
            return (
              <circle
                key={r.eq}
                cx={cx}
                cy={cy}
                r={isSelected ? 6 : r.v === 33 ? 3.8 : 3}
                fill={KV_COLORS[r.v]}
                fillOpacity={isSelected ? 1 : 0.78}
                stroke={isSelected ? 'var(--text-primary)' : 'var(--surface-card)'}
                strokeWidth={isSelected ? 1.8 : 0.7}
                className="cursor-pointer transition-opacity"
                onClick={() => setSelectedPoint(r)}
              />
            );
          })}
        </svg>
      </div>

      {selectedPoint ? (
        <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/70">
          <div className="min-w-0">
            <div className="text-xs font-bold font-mono-num truncate text-[var(--text-primary)]">
              {selectedPoint.eq} · {selectedPoint.v} kV
            </div>
            <div className="text-xs text-[var(--text-secondary)] truncate">
              {selectedPoint.g} · Age {selectedPoint.age} yrs · HI {fmtNum(selectedPoint.hi, 1)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectBreaker(selectedPoint.eq)}
            className="min-h-[40px] px-3 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            Inspect →
          </button>
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          Tap any point to preview breaker age and provisional HI, or open the full age register.
        </p>
      )}
    </div>
  );
};

interface TrippingTrendChartProps {
  events: HistoryEvent[];
  vmode: HistoryVoltageMode;
  onSelectYear?: (year: number) => void;
}

export const TrippingTrendChart: React.FC<TrippingTrendChartProps> = ({
  events,
  vmode,
  onSelectYear,
}) => {
  const [selectedYearIdx, setSelectedYearIdx] = useState<number>(HISTORY_YEARS.length - 1);

  const seriesData = useMemo(() => {
    const totals = HISTORY_YEARS.map((y) => events.filter((e) => e.year === y).length);
    const kvs = ['11', '33', '66'] as const;
    const byKv = Object.fromEntries(
      kvs.map((kv) => [
        kv,
        HISTORY_YEARS.map((y) => events.filter((e) => e.year === y && String(e[vmode]) === kv).length),
      ])
    ) as Record<'11' | '33' | '66', number[]>;
    const peak = Math.max(10, ...totals);
    const yMax = Math.max(40, Math.ceil((peak + 6) / 10) * 10);
    return { totals, byKv, yMax, peak };
  }, [events, vmode]);

  const W = 540;
  const H = 236;
  const PAD = { top: 24, right: 20, bottom: 28, left: 34 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const xPos = (i: number) => PAD.left + (i / (HISTORY_YEARS.length - 1)) * innerW;
  const yPos = (val: number) => PAD.top + (1 - val / seriesData.yMax) * innerH;
  const buildPath = (vals: number[]) =>
    vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${xPos(i).toFixed(1)},${yPos(v).toFixed(1)}`).join(' ');

  const ySteps = [0, Math.round(seriesData.yMax / 2), seriesData.yMax];
  const selYear = HISTORY_YEARS[selectedYearIdx] ?? 2026;

  return (
    <div className="flex flex-col gap-3">
      <div className="w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 p-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none" role="img" aria-label="2019 to 2026 tripping trend by voltage">
          {ySteps.map((v) => {
            const py = yPos(v);
            return (
              <g key={v}>
                <line x1={PAD.left} y1={py} x2={W - PAD.right} y2={py} stroke="var(--border-hairline)" strokeWidth="1" />
                <text
                  x={PAD.left - 6}
                  y={py + 3}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {v}
                </text>
              </g>
            );
          })}

          {(['11', '33', '66'] as const).map((kv) => {
            const color = kv === '11' ? 'var(--kv-11)' : kv === '33' ? 'var(--kv-33)' : 'var(--kv-66)';
            const vals = seriesData.byKv[kv];
            return (
              <g key={kv}>
                <path d={buildPath(vals)} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
                {vals.map((val, i) => (
                  <circle key={i} cx={xPos(i)} cy={yPos(val)} r="3.2" fill={color} stroke="var(--surface-card)" strokeWidth="1" />
                ))}
              </g>
            );
          })}

          <path
            d={buildPath(seriesData.totals)}
            fill="none"
            stroke="var(--status-critical)"
            strokeWidth="2.8"
            strokeDasharray="6 4"
            strokeLinejoin="round"
          />

          {seriesData.totals.map((tot, i) => {
            const cx = xPos(i);
            const cy = yPos(tot);
            const active = selectedYearIdx === i;
            return (
              <g
                key={HISTORY_YEARS[i]}
                className="cursor-pointer"
                onClick={() => {
                  setSelectedYearIdx(i);
                  onSelectYear?.(HISTORY_YEARS[i]);
                }}
              >
                <rect
                  x={cx - 18}
                  y={PAD.top}
                  width={36}
                  height={innerH + PAD.bottom}
                  fill="transparent"
                />
                {active && (
                  <line
                    x1={cx}
                    y1={PAD.top}
                    x2={cx}
                    y2={H - PAD.bottom}
                    stroke="var(--border-strong)"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 5.5 : 4}
                  fill="var(--status-critical)"
                  stroke="var(--surface-card)"
                  strokeWidth="1.5"
                />
                <text
                  x={cx}
                  y={Math.max(12, cy - 9)}
                  textAnchor="middle"
                  fill="var(--status-critical)"
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="var(--font-mono)"
                >
                  {tot}
                </text>
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fill={active ? 'var(--text-primary)' : 'var(--text-muted)'}
                  fontWeight={active ? '700' : '500'}
                  fontSize="10"
                  fontFamily="var(--font-mono)"
                >
                  {HISTORY_YEARS[i]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5 font-semibold text-[var(--status-critical)]">
            <span className="w-3 h-0.5 bg-[var(--status-critical)] inline-block" /> Total
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--kv-11)] inline-block" /> 11 kV
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--kv-33)] inline-block" /> 33 kV
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--kv-66)] inline-block" /> 66 kV
          </span>
        </div>
        <div className="font-mono-num text-[var(--text-primary)] font-semibold">
          {selYear}: {seriesData.totals[selectedYearIdx]} events · 11kV {seriesData.byKv['11'][selectedYearIdx]} · 33kV{' '}
          {seriesData.byKv['33'][selectedYearIdx]} · 66kV {seriesData.byKv['66'][selectedYearIdx]}
        </div>
      </div>
    </div>
  );
};

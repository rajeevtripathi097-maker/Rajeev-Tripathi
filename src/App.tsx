import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ClipboardList,
  Cpu,
  FileText,
  History,
  LayoutGrid,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import {
  ActionItem,
  EditableBreakerValues,
  HiConfig,
  HistoryReview,
  ImpactBaseline,
  PortalTheme,
  RawBreakerRecord,
} from './types/brpl';
import {
  BASE_CONFIG,
  buildAllTests100Config,
  calcSnapshot,
  captureImpactBaseline,
  clearStoredConfig,
  cloneValue,
  createNewRawBreaker,
  loadActions,
  loadCustomBreakers,
  loadScenarios,
  loadStoredConfig,
  loadTheme,
  saveActions,
  saveCustomBreakers,
  saveScenarios,
  saveStoredConfig,
  saveTheme,
  scoreFleet,
} from './engine/scoring';
import { loadHistoryReviews, saveHistoryReviews } from './engine/history';
import { OverviewView } from './components/OverviewView';
import { BreakersView } from './components/BreakersView';
import { HistoryView } from './components/HistoryView';
import { ActionsView } from './components/ActionsView';
import { ModelView } from './components/ModelView';
import { BreakerDetailSheet } from './components/BreakerDetailSheet';
import {
  BreakerRegisterSheet,
  ExecutiveBriefSheet,
  GridDirectorySheet,
  NewTestEntrySheet,
  ReconciliationSheet,
  RegisterFilterContext,
} from './components/SubSheets';

type TabKey = 'overview' | 'breakers' | 'history' | 'actions' | 'model';

export default function App() {
  const initialConfigLoad = useMemo(() => loadStoredConfig(), []);
  const [config, setConfig] = useState<HiConfig>(initialConfigLoad.config);
  const [scenarios, setScenarios] = useState(() => loadScenarios());
  const [actions, setActions] = useState<Record<string, ActionItem>>(() => loadActions());
  const [reviews, setReviews] = useState<Record<number, HistoryReview>>(() => loadHistoryReviews());
  const [theme, setTheme] = useState<PortalTheme>(() => loadTheme());
  const [customBreakers, setCustomBreakers] = useState<RawBreakerRecord[]>(() => loadCustomBreakers());
  const [scenarioActive, setScenarioActive] = useState<boolean>(
    () =>
      initialConfigLoad.loadedFromStorage ||
      Object.keys(loadScenarios()).length > 0 ||
      loadCustomBreakers().length > 0
  );

  const [tab, setTab] = useState<TabKey>('overview');
  const [selectedBreakerEq, setSelectedBreakerEq] = useState<string | null>(null);
  const [registerCtx, setRegisterCtx] = useState<RegisterFilterContext | null>(null);
  const [showGridDir, setShowGridDir] = useState(false);
  const [showReconcile, setShowReconcile] = useState(false);
  const [showBrief, setShowBrief] = useState(false);
  const [showNewEntry, setShowNewEntry] = useState(false);
  const [selectedHistoryRow, setSelectedHistoryRow] = useState<number | null>(null);
  const [trackerFocusEq, setTrackerFocusEq] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  const records = useMemo(
    () => scoreFleet(config, scenarios, customBreakers),
    [config, scenarios, customBreakers]
  );
  const snapshot = useMemo(() => calcSnapshot(records, config), [records, config]);

  const [baseline, setBaseline] = useState<ImpactBaseline>(() => captureImpactBaseline(records, config));

  const handleUpdateConfig = useCallback((next: HiConfig) => {
    setConfig(next);
    saveStoredConfig(next);
    setScenarioActive(true);
  }, []);

  const handleSaveScenario = useCallback(
    (eq: string, values: EditableBreakerValues, hi: number | null, coverage: number) => {
      setScenarios((prev) => {
        const ts = new Date().toISOString();
        const existing = prev[eq];
        const entry = {
          ts,
          values: cloneValue(values),
          config: cloneValue(config),
          hi,
          coverage,
          previous: existing?.ts || null,
          history: [
            ...(existing?.history || []),
            { ts, values: cloneValue(values), config: cloneValue(config), hi, coverage },
          ].slice(-20),
        };
        const updated = { ...prev, [eq]: entry };
        saveScenarios(updated);
        return updated;
      });
      setScenarioActive(true);
    },
    [config]
  );

  const handleUpdateAction = useCallback((eq: string, field: keyof ActionItem, value: string) => {
    setActions((prev) => {
      const current = prev[eq] || { owner: '', status: 'Open', target: '', notes: '' };
      const updated = { ...prev, [eq]: { ...current, [field]: value } };
      saveActions(updated);
      return updated;
    });
  }, []);

  const handleSaveReview = useCallback((row: number, eq: string, note: string) => {
    setReviews((prev) => {
      const updated = { ...prev, [row]: { eq, note, ts: new Date().toISOString() } };
      saveHistoryReviews(updated);
      return updated;
    });
  }, []);

  const handleResetAll = useCallback(() => {
    const freshConfig = cloneValue(BASE_CONFIG);
    setConfig(freshConfig);
    setScenarios({});
    saveScenarios({});
    setCustomBreakers([]);
    saveCustomBreakers([]);
    clearStoredConfig();
    setScenarioActive(false);
    const freshRecords = scoreFleet(freshConfig, {}, []);
    setBaseline(captureImpactBaseline(freshRecords, freshConfig));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedBreakerEq) setSelectedBreakerEq(null);
      else if (showNewEntry) setShowNewEntry(false);
      else if (selectedHistoryRow != null) setSelectedHistoryRow(null);
      else if (registerCtx) setRegisterCtx(null);
      else if (showGridDir) setShowGridDir(false);
      else if (showReconcile) setShowReconcile(false);
      else if (showBrief) setShowBrief(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedBreakerEq, showNewEntry, selectedHistoryRow, registerCtx, showGridDir, showReconcile, showBrief]);

  const cycleTheme = () => {
    setTheme((t) => (t === 'executive' ? 'dark' : t === 'dark' ? 'graphite' : 'executive'));
  };

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutGrid className="w-5 h-5" /> },
    { key: 'breakers', label: 'Breakers', icon: <Cpu className="w-5 h-5" /> },
    { key: 'history', label: 'History', icon: <History className="w-5 h-5" /> },
    { key: 'actions', label: 'Actions', icon: <ClipboardList className="w-5 h-5" /> },
    { key: 'model', label: 'Model', icon: <SlidersHorizontal className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--surface-bg)] text-[var(--text-primary)]">
      {/* Compact Sticky Top App Bar (52px height) */}
      <header className="sticky top-0 z-30 h-[52px] pt-safe bg-[var(--surface-card)]/95 backdrop-blur-md border-b border-[var(--border-hairline)] no-print">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--brand-primary)] text-white flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight truncate leading-tight">
                BRPL · HT Asset Health
              </div>
              <div className="text-[10px] text-[var(--text-muted)] font-mono-num truncate leading-tight">
                11/33/66 kV · 2025 OPM · 2019–26 History
              </div>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Primary navigation">
            {navItems.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    if (item.key !== 'actions') setTrackerFocusEq(null);
                    setTab(item.key);
                  }}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[var(--brand-soft)] text-[var(--brand-primary)] font-bold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Top Right Utility Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowBrief(true)}
              className="min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>Brief</span>
            </button>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Switch theme (current: ${theme})`}
              title={`Theme: ${theme}`}
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] flex items-center justify-center gap-1 shrink-0"
            >
              {theme === 'executive' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="hidden sm:inline capitalize">{theme === 'executive' ? 'Light' : theme}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 pt-4 pb-24 md:pb-10">
        {tab === 'overview' && (
          <OverviewView
            records={records}
            snapshot={snapshot}
            config={config}
            actions={actions}
            scenarioActive={scenarioActive}
            onOpenRegister={(ctx) => setRegisterCtx(ctx)}
            onOpenGridDirectory={() => setShowGridDir(true)}
            onOpenReconciliation={() => setShowReconcile(true)}
            onOpenNewTestEntry={() => setShowNewEntry(true)}
            onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
            onNavigateTab={(nextTab) => {
              setTab(nextTab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {tab === 'breakers' && (
          <BreakersView
            records={records}
            config={config}
            actions={actions}
            onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
            onOpenReconciliation={() => setShowReconcile(true)}
            onOpenNewTestEntry={() => setShowNewEntry(true)}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            breakers={records}
            actions={actions}
            reviews={reviews}
            selectedEventRow={selectedHistoryRow}
            onSelectEventRow={(row) => setSelectedHistoryRow(row)}
            onSaveReview={handleSaveReview}
            onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
          />
        )}

        {tab === 'actions' && (
          <ActionsView
            records={records}
            config={config}
            actions={actions}
            focusedEq={trackerFocusEq}
            onUpdateAction={handleUpdateAction}
            onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
          />
        )}

        {tab === 'model' && (
          <ModelView
            config={config}
            records={records}
            snapshot={snapshot}
            baseline={baseline}
            onUpdateConfig={handleUpdateConfig}
            onSetBaseline={setBaseline}
            onResetAllToSource={handleResetAll}
            onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
          />
        )}

        <footer className="mt-8 pt-4 border-t border-[var(--border-hairline)] text-[11px] text-[var(--text-muted)] leading-relaxed">
          2025 OPM screening | Historical reliability: 2019–2026 | Missing eligible tests are excluded and remaining
          weights renormalized. CRM requires unit and applicable limit verification. Thresholds and ageing assumptions
          are configurable screening inputs; no OEM approval or failure probability is claimed.
        </footer>
      </main>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--surface-card)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] pb-safe no-print"
      >
        <div className="grid grid-cols-5 items-center h-14">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  if (item.key !== 'actions') setTrackerFocusEq(null);
                  setTab(item.key);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[var(--brand-primary)] font-bold' : 'text-[var(--text-muted)] font-medium'
                }`}
              >
                {item.icon}
                <span className="text-[10px] tracking-tight leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Bottom Sheets */}
      {registerCtx && (
        <BreakerRegisterSheet
          context={registerCtx}
          records={records}
          config={config}
          actions={actions}
          onClose={() => setRegisterCtx(null)}
          onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
          onOpenGridDirectory={() => {
            setRegisterCtx(null);
            setShowGridDir(true);
          }}
        />
      )}

      {showGridDir && (
        <GridDirectorySheet
          records={records}
          config={config}
          onClose={() => setShowGridDir(false)}
          onSelectGrid={(grid) => {
            setShowGridDir(false);
            setRegisterCtx({
              kind: 'grid',
              grid,
              title: `${grid} · Breakers`,
              subtitle: 'Complete grid substation breaker register',
            });
          }}
        />
      )}

      {showReconcile && (
        <ReconciliationSheet
          records={records}
          onClose={() => setShowReconcile(false)}
          onSelectBreaker={(eq) => setSelectedBreakerEq(eq)}
        />
      )}

      {showBrief && (
        <ExecutiveBriefSheet
          records={records}
          snapshot={snapshot}
          config={config}
          theme={theme}
          onChangeTheme={setTheme}
          onClose={() => setShowBrief(false)}
          onNavigateTab={(t) => {
            setTab(t);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {showNewEntry && (
        <NewTestEntrySheet
          records={records}
          onClose={() => setShowNewEntry(false)}
          onSelectExisting={(eq, activateAll100) => {
            if (activateAll100) {
              handleUpdateConfig(buildAllTests100Config(config));
            }
            setShowNewEntry(false);
            setSelectedBreakerEq(eq);
          }}
          onCreateNew={(input, activateAll100) => {
            const created = createNewRawBreaker(input);
            setCustomBreakers((prev) => {
              const updated = [created, ...prev.filter((b) => b.eq !== created.eq)];
              saveCustomBreakers(updated);
              return updated;
            });
            if (activateAll100) {
              handleUpdateConfig(buildAllTests100Config(config));
            }
            setScenarioActive(true);
            setShowNewEntry(false);
            setSelectedBreakerEq(created.eq);
          }}
        />
      )}

      {selectedBreakerEq && (
        <BreakerDetailSheet
          eq={selectedBreakerEq}
          config={config}
          customBreakers={customBreakers}
          scenarios={scenarios}
          actions={actions}
          reviews={reviews}
          onClose={() => setSelectedBreakerEq(null)}
          onUpdateConfig={handleUpdateConfig}
          onSaveScenario={handleSaveScenario}
          onOpenTrackerForBreaker={(eq) => {
            setSelectedBreakerEq(null);
            setRegisterCtx(null);
            setTrackerFocusEq(eq);
            setTab('actions');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenHistoryEvent={(row) => {
            setSelectedBreakerEq(null);
            setSelectedHistoryRow(row);
            setTab('history');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </div>
  );
}

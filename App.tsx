import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppTab, Athlete, CoachBranding, LabTest, SupabaseSyncConfig } from './types/lab';
import { createSeedData, DEFAULT_BRANDING } from './engine/demoData';
import { generateStepProtocol, todayISO } from './engine/format';
import { analyzeTest } from './engine/lactate';
import { computeMetabolicProfile } from './engine/metabolism';
import { exportBackupJSON, loadAppState, parseBackupJSON, saveAppState } from './db/store';
import { type SupabaseSession, syncWithSupabase } from './db/supabaseSync';
import { Timer } from 'lucide-react';
import { usePWAInstall } from './hooks/useWakeLock';
import { useTrackTimers } from './hooks/useTrackTimers';
import { Header } from './components/Header';
import { WorkflowNav } from './components/WorkflowNav';
import { AthletesView } from './components/AthletesView';
import { PrepView } from './components/PrepView';
import { LiveStepView } from './components/LiveStepView';
import { VLamaxView } from './components/VLamaxView';
import { AnalysisView } from './components/AnalysisView';
import { MetabolismView } from './components/MetabolismView';
import { SettingsView } from './components/SettingsView';
import { AthletePdfReport } from './components/AthletePdfReport';
import { PrepProtocolPdf } from './components/PrepProtocolPdf';
import { ConfirmDialog } from './components/ConfirmDialog';

function makeBlankTest(athlete: Athlete): LabTest {
  const gen = generateStepProtocol(athlete.pb10k || '38:00', 8, 5);
  return {
    id: `test-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    athleteId: athlete.id,
    date: todayISO(),
    meter: 'Lactate Pro 2',
    site: 'Oorlel',
    shoes: athlete.defaultShoes || 'Trainingsschoen',
    shoeType: athlete.defaultShoeType || 'Trainer',
    environment: 'Atletiekpiste · °C · wind',
    restLa: '',
    targetStageMin: 5,
    restSec: 60,
    steps: gen.steps,
    vlamax: {
      laPre: '',
      tSprint: 15.0,
      distSprint: 105,
      tAlacMode: 'auto',
      tAlacManual: 3.41,
      samples: { 1: '', 3: '', 5: '', 7: '', 9: '', 11: '' },
    },
    lt1Method: 'bsln04',
    lt2Method: 'moddmax',
    fitType: 'poly3',
    showChord: true,
    overrideLt1: 0,
    overrideLt2: 0,
    refSpeed: Math.round(gen.v10k * 0.85 * 2) / 2,
    zoneModel: 'modelc',
    runningEconomy: 195,
    manualVo2max: '',
    fuelRacePreset: athlete.targetDistance === 'm' ? 'm' : athlete.targetDistance === 'hm' ? 'hm' : '10k',
    fuelCustomKm: 30,
    fuelCustomSpeed: '',
    fuelCarbLoaded: true,
    fuelGelGrams: 30,
    coachNotes: '',
    updatedAt: new Date().toISOString(),
  };
}

export function App() {
  const pwa = usePWAInstall();
  const timers = useTrackTimers();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    document.body.setAttribute('data-print-mode', 'report');
  }, []);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [tests, setTests] = useState<LabTest[]>([]);
  const [branding, setBranding] = useState<CoachBranding>(DEFAULT_BRANDING);
  const [syncConfig, setSyncConfig] = useState<SupabaseSyncConfig>({
    url: '',
    anonKey: '',
    email: '',
    lastSyncedAt: null,
  });
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  const [activeTab, setActiveTab] = useState<AppTab>('analysis');
  const [activeAthleteId, setActiveAthleteId] = useState<string>('');
  const [activeTestId, setActiveTestId] = useState<string>('');
  const [overlayTestId, setOverlayTestId] = useState<string>('');
  const [toast, setToast] = useState<{ msg: string; tone: 'info' | 'warn' | 'error' } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    danger: boolean;
    onConfirm: () => void;
  } | null>(null);

  const showToast = useCallback((msg: string, tone: 'info' | 'warn' | 'error' = 'info') => {
    setToast({ msg, tone });
    window.setTimeout(() => setToast((cur) => (cur?.msg === msg ? null : cur)), 3200);
  }, []);

  // Load persisted IndexedDB state on mount
  useEffect(() => {
    loadAppState().then((st) => {
      setAthletes(st.athletes);
      setTests(st.tests);
      setBranding(st.branding);
      setSyncConfig(st.syncConfig);
      const firstAth = st.athletes[0];
      if (firstAth) {
        setActiveAthleteId(firstAth.id);
        const firstTests = st.tests
          .filter((t) => t.athleteId === firstAth.id)
          .sort((a, b) => b.date.localeCompare(a.date));
        if (firstTests[0]) setActiveTestId(firstTests[0].id);
        if (firstTests[1]) setOverlayTestId(firstTests[1].id);
      }
      setLoaded(true);
    });
  }, []);

  // Track online/offline status
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // Apply custom coach accent color dynamically
  useEffect(() => {
    if (branding.accentColor) {
      document.documentElement.style.setProperty('--accent', branding.accentColor);
      document.documentElement.style.setProperty('--accent-hover', branding.accentColor);
    }
  }, [branding.accentColor]);

  // Persist changes automatically to IndexedDB (+ localStorage fallback)
  useEffect(() => {
    if (!loaded) return;
    saveAppState({ athletes, tests, branding, syncConfig, seeded: true });
  }, [loaded, athletes, tests, branding, syncConfig]);

  const activeAthlete = useMemo(
    () => athletes.find((a) => a.id === activeAthleteId) ?? athletes[0] ?? null,
    [athletes, activeAthleteId]
  );

  const activeTest = useMemo(() => {
    const exact = tests.find((t) => t.id === activeTestId);
    if (exact) return exact;
    if (activeAthlete) {
      const firstForAth = tests.find((t) => t.athleteId === activeAthlete.id);
      if (firstForAth) return firstForAth;
    }
    return tests[0] ?? null;
  }, [tests, activeTestId, activeAthlete]);

  const otherTestsForAthlete = useMemo(() => {
    if (!activeAthlete || !activeTest) return [];
    return tests
      .filter((t) => t.athleteId === activeAthlete.id && t.id !== activeTest.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [tests, activeAthlete, activeTest]);

  const analysis = useMemo(() => {
    if (!activeTest || !activeAthlete) return null;
    return analyzeTest(activeTest, activeAthlete);
  }, [activeTest, activeAthlete]);

  const metabolic = useMemo(() => {
    if (!activeTest || !activeAthlete || !analysis) return null;
    return computeMetabolicProfile(activeTest, activeAthlete, analysis);
  }, [activeTest, activeAthlete, analysis]);

  const handleUpdateAthlete = useCallback((updated: Athlete) => {
    const stamped = { ...updated, updatedAt: new Date().toISOString() };
    setAthletes((prev) => prev.map((a) => (a.id === stamped.id ? stamped : a)));
  }, []);

  const handleCreateAthlete = useCallback(
    (input: Omit<Athlete, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newAth: Athlete = {
        ...input,
        id: `ath-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: now,
        updatedAt: now,
      };
      const blankTest = makeBlankTest(newAth);
      setAthletes((prev) => [newAth, ...prev]);
      setTests((prev) => [blankTest, ...prev]);
      setActiveAthleteId(newAth.id);
      setActiveTestId(blankTest.id);
      setOverlayTestId('');
      showToast(`Atleet "${newAth.name}" aangemaakt.`);
    },
    [showToast]
  );

  const handleDeleteAthlete = useCallback(
    (athleteId: string) => {
      const remainingAthletes = athletes.filter((a) => a.id !== athleteId);
      const remainingTests = tests.filter((t) => t.athleteId !== athleteId);
      setAthletes(remainingAthletes);
      setTests(remainingTests);
      if (activeAthleteId === athleteId && remainingAthletes[0]) {
        setActiveAthleteId(remainingAthletes[0].id);
        const nextT = remainingTests.find((t) => t.athleteId === remainingAthletes[0].id);
        setActiveTestId(nextT?.id ?? '');
        setOverlayTestId('');
      }
      showToast('Atleet verwijderd.');
    },
    [athletes, tests, activeAthleteId, showToast]
  );

  const handleUpdateTest = useCallback(
    (patch: Partial<LabTest>) => {
      if (!activeTest) return;
      const stamped = { ...activeTest, ...patch, updatedAt: new Date().toISOString() };
      setTests((prev) => prev.map((t) => (t.id === stamped.id ? stamped : t)));
    },
    [activeTest]
  );

  const handleStartNewTestForAthlete = useCallback(
    (athleteId: string) => {
      const ath = athletes.find((a) => a.id === athleteId);
      if (!ath) return;
      const fresh = makeBlankTest(ath);
      setTests((prev) => [fresh, ...prev]);
      setActiveAthleteId(ath.id);
      setActiveTestId(fresh.id);
      setOverlayTestId('');
      setActiveTab('prep');
      showToast(`Nieuwe pistetest gestart voor ${ath.name}.`);
    },
    [athletes, showToast]
  );

  const handleSelectAthlete = useCallback(
    (athleteId: string) => {
      setActiveAthleteId(athleteId);
      const athTests = tests
        .filter((t) => t.athleteId === athleteId)
        .sort((a, b) => b.date.localeCompare(a.date));
      setActiveTestId(athTests[0]?.id ?? '');
      setOverlayTestId(athTests[1]?.id ?? '');
    },
    [tests]
  );

  const handleOpenTest = useCallback(
    (testId: string) => {
      const found = tests.find((t) => t.id === testId);
      if (!found) return;
      setActiveAthleteId(found.athleteId);
      setActiveTestId(found.id);
      if (overlayTestId === found.id) setOverlayTestId('');
      setActiveTab('analysis');
    },
    [tests, overlayTestId]
  );

  const handleCompareOverlay = useCallback(
    (testId: string) => {
      const found = tests.find((t) => t.id === testId);
      if (found && found.athleteId !== activeAthleteId) {
        setActiveAthleteId(found.athleteId);
      }
      setOverlayTestId(testId);
      setActiveTab('analysis');
      showToast('Overlay-vergelijking geactiveerd.');
    },
    [tests, activeAthleteId, showToast]
  );

  const handleDeleteTest = useCallback(
    (testId: string) => {
      const remaining = tests.filter((t) => t.id !== testId);
      if (remaining.length === 0) {
        const ath = athletes.find((a) => a.id === activeAthleteId) ?? athletes[0];
        if (ath) {
          const fresh = makeBlankTest(ath);
          setTests([fresh]);
          setActiveTestId(fresh.id);
          setOverlayTestId('');
          showToast('Laatste test verwijderd — nieuwe lege test klaargezet.', 'warn');
          return;
        }
      }
      setTests(remaining);
      if (activeTestId === testId) {
        const fallback = remaining.find((t) => t.athleteId === activeAthleteId) ?? remaining[0];
        setActiveTestId(fallback?.id ?? '');
      }
      if (overlayTestId === testId) setOverlayTestId('');
      showToast('Test definitief verwijderd.');
    },
    [tests, athletes, activeTestId, activeAthleteId, overlayTestId, showToast]
  );

  const handleSyncNow = useCallback(
    async (sessionOverride?: SupabaseSession) => {
      const activeSess = sessionOverride ?? session;
      if (!activeSess || !syncConfig.url || !syncConfig.anonKey) return;
      setSyncing(true);
      try {
        const res = await syncWithSupabase({
          url: syncConfig.url,
          anonKey: syncConfig.anonKey,
          session: activeSess,
          localAthletes: athletes,
          localTests: tests,
          localBranding: branding,
        });
        setAthletes(res.athletes);
        setTests(res.tests);
        setBranding(res.branding);
        setSyncConfig((prev) => ({ ...prev, lastSyncedAt: res.syncedAt }));
        showToast('Cloud-synchronisatie voltooid.');
      } finally {
        setSyncing(false);
      }
    },
    [session, syncConfig, athletes, tests, branding, showToast]
  );

  const handleImportBackup = useCallback(
    (text: string) => {
      try {
        const data = parseBackupJSON(text);
        setAthletes(data.athletes);
        setTests(data.tests);
        if (data.branding) setBranding((prev) => ({ ...prev, ...data.branding }));
        if (data.athletes[0]) {
          setActiveAthleteId(data.athletes[0].id);
          const first = data.tests.find((t) => t.athleteId === data.athletes[0].id);
          setActiveTestId(first?.id ?? '');
        }
        showToast(`${data.athletes.length} atleten en ${data.tests.length} testen geïmporteerd.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Ongeldig JSON-bestand.', 'error');
      }
    },
    [showToast]
  );

  const handleResetDemo = useCallback(() => {
    const seed = createSeedData();
    setAthletes((prev) => {
      const ids = new Set(prev.map((a) => a.id));
      return [...prev, ...seed.athletes.filter((a) => !ids.has(a.id))];
    });
    setTests((prev) => {
      const ids = new Set(prev.map((t) => t.id));
      return [...prev, ...seed.tests.filter((t) => !ids.has(t.id))];
    });
    showToast('Demodata (Bram & Lotte) hersteld.');
  }, [showToast]);

  const handlePrintPdf = useCallback(() => {
    if (!analysis?.valid) {
      showToast('Vul eerst minstens 4 geldige stappen in voordat je de 4-pagina PDF afdrukt.', 'warn');
      return;
    }
    document.body.setAttribute('data-print-mode', 'report');
    window.setTimeout(() => window.print(), 60);
  }, [analysis, showToast]);

  const handlePrintPrepPdf = useCallback(() => {
    document.body.setAttribute('data-print-mode', 'prep');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => document.body.setAttribute('data-print-mode', 'report'), 400);
    }, 60);
  }, []);

  if (!loaded || !activeAthlete || !activeTest || !analysis || !metabolic) {
    return (
      <div className="app-shell">
        <div className="card" style={{ textAlign: 'center', padding: 48 }}>
          PisteLab Pro laden...
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="app-shell">
        <Header
          branding={branding}
          activeAthlete={activeAthlete}
          activeTestDate={activeTest.date}
          isOnline={isOnline}
          cloudConnected={Boolean(session)}
          canInstallPWA={pwa.canInstall}
          onInstallPWA={pwa.install}
          onNewTest={() => handleStartNewTestForAthlete(activeAthlete.id)}
          onSaveTest={() => {
            saveAppState({ athletes, tests, branding, syncConfig, seeded: true });
            showToast(`Opgeslagen in lokale database (${activeAthlete.name} · ${activeTest.date}).`);
            if (session) {
              handleSyncNow().catch(() => {});
            }
          }}
          onPrintPdf={handlePrintPdf}
        />

        <WorkflowNav activeTab={activeTab} onChange={setActiveTab} athleteCount={athletes.length} />

        <main>
          {activeTab === 'athletes' && (
            <AthletesView
              athletes={athletes}
              tests={tests}
              activeAthleteId={activeAthlete.id}
              activeTestId={activeTest.id}
              onSelectAthlete={handleSelectAthlete}
              onCreateAthlete={handleCreateAthlete}
              onUpdateAthlete={handleUpdateAthlete}
              onRequestDeleteAthlete={(ath) => {
                setConfirmState({
                  title: `Atleet "${ath.name}" verwijderen?`,
                  message: 'Alle opgeslagen testen en evolutiegrafieken van deze atleet worden definitief verwijderd uit dit toestel.',
                  confirmLabel: 'Definitief verwijderen',
                  danger: true,
                  onConfirm: () => {
                    handleDeleteAthlete(ath.id);
                    setConfirmState(null);
                  },
                });
              }}
              onOpenTest={handleOpenTest}
              onStartNewTestForAthlete={handleStartNewTestForAthlete}
              onCompareOverlay={handleCompareOverlay}
              onRequestDeleteTest={(t) => {
                setConfirmState({
                  title: `Test van ${t.date} verwijderen?`,
                  message: `De staptest en V̇Lamax-gegevens van ${t.date} (${t.shoes}) worden definitief verwijderd.`,
                  confirmLabel: 'Test verwijderen',
                  danger: true,
                  onConfirm: () => {
                    handleDeleteTest(t.id);
                    setConfirmState(null);
                  },
                });
              }}
            />
          )}

          {activeTab === 'prep' && (
            <PrepView
              key={activeTest.id}
              athlete={activeAthlete}
              test={activeTest}
              onUpdateAthlete={handleUpdateAthlete}
              onUpdateTest={handleUpdateTest}
              onApplyGeneratedSteps={(steps, targetStageMin, restSec) => {
                handleUpdateTest({ steps, targetStageMin, restSec });
                setActiveTab('step');
                showToast(`${steps.length} stappen (400 m-ronden) gegenereerd.`);
              }}
              onPrintPrepPdf={handlePrintPrepPdf}
            />
          )}

          {activeTab === 'step' && (
            <LiveStepView
              key={activeTest.id}
              test={activeTest}
              analysis={analysis}
              timers={timers}
              onUpdateTest={handleUpdateTest}
              onNext={() => setActiveTab('vlamax')}
              onToast={showToast}
            />
          )}

          {activeTab === 'vlamax' && (
            <VLamaxView
              key={activeTest.id}
              test={activeTest}
              analysis={analysis}
              timers={timers}
              onUpdateTest={handleUpdateTest}
              onNext={() => setActiveTab('analysis')}
              onToast={showToast}
            />
          )}

          {activeTab === 'analysis' && (
            <AnalysisView
              athlete={activeAthlete}
              test={activeTest}
              analysis={analysis}
              metabolic={metabolic}
              otherTests={otherTestsForAthlete}
              overlayTestId={overlayTestId}
              onChangeOverlay={setOverlayTestId}
              onUpdateTest={handleUpdateTest}
            />
          )}

          {activeTab === 'metabolism' && (
            <MetabolismView
              key={activeTest.id}
              athlete={activeAthlete}
              test={activeTest}
              analysis={analysis}
              metabolic={metabolic}
              onUpdateTest={handleUpdateTest}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              branding={branding}
              syncConfig={syncConfig}
              session={session}
              syncing={syncing}
              onUpdateBranding={(patch) => setBranding((prev) => ({ ...prev, ...patch }))}
              onUpdateSyncConfig={(patch) => setSyncConfig((prev) => ({ ...prev, ...patch }))}
              onSessionChange={setSession}
              onSyncNow={handleSyncNow}
              onExportBackup={() => {
                exportBackupJSON({ athletes, tests, branding, syncConfig, seeded: true });
                showToast('JSON back-up gedownload.');
              }}
              onImportBackup={handleImportBackup}
              onRequestResetDemo={() => {
                setConfirmState({
                  title: 'Demodata herstellen?',
                  message: 'De voorbeeldprofielen van Bram Beunens en Lotte Peeters worden opnieuw toegevoegd naast je bestaande atleten.',
                  confirmLabel: 'Herstellen',
                  danger: false,
                  onConfirm: () => {
                    handleResetDemo();
                    setConfirmState(null);
                  },
                });
              }}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* FLOATING PERSISTENT TIMER PILL (visible when switching tabs mid-test) */}
      {timers.running &&
        ((['step', 'rest'].includes(timers.phase) && activeTab !== 'step') ||
          (['jog15', 'sit5', 'sprintCountdown', 'sprint', 'postSprint'].includes(timers.phase) && activeTab !== 'vlamax')) && (
          <button
            id="floating-timer-pill"
            type="button"
            className="floating-timer-pill no-print"
            onClick={() => setActiveTab(['step', 'rest'].includes(timers.phase) ? 'step' : 'vlamax')}
          >
            <span className="floating-timer-dot" />
            <Timer size={13} />
            <span className="mono" style={{ fontWeight: 700 }}>
              {(() => {
                const s = timers.phase === 'postSprint' ? timers.elapsedSec : timers.remainingSec;
                return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
              })()}
            </span>
            <span style={{ opacity: 0.85, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {timers.phase === 'postSprint' ? 'Prikklok' : timers.phase === 'rest' ? 'Prikpauze' : timers.phase === 'jog15' ? "15' Jog" : timers.phase === 'sit5' ? "5' Zit" : timers.phase === 'sprint' || timers.phase === 'sprintCountdown' ? 'Sprint' : `Stap ${timers.stepIdx + 1}`}
            </span>
          </button>
        )}

      {/* 4-PAGE EXECUTIVE PRINT SHEET */}
      <AthletePdfReport
        athlete={activeAthlete}
        test={activeTest}
        analysis={analysis}
        metabolic={metabolic}
        branding={branding}
      />

      {/* 1-PAGE PREP & TRACK PROTOCOL PDF */}
      <PrepProtocolPdf athlete={activeAthlete} test={activeTest} branding={branding} />

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        danger={confirmState?.danger}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {toast && (
        <div
          className={`toast-banner no-print ${toast.tone === 'warn' ? 'toast-warn' : toast.tone === 'error' ? 'toast-error' : ''}`}
          role="status"
        >
          {toast.msg}
        </div>
      )}
    </>
  );
}

export default App;

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  RotateCcw,
  Sliders,
  Sun,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { LabTest, LactateAnalysis, StepPoint, TimerSoundMode } from '../types/lab';
import {
  buildCumulativeSplits,
  calcOptimalLaps,
  DEFAULT_STOP_RULES,
  formatMMSS,
  getEffectiveStepSpeed,
  getStepPlannedSec,
  parseTimeToSec,
  speedToPaceStr,
  speedToSplitStr,
} from '../engine/format';
import { evaluateStopRecommendation } from '../engine/lactate';
import { useWakeLock } from '../hooks/useWakeLock';
import type { useTrackTimers } from '../hooks/useTrackTimers';

type TrackTimersApi = ReturnType<typeof useTrackTimers>;

interface LiveStepViewProps {
  test: LabTest;
  analysis: LactateAnalysis;
  timers: TrackTimersApi;
  onUpdateTest: (patch: Partial<LabTest>) => void;
  onNext: () => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

const SOUND_LABELS: Record<TimerSoundMode, string> = {
  off: 'Geluid uit',
  basic: '10 s + Eind',
  splits: '+ 200/400 m',
};

/** Compact inline live lactate curve that plots even from 1+ measured pricks during the test. */
const LiveMiniCurve: React.FC<{ test: LabTest; laWarn: number; laHard: number }> = ({ test, laWarn, laHard }) => {
  const pts = useMemo(() => {
    const out: Array<{ idx: number; x: number; y: number; ignore: boolean }> = [];
    for (let i = 0; i < test.steps.length; i++) {
      const st = test.steps[i];
      if (st.la === '' || !isFinite(Number(st.la))) continue;
      const prev = i > 0 ? Number(test.steps[i - 1].speed) : undefined;
      const eff = getEffectiveStepSpeed(st, prev);
      if (eff.speed > 0) {
        out.push({ idx: i + 1, x: eff.speed, y: Number(st.la), ignore: st.ignore });
      }
    }
    return out.sort((a, b) => a.x - b.x);
  }, [test.steps]);

  const W = 460;
  const H = 148;
  const pad = { l: 38, r: 14, t: 14, b: 26 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const speeds = pts.length ? pts.map((p) => p.x) : test.steps.map((s) => Number(s.speed)).filter((n) => n > 0);
  const minX = speeds.length ? Math.floor(Math.min(...speeds) - 0.5) : 10;
  const maxX = speeds.length ? Math.ceil(Math.max(...speeds) + 0.5) : 18;
  const maxY = Math.max(8, laHard + 1.5, ...pts.map((p) => p.y + 1.2));

  const sx = (x: number) => pad.l + ((x - minX) / (maxX - minX || 1)) * pw;
  const sy = (y: number) => pad.t + ph - (Math.max(0, Math.min(maxY, y)) / maxY) * ph;

  const validPts = pts.filter((p) => !p.ignore);
  const line = validPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Live lactaatcurve">
      <line x1={pad.l} y1={sy(laWarn)} x2={W - pad.r} y2={sy(laWarn)} stroke="#f59e0b" strokeDasharray="4,3" strokeWidth="1.2" />
      <text x={W - pad.r - 2} y={sy(laWarn) - 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill="#d97706">
        {laWarn.toFixed(1)}
      </text>
      <line x1={pad.l} y1={sy(laHard)} x2={W - pad.r} y2={sy(laHard)} stroke="#e11d48" strokeDasharray="4,3" strokeWidth="1.2" />
      <text x={W - pad.r - 2} y={sy(laHard) - 3} textAnchor="end" fontSize="8.5" fontWeight="700" fill="#be123c">
        Stop {laHard.toFixed(1)}
      </text>
      <line x1={pad.l} y1={pad.t + ph} x2={W - pad.r} y2={pad.t + ph} stroke="#cbd5e1" />
      <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + ph} stroke="#cbd5e1" />

      {[0, 2, 4, 6, 8].filter((y) => y <= maxY).map((y) => (
        <text key={y} x={pad.l - 5} y={sy(y) + 3} textAnchor="end" fontSize="8.8" fill="#64748b">{y}</text>
      ))}
      {validPts.length >= 2 && <path d={line} fill="none" stroke="#0f766e" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />}
      {pts.map((p) => (
        <g key={`${p.idx}-${p.x}`}>
          <circle
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={p.ignore ? 3.5 : 4.5}
            fill={p.ignore ? 'none' : p.y >= laHard ? '#e11d48' : p.y >= laWarn ? '#f59e0b' : '#ffffff'}
            stroke={p.ignore ? '#94a3b8' : p.y >= laHard ? '#e11d48' : '#0f766e'}
            strokeWidth="2"
          />
          <text x={sx(p.x)} y={sy(p.y) - 7} textAnchor="middle" fontSize="8.8" fontWeight="700" fill={p.ignore ? '#94a3b8' : '#0f172a'}>
            {p.y.toFixed(1)}
          </text>
          <text x={sx(p.x)} y={pad.t + ph + 13} textAnchor="middle" fontSize="8.5" fill="#64748b">
            #{p.idx}
          </text>
        </g>
      ))}
      {pts.length === 0 && (
        <text x={W / 2} y={H / 2} textAnchor="middle" fontSize="11" fill="#94a3b8">
          Live lactaatcurve groeit zodra je stap #1 invult
        </text>
      )}
    </svg>
  );
};

export const LiveStepView: React.FC<LiveStepViewProps> = ({
  test,
  timers,
  onUpdateTest,
  onNext,
  onToast,
}) => {
  const wakeLock = useWakeLock();
  const [showStopSettings, setShowStopSettings] = useState(false);
  const [timeDrafts, setTimeDrafts] = useState<Record<number, string>>({});

  const safeIdx = Math.min(Math.max(0, timers.stepIdx), Math.max(0, test.steps.length - 1));
  const activeStep = test.steps[safeIdx];
  const rules = { ...DEFAULT_STOP_RULES, ...(test.stopRules || {}) };
  const stopRec = useMemo(() => evaluateStopRecommendation(test), [test]);

  const activeSplits = useMemo(
    () => (activeStep ? buildCumulativeSplits(activeStep.speed, activeStep.laps) : []),
    [activeStep]
  );

  const loadStepIntoTimer = (idx: number, autoStart = false) => {
    const st = test.steps[idx];
    if (!st) return;
    const sec = getStepPlannedSec(st);
    const splits = buildCumulativeSplits(st.speed, st.laps).map((sp) => sp.sec);
    timers.startPhase('step', `Stap ${idx + 1} · ${st.laps}×400 m (${st.laps * 400} m) · doel ${formatMMSS(sec)}`, sec, {
      stepIdx: idx,
      splitMarksSec: splits,
      autoStart,
    });
  };

  const updateStep = (idx: number, patch: Partial<StepPoint>) => {
    const next = test.steps.map((s, i) => {
      if (i !== idx) return s;
      const merged = { ...s, ...patch };
      if (patch.speed !== undefined && patch.laps === undefined) {
        merged.laps = calcOptimalLaps(merged.speed, Math.round((test.targetStageMin || 5) * 60));
        merged.actualSec = getStepPlannedSec(merged);
      } else if (patch.laps !== undefined && patch.actualSec === undefined) {
        merged.actualSec = getStepPlannedSec(merged);
      }
      return merged;
    });
    onUpdateTest({ steps: next });
  };

  const handleMeasuredTimeInput = (idx: number, raw: string) => {
    setTimeDrafts((prev) => ({ ...prev, [idx]: raw }));
    if (raw.trim() === '') {
      updateStep(idx, { measuredSec: '' });
      return;
    }
    const parsed = parseTimeToSec(raw);
    if (parsed !== null) {
      updateStep(idx, { measuredSec: parsed });
    }
  };

  const finishStepAndStartRest = () => {
    if (!activeStep) return;
    let recordedSec: number | undefined;
    if (timers.phase === 'step' && timers.elapsedSec >= 30) {
      recordedSec = timers.elapsedSec;
      updateStep(safeIdx, { measuredSec: recordedSec, actualSec: recordedSec, completed: true });
      setTimeDrafts((prev) => ({ ...prev, [safeIdx]: formatMMSS(recordedSec!) }));
    }
    const restSec = test.restSec || 60;
    timers.startPhase('rest', `Prikpauze stap ${safeIdx + 1} (${restSec} s) — prik zweetvrij!`, restSec, {
      stepIdx: safeIdx,
      autoStart: true,
    });
    onToast(
      recordedSec
        ? `Stap ${safeIdx + 1} vastgelegd (${formatMMSS(recordedSec)}). Prikpauze van ${restSec} s loopt!`
        : `Prikpauze van ${restSec} s gestart voor stap ${safeIdx + 1}.`
    );
  };

  const addStep = () => {
    const last = test.steps[test.steps.length - 1];
    const nextSpd = last ? Math.round((Number(last.speed) + 0.8) * 10) / 10 : 11.0;
    const laps = calcOptimalLaps(nextSpd, Math.round((test.targetStageMin || 5) * 60));
    onUpdateTest({
      steps: [
        ...test.steps,
        {
          speed: nextSpd,
          laps,
          hr: '',
          la: '',
          rpe: '',
          completed: true,
          ignore: false,
          actualSec: Math.round((laps * 1440) / nextSpd),
          measuredSec: '',
          note: '',
        },
      ],
    });
  };

  const removeStep = (idx: number) => {
    if (test.steps.length <= 1) {
      onToast('Minstens 1 stap nodig in de staptest.', 'warn');
      return;
    }
    onUpdateTest({ steps: test.steps.filter((_, i) => i !== idx) });
    if (safeIdx >= test.steps.length - 1) timers.setStepIdx(Math.max(0, test.steps.length - 2));
  };

  const cycleSoundMode = () => {
    const order: TimerSoundMode[] = ['splits', 'basic', 'off'];
    const next = order[(order.indexOf(timers.soundMode) + 1) % order.length];
    timers.setSoundMode(next);
  };

  // Display readout for active timer phase
  const displaySec = timers.phase === 'postSprint' ? timers.elapsedSec : timers.remainingSec;
  const formattedClock = `${String(Math.floor(displaySec / 60)).padStart(2, '0')}:${String(displaySec % 60).padStart(2, '0')}`;
  const isStepRunning = timers.phase === 'step' && timers.running;
  const nextSplitIdx = isStepRunning ? activeSplits.findIndex((sp) => sp.sec > timers.elapsedSec) : -1;

  const activeEff = activeStep
    ? getEffectiveStepSpeed(activeStep, safeIdx > 0 ? Number(test.steps[safeIdx - 1].speed) : undefined)
    : null;
  const hasBigDev = activeEff?.isMeasured && !activeEff.isPartial && Math.abs(activeEff.deviationPct) > 3;

  const stopCls =
    stopRec.level === 'stop'
      ? 'stop-banner stop-stop'
      : stopRec.level === 'warn'
        ? 'stop-banner stop-warn'
        : stopRec.level === 'go'
          ? 'stop-banner stop-go'
          : 'stop-banner stop-ready';

  return (
    <div className="stack">
      {/* DARK HIGH-CONTRAST PERSISTENT PISTE TIMER CONSOLE */}
      <section className="timer-console no-print">
        <div className="row" style={{ gap: 16 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
            <div className="timer-readout">{formattedClock}</div>
            {timers.overtimeSec > 0 && (
              <span className="timer-overtime">
                +{String(Math.floor(timers.overtimeSec / 60)).padStart(2, '0')}:{String(timers.overtimeSec % 60).padStart(2, '0')} over tijd
              </span>
            )}
          </div>
          <div className="stack-sm" style={{ gap: 7 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#5eead4' }}>{timers.label}</div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="timer-btn" onClick={() => loadStepIntoTimer(safeIdx)}>
                Laad stap {safeIdx + 1}
              </button>
              <button
                type="button"
                className="timer-btn"
                onClick={() => timers.startPhase('rest', `Prikpauze (${test.restSec || 60} s)`, test.restSec || 60, { stepIdx: safeIdx })}
              >
                Pauze ({test.restSec || 60}s)
              </button>
              <button
                type="button"
                className="timer-btn"
                onClick={() => timers.startPhase('jog15', 'Actief herstel (15 min rustig joggen)', 900, { autoStart: true })}
              >
                15&apos; Jog
              </button>
              <button
                type="button"
                className={`timer-btn ${timers.soundMode !== 'off' ? 'timer-btn-active' : ''}`}
                onClick={cycleSoundMode}
                title="Wissel piepjes: + 200/400 m → 10 s + Eind → Uit"
              >
                <span className="row" style={{ gap: 4 }}>
                  {timers.soundMode === 'off' ? <VolumeX size={12} /> : <Volume2 size={12} />}
                  <span>{SOUND_LABELS[timers.soundMode]}</span>
                </span>
              </button>
              {wakeLock.supported && (
                <button
                  type="button"
                  className={`timer-btn ${wakeLock.active ? 'timer-btn-active' : ''}`}
                  onClick={wakeLock.toggle}
                  title="Houd scherm wakker op de piste"
                >
                  <span className="row" style={{ gap: 4 }}>
                    <Sun size={12} />
                    <span>{wakeLock.active ? 'Scherm aan' : 'Wake Lock'}</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <button
            id="btn-piste-timer-toggle"
            type="button"
            className="timer-btn-go"
            onClick={() => {
              if (timers.phase === 'idle' && activeStep) {
                loadStepIntoTimer(safeIdx, true);
              } else {
                timers.toggle();
              }
            }}
          >
            {timers.running ? 'Pauze' : timers.elapsedSec > 0 ? 'Hervat' : 'Start'}
          </button>
          <button type="button" className="timer-btn" style={{ padding: '9px 12px' }} onClick={timers.reset} title="Reset timer">
            <RotateCcw size={14} />
          </button>
        </div>
      </section>

      {/* SOLO-COACH LIVE FOCUS CARD + LIVE CURVE */}
      {activeStep && (
        <section className="live-focus-grid">
          <div className="focus-card">
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  disabled={safeIdx === 0}
                  onClick={() => loadStepIntoTimer(safeIdx - 1)}
                  aria-label="Vorige stap"
                >
                  <ChevronLeft size={14} />
                </button>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 750 }}>
                    Stap {safeIdx + 1} / {test.steps.length} ·{' '}
                    <span className="mono text-accent">{Number(activeStep.speed).toFixed(1)} km/u</span>{' '}
                    <span className="mono muted" style={{ fontSize: 13 }}>({speedToPaceStr(activeStep.speed)}/km)</span>
                  </div>
                  <div className="muted mono" style={{ fontSize: 11.5 }}>
                    {activeStep.laps}×400 m ({activeStep.laps * 400} m) · doel {formatMMSS(getStepPlannedSec(activeStep))} · 400m {speedToSplitStr(activeStep.speed, 400)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  disabled={safeIdx >= test.steps.length - 1}
                  onClick={() => loadStepIntoTimer(safeIdx + 1)}
                  aria-label="Volgende stap"
                >
                  <ChevronRight size={14} />
                </button>
              </div>

              <button
                id="btn-finish-step-rest"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={finishStepAndStartRest}
              >
                <Clock size={13} />
                <span>Stap klaar → Prikpauze</span>
              </button>
            </div>

            {/* CUMULATIVE 200M / 400M SPLIT PILLS */}
            <div className="split-strip">
              {activeSplits.map((sp, i) => {
                const passed = isStepRunning && timers.elapsedSec >= sp.sec;
                const isNext = isStepRunning && i === nextSplitIdx;
                return (
                  <div key={sp.meters} className={`split-pill ${passed ? 'passed' : isNext ? 'next' : ''}`}>
                    <span style={{ fontSize: 9.5, opacity: 0.78 }}>{sp.label}</span>
                    <span style={{ fontSize: 12.5, fontWeight: 700 }}>{sp.timeStr}</span>
                  </div>
                );
              })}
            </div>

            {/* LARGE ONE-HANDED INPUTS */}
            <div className="grid-form-3" style={{ display: 'grid', gap: 10 }}>
              <div className="field">
                <label htmlFor="focus-hr">HR (bpm)</label>
                <input
                  id="focus-hr"
                  type="number"
                  className="input input-touch mono"
                  placeholder="bpm"
                  value={activeStep.hr}
                  onChange={(e) => updateStep(safeIdx, { hr: e.target.value === '' ? '' : Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label htmlFor="focus-la">Lactaat (mmol/L)</label>
                <input
                  id="focus-la"
                  type="number"
                  step="0.1"
                  className="input input-touch mono"
                  placeholder="mmol/L"
                  value={activeStep.la}
                  onChange={(e) => updateStep(safeIdx, { la: e.target.value === '' ? '' : Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label htmlFor="focus-rpe">RPE (6–20)</label>
                <input
                  id="focus-rpe"
                  type="number"
                  min={6}
                  max={20}
                  className="input input-touch mono"
                  placeholder="6–20"
                  value={activeStep.rpe}
                  onChange={(e) => updateStep(safeIdx, { rpe: e.target.value === '' ? '' : Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="grid-form-2" style={{ display: 'grid', gap: 10 }}>
              <div className="field">
                <label htmlFor="focus-time">Echte tijd (mm:ss, opt.)</label>
                <input
                  id="focus-time"
                  type="text"
                  className="input input-sm mono"
                  placeholder={`doel ${formatMMSS(getStepPlannedSec(activeStep))}`}
                  value={
                    timeDrafts[safeIdx] !== undefined
                      ? timeDrafts[safeIdx]
                      : activeStep.measuredSec
                        ? formatMMSS(Number(activeStep.measuredSec))
                        : ''
                  }
                  onChange={(e) => handleMeasuredTimeInput(safeIdx, e.target.value)}
                />
                {activeEff?.isMeasured && (
                  <span className={`mono ${hasBigDev ? 'text-amber' : 'text-emerald'}`} style={{ fontSize: 10.5, fontWeight: 700 }}>
                    Werkelijk: {activeEff.speed.toFixed(2)} km/u ({speedToPaceStr(activeEff.speed)}/km)
                    {hasBigDev ? ` · ${activeEff.deviationPct > 0 ? '+' : ''}${activeEff.deviationPct.toFixed(1)}% afwijking` : ''}
                  </span>
                )}
              </div>
              <div className="field">
                <label htmlFor="focus-note">Notitie stap (opt.)</label>
                <input
                  id="focus-note"
                  type="text"
                  className="input input-sm"
                  placeholder="bv. tegenwind laatste 200 m, 2e prik"
                  value={activeStep.note ?? ''}
                  onChange={(e) => updateStep(safeIdx, { note: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* LIVE MINI LACTATE CURVE + STOP-RULE HELPER */}
          <div className="card stack-sm" style={{ padding: '14px 16px' }}>
            <div className="row-between">
              <h3 className="card-title" style={{ fontSize: 13.5 }}>
                <Activity size={14} />
                <span>Live Lactaatcurve &amp; Stop-advies</span>
              </h3>
              <button
                type="button"
                className="btn btn-sm btn-subtle"
                onClick={() => setShowStopSettings((v) => !v)}
                title="Stopregels aanpassen"
              >
                <Sliders size={12} />
                <span>Regels</span>
              </button>
            </div>

            <div className={stopCls} style={{ padding: '8px 11px' }}>
              <div className="row" style={{ gap: 7, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                {stopRec.level === 'stop' ? (
                  <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                ) : (
                  <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12 }}>{stopRec.title}</div>
                  <div style={{ fontSize: 11.2, opacity: 0.92, lineHeight: 1.35 }}>{stopRec.detail}</div>
                </div>
              </div>
              {stopRec.level === 'stop' && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    timers.startPhase('jog15', 'Actief herstel (15 min rustig joggen)', 900, { autoStart: true });
                    onNext();
                  }}
                >
                  Start 15&apos; jog →
                </button>
              )}
            </div>

            {showStopSettings && (
              <div className="grid-form-2" style={{ display: 'grid', gap: 6, padding: 8, borderRadius: 8, background: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
                <label className="field" style={{ fontSize: 11 }}>
                  <span>Waarschuwing La (mmol/L)</span>
                  <input
                    type="number"
                    step="0.5"
                    className="input input-sm mono"
                    value={rules.laWarn}
                    onChange={(e) => onUpdateTest({ stopRules: { ...rules, laWarn: Number(e.target.value) } })}
                  />
                </label>
                <label className="field" style={{ fontSize: 11 }}>
                  <span>Stop-La (mmol/L)</span>
                  <input
                    type="number"
                    step="0.5"
                    className="input input-sm mono"
                    value={rules.laHard}
                    onChange={(e) => onUpdateTest({ stopRules: { ...rules, laHard: Number(e.target.value) } })}
                  />
                </label>
                <label className="field" style={{ fontSize: 11 }}>
                  <span>Min. sprong ΔLa</span>
                  <input
                    type="number"
                    step="0.5"
                    className="input input-sm mono"
                    value={rules.deltaJump}
                    onChange={(e) => onUpdateTest({ stopRules: { ...rules, deltaJump: Number(e.target.value) } })}
                  />
                </label>
                <label className="field" style={{ fontSize: 11 }}>
                  <span>Stop-RPE (6–20)</span>
                  <input
                    type="number"
                    min={12}
                    max={20}
                    className="input input-sm mono"
                    value={rules.rpeHard}
                    onChange={(e) => onUpdateTest({ stopRules: { ...rules, rpeHard: Number(e.target.value) } })}
                  />
                </label>
              </div>
            )}

            <LiveMiniCurve test={test} laWarn={rules.laWarn} laHard={rules.laHard} />
          </div>
        </section>
      )}

      {/* FULL EDITABLE STAPTEST TABLE */}
      <section className="card stack">
        <div className="row-between">
          <div>
            <h2 className="card-title">Volledige Staptabel (400 m-ronden · baan 1)</h2>
            <p className="card-subtitle">
              Vul optioneel de echte gelopen tijd in: bij afwijking rekent de lactaatcurve automatisch met de werkelijke km/u.
            </p>
          </div>
          <div className="row">
            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted">Rust-La (opt.):</span>
              <input
                type="number"
                step="0.1"
                className="input input-sm mono"
                style={{ width: 68 }}
                placeholder="bv. 1.0"
                value={test.restLa}
                onChange={(e) => onUpdateTest({ restLa: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            </label>
            <button type="button" className="btn btn-subtle btn-sm" onClick={addStep}>
              <Plus size={13} />
              <span>Stap</span>
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Doel (km/u)</th>
                <th>Tempo</th>
                <th>400m / 200m</th>
                <th>Ronden</th>
                <th>Echte tijd</th>
                <th>HR</th>
                <th>Lactaat</th>
                <th>RPE</th>
                <th>Notitie</th>
                <th>OK?</th>
                <th title="Opnemen in curve-fit">Fit?</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {test.steps.map((st, i) => {
                const plannedSec = getStepPlannedSec(st);
                const inBand = plannedSec >= 240 && plannedSec <= 360;
                const eff = getEffectiveStepSpeed(st, i > 0 ? Number(test.steps[i - 1].speed) : undefined);
                const devWarn = eff.isMeasured && !eff.isPartial && Math.abs(eff.deviationPct) > 3;
                const isSelected = i === safeIdx;
                return (
                  <tr
                    key={i}
                    className={st.ignore ? 'row-ignored' : ''}
                    style={isSelected ? { background: 'var(--accent-soft)' } : undefined}
                  >
                    <td className="mono nowrap" style={{ fontWeight: 700 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-subtle"
                        style={{ padding: '2px 6px', fontSize: 11 }}
                        title="Open in Focus-kaart & laad in timer"
                        onClick={() => loadStepIntoTimer(i)}
                      >
                        <Timer size={11} /> {i + 1}
                      </button>
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.1"
                        className="input input-sm mono"
                        style={{ width: 62, fontWeight: 700 }}
                        value={st.speed}
                        onChange={(e) => updateStep(i, { speed: Number(e.target.value) })}
                      />
                      {eff.isMeasured && (
                        <div className={`mono ${devWarn ? 'text-amber' : 'text-emerald'}`} style={{ fontSize: 9.5, fontWeight: 700, marginTop: 1 }}>
                          → {eff.speed.toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td className="mono nowrap" style={{ fontWeight: 600 }}>{speedToPaceStr(st.speed)}</td>
                    <td className="mono muted nowrap" style={{ fontSize: 11 }}>
                      {speedToSplitStr(st.speed, 400)} / {speedToSplitStr(st.speed, 200)}
                    </td>
                    <td className="nowrap">
                      <div className="row" style={{ flexWrap: 'nowrap', gap: 4 }}>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          className="input input-sm mono"
                          style={{ width: 46 }}
                          value={st.laps}
                          onChange={(e) => updateStep(i, { laps: Math.max(1, Number(e.target.value)) })}
                        />
                        <span className={`mono ${inBand ? 'muted' : 'text-amber'}`} style={{ fontSize: 10.5 }}>
                          {formatMMSS(plannedSec)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="input input-sm mono"
                        style={{ width: 62 }}
                        placeholder={formatMMSS(plannedSec)}
                        value={
                          timeDrafts[i] !== undefined
                            ? timeDrafts[i]
                            : st.measuredSec
                              ? formatMMSS(Number(st.measuredSec))
                              : ''
                        }
                        onChange={(e) => handleMeasuredTimeInput(i, e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input input-sm mono"
                        style={{ width: 58 }}
                        placeholder="bpm"
                        value={st.hr}
                        onChange={(e) => updateStep(i, { hr: e.target.value === '' ? '' : Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.1"
                        className="input input-sm mono"
                        style={{ width: 58, fontWeight: 700 }}
                        placeholder="mmol"
                        value={st.la}
                        onChange={(e) => updateStep(i, { la: e.target.value === '' ? '' : Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={6}
                        max={20}
                        className="input input-sm mono"
                        style={{ width: 50 }}
                        placeholder="6–20"
                        value={st.rpe}
                        onChange={(e) => updateStep(i, { rpe: e.target.value === '' ? '' : Number(e.target.value) })}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        className="input input-sm"
                        style={{ width: 108 }}
                        placeholder="wind, prik..."
                        value={st.note ?? ''}
                        onChange={(e) => updateStep(i, { note: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        style={{ accentColor: 'var(--accent)' }}
                        checked={st.completed}
                        onChange={(e) => updateStep(i, { completed: e.target.checked })}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        style={{ accentColor: 'var(--accent)' }}
                        checked={!st.ignore}
                        title="Vink uit om zweetbesmet punt te negeren in de curve-fit"
                        onChange={(e) => updateStep(i, { ignore: !e.target.checked })}
                      />
                    </td>
                    <td>
                      <button type="button" className="btn btn-danger-ghost" onClick={() => removeStep(i)} title="Stap verwijderen">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onNext}>
            <span>Verder naar Herstel &amp; V&#775;La<sub>max</sub></span>
            <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </div>
  );
};

import React from 'react';
import { ArrowRight, CheckCircle2, Clock, Play, RotateCcw, Zap } from 'lucide-react';
import type { LabTest, LactateAnalysis, TAlacMode } from '../types/lab';
import { speedToPaceStr } from '../engine/format';
import type { useTrackTimers } from '../hooks/useTrackTimers';
import { VLamaxCurveChart } from './Charts';

type TrackTimersApi = ReturnType<typeof useTrackTimers>;

interface VLamaxViewProps {
  test: LabTest;
  analysis: LactateAnalysis;
  timers: TrackTimersApi;
  onUpdateTest: (patch: Partial<LabTest>) => void;
  onNext: () => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

const SAMPLE_MINUTES = [1, 3, 5, 7, 9, 11];

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const VLamaxView: React.FC<VLamaxViewProps> = ({ test, analysis, timers, onUpdateTest, onNext, onToast }) => {
  const v = test.vlamax;
  const vla = analysis.vlamax;

  const updateVla = (patch: Partial<LabTest['vlamax']>) => {
    onUpdateTest({ vlamax: { ...v, ...patch } });
  };

  const stampSampleTime = (minMark: number) => {
    if (timers.phase !== 'postSprint') {
      timers.startPhase('postSprint', 'Post-sprint prikklok (+1 / +3 / +5 / +7 / +9 / +11 min)', 660, { autoStart: true });
      onToast(`Prikklok gestart — prik +${minMark} min vastgelegd.`);
    }
    const elapsed = timers.phase === 'postSprint' ? timers.getCurrentElapsedSec() : 0;
    updateVla({
      sampledAtSec: {
        ...(v.sampledAtSec || {}),
        [minMark]: elapsed,
      },
    });
  };

  const startSprintWithCountdown = () => {
    const dur = v.tSprint >= 5 ? Math.round(v.tSprint) : 15;
    timers.startPhase('sprintCountdown', `3-2-1-GO! Daarna ${dur} s sprint → prikklok`, 3, {
      autoStart: true,
      autoAdvanceToPostSprint: true,
      nextSprintSec: dur,
    });
    onToast(`Aftellen 3-2-1-GO! Daarna ${dur} s sprint en automatisch +1/+3/+5/+7/+9/+11 prikklok.`);
  };

  const preStatus = (() => {
    if (vla.laPre === null) return { text: 'Vul La_pre in', cls: 'badge' };
    if (vla.laPre <= 1.5) return { text: 'Ideaal (≤ 1,5 · Pohl 2024)', cls: 'badge badge-emerald' };
    if (vla.laPre <= 2.0) return { text: 'Klaar voor sprint (1,5–2,0)', cls: 'badge badge-emerald' };
    if (vla.laPre <= 2.5) return { text: 'Licht verhoogd — liever +5 min rust', cls: 'badge badge-amber' };
    return { text: 'Te hoog (> 2,5) — onderschat VLamax! +5–10 min zitten', cls: 'badge badge-rose' };
  })();

  const catBadgeClass =
    vla.category?.tone === 'emerald'
      ? 'badge badge-emerald'
      : vla.category?.tone === 'sky'
        ? 'badge badge-sky'
        : vla.category?.tone === 'amber'
          ? 'badge badge-amber'
          : 'badge badge-rose';

  const isPostSprint = timers.phase === 'postSprint';
  const isVlaPhase = ['jog15', 'sit5', 'sprintCountdown', 'sprint', 'postSprint'].includes(timers.phase);
  const clockSec = isPostSprint ? timers.elapsedSec : isVlaPhase ? timers.remainingSec : 0;

  return (
    <div className="stack">
      {/* GUIDED PERSISTENT RECOVERY & SPRINT CONSOLE */}
      <section className="timer-console no-print">
        <div className="row" style={{ gap: 16 }}>
          <div className="timer-readout">{isVlaPhase ? fmtClock(clockSec) : '00:00'}</div>
          <div className="stack-sm" style={{ gap: 7 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#5eead4' }}>
              {isVlaPhase ? timers.label : 'Geleide V̇Lamax-keten: 15\' jog → 5\' zit → Sprint → Prikklok'}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`timer-btn ${timers.phase === 'jog15' ? 'timer-btn-active' : ''}`}
                onClick={() => timers.startPhase('jog15', 'Blok 2a · Actief herstel (15 min rustig joggen)', 900, { autoStart: true })}
              >
                1. 15&apos; Jog
              </button>
              <button
                type="button"
                className={`timer-btn ${timers.phase === 'sit5' ? 'timer-btn-active' : ''}`}
                onClick={() => timers.startPhase('sit5', 'Blok 2b · Passief zitten (5 min) + La_pre prikken', 300, { autoStart: true })}
              >
                2. 5&apos; Zit
              </button>
              <button
                id="btn-vla-start-sprint"
                type="button"
                className={`timer-btn ${timers.phase === 'sprint' || timers.phase === 'sprintCountdown' ? 'timer-btn-active' : ''}`}
                onClick={startSprintWithCountdown}
                title="Geeft 3-2-1-GO signaal, telt sprint af en start bij finish automatisch de prikklok"
              >
                <span className="row" style={{ gap: 4 }}>
                  <Zap size={12} />
                  <span>3. 3-2-1 Sprint ({Math.round(v.tSprint)}s)</span>
                </span>
              </button>
              <button
                id="btn-vla-start-post"
                type="button"
                className={`timer-btn ${isPostSprint ? 'timer-btn-active' : ''}`}
                onClick={() => timers.startPhase('postSprint', 'Post-sprint prikklok (+1 / +3 / +5 / +7 / +9 / +11 min)', 660, { autoStart: true })}
              >
                4. Prikklok
              </button>
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 8 }}>
          <button
            id="btn-vla-timer-toggle"
            type="button"
            className="timer-btn-go"
            onClick={() => {
              if (!isVlaPhase) {
                timers.startPhase('postSprint', 'Post-sprint prikklok (+1 / +3 / +5 / +7 / +9 / +11 min)', 660, { autoStart: true });
              } else {
                timers.toggle();
              }
            }}
          >
            {timers.running && isVlaPhase ? 'Pauze' : isVlaPhase && timers.elapsedSec > 0 ? 'Hervat' : 'Start prikklok'}
          </button>
          <button type="button" className="timer-btn" style={{ padding: '9px 12px' }} onClick={timers.reset} title="Reset klok">
            <RotateCcw size={14} />
          </button>
        </div>
      </section>

      <div className="grid grid-2">
        {/* BLOK 2: HERSTEL */}
        <section className="card stack">
          <div className="row-between">
            <h2 className="card-title">Blok 2 — Actief &amp; Passief Herstel (INSCYD-opzet)</h2>
            <span className={preStatus.cls}>{preStatus.text}</span>
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li><strong>15 min zeer rustig joggen</strong> (&lt; 65% HRmax / praattempo) — versnelt lactaatklaring via oxidatie in type 1-vezels.</li>
            <li><strong>5 min volledig passief zitten</strong> + 2–3 korte submaximale steigerungen (30 m, <em>niet</em> all-out) voor spiertonus.</li>
            <li><strong>Pre-sprint prik (La<sub>pre</sub>):</strong> idealiter <strong>&le; 1,5 mmol/L</strong> (max. 2,0 mmol/L). Daarboven eerst 5–10 min extra rusten.</li>
          </ol>

          <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
            <div className="field" style={{ maxWidth: 220 }}>
              <label htmlFor="vla-pre">La<sub>pre</sub> direct vóór sprint (mmol/L)</label>
              <input
                id="vla-pre"
                type="number"
                step="0.1"
                className="input mono input-touch"
                placeholder="bv. 1.4"
                value={v.laPre}
                onChange={(e) => updateVla({ laPre: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            </div>
            {vla.laPre !== null && vla.laPre <= 2.0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={startSprintWithCountdown}>
                <Play size={13} />
                <span>3-2-1 Sprint ({Math.round(v.tSprint)}s) → Prikklok</span>
              </button>
            )}
          </div>
        </section>

        {/* BLOK 3: ALL-OUT SPRINT */}
        <section className="card stack">
          <div className="row-between">
            <h2 className="card-title">
              <Zap size={15} />
              <span>Blok 3 — V&#775;La<sub>max</sub> All-out Pistesprint</span>
            </h2>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${v.tSprint === 15 ? 'btn-primary' : 'btn-subtle'}`}
                onClick={() => updateVla({ tSprint: 15, distSprint: 105 })}
              >
                15 s (duur)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${v.tSprint === 20 ? 'btn-primary' : 'btn-subtle'}`}
                onClick={() => updateVla({ tSprint: 20, distSprint: 135 })}
              >
                20 s (snelle loper)
              </button>
            </div>
          </div>

          <div className="grid-form-2" style={{ display: 'grid' }}>
            <div className="field">
              <label>Sprintduur t<sub>sprint</sub> (sec)</label>
              <input
                type="number"
                step="0.1"
                className="input mono"
                value={v.tSprint}
                onChange={(e) => updateVla({ tSprint: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Afgelegde afstand (m)</label>
              <input
                type="number"
                className="input mono"
                value={v.distSprint}
                onChange={(e) => updateVla({ distSprint: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>t<sub>alac</sub>-methode (literatuur)</label>
              <select
                className="select"
                value={v.tAlacMode}
                onChange={(e) => updateVla({ tAlacMode: e.target.value as TAlacMode })}
              >
                <option value="auto">Quittmann 2021/23 (aanbevolen)</option>
                <option value="heck">Heck 2003 (3,0–4,0 s)</option>
                <option value="zero">Yang 2023 (t_alac = 0)</option>
                <option value="manual">Handmatig</option>
              </select>
            </div>
            <div className="field">
              <label>Gebruikte t<sub>alac</sub> (sec)</label>
              <input
                type="number"
                step="0.05"
                className="input mono"
                disabled={v.tAlacMode !== 'manual'}
                value={v.tAlacMode === 'manual' ? v.tAlacManual : Number(vla.tAlac.toFixed(2))}
                onChange={(e) => updateVla({ tAlacManual: Number(e.target.value) })}
              />
            </div>
          </div>

          {vla.vSprintKmh && (
            <div className="muted mono" style={{ fontSize: 12 }}>
              Gemiddelde sprintsnelheid: <strong>{vla.vSprintKmh.toFixed(1)} km/u</strong> ({speedToPaceStr(vla.vSprintKmh)}/km) — verankert ook Zone MAX.
            </div>
          )}
        </section>
      </div>

      {/* POST-SPRINT PRIKSCHEMA + LIVE RESULTAAT */}
      <section className="card stack">
        <div>
          <h3 className="card-title">Post-sprint Prikschema (verplicht passief zitten op klapstoel!)</h3>
          <p className="card-subtitle">
            De prikklok loopt ook door als je van tab wisselt. Klik op <strong>Prik nu</strong> om het exacte afnametijdstip (bv. +5:14) per druppel vast te leggen.
          </p>
        </div>

        <div className="grid grid-6" style={{ gap: 10 }}>
          {SAMPLE_MINUTES.map((m) => {
            const isDue = isPostSprint && timers.running && timers.elapsedSec >= m * 60 - 5 && timers.elapsedSec <= m * 60 + 18;
            const isPeak = vla.peakMin === m && vla.laPeak !== null;
            const stamped = v.sampledAtSec?.[m];
            return (
              <div
                key={m}
                className="field"
                style={{
                  padding: 10,
                  borderRadius: 10,
                  border: `1.5px solid ${isDue ? 'var(--accent)' : isPeak ? '#4f46e5' : 'var(--border)'}`,
                  background: isDue ? 'var(--accent-soft)' : isPeak ? 'var(--indigo-soft)' : 'var(--surface-subtle)',
                  gap: 6,
                }}
              >
                <div className="row-between">
                  <label style={{ fontWeight: 700, color: isPeak ? 'var(--indigo)' : 'var(--ink)' }}>+{m} min</label>
                  {isPeak && <span className="badge badge-indigo" style={{ fontSize: 9.5, padding: '1px 5px' }}>Piek</span>}
                </div>
                <input
                  type="number"
                  step="0.1"
                  className="input input-sm mono"
                  placeholder="mmol/L"
                  value={v.samples[m] ?? ''}
                  onChange={(e) =>
                    updateVla({
                      samples: { ...v.samples, [m]: e.target.value === '' ? '' : Number(e.target.value) },
                    })
                  }
                />
                <button
                  type="button"
                  className="btn btn-sm btn-subtle"
                  style={{ padding: '3px 6px', fontSize: 10.5 }}
                  onClick={() => stampSampleTime(m)}
                >
                  {stamped !== undefined ? (
                    <>
                      <CheckCircle2 size={11} className="text-emerald" />
                      <span className="mono">+{fmtClock(stamped)}</span>
                    </>
                  ) : (
                    <>
                      <Clock size={11} />
                      <span>Prik nu</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {vla.peakWarning && <div className="callout callout-warn">{vla.peakWarning}</div>}

        <div className="grid grid-2" style={{ alignItems: 'center' }}>
          <div className="stack-sm">
            <div className="row" style={{ gap: 10 }}>
              <span className="kpi-value" style={{ fontSize: 30 }}>
                {vla.vlamax !== null ? `${vla.vlamax.toFixed(2)} mmol/L/s` : '—'}
              </span>
              {vla.category && <span className={catBadgeClass}>{vla.category.short}</span>}
            </div>
            {vla.vlamax !== null && vla.laPeak !== null && vla.laPre !== null && (
              <div className="mono muted" style={{ fontSize: 12 }}>
                Formule: ({vla.laPeak.toFixed(1)} − {vla.laPre.toFixed(1)}) / ({vla.tSprint.toFixed(1)} − {vla.tAlac.toFixed(2)}) ={' '}
                <strong>{vla.vlamax.toFixed(3)} mmol/L/s</strong> · piek op +{vla.peakMin} min
              </div>
            )}
            {vla.category && <p className="card-subtitle">{vla.category.advice}</p>}
          </div>

          <div>
            <VLamaxCurveChart vla={vla} />
          </div>
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onNext}>
            <span>Naar Analyse, Grafieken &amp; Zones</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </section>
    </div>
  );
};

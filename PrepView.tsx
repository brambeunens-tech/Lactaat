import React, { useMemo, useState } from 'react';
import { ArrowRight, CheckSquare, ClipboardList, Printer, Sliders } from 'lucide-react';
import type { Athlete, LabTest, PunctureSite, Sex, ShoeType, TargetDistance } from '../types/lab';
import { generateStepProtocol, PREP_CHECKLIST_ITEMS } from '../engine/format';

interface PrepViewProps {
  athlete: Athlete;
  test: LabTest;
  onUpdateAthlete: (athlete: Athlete) => void;
  onUpdateTest: (patch: Partial<LabTest>) => void;
  onApplyGeneratedSteps: (steps: LabTest['steps'], targetStageMin: number, restSec: number) => void;
  onPrintPrepPdf: () => void;
}

export const PrepView: React.FC<PrepViewProps> = ({
  athlete,
  test,
  onUpdateAthlete,
  onUpdateTest,
  onApplyGeneratedSteps,
  onPrintPrepPdf,
}) => {
  const [nSteps, setNSteps] = useState(8);
  const [overrideStart, setOverrideStart] = useState<string>('');
  const [overrideInc, setOverrideInc] = useState<string>('');

  const checked = useMemo(() => {
    if (Array.isArray(test.checklist) && test.checklist.length === PREP_CHECKLIST_ITEMS.length) {
      return test.checklist;
    }
    return PREP_CHECKLIST_ITEMS.map(() => false);
  }, [test.checklist]);

  const preview = useMemo(() => {
    const startNum = overrideStart !== '' ? Number(overrideStart) : undefined;
    const incNum = overrideInc !== '' ? Number(overrideInc) : undefined;
    return generateStepProtocol(athlete.pb10k, nSteps, test.targetStageMin, startNum, incNum);
  }, [athlete.pb10k, nSteps, test.targetStageMin, overrideStart, overrideInc]);

  const checkedCount = checked.filter(Boolean).length;

  return (
    <div className="stack">
      <div className="grid grid-2">
        {/* BLOK 0: ATLEET & TESTOMSTANDIGHEDEN */}
        <section className="card stack">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">Blok 0 — Atleet &amp; Testomstandigheden</h2>
            <span className="badge">Hertest-context</span>
          </div>

          <div className="grid-form-2" style={{ display: 'grid' }}>
            <div className="field">
              <label htmlFor="prep-ath-name">Naam atleet</label>
              <input
                id="prep-ath-name"
                className="input"
                value={athlete.name}
                onChange={(e) => onUpdateAthlete({ ...athlete, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="prep-date">Testdatum / Startuur</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input
                  id="prep-date"
                  type="date"
                  className="input mono"
                  value={test.date}
                  onChange={(e) => onUpdateTest({ date: e.target.value })}
                />
                <input
                  id="prep-time"
                  type="time"
                  className="input mono"
                  style={{ width: 108, flexShrink: 0 }}
                  aria-label="Startuur"
                  value={test.testTime ?? ''}
                  onChange={(e) => onUpdateTest({ testTime: e.target.value })}
                />
              </div>
            </div>

            <div className="field">
              <label>Geslacht / Leeftijd</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select
                  className="select"
                  style={{ width: 68 }}
                  value={athlete.sex}
                  onChange={(e) => onUpdateAthlete({ ...athlete, sex: e.target.value as Sex })}
                >
                  <option value="M">M</option>
                  <option value="V">V</option>
                </select>
                <input
                  type="number"
                  className="input mono"
                  value={athlete.age}
                  onChange={(e) => onUpdateAthlete({ ...athlete, age: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="field">
              <label>Gewicht (kg) / Max HR (bpm)</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input
                  type="number"
                  step="0.5"
                  className="input mono"
                  value={athlete.weightKg}
                  onChange={(e) => onUpdateAthlete({ ...athlete, weightKg: Number(e.target.value) })}
                />
                <input
                  type="number"
                  className="input mono"
                  value={athlete.hrMax}
                  onChange={(e) => onUpdateAthlete({ ...athlete, hrMax: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="field">
              <label>Lactaatmeter &amp; Priklocatie</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input
                  className="input"
                  value={test.meter}
                  onChange={(e) => onUpdateTest({ meter: e.target.value })}
                />
                <select
                  className="select"
                  style={{ width: '44%' }}
                  value={test.site}
                  onChange={(e) => onUpdateTest({ site: e.target.value as PunctureSite })}
                >
                  <option value="Oorlel">Oorlel</option>
                  <option value="Vinger">Vinger</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Schoenen &amp; Type</label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input
                  className="input"
                  value={test.shoes}
                  onChange={(e) => onUpdateTest({ shoes: e.target.value })}
                />
                <select
                  className="select"
                  style={{ width: '46%' }}
                  value={test.shoeType}
                  onChange={(e) => onUpdateTest({ shoeType: e.target.value as ShoeType })}
                >
                  <option value="Trainer">Trainer</option>
                  <option value="Carbon / superschoen">Carbon</option>
                  <option value="Wedstrijdschoen">Wedstrijd</option>
                  <option value="Spikes">Spikes</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label>Doelafstand (advies &amp; voeding)</label>
              <select
                className="select"
                value={athlete.targetDistance}
                onChange={(e) => onUpdateAthlete({ ...athlete, targetDistance: e.target.value as TargetDistance })}
              >
                <option value="mid">800 m – 3000 m</option>
                <option value="5k">5 km</option>
                <option value="10k">10 km</option>
                <option value="hm">Halve marathon</option>
                <option value="m">Marathon / Ultra</option>
                <option value="all">Algemeen / Allround</option>
              </select>
            </div>

            <div className="field">
              <label>Locatie &amp; Weer (temp, wind, piste)</label>
              <input
                className="input"
                value={test.environment}
                onChange={(e) => onUpdateTest({ environment: e.target.value })}
                placeholder="bv. Piste Geel · 12 °C · windstil"
              />
            </div>
          </div>
        </section>

        {/* AUTOMATISCHE 400M STAPGENERATOR */}
        <section className="card stack">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <h2 className="card-title">
              <Sliders size={15} />
              <span>Automatische 400 m-Stapgenerator</span>
            </h2>
            <span className="badge badge-accent">Fysiologisch lineair</span>
          </div>
          <p className="card-subtitle">
            Start rond ~65% van de 10 km-snelheid (2–3 vlakke basisstappen onder LT1), verhoogt met gelijke km/u-stappen en kiest per stap een <strong>geheel aantal 400 m-ronden</strong> binnen <strong>4:00–6:00 min</strong> zodat de loper altijd exact bij het prikpunt stopt.
          </p>

          <div className="grid-form-3" style={{ display: 'grid' }}>
            <div className="field">
              <label htmlFor="gen-10k">10 km-tijd (mm:ss)</label>
              <input
                id="gen-10k"
                className="input mono"
                value={athlete.pb10k}
                onChange={(e) => {
                  setOverrideStart('');
                  setOverrideInc('');
                  onUpdateAthlete({ ...athlete, pb10k: e.target.value });
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="gen-dur">Streefduur (400 m-ronden)</label>
              <select
                id="gen-dur"
                className="select"
                value={test.targetStageMin}
                onChange={(e) => onUpdateTest({ targetStageMin: Number(e.target.value) })}
              >
                <option value={4.5}>~4:30 (4–6 min)</option>
                <option value={5}>~5:00 (4–6 min)</option>
                <option value={5.5}>~5:30 (4–6 min)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="gen-rest">Pauze (prikmoment)</label>
              <select
                id="gen-rest"
                className="select"
                value={test.restSec}
                onChange={(e) => onUpdateTest({ restSec: Number(e.target.value) })}
              >
                <option value={45}>45 sec</option>
                <option value={60}>60 sec</option>
              </select>
            </div>

            <div className="field">
              <label>Aantal stappen</label>
              <input
                type="number"
                min={5}
                max={10}
                className="input mono"
                value={nSteps}
                onChange={(e) => setNSteps(Number(e.target.value))}
              />
            </div>

            <div className="field">
              <label>Start (km/u)</label>
              <input
                type="number"
                step="0.1"
                className="input mono"
                placeholder={preview.startSpeed.toFixed(1)}
                value={overrideStart}
                onChange={(e) => setOverrideStart(e.target.value)}
              />
            </div>

            <div className="field">
              <label>Stap &Delta; (km/u)</label>
              <input
                type="number"
                step="0.1"
                className="input mono"
                placeholder={preview.incSpeed.toFixed(1)}
                value={overrideInc}
                onChange={(e) => setOverrideInc(e.target.value)}
              />
            </div>
          </div>

          <div className="callout mono" style={{ fontSize: 11.5 }}>{preview.summary}</div>

          <div className="row">
            <button
              id="btn-apply-steps"
              type="button"
              className="btn btn-primary"
              onClick={() => onApplyGeneratedSteps(preview.steps, test.targetStageMin, test.restSec)}
            >
              <span>Genereer &amp; ga naar Live Staptest</span>
              <ArrowRight size={14} />
            </button>
            <button
              id="btn-print-prep-pdf"
              type="button"
              className="btn btn-subtle"
              onClick={onPrintPrepPdf}
            >
              <Printer size={14} />
              <span>Voorbereiding &amp; Protocol (1 p. PDF)</span>
            </button>
          </div>
        </section>
      </div>

      {/* CHECKLIST + MATERIAAL */}
      <div className="grid grid-2">
        <section className="card stack-sm">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h3 className="card-title">
              <CheckSquare size={15} />
              <span>Checklist Voorbereiding Atleet</span>
            </h3>
            <span className="mono badge badge-emerald">{checkedCount}/{PREP_CHECKLIST_ITEMS.length}</span>
          </div>
          <div className="grid-form-2" style={{ display: 'grid', gap: '8px 14px' }}>
            {PREP_CHECKLIST_ITEMS.map((item, idx) => (
              <label key={idx} className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap', cursor: 'pointer', fontSize: 12.5 }}>
                <input
                  type="checkbox"
                  style={{ marginTop: 3, accentColor: 'var(--accent)' }}
                  checked={checked[idx]}
                  onChange={(e) => {
                    const next = [...checked];
                    next[idx] = e.target.checked;
                    onUpdateTest({ checklist: next });
                  }}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="card stack-sm">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <h3 className="card-title">
              <ClipboardList size={15} />
              <span>Materiaallijst &amp; Prikprotocol op de Piste</span>
            </h3>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: 'var(--ink-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>
              <strong>Bloedafname:</strong> Lactaatmeter + reservebatterij, 18–20 strips, 20 veiligheidslancetten (1,5–1,8 mm), alcohol 70%, schoon water/fysiologisch zout, droge steriele gaasjes, nitril handschoenen, naaldencontainer.
            </li>
            <li>
              <strong>Piste-uitrusting:</strong> Kegeltjes (om de 100/200 m in baan 1), klapstoeltje (verplicht direct na de V&#775;La<sub>max</sub>-sprint!), RPE-kaartje (6–20), handwarmers bij koude.
            </li>
            <li>
              <strong>Zweetvrij prikken:</strong> (1) Zweet wegvegen &amp; ontsmetten → (2) <em>volledig laten drogen</em> → (3) prikken → (4) <strong>1e druppel wegvegen</strong> → (5) zonder knijpen/melken 2e druppel op strip.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};

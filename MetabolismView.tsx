import React, { useMemo, useState } from 'react';
import { AlertTriangle, Flame, RotateCcw, Sliders, Utensils } from 'lucide-react';
import type { Athlete, LabTest, LactateAnalysis, MetabolicProfile } from '../types/lab';
import { computeRaceFuelPlan, simulateWhatIf } from '../engine/metabolism';
import { formatDuration, speedToPaceStr } from '../engine/format';
import { MetabolicFluxChart, SubstrateChart } from './Charts';

interface MetabolismViewProps {
  athlete: Athlete;
  test: LabTest;
  analysis: LactateAnalysis;
  metabolic: MetabolicProfile;
  onUpdateTest: (patch: Partial<LabTest>) => void;
}

export const MetabolismView: React.FC<MetabolismViewProps> = ({
  athlete,
  test,
  analysis,
  metabolic,
  onUpdateTest,
}) => {
  // Interactive "Wat-als?" Coach Simulator state
  const [deltaVo2Pct, setDeltaVo2Pct] = useState(0);
  const [deltaVlamax, setDeltaVlamax] = useState(0);
  const [deltaEco, setDeltaEco] = useState(0);

  const whatIf = useMemo(
    () =>
      metabolic.valid
        ? simulateWhatIf(metabolic, athlete.weightKg, deltaVo2Pct, deltaVlamax, deltaEco)
        : null,
    [metabolic, athlete.weightKg, deltaVo2Pct, deltaVlamax, deltaEco]
  );

  const fuelPlan = useMemo(
    () =>
      metabolic.valid
        ? computeRaceFuelPlan(
            metabolic,
            analysis,
            athlete,
            test.fuelRacePreset,
            test.fuelCustomKm,
            test.fuelCustomSpeed,
            test.fuelCarbLoaded,
            test.fuelGelGrams
          )
        : null,
    [
      metabolic,
      analysis,
      athlete,
      test.fuelRacePreset,
      test.fuelCustomKm,
      test.fuelCustomSpeed,
      test.fuelCarbLoaded,
      test.fuelGelGrams,
    ]
  );

  if (!metabolic.valid) {
    return (
      <div className="card callout callout-warn">
        Vul eerst minstens 4 geldige stappen in bij <strong>Tab 2 (Live Staptest)</strong> zodat LT2 en het volledige Mader/INSCYD-metabolisme berekend kunnen worden.
      </div>
    );
  }

  const glycogenCoverPct = fuelPlan
    ? Math.min(100, Math.round((fuelPlan.usableGlycogenGrams / Math.max(1, fuelPlan.totalCarbGrams)) * 100))
    : 100;

  return (
    <div className="stack">
      {/* MODEL CALIBRATION & TRANSPARENCY BAR */}
      <section className="card card-compact stack-sm">
        <div className="row-between">
          <div>
            <h2 className="card-title">
              <Flame size={15} />
              <span>INSCYD-stijl Metabolisch Profiel (Mader · Hauser 2014 · Ji 2021)</span>
            </h2>
            <p className="card-subtitle">
              Koppelt jouw <strong>gemeten LT2 ({speedToPaceStr(analysis.lt2Speed)}/km)</strong> en{' '}
              <strong>V&#775;La<sub>max</sub> ({metabolic.vlamaxUsed.toFixed(2)} mmol/L/s{metabolic.vlamaxIsEstimated ? ' — standaardwaarde' : ' — gemeten'})</strong>{' '}
              via Hill-kinetiek aan VO<sub>2max</sub>, lactaatbalans en vet-/koolhydraatverbranding.
            </p>
          </div>
          <span className={`badge ${metabolic.vo2maxSource === 'manual' ? 'badge-indigo' : 'badge-accent'}`}>
            {metabolic.vo2maxSource === 'manual' ? 'Lab-VO2max actief' : 'Gekalibreerd op gemeten LT2 + VLamax'}
          </span>
        </div>

        <div className="row" style={{ gap: 14, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <label className="row" style={{ fontSize: 12 }}>
            <span className="muted" style={{ fontWeight: 600 }}>Loopeconomie (C<sub>r</sub>):</span>
            <input
              id="meta-economy"
              type="number"
              min={170}
              max={235}
              step={1}
              className="input input-sm mono"
              style={{ width: 68 }}
              value={test.runningEconomy}
              onChange={(e) => onUpdateTest({ runningEconomy: Number(e.target.value) })}
            />
            <span className="muted">mL/kg/km</span>
          </label>

          <div className="row" style={{ gap: 5 }}>
            <button type="button" className="btn btn-sm btn-subtle" onClick={() => onUpdateTest({ runningEconomy: 187 })}>
              Carbon (187)
            </button>
            <button type="button" className="btn btn-sm btn-subtle" onClick={() => onUpdateTest({ runningEconomy: 195 })}>
              Trainer (195)
            </button>
            <button type="button" className="btn btn-sm btn-subtle" onClick={() => onUpdateTest({ runningEconomy: 205 })}>
              Standaard (205)
            </button>
          </div>

          <label className="row" style={{ fontSize: 12, marginLeft: 'auto' }}>
            <span className="muted" style={{ fontWeight: 600 }}>Lab-VO<sub>2max</sub> (opt.):</span>
            <input
              id="meta-vo2-override"
              type="number"
              step="0.5"
              className="input input-sm mono"
              style={{ width: 76 }}
              placeholder="Auto"
              value={test.manualVo2max}
              onChange={(e) => onUpdateTest({ manualVo2max: e.target.value === '' ? '' : Number(e.target.value) })}
            />
            <span className="muted">mL/kg/min</span>
          </label>
        </div>

        {metabolic.vlamaxIsEstimated && (
          <div className="callout callout-warn" style={{ padding: '6px 10px', fontSize: 11.5 }}>
            Let op: er is nog geen V&#775;La<sub>max</sub>-sprint ingevuld in Tab 3. Het model rekent voorlopig met een gemiddelde waarde (0,45 mmol/L/s).
          </div>
        )}
      </section>

      {/* 4 METABOLIC KPI CARDS */}
      <section className="grid grid-4">
        <div className="kpi-card kpi-top-indigo">
          <div className="row-between">
            <span className="kpi-label">VO<sub>2max</sub> ({metabolic.vo2maxSource === 'manual' ? 'Lab' : 'Mader'})</span>
            <span className="badge badge-indigo mono">{metabolic.runningEconomy} mL/kg/km</span>
          </div>
          <div className="kpi-value text-indigo">{metabolic.vo2max.toFixed(1)} <span style={{ fontSize: 13 }}>mL/kg/min</span></div>
          <div className="kpi-sub">
            Absoluut: {((metabolic.vo2max * athlete.weightKg) / 1000).toFixed(2)} L/min ({athlete.weightKg} kg)
          </div>
        </div>

        <div className="kpi-card kpi-top-rose">
          <div className="row-between">
            <span className="kpi-label">Benutting @ LT2</span>
            <span className="badge badge-rose mono">MLSS {speedToPaceStr(metabolic.mlssSpeed)}</span>
          </div>
          <div className="kpi-value text-rose">{metabolic.fuAtLt2Pct.toFixed(1)}% <span style={{ fontSize: 13 }}>VO<sub>2max</sub></span></div>
          <div className="kpi-sub">
            {metabolic.fuAtLt1Pct ? `LT1 op ${metabolic.fuAtLt1Pct.toFixed(1)}% VO2max · ` : ''}
            CHO @ LT2: {metabolic.atLt2.carbOxGh.toFixed(0)} g/u
          </div>
        </div>

        <div className="kpi-card kpi-top-emerald">
          <div className="row-between">
            <span className="kpi-label">FatMax (Piek Vet)</span>
            <span className="badge badge-emerald mono"><span>{metabolic.fatMax.pctVo2max.toFixed(0)}% VO<sub>2max</sub></span></span>
          </div>
          <div className="kpi-value text-emerald">{metabolic.fatMax.fatOxGh.toFixed(0)} <span style={{ fontSize: 13 }}>g/u</span></div>
          <div className="kpi-sub">
            {metabolic.fatMax.fatOxGmin.toFixed(2)} g/min · {speedToPaceStr(metabolic.fatMax.speed)}/km
            {metabolic.fatMax.hr ? ` · ${metabolic.fatMax.hr} bpm` : ''}
          </div>
        </div>

        <div className="kpi-card kpi-top-amber">
          <div className="row-between">
            <span className="kpi-label">CarbMax (90 g/u)</span>
            <span className="badge badge-amber mono">Opnamegrens</span>
          </div>
          <div className="kpi-value text-amber">
            {metabolic.carbMax90Speed ? `${speedToPaceStr(metabolic.carbMax90Speed)} /km` : '—'}
          </div>
          <div className="kpi-sub">
            {metabolic.carbMax90Speed
              ? `${metabolic.carbMax90Speed.toFixed(1)} km/u · daarboven teer je op glycogeen`
              : 'Buiten huidige snelheidsrange'}
          </div>
        </div>
      </section>

      {/* METABOLIC CHARTS */}
      <section className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Lactaatproductie vs. -klaring (MLSS-balans)</h3>
            <span className="muted mono" style={{ fontSize: 11 }}>vLa_ss × vLa_ox,max</span>
          </div>
          <MetabolicFluxChart profile={metabolic} />
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Vet- &amp; Koolhydraatverbranding (g/u)</h3>
            <span className="muted mono" style={{ fontSize: 11 }}>FatMax · 90 g/u grens</span>
          </div>
          <SubstrateChart profile={metabolic} />
        </div>
      </section>

      {/* INTERACTIVE "WAT-ALS?" SIMULATOR */}
      <section className="card stack">
        <div className="row-between">
          <div>
            <h3 className="card-title">
              <Sliders size={15} />
              <span>&ldquo;Wat-als?&rdquo; Coach-simulator (INSCYD-projectie)</span>
            </h3>
            <p className="card-subtitle">
              Schuif live met VO<sub>2max</sub>, V&#775;La<sub>max</sub> of loopeconomie om je atleet tastbaar te tonen welke trainingsprikkel het hoogste rendement geeft.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-subtle"
            onClick={() => {
              setDeltaVo2Pct(0);
              setDeltaVlamax(0);
              setDeltaEco(0);
            }}
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        </div>

        <div className="grid grid-3">
          <div className="callout stack-sm">
            <div className="row-between">
              <span style={{ fontWeight: 700, fontSize: 12 }}>VO<sub>2max</sub> verandering</span>
              <span className="mono badge badge-indigo">{deltaVo2Pct >= 0 ? '+' : ''}{deltaVo2Pct}% ({whatIf?.simVo2max.toFixed(1)})</span>
            </div>
            <input
              id="sim-vo2"
              type="range"
              min={-10}
              max={15}
              step={1}
              className="range-slider"
              value={deltaVo2Pct}
              onChange={(e) => setDeltaVo2Pct(Number(e.target.value))}
            />
            <div className="muted" style={{ fontSize: 11 }}>Aerobe motor vergroten (VO2max-blokken &amp; omvang)</div>
          </div>

          <div className="callout stack-sm">
            <div className="row-between">
              <span style={{ fontWeight: 700, fontSize: 12 }}>V&#775;La<sub>max</sub> verandering</span>
              <span className="mono badge badge-emerald">{deltaVlamax >= 0 ? '+' : ''}{deltaVlamax.toFixed(2)} ({whatIf?.simVlamax.toFixed(2)})</span>
            </div>
            <input
              id="sim-vlamax"
              type="range"
              min={-0.25}
              max={0.25}
              step={0.01}
              className="range-slider"
              value={deltaVlamax}
              onChange={(e) => setDeltaVlamax(Number(e.target.value))}
            />
            <div className="muted" style={{ fontSize: 11 }}>Verlagen = hoger marathontempo &amp; minder CHO-verbruik</div>
          </div>

          <div className="callout stack-sm">
            <div className="row-between">
              <span style={{ fontWeight: 700, fontSize: 12 }}>Loopeconomie (C<sub>r</sub>)</span>
              <span className="mono badge badge-accent">{deltaEco >= 0 ? '+' : ''}{deltaEco} ({whatIf?.simEconomy} mL)</span>
            </div>
            <input
              id="sim-eco"
              type="range"
              min={-15}
              max={15}
              step={1}
              className="range-slider"
              value={deltaEco}
              onChange={(e) => setDeltaEco(Number(e.target.value))}
            />
            <div className="muted" style={{ fontSize: 11 }}>Bv. −8 mL/kg/km door krachttraining of carbonschoen</div>
          </div>
        </div>

        {whatIf && (
          <div className="grid grid-4">
            <div className="callout" style={{ background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 11 }}>Nieuw drempeltempo (MLSS)</div>
              <div className="mono" style={{ fontSize: 19, fontWeight: 750 }}>
                {speedToPaceStr(whatIf.simMlssSpeed)} /km
              </div>
              <div className={`mono ${whatIf.deltaMlssPaceSec <= 0 ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
                {whatIf.deltaMlssPaceSec <= 0 ? '' : '+'}
                {Math.round(whatIf.deltaMlssPaceSec)} s/km ({whatIf.deltaMlssSpeed >= 0 ? '+' : ''}{whatIf.deltaMlssSpeed.toFixed(2)} km/u)
              </div>
            </div>

            <div className="callout" style={{ background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 11 }}>Nieuwe % VO<sub>2max</sub> @ LT2</div>
              <div className="mono" style={{ fontSize: 19, fontWeight: 750 }}>{whatIf.simFuPct.toFixed(1)}%</div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>Basis: {metabolic.fuAtLt2Pct.toFixed(1)}%</div>
            </div>

            <div className="callout" style={{ background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 11 }}>Nieuwe FatMax</div>
              <div className="mono" style={{ fontSize: 19, fontWeight: 750 }}>{whatIf.simFatMaxGh.toFixed(0)} g/u</div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>Basis: {metabolic.fatMax.fatOxGh.toFixed(0)} g/u</div>
            </div>

            <div className="callout" style={{ background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 11 }}>CHO @ huidig marathontempo</div>
              <div className="mono" style={{ fontSize: 19, fontWeight: 750 }}>{whatIf.simMarathonCarbGh.toFixed(0)} g/u</div>
              <div className={`mono ${whatIf.simMarathonCarbGh <= whatIf.baseMarathonCarbGh ? 'text-emerald' : 'text-rose'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
                {whatIf.simMarathonCarbGh - whatIf.baseMarathonCarbGh >= 0 ? '+' : ''}
                {(whatIf.simMarathonCarbGh - whatIf.baseMarathonCarbGh).toFixed(0)} g/u t.o.v. basis
              </div>
            </div>
          </div>
        )}
      </section>

      {/* RACE FUELING & GLYCOGEN BUDGET CALCULATOR */}
      {fuelPlan && (
        <section className="card stack">
          <div className="row-between">
            <div>
              <h3 className="card-title">
                <Utensils size={15} />
                <span>Wedstrijdvoedingsplan &amp; Glycogeenbudget</span>
              </h3>
              <p className="card-subtitle">
                Vertaalt jouw individuele koolhydraatverbranding direct naar een praktisch gel- en drankschema (ook op pagina 2 van de Atleet-PDF).
              </p>
            </div>
            <div className="row" style={{ gap: 6 }}>
              {(['10k', 'hm', 'm', 'custom'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`btn btn-sm ${test.fuelRacePreset === p ? 'btn-primary' : 'btn-subtle'}`}
                  onClick={() => onUpdateTest({ fuelRacePreset: p, fuelCustomSpeed: '' })}
                >
                  {p === '10k' ? '10 km' : p === 'hm' ? 'Halve M.' : p === 'm' ? 'Marathon' : 'Eigen race'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid-form-3" style={{ display: 'grid' }}>
            {test.fuelRacePreset === 'custom' && (
              <div className="field">
                <label>Afstand (km)</label>
                <input
                  type="number"
                  min={5}
                  max={100}
                  step={1}
                  className="input input-sm mono"
                  value={test.fuelCustomKm}
                  onChange={(e) => onUpdateTest({ fuelCustomKm: Number(e.target.value) })}
                />
              </div>
            )}

            <div className="field">
              <label>Wedstrijdsnelheid (km/u · leeg = model)</label>
              <input
                type="number"
                step="0.1"
                className="input input-sm mono"
                placeholder={`${fuelPlan.speedKmh.toFixed(1)} (${speedToPaceStr(fuelPlan.speedKmh)}/km)`}
                value={test.fuelCustomSpeed}
                onChange={(e) => onUpdateTest({ fuelCustomSpeed: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            </div>

            <div className="field">
              <label>Koolhydraten per gel (gram)</label>
              <select
                className="select select-sm mono"
                value={test.fuelGelGrams}
                onChange={(e) => onUpdateTest({ fuelGelGrams: Number(e.target.value) })}
              >
                <option value={25}>25 g / gel (klassiek)</option>
                <option value={30}>30 g / gel (standaard)</option>
                <option value={40}>40 g / gel (hydrogel / Maurten / SiS Beta)</option>
              </select>
            </div>

            <div className="field" style={{ justifyContent: 'flex-end' }}>
              <label className="row" style={{ cursor: 'pointer', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-subtle)' }}>
                <input
                  type="checkbox"
                  style={{ accentColor: 'var(--accent)' }}
                  checked={test.fuelCarbLoaded}
                  onChange={(e) => onUpdateTest({ fuelCarbLoaded: e.target.checked })}
                />
                <span style={{ fontSize: 12, color: 'var(--ink)' }}>Carb-loaded (48 u stapelen)</span>
              </label>
            </div>
          </div>

          {/* FUEL SUMMARY METRICS */}
          <div className="grid grid-4">
            <div className="callout">
              <div className="muted" style={{ fontSize: 11 }}>{fuelPlan.label} · Streeftijd</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 750 }}>{formatDuration(fuelPlan.durationSec)}</div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>{speedToPaceStr(fuelPlan.speedKmh)}/km ({fuelPlan.speedKmh.toFixed(1)} km/u)</div>
            </div>

            <div className="callout">
              <div className="muted" style={{ fontSize: 11 }}>Verbranding @ racetempo</div>
              <div className="mono text-amber" style={{ fontSize: 18, fontWeight: 750 }}>{fuelPlan.carbOxGh.toFixed(0)} g CHO/u</div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>
                Vet: {fuelPlan.fatOxGh.toFixed(0)} g/u · {fuelPlan.kcalPerH.toFixed(0)} kcal/u
              </div>
            </div>

            <div className="callout">
              <div className="muted" style={{ fontSize: 11 }}>Totaal CHO vs. Glycogeen</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 750 }}>{Math.round(fuelPlan.totalCarbGrams)} g</div>
              <div className="mono muted" style={{ fontSize: 11.5 }}>
                Eigen voorraad: ~{fuelPlan.usableGlycogenGrams} g · Tekort: {Math.round(fuelPlan.carbDeficitGrams)} g
              </div>
            </div>

            <div className="callout callout-ok">
              <div style={{ fontSize: 11, fontWeight: 700 }}>Aanbevolen Innameplan</div>
              <div className="mono" style={{ fontSize: 18, fontWeight: 750 }}>
                {fuelPlan.recommendedIntakeGh > 0 ? `${fuelPlan.recommendedIntakeGh} g/u` : 'Niet nodig'}
              </div>
              <div className="mono" style={{ fontSize: 11.5 }}>
                {fuelPlan.gelsTotal > 0
                  ? `${fuelPlan.gelsTotal}× ${fuelPlan.gelSizeGrams} g gel (elke ~${fuelPlan.gelIntervalMin} min)`
                  : 'Water / sportdrank naar gevoel'}
              </div>
            </div>
          </div>

          {/* GLYCOGEN BUDGET BAR */}
          <div className="stack-sm">
            <div className="row-between" style={{ fontSize: 11.5 }}>
              <span><strong>Glycogeendekking zonder voeding:</strong> {glycogenCoverPct}% van totale racebehoefte</span>
              {fuelPlan.bonkKmWithoutFuel !== null ? (
                <span className="badge badge-rose">
                  <AlertTriangle size={11} />
                  Zonder voeding lege tank rond km {fuelPlan.bonkKmWithoutFuel}
                </span>
              ) : (
                <span className="badge badge-emerald">Eigen glycogeenvoorraad dekt de volledige afstand</span>
              )}
            </div>
            <div className="fuel-bar-track">
              <div style={{ width: `${glycogenCoverPct}%`, background: '#0f766e' }} />
              {glycogenCoverPct < 100 && <div style={{ width: `${100 - glycogenCoverPct}%`, background: '#e11d48' }} />}
            </div>
            <div className={`callout ${fuelPlan.bonkRisk === 'high' ? 'callout-warn' : 'callout-info'}`}>
              <strong>Voedingsstrategie:</strong> {fuelPlan.strategyNote}
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

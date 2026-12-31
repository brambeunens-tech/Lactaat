import React, { useMemo } from 'react';
import type { Athlete, CoachBranding, LabTest, LactateAnalysis, MetabolicProfile } from '../types/lab';
import { computeRaceFuelPlan, evaluateMetabolicPoint } from '../engine/metabolism';
import { buildInterpretationTips, buildRacePredictions, buildZones } from '../engine/zones';
import { formatDuration, formatMMSS, getStepPlannedSec, speedToPaceStr } from '../engine/format';
import { HRChart, LactateChart, MetabolicFluxChart, SubstrateChart } from './Charts';

interface AthletePdfReportProps {
  athlete: Athlete;
  test: LabTest;
  analysis: LactateAnalysis;
  metabolic: MetabolicProfile;
  branding: CoachBranding;
}

const TARGET_LABEL: Record<Athlete['targetDistance'], string> = {
  mid: '800–3000 m',
  '5k': '5 km',
  '10k': '10 km',
  hm: 'Halve marathon',
  m: 'Marathon / Ultra',
  all: 'Allround',
};

export const AthletePdfReport: React.FC<AthletePdfReportProps> = ({
  athlete,
  test,
  analysis,
  metabolic,
  branding,
}) => {
  const zones = useMemo(
    () => buildZones(analysis.lt1Speed, analysis.lt2Speed, analysis.vlamax.vSprintKmh, analysis.hrPts, athlete.hrMax, test.zoneModel),
    [analysis, athlete.hrMax, test.zoneModel]
  );

  const raceRows = useMemo(() => buildRacePredictions(analysis, metabolic, athlete.hrMax), [analysis, metabolic, athlete.hrMax]);
  const tips = useMemo(() => buildInterpretationTips(analysis, metabolic, athlete), [analysis, metabolic, athlete]);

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
    [metabolic, analysis, athlete, test]
  );

  const substrateSummaryRows = useMemo(() => {
    if (!metabolic.valid || !analysis.lt1Speed || !analysis.lt2Speed) return [];
    const points = [
      { label: 'FatMax (piek vet)', v: metabolic.fatMax.speed },
      { label: 'LT1 (aeroob)', v: analysis.lt1Speed },
      { label: 'Marathontempo', v: analysis.lt1Speed + 0.25 * (analysis.lt2Speed - analysis.lt1Speed) },
      { label: 'Halve marathon', v: analysis.lt2Speed * 0.965 },
      { label: 'LT2 / MLSS', v: metabolic.mlssSpeed },
    ];
    return points.map((p) => {
      const m = evaluateMetabolicPoint(p.v, metabolic.vo2max, metabolic.vlamaxUsed, athlete.weightKg, metabolic.runningEconomy);
      return { ...p, ...m };
    });
  }, [metabolic, analysis, athlete.weightKg]);

  if (!analysis.valid) {
    return <div id="athlete-pdf-sheet" />;
  }

  const brandHeader = branding.practiceName || 'PisteLab Pro · Performance Diagnostiek';
  const modelLabel =
    test.zoneModel === 'oly5' ? '5-zone Noors / Olympiatoppen (I1–I5)' : 'Model C — 8-zone Fysiologisch Spectrum';
  const validSteps = test.steps.filter((s) => isFinite(Number(s.speed)) && (s.la !== '' || s.hr !== ''));

  const renderCompactHeader = (num: string, sub: string, title: string) => (
    <div className="pdf-header-compact">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {branding.logoDataUrl && (
          <img
            src={branding.logoDataUrl}
            alt="Logo"
            style={{ width: 26, height: 26, borderRadius: 6, background: '#fff', padding: 2, objectFit: 'contain' }}
          />
        )}
        <div>
          <div style={{ fontSize: 8.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5eead4' }}>
            {brandHeader} · {athlete.name} ({test.date})
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#ffffff', lineHeight: 1.2 }}>{title}</div>
        </div>
      </div>
      <div className="mono" style={{ fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 5, background: 'rgba(255,255,255,0.12)', color: '#f8fafc', whiteSpace: 'nowrap' }}>
        {num} / 04 · {sub}
      </div>
    </div>
  );

  const glycogenCoverPct = fuelPlan
    ? Math.min(100, Math.round((fuelPlan.usableGlycogenGrams / Math.max(1, fuelPlan.totalCarbGrams)) * 100))
    : 100;

  return (
    <div id="athlete-pdf-sheet">
      {/* ==================== PAGINA 1: PROFIEL, KERNCIJFERS & CURVEN ==================== */}
      <div className="pdf-page">
        <div className="pdf-header-hero">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {branding.logoDataUrl && (
              <img
                src={branding.logoDataUrl}
                alt="Logo"
                style={{ width: 40, height: 40, borderRadius: 8, background: '#fff', padding: 3, objectFit: 'contain', flexShrink: 0 }}
              />
            )}
            <div>
              <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5eead4' }}>
                {brandHeader}
              </div>
              <div style={{ fontSize: 17, fontWeight: 750, color: '#ffffff', lineHeight: 1.2, marginTop: 1 }}>
                Inspanningsrapport — {athlete.name}
              </div>
              <div style={{ fontSize: 10, color: '#cbd5e1', marginTop: 2 }}>
                Datum: {test.date} · {athlete.sex}, {athlete.age} j · {athlete.weightKg} kg · HRmax {athlete.hrMax} bpm · Doelafstand:{' '}
                <strong style={{ color: '#ffffff' }}>{TARGET_LABEL[athlete.targetDistance]}</strong>
              </div>
            </div>
          </div>
          <div className="mono" style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, padding: '3px 8px', borderRadius: 5, background: 'rgba(255,255,255,0.12)', color: '#f8fafc' }}>
              01 / 04
            </div>
            <div style={{ fontSize: 9, color: '#94a3b8', marginTop: 3 }}>Profiel &amp; Curven</div>
          </div>
        </div>

        {/* Context Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 9, color: '#334155' }}>
          {test.environment && <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>{test.environment}</span>}
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>Schoen: {test.shoes} ({test.shoeType})</span>
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>Meter: {test.meter} · {test.site}</span>
        </div>

        {/* 4 KPI Cards */}
        <div className="pdf-grid-4">
          <div className="pdf-card" style={{ borderTop: '3px solid #10b981', padding: '7px 9px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: 8.5, color: '#64748b' }}>
              <strong style={{ textTransform: 'uppercase', color: '#334155' }}>LT1 Aeroob</strong>
              <span className="mono" style={{ color: '#047857' }}>{analysis.lt1Label}</span>
            </div>
            <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#047857', marginTop: 2 }}>
              {speedToPaceStr(analysis.lt1Speed)} /km
            </div>
            <div className="mono" style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {analysis.lt1Speed?.toFixed(1)} km/u · {analysis.lt1HR ?? '—'} bpm · {analysis.lt1La?.toFixed(1)} mmol/L
            </div>
          </div>

          <div className="pdf-card" style={{ borderTop: '3px solid #e11d48', padding: '7px 9px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: 8.5, color: '#64748b' }}>
              <strong style={{ textTransform: 'uppercase', color: '#334155' }}>LT2 Anaeroob</strong>
              <span className="mono" style={{ color: '#be123c' }}>{analysis.lt2Label}</span>
            </div>
            <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#be123c', marginTop: 2 }}>
              {speedToPaceStr(analysis.lt2Speed)} /km
            </div>
            <div className="mono" style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {analysis.lt2Speed?.toFixed(1)} km/u · {analysis.lt2HR ?? '—'} bpm · {analysis.lt2La?.toFixed(1)} mmol/L
            </div>
          </div>

          <div className="pdf-card" style={{ borderTop: '3px solid #0f766e', padding: '7px 9px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: 8.5, color: '#64748b' }}>
              <strong style={{ textTransform: 'uppercase', color: '#334155' }}>V2 / V4</strong>
              <span className="mono" style={{ fontWeight: 700, color: '#0f766e' }}>
                {analysis.v2v4Ratio ? `${analysis.v2v4Ratio.toFixed(1)}%` : '—'}
              </span>
            </div>
            <div className="mono" style={{ fontSize: 9.5, fontWeight: 750, color: '#0f172a', marginTop: 3, lineHeight: 1.3 }}>
              <div>V2: {analysis.v2 ? `${analysis.v2.toFixed(1)} (${speedToPaceStr(analysis.v2)})` : '—'}</div>
              <div>V4: {analysis.v4 ? `${analysis.v4.toFixed(1)} (${speedToPaceStr(analysis.v4)})` : '—'}</div>
            </div>
            <div className="mono" style={{ fontSize: 8.2, color: '#475569', marginTop: 2 }}>
              HF2: {analysis.hf2 ?? '—'} · HF4: {analysis.hf4 ?? '—'} bpm
            </div>
          </div>

          <div className="pdf-card" style={{ borderTop: '3px solid #4f46e5', padding: '7px 9px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, fontSize: 8.5, color: '#64748b' }}>
              <strong style={{ textTransform: 'uppercase', color: '#334155', flexShrink: 0 }}>V&#775;La<sub>max</sub></strong>
              <span className="mono truncate" style={{ fontSize: 8, color: '#4338ca' }}>{analysis.vlamax.category?.short ?? ''}</span>
            </div>
            <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#0f172a', marginTop: 2 }}>
              {analysis.vlamax.vlamax !== null ? `${analysis.vlamax.vlamax.toFixed(2)} mmol/L/s` : '—'}
            </div>
            <div className="mono" style={{ fontSize: 8.5, color: '#475569', marginTop: 2 }}>
              {analysis.vlamax.laPeak !== null
                ? `La_peak ${analysis.vlamax.laPeak.toFixed(1)} (+${analysis.vlamax.peakMin}') · ΔLa ${analysis.vlamax.deltaLa?.toFixed(1)}`
                : 'Niet uitgevoerd'}
            </div>
          </div>
        </div>

        {/* 2 Main Charts */}
        <div className="pdf-grid-2">
          <div className="pdf-card">
            <div className="pdf-card-head">
              <span>Loopsnelheid vs. Bloedlactaat</span>
              <span className="mono" style={{ fontSize: 8.5, color: '#64748b', fontWeight: 500 }}>3-zone achtergrond</span>
            </div>
            <div className="pdf-card-body">
              <LactateChart analysis={analysis} showChord={test.showChord} />
            </div>
          </div>

          <div className="pdf-card">
            <div className="pdf-card-head">
              <span>Loopsnelheid vs. Hartslag (&amp; RPE)</span>
              <span className="mono" style={{ fontSize: 8.5, color: '#64748b', fontWeight: 500 }}>HR@LT1 · HR@LT2</span>
            </div>
            <div className="pdf-card-body">
              <HRChart analysis={analysis} />
            </div>
          </div>
        </div>

        {/* Symmetrical 50/50 Bottom Split: Steps + Race Predictions */}
        <div className="pdf-grid-2">
          <div className="pdf-card">
            <div className="pdf-card-head">
              <span>Gelopen Staptest (400 m-pisteronden)</span>
            </div>
            <div className="pdf-card-body">
              <table className="pdf-table">
                <thead>
                  <tr>
                    <th>#</th><th>km/u</th><th>Tempo</th><th>Ronden (duur)</th><th>HR</th><th>La</th><th>RPE</th>
                  </tr>
                </thead>
                <tbody>
                  {validSteps.map((st, idx) => (
                    <tr key={idx} className={idx % 2 === 1 ? 'zebra' : ''} style={st.ignore ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}>
                      <td className="mono">{idx + 1}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{Number(st.speed).toFixed(1)}</td>
                      <td className="mono">{speedToPaceStr(st.speed)}</td>
                      <td className="mono">{st.laps}×400m ({formatMMSS(getStepPlannedSec(st))})</td>
                      <td className="mono">{st.hr || '—'}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{st.la !== '' ? Number(st.la).toFixed(1) : '—'}</td>
                      <td className="mono">{st.rpe || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pdf-card">
            <div className="pdf-card-head">
              <span>Richtlijn Wedstrijdtempo&apos;s &amp; FatMax</span>
            </div>
            <div className="pdf-card-body">
              <table className="pdf-table">
                <tbody>
                  {raceRows.map((r, idx) => (
                    <tr key={r.label} className={idx % 2 === 1 ? 'zebra' : ''}>
                      <td style={{ fontWeight: 600 }}>{r.label}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{r.pace}</td>
                      <td className="mono" style={{ color: '#64748b' }}>{r.speed}</td>
                      <td className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>{r.finishOrHr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: 8.5, color: '#64748b', marginTop: 6, lineHeight: 1.35 }}>
                Indicatief o.b.v. LT1, LT2 en het Mader-profiel (veronderstelt specifieke voorbereiding, goede omstandigheden en passend voedingsplan op pagina 2).
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ==================== PAGINA 2: METABOLISME (INSCYD/MADER) & WEDSTRIJDVOEDING ==================== */}
      <div className="pdf-page pdf-break">
        {renderCompactHeader('02', 'Metabolisme & Voeding', 'Metabolisch Profiel (Mader/INSCYD) & Wedstrijdvoedingsplan')}

        {metabolic.valid && (
          <>
            <div className="pdf-grid-4">
              <div className="pdf-card" style={{ borderTop: '3px solid #4f46e5', padding: '7px 9px' }}>
                <div style={{ fontSize: 8.5, fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                  VO<sub>2max</sub> ({metabolic.vo2maxSource === 'manual' ? 'Lab' : 'Mader'})
                </div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#4338ca', marginTop: 2 }}>
                  {metabolic.vo2max.toFixed(1)} <span style={{ fontSize: 9 }}>mL/kg/min</span>
                </div>
                <div className="mono" style={{ fontSize: 8.3, color: '#475569', marginTop: 2 }}>
                  {((metabolic.vo2max * athlete.weightKg) / 1000).toFixed(2)} L/min · C_r {metabolic.runningEconomy}
                </div>
              </div>

              <div className="pdf-card" style={{ borderTop: '3px solid #e11d48', padding: '7px 9px' }}>
                <div style={{ fontSize: 8.5, fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                  Benutting @ LT2
                </div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#be123c', marginTop: 2 }}>
                  {metabolic.fuAtLt2Pct.toFixed(1)}% <span style={{ fontSize: 9 }}>VO<sub>2max</sub></span>
                </div>
                <div className="mono" style={{ fontSize: 8.3, color: '#475569', marginTop: 2 }}>
                  {metabolic.fuAtLt1Pct ? `LT1: ${metabolic.fuAtLt1Pct.toFixed(1)}% · ` : ''}CHO: {metabolic.atLt2.carbOxGh.toFixed(0)} g/u
                </div>
              </div>

              <div className="pdf-card" style={{ borderTop: '3px solid #10b981', padding: '7px 9px' }}>
                <div style={{ fontSize: 8.5, fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                  FatMax (Piek Vet)
                </div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#047857', marginTop: 2 }}>
                  {metabolic.fatMax.fatOxGh.toFixed(0)} g/u <span style={{ fontSize: 9 }}>({metabolic.fatMax.fatOxGmin.toFixed(2)} g/m)</span>
                </div>
                <div className="mono" style={{ fontSize: 8.3, color: '#475569', marginTop: 2 }}>
                  @ {speedToPaceStr(metabolic.fatMax.speed)}/km{metabolic.fatMax.hr ? ` · ${metabolic.fatMax.hr} bpm` : ''}
                </div>
              </div>

              <div className="pdf-card" style={{ borderTop: '3px solid #d97706', padding: '7px 9px' }}>
                <div style={{ fontSize: 8.5, fontWeight: 700, textTransform: 'uppercase', color: '#475569' }}>
                  CarbMax (90 g/u)
                </div>
                <div className="mono" style={{ fontSize: 15, fontWeight: 750, color: '#b45309', marginTop: 2 }}>
                  {metabolic.carbMax90Speed ? `${speedToPaceStr(metabolic.carbMax90Speed)} /km` : '—'}
                </div>
                <div className="mono" style={{ fontSize: 8.3, color: '#475569', marginTop: 2 }}>
                  {metabolic.carbMax90Speed ? `${metabolic.carbMax90Speed.toFixed(1)} km/u · max. darmopname` : 'Buiten snelheidsrange'}
                </div>
              </div>
            </div>

            <div className="pdf-grid-2">
              <div className="pdf-card">
                <div className="pdf-card-head">
                  <span>Lactaatproductie vs. -klaring (MLSS)</span>
                  <span className="mono" style={{ fontSize: 8.5, color: '#64748b', fontWeight: 500 }}>Mader-Hauser</span>
                </div>
                <div className="pdf-card-body">
                  <MetabolicFluxChart profile={metabolic} />
                </div>
              </div>

              <div className="pdf-card">
                <div className="pdf-card-head">
                  <span>Vet- &amp; Koolhydraatverbranding (g/u)</span>
                  <span className="mono" style={{ fontSize: 8.5, color: '#64748b', fontWeight: 500 }}>FatMax &amp; 90 g/u</span>
                </div>
                <div className="pdf-card-body">
                  <SubstrateChart profile={metabolic} />
                </div>
              </div>
            </div>

            {/* Substrate Reference Table */}
            <div className="pdf-card">
              <div className="pdf-card-head">
                <span>Substraatverbranding per Intensiteit (gemodelleerd op jouw profiel)</span>
                <span className="mono" style={{ fontSize: 8.5, color: '#64748b', fontWeight: 500 }}>
                  Gewicht: {athlete.weightKg} kg · VLamax: {metabolic.vlamaxUsed.toFixed(2)}
                </span>
              </div>
              <div className="pdf-card-body">
                <table className="pdf-table">
                  <thead>
                    <tr>
                      <th>Intensiteit</th>
                      <th>Tempo</th>
                      <th>% VO<sub>2max</sub></th>
                      <th>Koolhydraten</th>
                      <th>Vetten</th>
                      <th>Energie</th>
                      <th>Verdeling (CHO / Vet)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {substrateSummaryRows.map((row, idx) => (
                      <tr key={row.label} className={idx % 2 === 1 ? 'zebra' : ''}>
                        <td style={{ fontWeight: 700 }}>{row.label}</td>
                        <td className="mono">{speedToPaceStr(row.v)}/km ({row.v.toFixed(1)})</td>
                        <td className="mono">{row.pctVo2max.toFixed(0)}%</td>
                        <td className="mono" style={{ fontWeight: 700, color: '#b45309' }}>{row.carbOxGh.toFixed(0)} g/u</td>
                        <td className="mono" style={{ fontWeight: 700, color: '#047857' }}>{row.fatOxGh.toFixed(0)} g/u</td>
                        <td className="mono">{row.kcalPerH.toFixed(0)} kcal/u</td>
                        <td className="mono">{row.pctCarb.toFixed(0)}% / {row.pctFat.toFixed(0)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Race Fueling Plan Box */}
            {fuelPlan && (
              <div className="pdf-card" style={{ borderLeft: '4px solid #0f766e' }}>
                <div className="pdf-card-head">
                  <span>Wedstrijdvoedingsplan &amp; Glycogeenbudget — {fuelPlan.label}</span>
                  <span className="mono" style={{ fontSize: 9, color: '#0f766e' }}>
                    {speedToPaceStr(fuelPlan.speedKmh)}/km · Streeftijd {formatDuration(fuelPlan.durationSec)}
                  </span>
                </div>
                <div className="pdf-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div className="pdf-grid-4">
                    <div style={{ padding: '5px 7px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc' }}>
                      <div style={{ fontSize: 8.5, color: '#64748b' }}>CHO-verbruik @ race</div>
                      <div className="mono" style={{ fontSize: 12.5, fontWeight: 750, color: '#b45309' }}>{fuelPlan.carbOxGh.toFixed(0)} g/u</div>
                      <div className="mono" style={{ fontSize: 8, color: '#64748b' }}>Totaal: {Math.round(fuelPlan.totalCarbGrams)} g</div>
                    </div>
                    <div style={{ padding: '5px 7px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc' }}>
                      <div style={{ fontSize: 8.5, color: '#64748b' }}>Eigen glycogeen</div>
                      <div className="mono" style={{ fontSize: 12.5, fontWeight: 750 }}>~{fuelPlan.usableGlycogenGrams} g</div>
                      <div className="mono" style={{ fontSize: 8, color: '#64748b' }}>{test.fuelCarbLoaded ? 'Carb-loaded' : 'Normaal dieet'}</div>
                    </div>
                    <div style={{ padding: '5px 7px', border: '1px solid #a7f3d0', borderRadius: 6, background: '#ecfdf5' }}>
                      <div style={{ fontSize: 8.5, color: '#047857', fontWeight: 700 }}>Doelinname</div>
                      <div className="mono" style={{ fontSize: 12.5, fontWeight: 750, color: '#047857' }}>
                        {fuelPlan.recommendedIntakeGh > 0 ? `${fuelPlan.recommendedIntakeGh} g/u` : 'Niet nodig'}
                      </div>
                      <div className="mono" style={{ fontSize: 8, color: '#065f46' }}>
                        {fuelPlan.gelsTotal > 0 ? `${fuelPlan.gelsTotal}× ${fuelPlan.gelSizeGrams} g gel` : 'Water / drank'}
                      </div>
                    </div>
                    <div style={{ padding: '5px 7px', border: '1px solid #e2e8f0', borderRadius: 6, background: '#f8fafc' }}>
                      <div style={{ fontSize: 8.5, color: '#64748b' }}>Gel-timing</div>
                      <div className="mono" style={{ fontSize: 12.5, fontWeight: 750 }}>
                        {fuelPlan.gelIntervalMin ? `Elke ${fuelPlan.gelIntervalMin} min` : '—'}
                      </div>
                      <div className="mono" style={{ fontSize: 8, color: fuelPlan.bonkKmWithoutFuel ? '#be123c' : '#047857' }}>
                        {fuelPlan.bonkKmWithoutFuel ? `Zonder fuel: leeg km ${fuelPlan.bonkKmWithoutFuel}` : 'Geen bonkrisico'}
                      </div>
                    </div>
                  </div>
                  <div style={{ height: 8, borderRadius: 99, background: '#f1f5f9', overflow: 'hidden', display: 'flex' }}>
                    <div style={{ width: `${glycogenCoverPct}%`, background: '#0f766e' }} />
                    {glycogenCoverPct < 100 && <div style={{ width: `${100 - glycogenCoverPct}%`, background: '#e11d48' }} />}
                  </div>
                  <div style={{ fontSize: 9.5, color: '#1e293b', lineHeight: 1.4 }}>
                    <strong>Praktisch advies:</strong> {fuelPlan.strategyNote}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        <div className="pdf-footer">
          <span>Modelbasis: Mader (2003), Hauser et al. (2014), Ji et al. (2021) · Gekalibreerd op gemeten LT2 &amp; VLamax</span>
          <span>Oefen het voedingsschema altijd tijdens training vóór wedstrijddag</span>
        </div>
      </div>

      {/* ==================== PAGINA 3: ZONETABEL & PERSOONLIJK ADVIES ==================== */}
      <div className="pdf-page pdf-break">
        {renderCompactHeader('03', 'Zones & Plan', 'Trainingszones in één oogopslag & Persoonlijk Advies')}

        <div className="pdf-card">
          <div className="pdf-card-head">
            <span>Spiekbriefje Trainingszones (horloge &amp; piste)</span>
            <span className="mono" style={{ fontSize: 9, color: '#64748b', fontWeight: 500 }}>{modelLabel}</span>
          </div>
          <div className="pdf-card-body">
            <table className="pdf-table" style={{ fontSize: 10 }}>
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Tempo (min/km)</th>
                  <th>km/u</th>
                  <th>400 m</th>
                  <th>200 m</th>
                  <th>Hartslag</th>
                </tr>
              </thead>
              <tbody>
                {zones.map((z, idx) => (
                  <tr key={z.code} className={idx % 2 === 1 ? 'zebra' : ''}>
                    <td>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: z.color, marginRight: 6 }} />
                      <strong style={{ color: '#0f172a' }}>{z.code}</strong> <span style={{ color: '#475569' }}>{z.name}</span>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>{z.paceStr}</td>
                    <td className="mono">{z.spdStr}</td>
                    <td className="mono">{z.split400Str}</td>
                    <td className="mono" style={{ color: '#64748b' }}>{z.split200Str}</td>
                    <td className="mono">{z.hrStr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ fontSize: 9.2, color: '#64748b', marginTop: 7, lineHeight: 1.4 }}>
              Richtlijn: onder en rond de drempels (LT1/LT2) stuur je op <strong>tempo én hartslag</strong> (hartslag mag bij warmte of vermoeidheid leidend zijn). Boven LT2 stuur je primair op <strong>tempo / 400 m-splits</strong>.
            </p>
          </div>
        </div>

        <div className="pdf-grid-2">
          <div className="pdf-card">
            <div className="pdf-card-head"><span>Aerobe Efficiëntie (Hertest-anker)</span></div>
            <div className="pdf-card-body">
              <div className="pdf-grid-3" style={{ textAlign: 'center', marginBottom: 6 }}>
                <div style={{ padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <div style={{ fontSize: 8.5, color: '#64748b' }}>HR @ {test.refSpeed} km/u</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 750 }}>{analysis.hrAtRef ?? '—'}</div>
                </div>
                <div style={{ padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <div style={{ fontSize: 8.5, color: '#64748b' }}>Lactaat</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 750 }}>{analysis.laAtRef !== null ? analysis.laAtRef.toFixed(1) : '—'}</div>
                </div>
                <div style={{ padding: 6, borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc' }}>
                  <div style={{ fontSize: 8.5, color: '#64748b' }}>Slagen / km</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 750 }}>{analysis.beatsPerKmRef ?? '—'}</div>
                </div>
              </div>
              <p style={{ fontSize: 9, color: '#475569', lineHeight: 1.4 }}>
                Houd deze referentiesnelheid gelijk bij elke hertest: zakt HR of lactaat bij hetzelfde tempo, dan is de loopeconomie verbeterd.
              </p>
            </div>
          </div>

          <div className="pdf-card">
            <div className="pdf-card-head"><span>Fysiologische Interpretatie</span></div>
            <div className="pdf-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {tips.map((t, i) => (
                <div
                  key={i}
                  style={{
                    fontSize: 9,
                    lineHeight: 1.38,
                    padding: '5px 8px',
                    borderRadius: 6,
                    background: t.tone === 'warn' ? '#fffbeb' : t.tone === 'ok' ? '#ecfdf5' : '#f0f9ff',
                    border: `1px solid ${t.tone === 'warn' ? '#fde68a' : t.tone === 'ok' ? '#a7f3d0' : '#bae6fd'}`,
                  }}
                >
                  {t.text}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div
          className="pdf-card"
          style={{ background: '#f8fafc', borderLeft: `4px solid ${branding.accentColor || '#0f766e'}`, padding: '10px 13px' }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 750, textTransform: 'uppercase', letterSpacing: '0.04em', color: '#0f172a', marginBottom: 5 }}>
            Persoonlijk Trainingsadvies &amp; Focus (komende 8–12 weken)
          </div>
          <div style={{ fontSize: 10.5, lineHeight: 1.5, color: '#1e293b', whiteSpace: 'pre-line' }}>
            {test.coachNotes.trim() ||
              'Geen extra opmerkingen ingevuld. Bespreek de weekopbouw en geplande hertestdatum met je coach.'}
          </div>
        </div>

        <div className="pdf-footer">
          <span>
            {brandHeader}
            {branding.coachName ? ` · Coach: ${branding.coachName}` : ''}
            {branding.contactLine ? ` · ${branding.contactLine}` : ''}
          </span>
          <span>Bewaar als referentie voor je hertest (zelfde schoenen &amp; lactaatmeter)</span>
        </div>
      </div>

      {/* ==================== PAGINA 4: UITGEBREIDE ZONEGIDS ==================== */}
      <div className="pdf-page pdf-break">
        {renderCompactHeader('04', 'Zonegids', 'Uitgebreide Zonegids — Wat trainen we & waarom?')}

        <div className={test.zoneModel === 'oly5' ? 'pdf-grid-1' : 'pdf-grid-2'}>
          {zones.map((z) => (
            <div key={z.code} className="pdf-card pdf-avoid-break" style={{ borderLeft: `4px solid ${z.color}` }}>
              <div className="pdf-card-head" style={{ padding: '4px 8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 10 }}>
                  <span className="mono" style={{ background: z.color, color: '#fff', padding: '1px 6px', borderRadius: 4, fontSize: 9, fontWeight: 700 }}>
                    {z.code}
                  </span>
                  <span>{z.name}</span>
                </div>
                <span className="mono" style={{ fontSize: 9.5, fontWeight: 700 }}>{z.paceStr} /km</span>
              </div>
              <div style={{ padding: '5px 8px 6px', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 10px', fontSize: 8.6, color: '#475569', paddingBottom: 3, borderBottom: '1px solid #f1f5f9' }}>
                  <span>400 m: <strong style={{ color: '#0f172a' }}>{z.split400Str}</strong></span>
                  <span>200 m: <strong style={{ color: '#0f172a' }}>{z.split200Str}</strong></span>
                  <span>HR: <strong style={{ color: '#0f172a' }}>{z.hrStr}</strong></span>
                </div>
                <div style={{ fontSize: 8.9, lineHeight: 1.34, color: '#334155', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div><strong style={{ color: '#0f172a' }}>Wat trainen we:</strong> {z.physio}</div>
                  <div><strong style={{ color: '#0f172a' }}>Waarom:</strong> {z.why}</div>
                  <div><strong style={{ color: '#0f172a' }}>Gevoel:</strong> {z.feel}</div>
                  <div><strong style={{ color: '#0f172a' }}>Vormen:</strong> {z.workouts}</div>
                  <div><strong style={{ color: '#b45309' }}>Valkuil:</strong> {z.pitfall}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

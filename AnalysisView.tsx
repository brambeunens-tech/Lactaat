import React, { useMemo } from 'react';
import { AlertTriangle, Droplet, Footprints, Gauge, MapPin, Target } from 'lucide-react';
import type { Athlete, FitType, LabTest, LactateAnalysis, LT1Method, LT2Method, MetabolicProfile, ZoneModel } from '../types/lab';
import { analyzeTest, fitPoly } from '../engine/lactate';
import { buildInterpretationTips, buildRacePredictions, buildZones } from '../engine/zones';
import { speedToPaceStr } from '../engine/format';
import { HRChart, LactateChart } from './Charts';

interface AnalysisViewProps {
  athlete: Athlete;
  test: LabTest;
  analysis: LactateAnalysis;
  metabolic: MetabolicProfile;
  otherTests: LabTest[];
  overlayTestId: string;
  onChangeOverlay: (id: string) => void;
  onUpdateTest: (patch: Partial<LabTest>) => void;
}

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  athlete,
  test,
  analysis,
  metabolic,
  otherTests,
  overlayTestId,
  onChangeOverlay,
  onUpdateTest,
}) => {
  const zones = useMemo(
    () => buildZones(analysis.lt1Speed, analysis.lt2Speed, analysis.vlamax.vSprintKmh, analysis.hrPts, athlete.hrMax, test.zoneModel),
    [analysis, athlete.hrMax, test.zoneModel]
  );

  const raceRows = useMemo(() => buildRacePredictions(analysis, metabolic, athlete.hrMax), [analysis, metabolic, athlete.hrMax]);
  const tips = useMemo(() => buildInterpretationTips(analysis, metabolic, athlete), [analysis, metabolic, athlete]);

  const overlayData = useMemo(() => {
    if (!overlayTestId) return null;
    const prev = otherTests.find((t) => t.id === overlayTestId);
    if (!prev) return null;
    const prevAnalysis = analyzeTest(prev, athlete);
    if (!prevAnalysis.valid) return null;
    return {
      test: prev,
      analysis: prevAnalysis,
      curve: {
        label: prev.date,
        pts: prevAnalysis.pts.map((p) => ({ x: p.x, y: p.y })),
        xMin: prevAnalysis.xMin,
        xMax: prevAnalysis.xMax,
        fn: fitPoly(
          prevAnalysis.pts.map((p) => p.x),
          prevAnalysis.pts.map((p) => p.y),
          3
        ),
      },
    };
  }, [overlayTestId, otherTests, athlete]);

  const fmtDelta = (cur: number | null, prev: number | null, unit: string, digits = 1, invertGood = false) => {
    if (cur === null || prev === null) return null;
    const d = cur - prev;
    const good = invertGood ? d <= 0 : d >= 0;
    return (
      <span className={`mono ${good ? 'text-emerald' : 'text-rose'}`} style={{ fontWeight: 700 }}>
        {d >= 0 ? '+' : ''}
        {d.toFixed(digits)} {unit}
      </span>
    );
  };

  return (
    <div className="stack">
      {/* CONTEXT SUMMARY BAR */}
      <section className="card card-compact stack-sm">
        <div className="row-between">
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            {athlete.name} · <span className="mono muted">{test.date}</span>
          </div>
          <span className="muted" style={{ fontSize: 11.5 }}>Context vastgelegd voor eerlijke hertest-vergelijking</span>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {test.environment && (
            <span className="badge">
              <MapPin size={11} />
              {test.environment}
            </span>
          )}
          <span className="badge">
            <Footprints size={11} />
            {test.shoes} ({test.shoeType})
          </span>
          <span className="badge">
            <Droplet size={11} />
            {test.meter} · {test.site}
          </span>
          <span className="badge">
            <Target size={11} />
            Doel: {athlete.targetDistance.toUpperCase()}
          </span>
        </div>
      </section>

      {/* DATA QUALITY ALERTS */}
      {analysis.alerts.length > 0 && (
        <div className="stack-sm">
          {analysis.alerts.map((al, i) => (
            <div key={i} className={`callout ${al.level === 'warn' ? 'callout-warn' : 'callout-info'} row`}>
              <AlertTriangle size={14} style={{ flexShrink: 0 }} />
              <span>{al.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* CONTROLS BAR */}
      <section className="card card-compact stack-sm">
        <div className="row-between">
          <div className="row" style={{ gap: 12 }}>
            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted" style={{ fontWeight: 600 }}>LT1:</span>
              <select
                id="sel-lt1"
                className="select select-sm"
                style={{ width: 'auto' }}
                value={test.lt1Method}
                onChange={(e) => onUpdateTest({ lt1Method: e.target.value as LT1Method })}
              >
                <option value="bsln03">Baseline + 0,3 mmol/L</option>
                <option value="bsln04">Baseline + 0,4 mmol/L</option>
                <option value="bsln05">Baseline + 0,5 mmol/L</option>
                <option value="loglog">Log-Log (Beaver)</option>
                <option value="ltratio">LT-ratio minimum</option>
                <option value="obla2">OBLA 2,0 mmol/L</option>
              </select>
            </label>

            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted" style={{ fontWeight: 600 }}>LT2:</span>
              <select
                id="sel-lt2"
                className="select select-sm"
                style={{ width: 'auto' }}
                value={test.lt2Method}
                onChange={(e) => onUpdateTest({ lt2Method: e.target.value as LT2Method })}
              >
                <option value="moddmax">ModDmax (Bishop 1998)</option>
                <option value="logpoly">Log-Poly-ModDmax (ExPhysLab)</option>
                <option value="logexp">Log-Exp-ModDmax</option>
                <option value="dmax">Klassieke Dmax</option>
                <option value="obla4">OBLA 4,0 mmol/L</option>
                <option value="bsln15">Baseline + 1,5 mmol/L</option>
              </select>
            </label>

            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted" style={{ fontWeight: 600 }}>Fit:</span>
              <select
                className="select select-sm"
                style={{ width: 'auto' }}
                value={test.fitType}
                onChange={(e) => onUpdateTest({ fitType: e.target.value as FitType })}
              >
                <option value="poly3">3e-graads polynoom</option>
                <option value="exp">Exponentieel</option>
              </select>
            </label>
          </div>

          <label className="row" style={{ fontSize: 12, cursor: 'pointer' }}>
            <input
              type="checkbox"
              style={{ accentColor: 'var(--accent)' }}
              checked={test.showChord}
              onChange={(e) => onUpdateTest({ showChord: e.target.checked })}
            />
            <span className="muted">Toon Dmax-koorde</span>
          </label>
        </div>

        <div className="row-between" style={{ paddingTop: 8, borderTop: '1px solid var(--border)' }}>
          <div className="row" style={{ gap: 12 }}>
            <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Coach-override:</span>
            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted">LT1</span>
              <input
                type="number"
                step="0.1"
                min={-1.5}
                max={1.5}
                className="input input-sm mono"
                style={{ width: 64 }}
                value={test.overrideLt1}
                onChange={(e) => onUpdateTest({ overrideLt1: Number(e.target.value) })}
              />
              <span className="muted">km/u</span>
            </label>
            <label className="row" style={{ fontSize: 12 }}>
              <span className="muted">LT2</span>
              <input
                type="number"
                step="0.1"
                min={-1.5}
                max={1.5}
                className="input input-sm mono"
                style={{ width: 64 }}
                value={test.overrideLt2}
                onChange={(e) => onUpdateTest({ overrideLt2: Number(e.target.value) })}
              />
              <span className="muted">km/u</span>
            </label>
          </div>

          <label className="row" style={{ fontSize: 12 }}>
            <span className="muted" style={{ fontWeight: 600 }}>Overlay vergelijken met:</span>
            <select
              className="select select-sm"
              style={{ width: 'auto', minWidth: 165 }}
              value={overlayTestId}
              onChange={(e) => onChangeOverlay(e.target.value)}
            >
              <option value="">— geen overlay —</option>
              {otherTests.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.date} ({t.shoes})
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* OVERLAY DELTA BAR */}
      {overlayData && (
        <div className="callout callout-ok row" style={{ gap: 14 }}>
          <strong>Verschil t.o.v. {overlayData.test.date}:</strong>
          <span>LT1: {fmtDelta(analysis.lt1Speed, overlayData.analysis.lt1Speed, 'km/u') ?? '—'}</span>
          <span>LT2: {fmtDelta(analysis.lt2Speed, overlayData.analysis.lt2Speed, 'km/u') ?? '—'}</span>
          <span>V2/V4: {fmtDelta(analysis.v2v4Ratio, overlayData.analysis.v2v4Ratio, '%') ?? '—'}</span>
          <span>
            HR@{test.refSpeed}: {fmtDelta(analysis.hrAtRef, overlayData.analysis.hrAtRef, 'bpm', 0, true) ?? '—'}
          </span>
          <span>
            V&#775;La<sub>max</sub>: {fmtDelta(analysis.vlamax.vlamax, overlayData.analysis.vlamax.vlamax, '', 2, true) ?? '—'}
          </span>
        </div>
      )}

      {/* 4 KPI CARDS */}
      <section className="grid grid-4">
        <div className="kpi-card kpi-top-emerald">
          <div className="row-between">
            <span className="kpi-label">LT1 · Aeroob</span>
            <span className="badge badge-emerald mono">{analysis.lt1Label}</span>
          </div>
          <div className="kpi-value text-emerald">{analysis.lt1Speed ? `${speedToPaceStr(analysis.lt1Speed)} /km` : '—'}</div>
          <div className="kpi-sub">
            {analysis.lt1Speed
              ? `${analysis.lt1Speed.toFixed(1)} km/u · ${analysis.lt1HR ?? '—'} bpm · ${analysis.lt1La?.toFixed(1) ?? '—'} mmol/L`
              : 'Vul ≥ 4 stappen in'}
          </div>
        </div>

        <div className="kpi-card kpi-top-rose">
          <div className="row-between">
            <span className="kpi-label">LT2 · Anaeroob</span>
            <span className="badge badge-rose mono">{analysis.lt2Label}</span>
          </div>
          <div className="kpi-value text-rose">{analysis.lt2Speed ? `${speedToPaceStr(analysis.lt2Speed)} /km` : '—'}</div>
          <div className="kpi-sub">
            {analysis.lt2Speed
              ? `${analysis.lt2Speed.toFixed(1)} km/u · ${analysis.lt2HR ?? '—'} bpm · ${analysis.lt2La?.toFixed(1) ?? '—'} mmol/L`
              : '—'}
          </div>
        </div>

        <div className="kpi-card kpi-top-accent">
          <div className="row-between">
            <span className="kpi-label">V2 / V4 &amp; Balans</span>
            <span className={`mono ${analysis.v2v4Ratio && analysis.v2v4Ratio >= 90 ? 'text-emerald' : 'text-amber'}`} style={{ fontSize: 11.5, fontWeight: 700 }}>
              {analysis.v2v4Ratio ? `V2/V4: ${analysis.v2v4Ratio.toFixed(1)}%` : '—'}
            </span>
          </div>
          <div className="mono" style={{ fontSize: 13.5, fontWeight: 750, lineHeight: 1.3 }}>
            <div>V2: {analysis.v2 ? `${analysis.v2.toFixed(1)} km/u (${speedToPaceStr(analysis.v2)})` : '—'}</div>
            <div>V4: {analysis.v4 ? `${analysis.v4.toFixed(1)} km/u (${speedToPaceStr(analysis.v4)})` : '—'}</div>
          </div>
          <div className="kpi-sub">
            HF2: {analysis.hf2 ?? '—'} · HF4: {analysis.hf4 ?? '—'} bpm
            {analysis.hf2hf4Ratio ? ` · ${analysis.hf2hf4Ratio.toFixed(1)}%` : ''}
          </div>
        </div>

        <div className="kpi-card kpi-top-indigo">
          <div className="row-between">
            <span className="kpi-label">V&#775;La<sub>max</sub></span>
            {analysis.vlamax.category && <span className="badge badge-indigo mono">{analysis.vlamax.category.short}</span>}
          </div>
          <div className="kpi-value">
            {analysis.vlamax.vlamax !== null ? `${analysis.vlamax.vlamax.toFixed(2)} mmol/L/s` : '—'}
          </div>
          <div className="kpi-sub">
            {analysis.vlamax.laPeak !== null
              ? `La_peak ${analysis.vlamax.laPeak.toFixed(1)} (+${analysis.vlamax.peakMin}') · ΔLa ${analysis.vlamax.deltaLa?.toFixed(1)}`
              : 'Vul Tab 3 in'}
          </div>
        </div>
      </section>

      {/* CHARTS */}
      <section className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Loopsnelheid vs. Bloedlactaat</h3>
            <span className="muted mono" style={{ fontSize: 11 }}>LT1 · LT2 · V2 · V4</span>
          </div>
          <LactateChart analysis={analysis} showChord={test.showChord} overlay={overlayData?.curve ?? null} />
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Loopsnelheid vs. Hartslag (&amp; RPE)</h3>
            <span className="muted mono" style={{ fontSize: 11 }}>HR@LT1 · HR@LT2</span>
          </div>
          <HRChart analysis={analysis} />
        </div>
      </section>

      {/* INSIGHTS: EFFICIENCY + RACE + INTERPRETATION */}
      <section className="grid grid-3">
        <div className="card stack-sm">
          <div className="row-between">
            <h3 className="card-title">
              <Gauge size={14} />
              <span>Aerobe Efficiëntie</span>
            </h3>
            <label className="row" style={{ fontSize: 11.5 }}>
              <span className="muted">Ref:</span>
              <input
                type="number"
                step="0.5"
                className="input input-sm mono"
                style={{ width: 60 }}
                value={test.refSpeed}
                onChange={(e) => onUpdateTest({ refSpeed: Number(e.target.value) })}
              />
              <span className="muted">km/u</span>
            </label>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, textAlign: 'center' }}>
            <div className="callout" style={{ padding: 8 }}>
              <div className="muted" style={{ fontSize: 10.5 }}>HR @ {test.refSpeed}</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 750 }}>{analysis.hrAtRef ?? '—'}</div>
            </div>
            <div className="callout" style={{ padding: 8 }}>
              <div className="muted" style={{ fontSize: 10.5 }}>Lactaat</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 750 }}>{analysis.laAtRef !== null ? analysis.laAtRef.toFixed(1) : '—'}</div>
            </div>
            <div className="callout" style={{ padding: 8 }}>
              <div className="muted" style={{ fontSize: 10.5 }}>Slagen/km</div>
              <div className="mono" style={{ fontSize: 16, fontWeight: 750 }}>{analysis.beatsPerKmRef ?? '—'}</div>
            </div>
          </div>
          <p className="card-subtitle" style={{ fontSize: 11.5 }}>
            Houd deze snelheid vast bij elke hertest: een lagere HR of lactaat op hetzelfde tempo bewijst betere loopeconomie.
          </p>
        </div>

        <div className="card stack-sm">
          <h3 className="card-title">Wedstrijdtempo&apos;s &amp; FatMax</h3>
          <table className="data-table" style={{ fontSize: 11.5 }}>
            <tbody>
              {raceRows.map((r) => (
                <tr key={r.label}>
                  <td style={{ padding: '5px 4px', fontWeight: 600 }}>{r.label}</td>
                  <td className="mono nowrap" style={{ padding: '5px 4px', fontWeight: 700 }}>{r.pace}</td>
                  <td className="mono muted nowrap" style={{ padding: '5px 4px' }}>{r.speed}</td>
                  <td className="mono nowrap" style={{ padding: '5px 4px', textAlign: 'right' }}>{r.finishOrHr}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card stack-sm">
          <h3 className="card-title">Interpretatiematrix</h3>
          <div className="stack-sm">
            {tips.map((t, i) => (
              <div key={i} className={`callout ${t.tone === 'warn' ? 'callout-warn' : t.tone === 'ok' ? 'callout-ok' : 'callout-info'}`} style={{ padding: '7px 10px', fontSize: 11.5 }}>
                {t.text}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ZONES TABLE + MODEL SWITCHER */}
      <section className="card stack">
        <div className="row-between">
          <div>
            <h3 className="card-title">
              {test.zoneModel === 'oly5'
                ? '5-zone Noors / Olympiatoppen-model (I1–I5)'
                : 'Model C — Uitgebreid 8-zone Fysiologisch Spectrum'}
            </h3>
            <p className="card-subtitle">
              Verankerd aan LT1, LT2 en sprintsnelheid. Onder/rond drempels op tempo én HR; boven LT2 primair op 400 m-/200 m-splits.
            </p>
          </div>
          <select
            id="sel-zonemodel"
            className="select select-sm"
            style={{ width: 'auto', fontWeight: 600 }}
            value={test.zoneModel}
            onChange={(e) => onUpdateTest({ zoneModel: e.target.value as ZoneModel })}
          >
            <option value="modelc">Model C — 8 zones (Toptimum/Bakala)</option>
            <option value="oly5">5-zone Noors / Olympiatoppen (I1–I5)</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Tempo (min/km)</th>
                <th>km/u</th>
                <th>400 m</th>
                <th>200 m</th>
                <th>Hartslag</th>
                <th>Fysiologisch doel</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.code}>
                  <td className="nowrap">
                    <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 99, background: z.color, marginRight: 7 }} />
                    <strong>{z.code}</strong> <span className="muted">{z.name}</span>
                  </td>
                  <td className="mono nowrap" style={{ fontWeight: 700 }}>{z.paceStr}</td>
                  <td className="mono nowrap">{z.spdStr}</td>
                  <td className="mono muted nowrap">{z.split400Str}</td>
                  <td className="mono muted nowrap">{z.split200Str}</td>
                  <td className="mono nowrap">{z.hrStr}</td>
                  <td className="muted" style={{ fontSize: 12 }}>{z.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* COACH NOTES */}
      <section className="card stack-sm">
        <h3 className="card-title">Persoonlijk Trainingsadvies &amp; Focus (komende 8–12 weken)</h3>
        <textarea
          rows={3}
          className="textarea"
          value={test.coachNotes}
          onChange={(e) => onUpdateTest({ coachNotes: e.target.value })}
          placeholder="Concrete trainingsrichtlijnen, sleutelsessies en hertestdatum voor op pagina 3 van de Atleet-PDF..."
        />
      </section>

      {/* ZONE GUIDE CARDS */}
      <section className="card stack">
        <div>
          <h3 className="card-title">Uitgebreide Zonegids — Wat trainen we &amp; waarom?</h3>
          <p className="card-subtitle">Deze volledige toelichting wordt automatisch op pagina 4 van de Atleet-PDF opgemaakt.</p>
        </div>
        <div className="stack-sm">
          {zones.map((z) => (
            <div key={z.code} className="zone-guide-card" style={{ borderLeft: `4px solid ${z.color}` }}>
              <div className="zone-guide-head">
                <div className="row" style={{ gap: 8 }}>
                  <span className="zone-pill" style={{ background: z.color }}>{z.code}</span>
                  <strong style={{ fontSize: 13.5 }}>{z.name}</strong>
                </div>
                <div className="row mono" style={{ fontSize: 11.5, gap: 10 }}>
                  <span className="badge" style={{ fontWeight: 700 }}>{z.paceStr} /km</span>
                  <span className="muted">400m: <strong style={{ color: 'var(--ink)' }}>{z.split400Str}</strong></span>
                  <span className="muted">HR: <strong style={{ color: 'var(--ink)' }}>{z.hrStr}</strong></span>
                </div>
              </div>
              <div className="zone-guide-body">
                <div><strong>Wat trainen we?</strong> {z.physio}</div>
                <div><strong>Waarom plannen we dit in?</strong> {z.why}</div>
                <div><strong>Gevoel &amp; praattest:</strong> {z.feel}</div>
                <div><strong>Typische vormen:</strong> {z.workouts}</div>
                <div className="callout callout-warn col-span-2" style={{ padding: '6px 10px', fontSize: 11.5 }}>
                  <strong>Aandachtspunt / valkuil:</strong> {z.pitfall}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

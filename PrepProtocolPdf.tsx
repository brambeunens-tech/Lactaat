import React from 'react';
import type { Athlete, CoachBranding, LabTest } from '../types/lab';
import { buildCumulativeSplits, formatMMSS, getStepPlannedSec, PREP_CHECKLIST_ITEMS, speedToPaceStr } from '../engine/format';

interface PrepProtocolPdfProps {
  athlete: Athlete;
  test: LabTest;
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

export const PrepProtocolPdf: React.FC<PrepProtocolPdfProps> = ({ athlete, test, branding }) => {
  const brandHeader = branding.practiceName || 'PisteLab Pro · Performance Diagnostiek';
  const checklist = test.checklist ?? PREP_CHECKLIST_ITEMS.map(() => false);

  return (
    <div id="prep-pdf-sheet">
      <div className="pdf-page" style={{ gap: 8 }}>
        {/* HEADER */}
        <div className="pdf-header-hero" style={{ padding: '9px 13px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {branding.logoDataUrl && (
              <img
                src={branding.logoDataUrl}
                alt="Logo"
                style={{ width: 34, height: 34, borderRadius: 7, background: '#fff', padding: 2, objectFit: 'contain' }}
              />
            )}
            <div>
              <div style={{ fontSize: 8.5, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#5eead4' }}>
                {brandHeader}
              </div>
              <div style={{ fontSize: 15, fontWeight: 750, color: '#fff', lineHeight: 1.2 }}>
                Voorbereidingsfiche &amp; Pisteprotocol — {athlete.name}
              </div>
              <div style={{ fontSize: 9.5, color: '#cbd5e1', marginTop: 1 }}>
                {test.date}{test.testTime ? ` om ${test.testTime}` : ''} · {athlete.sex}, {athlete.age} j · {athlete.weightKg} kg · Doel:{' '}
                <strong style={{ color: '#fff' }}>{TARGET_LABEL[athlete.targetDistance]}</strong> · 10 km: {athlete.pb10k}
              </div>
            </div>
          </div>
          <div className="mono" style={{ fontSize: 8.5, fontWeight: 700, padding: '3px 8px', borderRadius: 5, background: 'rgba(255,255,255,0.12)', color: '#f8fafc', whiteSpace: 'nowrap' }}>
            1 / 1 · Testdag
          </div>
        </div>

        {/* TEST CONTEXT */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, fontSize: 8.5, color: '#334155' }}>
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
            Locatie: <strong>{test.environment || 'Atletiekpiste'}</strong>
          </span>
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
            Schoenen: <strong>{test.shoes} ({test.shoeType})</strong>
          </span>
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
            Meter: <strong>{test.meter} · {test.site}</strong>
          </span>
          <span style={{ padding: '2px 7px', borderRadius: 99, border: '1px solid #cbd5e1', background: '#f8fafc' }}>
            Pauze: <strong>{test.restSec || 60} s</strong>
          </span>
        </div>

        {/* TOP HALF: ATHLETE PREPARATION & CHECKLIST */}
        <div className="pdf-card">
          <div className="pdf-card-head">
            <span>Deel 1 — Voorbereiding Atleet (laatste 48 uur)</span>
            <span className="mono" style={{ fontSize: 8.5, color: '#0f766e' }}>
              {checklist.filter(Boolean).length}/{PREP_CHECKLIST_ITEMS.length} afgevinkt
            </span>
          </div>
          <div className="pdf-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 14px', fontSize: 8.8, color: '#1e293b' }}>
              {PREP_CHECKLIST_ITEMS.map((item, idx) => (
                <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: 6, lineHeight: 1.32 }}>
                  <span
                    className="mono"
                    style={{
                      width: 11,
                      height: 11,
                      marginTop: 1,
                      border: '1.2px solid #475569',
                      borderRadius: 2,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 8,
                      fontWeight: 700,
                      flexShrink: 0,
                      background: checklist[idx] ? '#0f766e' : '#ffffff',
                      color: '#ffffff',
                    }}
                  >
                    {checklist[idx] ? '✓' : ''}
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 6, paddingTop: 5, borderTop: '1px solid #e2e8f0', fontSize: 8.3, color: '#475569', lineHeight: 1.35 }}>
              <strong>Testverloop (±60 min):</strong> Rustmeting &amp; uitleg → 6–8 oplopende 400 m-stappen (4–6 min per stap, {test.restSec || 60} s prikpauze) →{' '}
              15 min zeer rustig joggen → 5 min zitten + 2–3 losse strides → <strong>{Math.round(test.vlamax.tSprint || 15)} s all-out sprint</strong> → 11 min zitten voor lactaatprikken.
            </div>
          </div>
        </div>

        {/* BOTTOM HALF: COACH TRACKSIDE PROTOCOL & PAPER BACKUP */}
        <div className="pdf-card">
          <div className="pdf-card-head">
            <span>Deel 2 — 400 m-Stapprotocol &amp; Papieren Back-up (baan 1)</span>
            <span className="mono" style={{ fontSize: 8.2, color: '#64748b' }}>
              Rust-La (opt.): _______ mmol/L
            </span>
          </div>
          <div className="pdf-card-body" style={{ padding: '5px 7px' }}>
            <table className="pdf-table" style={{ fontSize: 8.6 }}>
              <thead>
                <tr>
                  <th>#</th>
                  <th>km/u</th>
                  <th>Tempo</th>
                  <th>Ronden</th>
                  <th>Cumulatieve splits (400 m)</th>
                  <th style={{ width: 46 }}>Echte tijd</th>
                  <th style={{ width: 38 }}>HR</th>
                  <th style={{ width: 40 }}>La</th>
                  <th style={{ width: 34 }}>RPE</th>
                  <th style={{ width: 92 }}>Notitie</th>
                </tr>
              </thead>
              <tbody>
                {test.steps.map((st, idx) => {
                  const splits = buildCumulativeSplits(st.speed, st.laps).filter((s) => s.meters % 400 === 0);
                  const planned = formatMMSS(getStepPlannedSec(st));
                  return (
                    <tr key={idx} className={idx % 2 === 1 ? 'zebra' : ''} style={{ height: 22 }}>
                      <td className="mono" style={{ fontWeight: 700 }}>{idx + 1}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>{Number(st.speed).toFixed(1)}</td>
                      <td className="mono">{speedToPaceStr(st.speed)}</td>
                      <td className="mono">{st.laps}×400m ({planned})</td>
                      <td className="mono" style={{ fontSize: 7.9, color: '#475569', whiteSpace: 'normal' }}>
                        {splits.map((s) => `${s.label} ${s.timeStr}`).join(' · ')}
                      </td>
                      <td style={{ borderLeft: '1px solid #e2e8f0' }} />
                      <td style={{ borderLeft: '1px solid #e2e8f0' }} />
                      <td style={{ borderLeft: '1px solid #e2e8f0' }} />
                      <td style={{ borderLeft: '1px solid #e2e8f0' }} />
                      <td style={{ borderLeft: '1px solid #e2e8f0' }} />
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* VLAMAX PAPER BACKUP */}
        <div className="pdf-card">
          <div className="pdf-card-head">
            <span>Deel 3 — Herstel &amp; V&#775;La<sub>max</sub>-sprint ({Math.round(test.vlamax.tSprint || 15)} s all-out)</span>
            <span className="mono" style={{ fontSize: 8.2, color: '#64748b' }}>
              La<sub>pre</sub>: ______ · Afstand: ______ m · Tijd: ______ s
            </span>
          </div>
          <div className="pdf-card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
              {[1, 3, 5, 7, 9, 11].map((m) => (
                <div key={m} style={{ border: '1px solid #cbd5e1', borderRadius: 5, padding: '4px 6px', height: 34, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <span className="mono" style={{ fontSize: 8, fontWeight: 700, color: '#334155' }}>+{m} min</span>
                  <span style={{ fontSize: 7.5, color: '#94a3b8' }}>____ mmol</span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 6, fontSize: 8.1, color: '#475569', lineHeight: 1.35 }}>
              <strong>Zweetvrij prikken:</strong> (1) Zweet wegvegen &amp; ontsmetten → (2) volledig droog → (3) prikken → (4) 1e druppel wegvegen → (5) zonder knijpen 2e druppel op strip.
              <br />
              <strong>Stop-regel:</strong> waarschuwing vanaf La ≥ {(test.stopRules?.laWarn ?? 4.5).toFixed(1)} mmol/L · stopadvies bij La ≥ {(test.stopRules?.laHard ?? 6.5).toFixed(1)} mmol/L (of ΔLa ≥ {(test.stopRules?.deltaJump ?? 2.0).toFixed(1)}) én RPE ≥ {test.stopRules?.rpeHard ?? 17}.
            </div>
          </div>
        </div>

        {/* MATERIAL REMINDER */}
        <div className="pdf-card" style={{ padding: '6px 9px', background: '#f8fafc', fontSize: 8.1, color: '#334155', lineHeight: 1.35 }}>
          <strong>Materiaalcheck coach:</strong> Lactaatmeter (+ reservebatterij) · 18–20 strips · 20 veiligheidslancetten · alcohol 70% · schoon water/zout · steriele droge gaasjes · nitril handschoenen · naaldencontainer · kegeltjes (100/200 m) · klapstoeltje (direct na sprint!) · RPE-kaartje (6–20) · handwarmers bij koude.
        </div>

        <div className="pdf-footer">
          <span>{brandHeader}{branding.coachName ? ` · Coach: ${branding.coachName}` : ''}{branding.contactLine ? ` · ${branding.contactLine}` : ''}</span>
          <span>Bewaar samen met testresultaat voor eerlijke hertest</span>
        </div>
      </div>
    </div>
  );
};

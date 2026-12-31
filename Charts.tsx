import React from 'react';
import type { LactateAnalysis, MetabolicProfile, VLamaxAnalysis } from '../types/lab';
import { speedToPaceStr } from '../engine/format';

/* ==========================================================================
   1. LACTATE CURVE CHART (3-zone shading, Dmax chord, overlay comparison)
   ========================================================================== */
interface OverlayCurve {
  label: string;
  pts: Array<{ x: number; y: number }>;
  xMin: number;
  xMax: number;
  fn: (x: number) => number;
}

export const LactateChart: React.FC<{
  analysis: LactateAnalysis;
  showChord: boolean;
  overlay?: OverlayCurve | null;
}> = ({ analysis, showChord, overlay }) => {
  if (!analysis.valid) {
    return (
      <div className="muted" style={{ padding: '44px 16px', textAlign: 'center', fontSize: 12.5 }}>
        Vul minstens 4 geldige stappen in om de lactaatcurve te tekenen.
      </div>
    );
  }

  const { pts, ignoredPts, activeFn, xMin, xMax, lt1Speed, lt2Speed, v2, v4, activeChord } = analysis;
  const W = 540;
  const H = 290;
  const pad = { l: 46, r: 16, t: 22, b: 40 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const allX = [...pts.map((p) => p.x), ...ignoredPts.map((p) => p.x), ...(overlay ? overlay.pts.map((p) => p.x) : [])];
  const allY = [...pts.map((p) => p.y), ...ignoredPts.map((p) => p.y), ...(overlay ? overlay.pts.map((p) => p.y) : [])];
  const minX = Math.floor(Math.min(...allX) - 0.8);
  const maxX = Math.ceil(Math.max(...allX) + 0.8);
  const maxY = Math.max(8, Math.ceil(Math.max(...allY) + 1.4));

  const sx = (x: number) => pad.l + ((x - minX) / (maxX - minX || 1)) * pw;
  const sy = (y: number) => pad.t + ph - (Math.max(0, Math.min(maxY, y)) / maxY) * ph;

  // Curve path + area fill
  const curvePts: string[] = [];
  for (let i = 0; i <= 140; i++) {
    const x = xMin + (i / 140) * (xMax - xMin);
    curvePts.push(`${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(activeFn(x)).toFixed(1)}`);
  }
  const curvePath = curvePts.join(' ');
  const areaPath = `${curvePath} L${sx(xMax).toFixed(1)},${sy(0).toFixed(1)} L${sx(xMin).toFixed(1)},${sy(0).toFixed(1)} Z`;

  // Overlay curve
  let overlayPath = '';
  if (overlay) {
    const oPts: string[] = [];
    for (let i = 0; i <= 100; i++) {
      const x = overlay.xMin + (i / 100) * (overlay.xMax - overlay.xMin);
      oPts.push(`${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)},${sy(overlay.fn(x)).toFixed(1)}`);
    }
    overlayPath = oPts.join(' ');
  }

  const yTicks: number[] = [];
  const yStep = maxY <= 10 ? 1 : 2;
  for (let y = 0; y <= maxY; y += yStep) yTicks.push(y);

  const xTicks: number[] = [];
  for (let x = minX; x <= maxX; x++) xTicks.push(x);

  const clampX = (x: number) => Math.max(pad.l, Math.min(W - pad.r, sx(x)));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Lactaatcurve">
      <defs>
        <linearGradient id="laAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e11d48" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#e11d48" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {/* 3-Zone Physiological Shading */}
      {lt1Speed && lt2Speed && lt2Speed > lt1Speed && (
        <g>
          <rect x={pad.l} y={pad.t} width={Math.max(0, clampX(lt1Speed) - pad.l)} height={ph} fill="#10b981" fillOpacity="0.06" />
          <rect x={clampX(lt1Speed)} y={pad.t} width={Math.max(0, clampX(lt2Speed) - clampX(lt1Speed))} height={ph} fill="#f59e0b" fillOpacity="0.06" />
          <rect x={clampX(lt2Speed)} y={pad.t} width={Math.max(0, W - pad.r - clampX(lt2Speed))} height={ph} fill="#e11d48" fillOpacity="0.05" />
          <text x={(pad.l + clampX(lt1Speed)) / 2} y={pad.t - 6} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#059669">AEROOB</text>
          <text x={(clampX(lt1Speed) + clampX(lt2Speed)) / 2} y={pad.t - 6} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#d97706">TRANSITIE</text>
          <text x={(clampX(lt2Speed) + W - pad.r) / 2} y={pad.t - 6} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#e11d48">INTENSIEF</text>
        </g>
      )}

      {/* Grid lines */}
      {yTicks.map((y) => (
        <g key={`y-${y}`}>
          <line x1={pad.l} y1={sy(y)} x2={W - pad.r} y2={sy(y)} stroke="#e2e8f0" strokeDasharray={y === 2 || y === 4 ? '4,3' : undefined} />
          <text x={pad.l - 7} y={sy(y) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{y}</text>
        </g>
      ))}
      {xTicks.map((x) => (
        <g key={`x-${x}`}>
          <line x1={sx(x)} y1={pad.t} x2={sx(x)} y2={pad.t + ph} stroke="#f1f5f9" />
          <text x={sx(x)} y={pad.t + ph + 15} textAnchor="middle" fontSize="10" fill="#64748b">{x}</text>
        </g>
      ))}

      {/* Reference V2 / V4 */}
      {v2 && (
        <g>
          <line x1={sx(v2)} y1={pad.t} x2={sx(v2)} y2={pad.t + ph} stroke="#94a3b8" strokeDasharray="3,3" strokeWidth="1" />
          <text x={sx(v2) + 3} y={pad.t + 30} fontSize="8.5" fontWeight="600" fill="#64748b">V2</text>
        </g>
      )}
      {v4 && (
        <g>
          <line x1={sx(v4)} y1={pad.t} x2={sx(v4)} y2={pad.t + ph} stroke="#94a3b8" strokeDasharray="3,3" strokeWidth="1" />
          <text x={sx(v4) + 3} y={pad.t + 30} fontSize="8.5" fontWeight="600" fill="#64748b">V4</text>
        </g>
      )}

      {/* LT1 & LT2 vertical badges */}
      {lt1Speed && (
        <g>
          <line x1={sx(lt1Speed)} y1={pad.t} x2={sx(lt1Speed)} y2={pad.t + ph} stroke="#059669" strokeWidth="1.6" strokeDasharray="4,3" />
          <rect x={sx(lt1Speed) - 14} y={pad.t + 4} width="28" height="15" rx="4" fill="#059669" />
          <text x={sx(lt1Speed)} y={pad.t + 14.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#ffffff">LT1</text>
        </g>
      )}
      {lt2Speed && (
        <g>
          <line x1={sx(lt2Speed)} y1={pad.t} x2={sx(lt2Speed)} y2={pad.t + ph} stroke="#e11d48" strokeWidth="1.6" strokeDasharray="4,3" />
          <rect x={sx(lt2Speed) - 14} y={pad.t + 4} width="28" height="15" rx="4" fill="#e11d48" />
          <text x={sx(lt2Speed)} y={pad.t + 14.5} textAnchor="middle" fontSize="9" fontWeight="700" fill="#ffffff">LT2</text>
        </g>
      )}

      {/* Overlay comparison */}
      {overlay && (
        <g>
          <path d={overlayPath} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="5,4" opacity="0.7" />
          {overlay.pts.map((p, i) => (
            <circle key={`ov-${i}`} cx={sx(p.x)} cy={sy(p.y)} r="3.2" fill="#94a3b8" opacity="0.75" />
          ))}
        </g>
      )}

      {/* Dmax chord */}
      {showChord && activeChord && (
        <line
          x1={sx(activeChord.x1)}
          y1={sy(activeChord.y1)}
          x2={sx(activeChord.x2)}
          y2={sy(activeChord.y2)}
          stroke="#f59e0b"
          strokeWidth="1.5"
          strokeDasharray="5,4"
        />
      )}

      {/* Main curve + area */}
      <path d={areaPath} fill="url(#laAreaGrad)" />
      <path d={curvePath} fill="none" stroke="#e11d48" strokeWidth="2.4" strokeLinecap="round" />

      {/* Ignored outlier points */}
      {ignoredPts.map((p, i) => (
        <g key={`ign-${i}`}>
          <circle cx={sx(p.x)} cy={sy(p.y)} r="4.5" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="2,2" />
          <text x={sx(p.x)} y={sy(p.y) - 8} textAnchor="middle" fontSize="8.5" fill="#94a3b8">{p.y.toFixed(1)} (genegeerd)</text>
        </g>
      ))}

      {/* Measured points */}
      {pts.map((p, i) => (
        <g key={`pt-${i}`}>
          <circle cx={sx(p.x)} cy={sy(p.y)} r="4.2" fill="#ffffff" stroke="#e11d48" strokeWidth="2.2" />
          <text x={sx(p.x)} y={sy(p.y) - 9} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">{p.y.toFixed(1)}</text>
        </g>
      ))}

      <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b">Loopsnelheid (km/u)</text>
      <text x="13" y={H / 2} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b" transform={`rotate(-90 13 ${H / 2})`}>Bloedlactaat (mmol/L)</text>
    </svg>
  );
};

/* ==========================================================================
   2. HEART RATE + RPE CHART
   ========================================================================== */
export const HRChart: React.FC<{ analysis: LactateAnalysis }> = ({ analysis }) => {
  if (!analysis.valid || analysis.hrPts.length < 2) {
    return (
      <div className="muted" style={{ padding: '44px 16px', textAlign: 'center', fontSize: 12.5 }}>
        Vul minstens 2 hartslagwaarden in om de hartslagcurve te tonen.
      </div>
    );
  }

  const { hrPts, lt1Speed, lt1HR, lt2Speed, lt2HR } = analysis;
  const W = 540;
  const H = 290;
  const pad = { l: 46, r: 16, t: 22, b: 40 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const sorted = [...hrPts].sort((a, b) => a.x - b.x);
  const minX = Math.floor(sorted[0].x - 0.8);
  const maxX = Math.ceil(sorted[sorted.length - 1].x + 0.8);
  const minY = Math.max(90, Math.floor((Math.min(...sorted.map((p) => p.hr)) - 12) / 10) * 10);
  const maxY = Math.ceil((Math.max(...sorted.map((p) => p.hr)) + 12) / 10) * 10;

  const sx = (x: number) => pad.l + ((x - minX) / (maxX - minX || 1)) * pw;
  const sy = (y: number) => pad.t + ph - ((y - minY) / (maxY - minY || 1)) * ph;

  const path = sorted.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.hr).toFixed(1)}`).join(' ');
  const area = `${path} L${sx(sorted[sorted.length - 1].x).toFixed(1)},${(pad.t + ph).toFixed(1)} L${sx(sorted[0].x).toFixed(1)},${(pad.t + ph).toFixed(1)} Z`;

  const yTicks: number[] = [];
  for (let y = minY; y <= maxY; y += 10) yTicks.push(y);
  const xTicks: number[] = [];
  for (let x = minX; x <= maxX; x++) xTicks.push(x);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Hartslagcurve">
      <defs>
        <linearGradient id="hrAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f766e" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#0f766e" stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {yTicks.map((y) => (
        <g key={`hy-${y}`}>
          <line x1={pad.l} y1={sy(y)} x2={W - pad.r} y2={sy(y)} stroke="#e2e8f0" />
          <text x={pad.l - 7} y={sy(y) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{y}</text>
        </g>
      ))}
      {xTicks.map((x) => (
        <g key={`hx-${x}`}>
          <line x1={sx(x)} y1={pad.t} x2={sx(x)} y2={pad.t + ph} stroke="#f1f5f9" />
          <text x={sx(x)} y={pad.t + ph + 15} textAnchor="middle" fontSize="10" fill="#64748b">{x}</text>
        </g>
      ))}

      {/* LT1 & LT2 HR projections */}
      {lt1Speed && lt1HR && (
        <g>
          <line x1={sx(lt1Speed)} y1={sy(lt1HR)} x2={sx(lt1Speed)} y2={pad.t + ph} stroke="#059669" strokeDasharray="4,3" strokeWidth="1.4" />
          <line x1={pad.l} y1={sy(lt1HR)} x2={sx(lt1Speed)} y2={sy(lt1HR)} stroke="#059669" strokeDasharray="4,3" strokeWidth="1.4" />
          <rect x={pad.l + 4} y={sy(lt1HR) - 16} width="58" height="14" rx="4" fill="#059669" />
          <text x={pad.l + 33} y={sy(lt1HR) - 6} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#ffffff">LT1: {lt1HR}</text>
        </g>
      )}
      {lt2Speed && lt2HR && (
        <g>
          <line x1={sx(lt2Speed)} y1={sy(lt2HR)} x2={sx(lt2Speed)} y2={pad.t + ph} stroke="#e11d48" strokeDasharray="4,3" strokeWidth="1.4" />
          <line x1={pad.l} y1={sy(lt2HR)} x2={sx(lt2Speed)} y2={sy(lt2HR)} stroke="#e11d48" strokeDasharray="4,3" strokeWidth="1.4" />
          <rect x={pad.l + 4} y={sy(lt2HR) - 16} width="58" height="14" rx="4" fill="#e11d48" />
          <text x={pad.l + 33} y={sy(lt2HR) - 6} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#ffffff">LT2: {lt2HR}</text>
        </g>
      )}

      <path d={area} fill="url(#hrAreaGrad)" />
      <path d={path} fill="none" stroke="#0f766e" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

      {sorted.map((p, i) => (
        <g key={`hp-${i}`}>
          <circle cx={sx(p.x)} cy={sy(p.hr)} r="4" fill="#ffffff" stroke="#0f766e" strokeWidth="2.2" />
          <text x={sx(p.x)} y={sy(p.hr) - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#0f172a">{p.hr}</text>
          {p.rpe !== null && (
            <text x={sx(p.x)} y={sy(p.hr) + 14} textAnchor="middle" fontSize="8.5" fill="#64748b">RPE {p.rpe}</text>
          )}
        </g>
      ))}

      <text x={W / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b">Loopsnelheid (km/u)</text>
      <text x="13" y={H / 2} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b" transform={`rotate(-90 13 ${H / 2})`}>Hartslag (bpm)</text>
    </svg>
  );
};

/* ==========================================================================
   3. VLAMAX POST-SPRINT CURVE
   ========================================================================== */
export const VLamaxCurveChart: React.FC<{ vla: VLamaxAnalysis }> = ({ vla }) => {
  if (!vla.samples.length) {
    return <div className="muted" style={{ padding: '28px 12px', textAlign: 'center', fontSize: 12 }}>Vul post-sprint lactaatwaarden (+1/+3/+5/+7/+9 min) in.</div>;
  }

  const pts = [...(vla.laPre !== null ? [{ min: 0, la: vla.laPre }] : []), ...vla.samples];
  const W = 520;
  const H = 175;
  const pad = { l: 42, r: 16, t: 18, b: 32 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;
  const maxX = Math.max(9, ...pts.map((p) => p.min));
  const maxY = Math.max(8, Math.ceil(Math.max(...pts.map((p) => p.la)) + 1.5));
  const sx = (m: number) => pad.l + (m / maxX) * pw;
  const sy = (y: number) => pad.t + ph - (y / maxY) * ph;
  const path = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.min).toFixed(1)},${sy(p.la).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Post-sprint lactaatverloop">
      {[0, Math.round(maxY / 2), maxY].map((y) => (
        <g key={y}>
          <line x1={pad.l} y1={sy(y)} x2={W - pad.r} y2={sy(y)} stroke="#e2e8f0" />
          <text x={pad.l - 6} y={sy(y) + 3.5} textAnchor="end" fontSize="9.5" fill="#64748b">{y}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="#4f46e5" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p) => {
        const isPeak = p.min === vla.peakMin && p.la === vla.laPeak;
        return (
          <g key={p.min}>
            <circle cx={sx(p.min)} cy={sy(p.la)} r={isPeak ? 5.2 : 3.8} fill={isPeak ? '#4f46e5' : '#ffffff'} stroke="#4f46e5" strokeWidth="2.2" />
            <text x={sx(p.min)} y={sy(p.la) - 8} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={isPeak ? '#4338ca' : '#0f172a'}>
              {p.la.toFixed(1)}
            </text>
            <text x={sx(p.min)} y={pad.t + ph + 14} textAnchor="middle" fontSize="9.5" fill="#64748b">
              {p.min === 0 ? 'Pre' : `+${p.min}'`}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/* ==========================================================================
   4. INSCYD / MADER LACTATE PRODUCTION vs CLEARANCE CHART (MLSS CROSSING)
   ========================================================================== */
export const MetabolicFluxChart: React.FC<{ profile: MetabolicProfile }> = ({ profile }) => {
  if (!profile.valid || profile.curve.length < 3) return null;

  const W = 540;
  const H = 265;
  const pad = { l: 48, r: 16, t: 22, b: 38 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  // Clip upper display neatly around ~1.12x MLSS so crossing point is prominent
  const pts = profile.curve.filter((p) => p.speed <= profile.mlssSpeed * 1.12);
  const minX = pts[0].speed;
  const maxX = pts[pts.length - 1].speed;
  const maxY = Math.max(4, Math.ceil(Math.max(...pts.map((p) => Math.max(p.vLass, p.vLaoxMax))) * 1.12));

  const sx = (x: number) => pad.l + ((x - minX) / (maxX - minX || 1)) * pw;
  const sy = (y: number) => pad.t + ph - (Math.min(maxY, y) / maxY) * ph;

  const prodPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.speed).toFixed(1)},${sy(p.vLass).toFixed(1)}`).join(' ');
  const oxPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.speed).toFixed(1)},${sy(p.vLaoxMax).toFixed(1)}`).join(' ');

  // Pyruvate deficit shading (between vLaoxMax and vLass up to MLSS)
  const subPts = pts.filter((p) => p.speed <= profile.mlssSpeed + 0.15);
  const deficitPoly =
    subPts.length >= 2
      ? [
          ...subPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.speed).toFixed(1)},${sy(p.vLaoxMax).toFixed(1)}`),
          ...subPts.slice().reverse().map((p) => `L${sx(p.speed).toFixed(1)},${sy(Math.min(p.vLass, p.vLaoxMax)).toFixed(1)}`),
          'Z',
        ].join(' ')
      : '';

  const mlssY = profile.atLt2.vLaoxMax;
  const xTicks: number[] = [];
  for (let x = Math.ceil(minX); x <= Math.floor(maxX); x++) xTicks.push(x);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Lactaatproductie vs klaring">
      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const y = f * maxY;
        return (
          <g key={f}>
            <line x1={pad.l} y1={sy(y)} x2={W - pad.r} y2={sy(y)} stroke="#e2e8f0" />
            <text x={pad.l - 7} y={sy(y) + 3.5} textAnchor="end" fontSize="9.5" fill="#64748b">{y.toFixed(1)}</text>
          </g>
        );
      })}
      {xTicks.map((x) => (
        <g key={x}>
          <line x1={sx(x)} y1={pad.t} x2={sx(x)} y2={pad.t + ph} stroke="#f1f5f9" />
          <text x={sx(x)} y={pad.t + ph + 14} textAnchor="middle" fontSize="9.5" fill="#64748b">{x}</text>
        </g>
      ))}

      {deficitPoly && <path d={deficitPoly} fill="#10b981" fillOpacity="0.11" />}
      <path d={oxPath} fill="none" stroke="#0f766e" strokeWidth="2.4" />
      <path d={prodPath} fill="none" stroke="#e11d48" strokeWidth="2.4" />

      {/* MLSS Crossing marker */}
      <line x1={sx(profile.mlssSpeed)} y1={pad.t} x2={sx(profile.mlssSpeed)} y2={pad.t + ph} stroke="#0f172a" strokeDasharray="4,3" strokeWidth="1.4" />
      <circle cx={sx(profile.mlssSpeed)} cy={sy(mlssY)} r="5" fill="#ffffff" stroke="#0f172a" strokeWidth="2.5" />
      <rect x={Math.min(W - 108, Math.max(pad.l + 4, sx(profile.mlssSpeed) - 46))} y={pad.t + 3} width="92" height="16" rx="4" fill="#0f172a" />
      <text x={Math.min(W - 62, Math.max(pad.l + 50, sx(profile.mlssSpeed)))} y={pad.t + 14} textAnchor="middle" fontSize="8.8" fontWeight="700" fill="#ffffff">
        MLSS {speedToPaceStr(profile.mlssSpeed)}/km
      </text>

      {/* Legend */}
      <g transform={`translate(${pad.l + 8}, ${pad.t + 26})`}>
        <rect x="0" y="0" width="10" height="3" fill="#e11d48" rx="1" />
        <text x="14" y="4" fontSize="9" fontWeight="600" fill="#334155">Productie (vLa_ss)</text>
        <rect x="0" y="13" width="10" height="3" fill="#0f766e" rx="1" />
        <text x="14" y="17" fontSize="9" fontWeight="600" fill="#334155">Max. klaring (vLa_ox)</text>
        <rect x="0" y="25" width="10" height="7" fill="#10b981" fillOpacity="0.28" rx="1" />
        <text x="14" y="31.5" fontSize="9" fill="#047857">Pyruvaatdeficiet (vetverbranding)</text>
      </g>

      <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b">Loopsnelheid (km/u)</text>
      <text x="13" y={H / 2} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b" transform={`rotate(-90 13 ${H / 2})`}>mmol / L / min</text>
    </svg>
  );
};

/* ==========================================================================
   5. FAT & CARBOHYDRATE COMBUSTION CHART (g/h) WITH FATMAX & CARBMAX
   ========================================================================== */
export const SubstrateChart: React.FC<{ profile: MetabolicProfile }> = ({ profile }) => {
  if (!profile.valid || profile.curve.length < 3) return null;

  const W = 540;
  const H = 265;
  const pad = { l: 48, r: 44, t: 22, b: 38 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const pts = profile.curve.filter((p) => p.speed <= profile.mlssSpeed * 1.08);
  const minX = pts[0].speed;
  const maxX = pts[pts.length - 1].speed;
  const maxCarb = Math.max(200, Math.ceil(Math.max(...pts.map((p) => p.carbOxGh)) / 50) * 50);
  const maxFat = Math.max(60, Math.ceil((profile.fatMax.fatOxGh * 1.25) / 10) * 10);

  const sx = (x: number) => pad.l + ((x - minX) / (maxX - minX || 1)) * pw;
  const syCarb = (g: number) => pad.t + ph - (Math.min(maxCarb, g) / maxCarb) * ph;
  const syFat = (g: number) => pad.t + ph - (Math.min(maxFat, g) / maxFat) * ph;

  const carbPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.speed).toFixed(1)},${syCarb(p.carbOxGh).toFixed(1)}`).join(' ');
  const fatPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.speed).toFixed(1)},${syFat(p.fatOxGh).toFixed(1)}`).join(' ');
  const fatArea = `${fatPath} L${sx(pts[pts.length - 1].speed).toFixed(1)},${(pad.t + ph).toFixed(1)} L${sx(pts[0].speed).toFixed(1)},${(pad.t + ph).toFixed(1)} Z`;

  const xTicks: number[] = [];
  for (let x = Math.ceil(minX); x <= Math.floor(maxX); x++) xTicks.push(x);

  const fmX = sx(profile.fatMax.speed);
  const fmY = syFat(profile.fatMax.fatOxGh);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Vet- en koolhydraatverbranding">
      <defs>
        <linearGradient id="fatAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {[0, 0.25, 0.5, 0.75, 1].map((f) => {
        const cVal = Math.round(f * maxCarb);
        const fVal = Math.round(f * maxFat);
        const y = pad.t + ph - f * ph;
        return (
          <g key={f}>
            <line x1={pad.l} y1={y} x2={W - pad.r} y2={y} stroke="#e2e8f0" />
            <text x={pad.l - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fill="#d97706">{cVal}</text>
            <text x={W - pad.r + 7} y={y + 3.5} textAnchor="start" fontSize="9.5" fill="#059669">{fVal}</text>
          </g>
        );
      })}
      {xTicks.map((x) => (
        <g key={x}>
          <line x1={sx(x)} y1={pad.t} x2={sx(x)} y2={pad.t + ph} stroke="#f1f5f9" />
          <text x={sx(x)} y={pad.t + ph + 14} textAnchor="middle" fontSize="9.5" fill="#64748b">{x}</text>
        </g>
      ))}

      {/* 90 g/h gut absorption ceiling line */}
      <line x1={pad.l} y1={syCarb(90)} x2={W - pad.r} y2={syCarb(90)} stroke="#d97706" strokeDasharray="3,3" strokeWidth="1" opacity="0.65" />
      <text x={pad.l + 6} y={syCarb(90) - 4} textAnchor="start" fontSize="8.5" fontWeight="600" fill="#b45309">90 g/u (opnamegrens)</text>

      <path d={fatArea} fill="url(#fatAreaGrad)" />
      <path d={fatPath} fill="none" stroke="#059669" strokeWidth="2.4" />
      <path d={carbPath} fill="none" stroke="#d97706" strokeWidth="2.4" />

      {/* FatMax peak pin */}
      <line x1={fmX} y1={fmY} x2={fmX} y2={pad.t + ph} stroke="#059669" strokeDasharray="3,3" strokeWidth="1.3" />
      <circle cx={fmX} cy={fmY} r="4.8" fill="#ffffff" stroke="#059669" strokeWidth="2.4" />
      <rect x={Math.max(pad.l + 2, Math.min(W - pad.r - 98, fmX - 48))} y={Math.max(pad.t + 2, fmY - 22)} width="96" height="15" rx="4" fill="#059669" />
      <text x={Math.max(pad.l + 50, Math.min(W - pad.r - 50, fmX))} y={Math.max(pad.t + 12.5, fmY - 11.5)} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#ffffff">
        FatMax {profile.fatMax.fatOxGh.toFixed(0)} g/u
      </text>

      {/* Axis Labels */}
      <text x={W / 2} y={H - 5} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#64748b">Loopsnelheid (km/u)</text>
      <text x="13" y={H / 2} textAnchor="middle" fontSize="10" fontWeight="700" fill="#d97706" transform={`rotate(-90 13 ${H / 2})`}>Koolhydraten (g/u)</text>
      <text x={W - 11} y={H / 2} textAnchor="middle" fontSize="10" fontWeight="700" fill="#059669" transform={`rotate(90 ${W - 11} ${H / 2})`}>Vetten (g/u)</text>
    </svg>
  );
};

/* ==========================================================================
   6. MULTI-TEST SEASON TREND CHART (CRM ATHLETE PROGRESSION)
   ========================================================================== */
export interface TrendRow {
  date: string;
  lt1: number | null;
  lt2: number | null;
  vlamax: number | null;
  vo2max: number | null;
}

export const SeasonTrendChart: React.FC<{ rows: TrendRow[] }> = ({ rows }) => {
  const valid = rows.filter((r) => r.lt1 || r.lt2);
  if (valid.length < 2) {
    return (
      <div className="muted" style={{ padding: '24px 12px', textAlign: 'center', fontSize: 12.5 }}>
        Sla minstens 2 testen op bij deze atleet om de seizoenstrendgrafiek (LT1 &amp; LT2 evolutie) te zien.
      </div>
    );
  }

  const W = 560;
  const H = 195;
  const pad = { l: 44, r: 24, t: 20, b: 34 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  const speeds = valid.flatMap((r) => [r.lt1, r.lt2]).filter((v): v is number => v !== null);
  const minY = Math.floor(Math.min(...speeds) - 0.8);
  const maxY = Math.ceil(Math.max(...speeds) + 0.8);
  const sx = (i: number) => pad.l + (i / (valid.length - 1)) * pw;
  const sy = (v: number) => pad.t + ph - ((v - minY) / (maxY - minY || 1)) * ph;

  const lt1Path = valid.filter((r) => r.lt1).map((r) => `${sx(valid.indexOf(r)).toFixed(1)},${sy(r.lt1!).toFixed(1)}`).join(' L');
  const lt2Path = valid.filter((r) => r.lt2).map((r) => `${sx(valid.indexOf(r)).toFixed(1)},${sy(r.lt2!).toFixed(1)}`).join(' L');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} aria-label="Seizoenstrend">
      {[minY, (minY + maxY) / 2, maxY].map((y) => (
        <g key={y}>
          <line x1={pad.l} y1={sy(y)} x2={W - pad.r} y2={sy(y)} stroke="#e2e8f0" />
          <text x={pad.l - 7} y={sy(y) + 3.5} textAnchor="end" fontSize="9.5" fill="#64748b">{y.toFixed(1)}</text>
        </g>
      ))}
      {lt1Path && <path d={`M${lt1Path}`} fill="none" stroke="#059669" strokeWidth="2.4" />}
      {lt2Path && <path d={`M${lt2Path}`} fill="none" stroke="#e11d48" strokeWidth="2.4" />}

      {valid.map((r, i) => (
        <g key={r.date + i}>
          {r.lt1 && (
            <>
              <circle cx={sx(i)} cy={sy(r.lt1)} r="4.2" fill="#ffffff" stroke="#059669" strokeWidth="2.2" />
              <text x={sx(i)} y={sy(r.lt1) + 14} textAnchor="middle" fontSize="9" fontWeight="700" fill="#047857">{r.lt1.toFixed(1)}</text>
            </>
          )}
          {r.lt2 && (
            <>
              <circle cx={sx(i)} cy={sy(r.lt2)} r="4.2" fill="#ffffff" stroke="#e11d48" strokeWidth="2.2" />
              <text x={sx(i)} y={sy(r.lt2) - 8} textAnchor="middle" fontSize="9" fontWeight="700" fill="#be123c">{r.lt2.toFixed(1)}</text>
            </>
          )}
          <text x={sx(i)} y={pad.t + ph + 16} textAnchor="middle" fontSize="9.5" fill="#64748b">{r.date}</text>
        </g>
      ))}

      <g transform={`translate(${pad.l + 8}, 6)`}>
        <circle cx="4" cy="4" r="3.5" fill="#e11d48" />
        <text x="12" y="7.5" fontSize="9.5" fontWeight="600" fill="#334155">LT2 (km/u)</text>
        <circle cx="88" cy="4" r="3.5" fill="#059669" />
        <text x="96" y="7.5" fontSize="9.5" fontWeight="600" fill="#334155">LT1 (km/u)</text>
      </g>
    </svg>
  );
};

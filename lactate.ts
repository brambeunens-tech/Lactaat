import type {
  Athlete,
  DataPoint,
  HRPoint,
  LabTest,
  LactateAnalysis,
  MethodResult,
  QualityAlert,
  VLamaxAnalysis,
} from '../types/lab';
import { DEFAULT_STOP_RULES, getEffectiveStepSpeed } from './format';

function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    if (Math.abs(M[col][col]) < 1e-12) return null;
    for (let r = col + 1; r < n; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = sum / M[i][i];
  }
  return x;
}

export function fitPoly(xs: number[], ys: number[], deg = 3): (x: number) => number {
  const d = Math.min(deg, xs.length - 1);
  const xm = xs.reduce((a, b) => a + b, 0) / xs.length;
  const cx = xs.map((x) => x - xm);
  const m = d + 1;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  const b = new Array(m).fill(0);
  for (let i = 0; i < cx.length; i++) {
    for (let r = 0; r < m; r++) {
      b[r] += ys[i] * Math.pow(cx[i], r);
      for (let c = 0; c < m; c++) A[r][c] += Math.pow(cx[i], r + c);
    }
  }
  const coef = solveLinearSystem(A, b);
  if (!coef) return () => ys[0];
  return (x: number) => {
    const dx = x - xm;
    let res = 0;
    for (let k = 0; k < coef.length; k++) res += coef[k] * Math.pow(dx, k);
    return res;
  };
}

export function fitExpPlusConst(xs: number[], ys: number[]): (x: number) => number {
  const x0 = xs[0];
  const nx = xs.map((x) => x - x0);
  let best = { sse: Infinity, a: 0, b: 0, c: 0.3 };

  const evalC = (c: number) => {
    const es = nx.map((u) => Math.exp(c * u));
    const n = es.length;
    let sE = 0, sE2 = 0, sY = 0, sEY = 0;
    for (let i = 0; i < n; i++) {
      sE += es[i]; sE2 += es[i] * es[i]; sY += ys[i]; sEY += es[i] * ys[i];
    }
    const det = n * sE2 - sE * sE;
    if (Math.abs(det) < 1e-12) return null;
    const a = (sE2 * sY - sE * sEY) / det;
    const b = (n * sEY - sE * sY) / det;
    if (b <= 0) return null;
    let sse = 0;
    for (let i = 0; i < n; i++) {
      const err = ys[i] - (a + b * es[i]);
      sse += err * err;
    }
    return { sse, a, b, c };
  };

  for (let c = 0.05; c <= 1.4; c += 0.025) {
    const r = evalC(c);
    if (r && r.sse < best.sse) best = r;
  }
  const cCenter = best.c;
  for (let c = Math.max(0.02, cCenter - 0.03); c <= cCenter + 0.03; c += 0.002) {
    const r = evalC(c);
    if (r && r.sse < best.sse) best = r;
  }
  if (!isFinite(best.sse)) return fitPoly(xs, ys, 2);
  return (x: number) => best.a + best.b * Math.exp(best.c * (x - x0));
}

function findXForTargetY(fn: (x: number) => number, xMin: number, xMax: number, targetY: number): number | null {
  const N = 600;
  const dx = (xMax - xMin) / N;
  let minIdx = 0;
  let minVal = Infinity;
  const vals: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= N; i++) {
    const x = xMin + i * dx;
    const y = fn(x);
    vals.push({ x, y });
    if (y < minVal) { minVal = y; minIdx = i; }
  }
  for (let i = minIdx; i < N; i++) {
    if (vals[i].y <= targetY && vals[i + 1].y >= targetY) {
      const frac = (targetY - vals[i].y) / (vals[i + 1].y - vals[i].y || 1e-9);
      return vals[i].x + frac * dx;
    }
  }
  return null;
}

function computeDmaxPoint(
  fn: (x: number) => number,
  xStart: number,
  xEnd: number
): { x: number; y: number; chord: { x1: number; y1: number; x2: number; y2: number } } | null {
  const yStart = fn(xStart);
  const yEnd = fn(xEnd);
  const dxL = xEnd - xStart;
  const dyL = yEnd - yStart;
  if (dxL <= 0) return null;
  const N = 500;
  let bestX = xStart;
  let bestDist = -Infinity;
  for (let i = 1; i < N; i++) {
    const x = xStart + (i / N) * dxL;
    const y = fn(x);
    const yLine = yStart + (dyL / dxL) * (x - xStart);
    const dist = yLine - y;
    if (dist > bestDist) {
      bestDist = dist;
      bestX = x;
    }
  }
  return { x: bestX, y: fn(bestX), chord: { x1: xStart, y1: yStart, x2: xEnd, y2: yEnd } };
}

function computeLogLog(xs: number[], ys: number[]): number {
  const lx = xs.map((x) => Math.log(x));
  const ly = ys.map((y) => Math.log(Math.max(0.2, y)));
  const loBound = lx[1];
  const hiBound = lx[lx.length - 2];
  let bestBreak = lx[1];
  let bestSSE = Infinity;
  if (hiBound <= loBound) return Math.exp(bestBreak);

  for (let step = 0; step <= 120; step++) {
    const bp = loBound + (step / 120) * (hiBound - loBound);
    const n = lx.length;
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const b = [0, 0, 0];
    let leftCount = 0;
    let rightCount = 0;
    for (let i = 0; i < n; i++) {
      if (lx[i] <= bp) leftCount++;
      else rightCount++;
      const row = [1, lx[i], Math.max(0, lx[i] - bp)];
      for (let r = 0; r < 3; r++) {
        b[r] += ly[i] * row[r];
        for (let c = 0; c < 3; c++) A[r][c] += row[r] * row[c];
      }
    }
    if (leftCount < 2 || rightCount < 2) continue;
    const coef = solveLinearSystem(A, b);
    if (!coef || coef[2] <= 0) continue;
    let sse = 0;
    for (let i = 0; i < n; i++) {
      const pred = coef[0] + coef[1] * lx[i] + coef[2] * Math.max(0, lx[i] - bp);
      sse += (ly[i] - pred) ** 2;
    }
    if (sse < bestSSE) {
      bestSSE = sse;
      bestBreak = bp;
    }
  }
  return Math.exp(bestBreak);
}

export function interpolateHR(hrPts: HRPoint[], speed: number | null | undefined, hrMax = 210): number | null {
  if (!hrPts.length || !speed || !isFinite(speed)) return null;
  if (hrPts.length === 1) return Math.round(hrPts[0].hr);
  const sorted = [...hrPts].sort((a, b) => a.x - b.x);
  if (speed <= sorted[0].x) {
    const slope = (sorted[1].hr - sorted[0].hr) / (sorted[1].x - sorted[0].x || 1);
    return Math.round(sorted[0].hr + slope * (speed - sorted[0].x));
  }
  if (speed >= sorted[sorted.length - 1].x) {
    const n = sorted.length;
    const slope = (sorted[n - 1].hr - sorted[n - 2].hr) / (sorted[n - 1].x - sorted[n - 2].x || 1);
    return Math.min(hrMax || 210, Math.round(sorted[n - 1].hr + slope * (speed - sorted[n - 1].x)));
  }
  for (let i = 0; i < sorted.length - 1; i++) {
    if (speed >= sorted[i].x && speed <= sorted[i + 1].x) {
      const f = (speed - sorted[i].x) / (sorted[i + 1].x - sorted[i].x || 1);
      return Math.round(sorted[i].hr + f * (sorted[i + 1].hr - sorted[i].hr));
    }
  }
  return null;
}

export function getVLamaxCategory(v: number): { short: string; tone: 'emerald' | 'sky' | 'amber' | 'rose'; advice: string } {
  if (v < 0.35) {
    return {
      short: 'Laag (Duur)',
      tone: 'emerald',
      advice: 'Sterke vetverbranding en hoge relatieve drempel (LT2 dicht bij VO2max). Ideaal voor marathon/ultra; bij 5–10 km kan extra snelheidswerk nuttig zijn.',
    };
  }
  if (v < 0.55) {
    return {
      short: 'Gemiddeld (Allround)',
      tone: 'sky',
      advice: 'Mooie balans tussen aerobe efficiëntie en glycolytisch vermogen. Ideaal profiel voor 5 km – halve marathon.',
    };
  }
  if (v < 0.75) {
    return {
      short: 'Hoog (Middenafstand)',
      tone: 'amber',
      advice: 'Sterke glycolyse en eindsprint, maar hoger koolhydraatverbruik. Voor langere afstanden: focus op extensieve duur (D1/D2) om VLamax te temperen.',
    };
  }
  return {
    short: 'Zeer hoog (Sprint)',
    tone: 'rose',
    advice: 'Uitgesproken anaeroob/sprinter-profiel. Hoge lactaatproductie drukt LT2 omlaag; voor duurafstanden veel rustige aerobe omvang inplannen.',
  };
}

export function analyzeVLamax(test: LabTest): VLamaxAnalysis {
  const { laPre: rawPre, tSprint, distSprint, tAlacMode, tAlacManual, samples: sampleMap } = test.vlamax;
  const laPre = rawPre !== '' && isFinite(Number(rawPre)) ? Number(rawPre) : null;
  let tAlac: number;
  if (tAlacMode === 'auto') {
    // Quittmann et al. (2021, 2023) running interpolation
    tAlac = tSprint * 0.0909 + 2.0455;
  } else if (tAlacMode === 'heck') {
    // Heck et al. (2003)
    tAlac = tSprint <= 10 ? 3.0 : tSprint <= 20 ? 3.0 + (tSprint - 10) * 0.1 : 4.0 + (tSprint - 20) * 0.1;
  } else if (tAlacMode === 'zero') {
    // Yang et al. (2023)
    tAlac = 0;
  } else {
    tAlac = isFinite(tAlacManual) ? tAlacManual : 3.4;
  }

  const vSprintKmh = distSprint > 0 && tSprint > 0 ? (distSprint / tSprint) * 3.6 : null;
  const sampleMins = [1, 3, 5, 7, 9, 11];
  const samples: Array<{ min: number; la: number }> = [];
  for (const m of sampleMins) {
    const val = sampleMap[m];
    if (val !== '' && val !== undefined && isFinite(Number(val))) {
      samples.push({ min: m, la: Number(val) });
    }
  }

  let vlamax: number | null = null;
  let laPeak: number | null = null;
  let peakMin: number | null = null;
  let deltaLa: number | null = null;
  let peakWarning: string | null = null;

  if (samples.length && laPre !== null && tSprint > tAlac) {
    const peakObj = samples.reduce((a, b) => (b.la > a.la ? b : a));
    laPeak = peakObj.la;
    peakMin = peakObj.min;
    deltaLa = Math.max(0, laPeak - laPre);
    vlamax = deltaLa / (tSprint - tAlac);
    const lastSample = samples[samples.length - 1];
    if (samples.length >= 2 && lastSample.min === peakMin) {
      peakWarning = `Piek viel op het laatste prikmoment (+${peakMin} min). Prik nog +${peakMin + 2} min om zeker te zijn dat de echte piek bereikt is (Quittmann 2021).`;
    }
  }

  return {
    vlamax,
    laPre,
    laPeak,
    peakMin,
    deltaLa,
    tAlac,
    tSprint,
    vSprintKmh,
    samples,
    category: vlamax !== null ? getVLamaxCategory(vlamax) : null,
    peakWarning,
  };
}

export function analyzeTest(test: LabTest, athlete: Athlete): LactateAnalysis {
  const vla = analyzeVLamax(test);
  const pts: DataPoint[] = [];
  const ignoredPts: DataPoint[] = [];
  const hrPts: HRPoint[] = [];

  const alerts: QualityAlert[] = [];

  for (let i = 0; i < test.steps.length; i++) {
    const st = test.steps[i];
    const la = st.la !== '' && isFinite(Number(st.la)) ? Number(st.la) : NaN;
    const hr = st.hr !== '' && isFinite(Number(st.hr)) ? Number(st.hr) : NaN;
    const rpe = st.rpe !== '' && isFinite(Number(st.rpe)) ? Number(st.rpe) : NaN;
    const prevPlanned = i > 0 ? Number(test.steps[i - 1].speed) : undefined;
    const eff = getEffectiveStepSpeed(st, prevPlanned);
    const spd = eff.speed;
    if (eff.isMeasured && !eff.isPartial && Math.abs(eff.deviationPct) > 3 && !st.ignore) {
      alerts.push({
        level: 'warn',
        message: `Stap #${i + 1}: werkelijk tempo (${eff.speed.toFixed(2)} km/u) wijkt ${eff.deviationPct > 0 ? '+' : ''}${eff.deviationPct.toFixed(1)}% af van doel (${eff.plannedSpeed.toFixed(1)} km/u). De curve gebruikt automatisch de werkelijke snelheid.`,
      });
    }
    if (isFinite(spd) && spd > 0 && isFinite(la)) {
      const pt: DataPoint = { x: spd, y: la, idx: i + 1, rpe: isFinite(rpe) ? rpe : null };
      if (st.ignore) ignoredPts.push(pt);
      else pts.push(pt);
    }
    if (isFinite(spd) && spd > 0 && isFinite(hr) && !st.ignore) {
      hrPts.push({ x: spd, hr, rpe: isFinite(rpe) ? rpe : null });
    }
  }

  pts.sort((a, b) => a.x - b.x);
  ignoredPts.sort((a, b) => a.x - b.x);

  if (pts.length >= 2) {
    if (pts[0].y > 1.8) {
      alerts.push({
        level: 'warn',
        message: `Startstap heeft al ${pts[0].y.toFixed(1)} mmol/L (> 1,8): mogelijk te snel gestart waardoor de vlakke basislijn voor LT1 ontbreekt.`,
      });
    }
    if (pts[pts.length - 1].y < 4.5) {
      alerts.push({
        level: 'info',
        message: `Eindlactaat is ${pts[pts.length - 1].y.toFixed(1)} mmol/L (< 4,5): ModDmax is betrouwbaarder wanneer de eindstap duidelijk boven 6–8 mmol/L uitkomt.`,
      });
    }
    for (let i = 1; i < pts.length - 1; i++) {
      if (pts[i].y > pts[i - 1].y + 1.5 && pts[i].y > pts[i + 1].y + 1.0) {
        alerts.push({
          level: 'warn',
          message: `Mogelijke zweetbesmetting / outlier op stap #${pts[i].idx} (${pts[i].y.toFixed(1)} mmol/L). Vink "Fit?" uit om dit punt uit de curve-fit te halen.`,
        });
      }
    }
    const maxRpe = Math.max(...pts.map((p) => p.rpe ?? 0));
    if (maxRpe >= 18 && pts[pts.length - 1].y < 5.0) {
      alerts.push({
        level: 'info',
        message: `Hoge RPE (${maxRpe}) bij relatief laag eindlactaat (${pts[pts.length - 1].y.toFixed(1)} mmol/L): let op mogelijke glycogeendepletie of oververmoeidheid.`,
      });
    }
  }

  const fallbackFn = () => 0;
  if (pts.length < 4) {
    return {
      valid: false,
      pts,
      ignoredPts,
      hrPts,
      xMin: pts[0]?.x ?? 10,
      xMax: pts[pts.length - 1]?.x ?? 18,
      minLa: pts.length ? Math.min(...pts.map((p) => p.y)) : 1.0,
      poly3: fallbackFn,
      expFn: fallbackFn,
      activeFn: fallbackFn,
      methods: {},
      lt1Speed: null,
      lt1HR: null,
      lt1La: null,
      lt1Label: '—',
      lt2Speed: null,
      lt2HR: null,
      lt2La: null,
      lt2Label: '—',
      v2: null,
      v4: null,
      hf2: null,
      hf4: null,
      v2v4Ratio: null,
      hf2hf4Ratio: null,
      hrAtRef: null,
      laAtRef: null,
      beatsPerKmRef: null,
      vlamax: vla,
      alerts,
    };
  }

  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const xMin = xs[0];
  const xMax = xs[xs.length - 1];
  const minLa = Math.min(...ys);

  const poly3 = fitPoly(xs, ys, 3);
  const expFn = fitExpPlusConst(xs, ys);
  const activeFn = test.fitType === 'exp' ? expFn : poly3;

  const lt1_bsln03 = findXForTargetY(activeFn, xMin, xMax, minLa + 0.3);
  const lt1_bsln04 = findXForTargetY(activeFn, xMin, xMax, minLa + 0.4);
  const lt1_bsln05 = findXForTargetY(activeFn, xMin, xMax, minLa + 0.5);
  const lt1_loglog = computeLogLog(xs, ys);
  const lt1_obla2 = findXForTargetY(activeFn, xMin, xMax, 2.0);

  let lt1_ratio = xMin;
  let bestRatio = Infinity;
  for (let i = 0; i <= 400; i++) {
    const x = xMin + (i / 400) * (xMax - xMin);
    const r = activeFn(x) / x;
    if (r < bestRatio) {
      bestRatio = r;
      lt1_ratio = x;
    }
  }

  const dmaxObj = computeDmaxPoint(poly3, xMin, xMax);
  let modStartIdx = 0;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].y - pts[i - 1].y >= 0.4) {
      modStartIdx = i - 1;
      break;
    }
  }
  const modDmaxObj = computeDmaxPoint(poly3, pts[modStartIdx].x, xMax);
  const logStart = Math.max(xMin, Math.min(lt1_loglog, xMax - 0.5));
  const logPolyModDmaxObj = computeDmaxPoint(poly3, logStart, xMax);
  const logExpModDmaxObj = computeDmaxPoint(expFn, logStart, xMax);
  const lt2_obla4 = findXForTargetY(activeFn, xMin, xMax, 4.0);
  const lt2_bsln15 = findXForTargetY(activeFn, xMin, xMax, minLa + 1.5);

  const makeMethod = (
    key: string,
    label: string,
    type: MethodResult['type'],
    speed: number | null | undefined,
    fn: (x: number) => number,
    chord?: MethodResult['chord']
  ): MethodResult => {
    const s = speed ?? null;
    return {
      key,
      label,
      type,
      speed: s,
      lactate: s !== null ? fn(s) : null,
      hr: s !== null ? interpolateHR(hrPts, s, athlete.hrMax) : null,
      chord,
    };
  };

  const methods: Record<string, MethodResult> = {
    bsln03: makeMethod('bsln03', 'Bsln + 0,3', 'LT1', lt1_bsln03, activeFn),
    bsln04: makeMethod('bsln04', 'Bsln + 0,4', 'LT1', lt1_bsln04, activeFn),
    bsln05: makeMethod('bsln05', 'Bsln + 0,5', 'LT1', lt1_bsln05, activeFn),
    loglog: makeMethod('loglog', 'Log-Log', 'LT1', lt1_loglog, activeFn),
    ltratio: makeMethod('ltratio', 'LT-ratio min', 'LT1', lt1_ratio, activeFn),
    obla2: makeMethod('obla2', 'OBLA 2,0', 'LT1 / Ref', lt1_obla2, activeFn),
    moddmax: makeMethod('moddmax', 'ModDmax', 'LT2', modDmaxObj?.x, poly3, modDmaxObj?.chord),
    logpoly: makeMethod('logpoly', 'Log-Poly-ModDmax', 'LT2', logPolyModDmaxObj?.x, poly3, logPolyModDmaxObj?.chord),
    logexp: makeMethod('logexp', 'Log-Exp-ModDmax', 'LT2', logExpModDmaxObj?.x, expFn, logExpModDmaxObj?.chord),
    dmax: makeMethod('dmax', 'Klassieke Dmax', 'LT2', dmaxObj?.x, poly3, dmaxObj?.chord),
    obla4: makeMethod('obla4', 'OBLA 4,0', 'LT2 / Ref', lt2_obla4, activeFn),
    bsln15: makeMethod('bsln15', 'Bsln + 1,5', 'LT2', lt2_bsln15, activeFn),
  };

  const sel1 = methods[test.lt1Method] ?? methods.bsln04;
  const sel2 = methods[test.lt2Method] ?? methods.moddmax;
  const lt1Base = sel1.speed ?? lt1_bsln04 ?? lt1_obla2;
  const lt2Base = sel2.speed ?? modDmaxObj?.x ?? lt2_obla4;
  const lt1Speed = lt1Base !== null ? Math.max(5, lt1Base + (test.overrideLt1 || 0)) : null;
  const lt2Speed = lt2Base !== null ? Math.max(6, lt2Base + (test.overrideLt2 || 0)) : null;

  const lt1HR = interpolateHR(hrPts, lt1Speed, athlete.hrMax);
  const lt2HR = interpolateHR(hrPts, lt2Speed, athlete.hrMax);
  const lt1La = lt1Speed !== null ? activeFn(lt1Speed) : null;
  const lt2La = lt2Speed !== null ? (test.lt2Method === 'logexp' ? expFn(lt2Speed) : activeFn(lt2Speed)) : null;

  const hf2 = interpolateHR(hrPts, lt1_obla2, athlete.hrMax);
  const hf4 = interpolateHR(hrPts, lt2_obla4, athlete.hrMax);
  const v2v4Ratio = lt1_obla2 && lt2_obla4 ? (lt1_obla2 / lt2_obla4) * 100 : null;
  const hf2hf4Ratio = hf2 && hf4 ? (hf2 / hf4) * 100 : null;

  const refSpeed = test.refSpeed > 0 ? test.refSpeed : 14;
  const hrAtRef = interpolateHR(hrPts, refSpeed, athlete.hrMax);
  const laAtRef = refSpeed >= xMin && refSpeed <= xMax ? activeFn(refSpeed) : null;
  const beatsPerKmRef = hrAtRef ? Math.round((hrAtRef * 60) / refSpeed) : null;

  return {
    valid: true,
    pts,
    ignoredPts,
    hrPts,
    xMin,
    xMax,
    minLa,
    poly3,
    expFn,
    activeFn,
    methods,
    lt1Speed,
    lt1HR,
    lt1La,
    lt1Label: sel1.label + (test.overrideLt1 ? ` (${test.overrideLt1 > 0 ? '+' : ''}${test.overrideLt1.toFixed(1)})` : ''),
    lt2Speed,
    lt2HR,
    lt2La,
    lt2Label: sel2.label + (test.overrideLt2 ? ` (${test.overrideLt2 > 0 ? '+' : ''}${test.overrideLt2.toFixed(1)})` : ''),
    activeChord: sel2.chord ?? modDmaxObj?.chord,
    v2: lt1_obla2,
    v4: lt2_obla4,
    hf2,
    hf4,
    v2v4Ratio,
    hf2hf4Ratio,
    hrAtRef,
    laAtRef,
    beatsPerKmRef,
    vlamax: vla,
    alerts,
  };
}

export interface StopRecommendation {
  level: 'ready' | 'go' | 'warn' | 'stop';
  title: string;
  detail: string;
  deltaLa: number | null;
}

/** Smart dual-stage stop rule used live during the track step test. */
export function evaluateStopRecommendation(test: LabTest): StopRecommendation {
  const rules = { ...DEFAULT_STOP_RULES, ...(test.stopRules || {}) };
  const filled = test.steps
    .map((s, idx) => ({
      idx: idx + 1,
      la: s.la !== '' && isFinite(Number(s.la)) ? Number(s.la) : null,
      rpe: s.rpe !== '' && isFinite(Number(s.rpe)) ? Number(s.rpe) : null,
      ignore: s.ignore,
    }))
    .filter((s) => !s.ignore && s.la !== null) as Array<{ idx: number; la: number; rpe: number | null }>;

  if (filled.length === 0) {
    return {
      level: 'ready',
      title: 'Klaar voor stap 1',
      detail: `Doel: 2–3 vlakke basisstappen onder LT1, daarna stijgen tot ≥ ${rules.laHard.toFixed(1)} mmol/L.`,
      deltaLa: null,
    };
  }

  const last = filled[filled.length - 1];
  const prev = filled.length >= 2 ? filled[filled.length - 2] : null;
  const deltaLa = prev ? last.la - prev.la : null;
  const hasHighJump = deltaLa !== null && deltaLa >= rules.deltaJump && last.la >= 4.0;
  const highRpe = last.rpe !== null && last.rpe >= rules.rpeHard;

  if (last.la >= rules.laHard + 1.5 || ((last.la >= rules.laHard || hasHighJump) && highRpe)) {
    return {
      level: 'stop',
      title: 'Stop-advies: rond de staptest af',
      detail: `Stap #${last.idx}: La ${last.la.toFixed(1)} mmol/L${deltaLa !== null ? ` (Δ +${deltaLa.toFixed(1)})` : ''}${last.rpe !== null ? ` · RPE ${last.rpe}` : ''}. Voldoende data voor LT1 & ModDmax — start nu 15 min rustig joggen.`,
      deltaLa,
    };
  }

  if (last.la >= rules.laHard && last.rpe === null) {
    return {
      level: 'warn',
      title: `La ≥ ${rules.laHard.toFixed(1)} bereikt — bevestig RPE`,
      detail: `Stap #${last.idx} zit op ${last.la.toFixed(1)} mmol/L. Vul RPE in: bij RPE ≥ ${rules.rpeHard} mag je stoppen en doorgaan naar het herstelblok.`,
      deltaLa,
    };
  }

  if (last.la >= rules.laWarn) {
    return {
      level: 'warn',
      title: 'Drempelzone bereikt — nog 1–2 stappen',
      detail: `Stap #${last.idx}: La ${last.la.toFixed(1)} mmol/L (≥ ${rules.laWarn.toFixed(1)}). Ga door tot ≥ ${rules.laHard.toFixed(1)} mmol/L of RPE ≥ ${rules.rpeHard} voor een betrouwbare ModDmax.`,
      deltaLa,
    };
  }

  if (last.rpe !== null && last.rpe >= 16) {
    return {
      level: 'warn',
      title: `Opvallend hoge RPE (${last.rpe}) bij laag lactaat`,
      detail: `Stap #${last.idx}: La ${last.la.toFixed(1)} mmol/L. Let op glycogeendepletie of vermoeidheid; beoordeel of nog 1–2 stappen veilig zijn.`,
      deltaLa,
    };
  }

  return {
    level: 'go',
    title: 'Doorgaan naar volgende stap',
    detail: `Stap #${last.idx}: La ${last.la.toFixed(1)} mmol/L${deltaLa !== null ? ` (Δ ${deltaLa >= 0 ? '+' : ''}${deltaLa.toFixed(1)})` : ''}. Mooie basis — vervolg het 400 m-protocol.`,
    deltaLa,
  };
}


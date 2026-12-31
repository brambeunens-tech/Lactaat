import type { StepPoint } from '../types/lab';

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function speedToPaceSec(speedKmh: number | null | undefined): number | null {
  if (!speedKmh || speedKmh <= 0 || !isFinite(speedKmh)) return null;
  return 3600 / speedKmh;
}

export function speedToPaceStr(speedKmh: number | null | undefined): string {
  const sec = speedToPaceSec(speedKmh);
  if (sec === null) return '—';
  const total = Math.round(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function speedToSplitStr(speedKmh: number | null | undefined, meters = 400): string {
  if (!speedKmh || speedKmh <= 0 || !isFinite(speedKmh)) return '—';
  const sec = Math.round((meters / (speedKmh / 3.6)));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function formatMMSS(sec: number | null | undefined): string {
  if (!sec || sec <= 0 || !isFinite(sec)) return '—';
  const t = Math.round(sec);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function formatDuration(totalSec: number | null | undefined): string {
  if (!totalSec || totalSec <= 0 || !isFinite(totalSec)) return '—';
  const t = Math.round(totalSec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function parseMMSS(val: string): number | null {
  const parts = String(val || '').trim().split(':');
  if (parts.length !== 2) return null;
  const m = parseInt(parts[0], 10);
  const s = parseInt(parts[1], 10);
  if (!isFinite(m) || !isFinite(s) || m < 20 || m > 95 || s < 0 || s >= 60) return null;
  return m + s / 60;
}

export function calcOptimalLaps(speedKmh: number, targetSec = 300): number {
  if (!speedKmh || speedKmh <= 0) return 3;
  const secPerLap = 1440 / speedKmh; // 400 m / (speed / 3.6)
  const candidates: Array<{ laps: number; dur: number; inBand: boolean; err: number }> = [];
  for (let laps = 1; laps <= 8; laps++) {
    const dur = laps * secPerLap;
    const inBand = dur >= 240 && dur <= 360;
    const err = Math.abs(dur - targetSec) + (inBand ? 0 : 1000);
    candidates.push({ laps, dur, inBand, err });
  }
  candidates.sort((a, b) => a.err - b.err);
  return candidates[0].laps;
}

export function getStepPlannedSec(st: Pick<StepPoint, 'speed' | 'laps'>): number {
  if (!st.speed || st.speed <= 0) return 300;
  const laps = st.laps && st.laps > 0 ? st.laps : calcOptimalLaps(st.speed, 300);
  return Math.round((laps * 1440) / st.speed);
}

export function generateStepProtocol(
  pb10k: string,
  nSteps = 8,
  targetStageMin = 5,
  overrideStart?: number,
  overrideInc?: number
): {
  v10k: number;
  startSpeed: number;
  incSpeed: number;
  steps: StepPoint[];
  summary: string;
} {
  const mins = parseMMSS(pb10k) ?? 38;
  const v10k = 600 / mins;
  const autoStart = Math.round(v10k * 0.65 * 2) / 2;
  const endTarget = v10k * 1.04;
  const count = Math.max(5, Math.min(10, Math.round(nSteps || 8)));
  const autoInc = Math.max(0.5, Math.round(((endTarget - autoStart) / (count - 1)) * 10) / 10);

  const startSpeed = overrideStart && isFinite(overrideStart) && overrideStart >= 6 ? overrideStart : autoStart;
  const incSpeed = overrideInc && isFinite(overrideInc) && overrideInc >= 0.3 ? overrideInc : autoInc;
  const targetSec = Math.round((targetStageMin || 5) * 60);

  const steps: StepPoint[] = [];
  for (let i = 0; i < count; i++) {
    const spd = Math.round((startSpeed + i * incSpeed) * 10) / 10;
    const laps = calcOptimalLaps(spd, targetSec);
    steps.push({
      speed: spd,
      laps,
      hr: '',
      la: '',
      rpe: '',
      completed: true,
      ignore: false,
      actualSec: Math.round((laps * 1440) / spd),
    });
  }

  const durs = steps.map((s) => getStepPlannedSec(s));
  const minLaps = Math.min(...steps.map((s) => s.laps));
  const maxLaps = Math.max(...steps.map((s) => s.laps));
  const endSpd = steps[steps.length - 1].speed;
  const summary = `10 km = ${v10k.toFixed(2)} km/u (${speedToPaceStr(v10k)}/km) → ${count} stappen van ${startSpeed.toFixed(1)} (${speedToPaceStr(startSpeed)}) tot ${endSpd.toFixed(1)} km/u (${speedToPaceStr(endSpd)}), +${incSpeed.toFixed(1)} km/u/stap · ${minLaps}–${maxLaps} ronden (${minLaps * 400}–${maxLaps * 400} m) · duur ${formatMMSS(Math.min(...durs))}–${formatMMSS(Math.max(...durs))}.`;

  return { v10k, startSpeed, incSpeed, steps, summary };
}

export function weeksSince(isoDate: string): number | null {
  if (!isoDate) return null;
  const t = Date.parse(isoDate);
  if (!isFinite(t)) return null;
  const diffDays = (Date.now() - t) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.floor(diffDays / 7));
}

/** Parses "5:01", "05:01", or plain seconds "301" into integer seconds. */
export function parseTimeToSec(raw: string): number | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.includes(':')) {
    const parts = s.split(':');
    if (parts.length !== 2) return null;
    const m = parseInt(parts[0], 10);
    const sec = parseInt(parts[1], 10);
    if (!isFinite(m) || !isFinite(sec) || m < 0 || sec < 0 || sec >= 60) return null;
    const total = m * 60 + sec;
    return total > 0 ? total : null;
  }
  const n = Number(s);
  return isFinite(n) && n > 0 ? Math.round(n) : null;
}

/** Builds cumulative pacing checkpoints (200 m, 400 m, 800 m, ..., total) for a 400 m-lap stage. */
export function buildCumulativeSplits(speedKmh: number, laps: number): Array<{ meters: number; label: string; timeStr: string; sec: number }> {
  if (!speedKmh || speedKmh <= 0 || !laps || laps <= 0) return [];
  const totalMeters = laps * 400;
  const marks: number[] = [200];
  for (let m = 400; m <= totalMeters; m += 400) marks.push(m);
  return marks.map((meters) => {
    const sec = Math.round(meters / (speedKmh / 3.6));
    return {
      meters,
      label: meters >= 1000 ? `${(meters / 1000).toFixed(meters % 1000 === 0 ? 0 : 1)} km` : `${meters} m`,
      timeStr: formatMMSS(sec),
      sec,
    };
  });
}

/** Computes actual vs planned speed for a stage (handles measured run times & incomplete stages). */
export function getEffectiveStepSpeed(
  step: StepPoint,
  prevPlannedSpeed?: number
): { speed: number; plannedSpeed: number; deviationPct: number; isMeasured: boolean; isPartial: boolean } {
  const plannedSpeed = Number(step.speed);
  const laps = step.laps > 0 ? step.laps : 3;
  const plannedSec = getStepPlannedSec(step);
  const measured = step.measuredSec !== '' && step.measuredSec !== undefined ? Number(step.measuredSec) : NaN;

  if (!isFinite(plannedSpeed) || plannedSpeed <= 0) {
    return { speed: 0, plannedSpeed: 0, deviationPct: 0, isMeasured: false, isPartial: false };
  }

  if (!step.completed) {
    const elapsed = isFinite(measured) && measured > 0 ? measured : step.actualSec;
    if (prevPlannedSpeed !== undefined && isFinite(prevPlannedSpeed) && elapsed > 0 && plannedSec > 0 && elapsed < plannedSec) {
      const partialSpd = prevPlannedSpeed + (plannedSpeed - prevPlannedSpeed) * (elapsed / plannedSec);
      return { speed: partialSpd, plannedSpeed, deviationPct: 0, isMeasured: true, isPartial: true };
    }
  }

  if (isFinite(measured) && measured > 0) {
    const actualSpeed = (laps * 1440) / measured;
    const deviationPct = ((actualSpeed - plannedSpeed) / plannedSpeed) * 100;
    return { speed: actualSpeed, plannedSpeed, deviationPct, isMeasured: true, isPartial: false };
  }

  return { speed: plannedSpeed, plannedSpeed, deviationPct: 0, isMeasured: false, isPartial: false };
}

export const PREP_CHECKLIST_ITEMS = [
  'Geen zware of anaerobe training in de laatste 48 uur',
  'Normaal koolhydraatrijk gegeten (24–48 u vooraf)',
  'Laatste maaltijd 2–3 u vooraf; laatste 60–90 min enkel water',
  'Geen cafeïne (3–6 u vooraf) & geen alcohol (24 u vooraf)',
  'Geen ziekte, koorts of acute hamstring-/kuitklachten',
  'Medische check (geen bètablokkers of nieuwe supplementen)',
  'Hartslag-borstband natgemaakt & vaste loopschoenen mee',
  'Lactaatmeter op werktemperatuur (> 10 °C; handwarmers bij kou)',
];

export const DEFAULT_STOP_RULES = {
  laWarn: 4.5,
  laHard: 6.5,
  deltaJump: 2.0,
  rpeHard: 17,
};

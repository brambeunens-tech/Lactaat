import { useCallback, useEffect, useRef, useState } from 'react';
import type { TimerSoundMode } from '../types/lab';
import { playBeep } from './useWakeLock';

export type TrackTimerPhase =
  | 'idle'
  | 'step'
  | 'rest'
  | 'jog15'
  | 'sit5'
  | 'sprintCountdown'
  | 'sprint'
  | 'postSprint';

export interface TrackTimerState {
  phase: TrackTimerPhase;
  stepIdx: number;
  label: string;
  targetSec: number;
  elapsedMs: number;
  running: boolean;
  soundMode: TimerSoundMode;
  splitMarksSec: number[]; // cumulative 200 m / 400 m split checkpoints (for 'splits' sound mode)
  autoAdvanceToPostSprint: boolean;
}

const SAMPLE_MINUTES = [1, 3, 5, 7, 9, 11];

/**
 * Persistent, timestamp-driven (Date.now) timer engine kept at the App root so
 * timers NEVER drift, pause, or reset when switching between tabs on the track.
 */
export function useTrackTimers() {
  const [phase, setPhase] = useState<TrackTimerPhase>('idle');
  const [stepIdx, setStepIdx] = useState(0);
  const [label, setLabel] = useState('Stap 1 klaar');
  const [targetSec, setTargetSec] = useState(300);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [soundMode, setSoundMode] = useState<TimerSoundMode>('splits');
  const [splitMarksSec, setSplitMarksSec] = useState<number[]>([]);
  const [autoAdvanceToPostSprint, setAutoAdvanceToPostSprint] = useState(true);

  // Anchor refs for drift-free timing
  const startedAtRef = useRef<number | null>(null);
  const baseElapsedRef = useRef<number>(0);
  const firedRef = useRef<Set<string>>(new Set());
  const nextSprintSecRef = useRef<number>(15);
  const stateRef = useRef({ phase, targetSec, soundMode, splitMarksSec, autoAdvanceToPostSprint, stepIdx });

  useEffect(() => {
    stateRef.current = { phase, targetSec, soundMode, splitMarksSec, autoAdvanceToPostSprint, stepIdx };
  }, [phase, targetSec, soundMode, splitMarksSec, autoAdvanceToPostSprint, stepIdx]);

  const startPhase = useCallback(
    (
      nextPhase: TrackTimerPhase,
      nextLabel: string,
      nextTargetSec: number,
      opts?: {
        stepIdx?: number;
        splitMarksSec?: number[];
        autoStart?: boolean;
        autoAdvanceToPostSprint?: boolean;
        nextSprintSec?: number;
      }
    ) => {
      firedRef.current = new Set();
      baseElapsedRef.current = 0;
      if (opts?.nextSprintSec !== undefined) nextSprintSecRef.current = opts.nextSprintSec;
      setPhase(nextPhase);
      setLabel(nextLabel);
      setTargetSec(Math.max(0, nextTargetSec));
      setElapsedMs(0);
      if (opts?.stepIdx !== undefined) setStepIdx(opts.stepIdx);
      setSplitMarksSec(opts?.splitMarksSec ?? []);
      if (opts?.autoAdvanceToPostSprint !== undefined) {
        setAutoAdvanceToPostSprint(opts.autoAdvanceToPostSprint);
      }
      if (opts?.autoStart) {
        startedAtRef.current = Date.now();
        setRunning(true);
      } else {
        startedAtRef.current = null;
        setRunning(false);
      }
    },
    []
  );

  const toggle = useCallback(() => {
    setRunning((prev) => {
      if (prev) {
        if (startedAtRef.current !== null) {
          baseElapsedRef.current += Date.now() - startedAtRef.current;
        }
        startedAtRef.current = null;
        return false;
      }
      if (phase === 'idle') {
        setPhase('step');
      }
      startedAtRef.current = Date.now();
      return true;
    });
  }, [phase]);

  const reset = useCallback(() => {
    startedAtRef.current = null;
    baseElapsedRef.current = 0;
    firedRef.current = new Set();
    setElapsedMs(0);
    setRunning(false);
  }, []);

  const getCurrentElapsedSec = useCallback((): number => {
    const ms = running && startedAtRef.current !== null
      ? baseElapsedRef.current + (Date.now() - startedAtRef.current)
      : baseElapsedRef.current;
    return Math.max(0, Math.round(ms / 1000));
  }, [running]);

  useEffect(() => {
    if (!running) return;

    const id = window.setInterval(() => {
      const now = Date.now();
      const totalMs = startedAtRef.current !== null ? baseElapsedRef.current + (now - startedAtRef.current) : baseElapsedRef.current;
      const totalSec = Math.floor(totalMs / 1000);
      setElapsedMs(totalMs);

      const { phase: curPhase, targetSec: curTarget, soundMode: curSound, splitMarksSec: marks, autoAdvanceToPostSprint: autoPost } = stateRef.current;
      const beep = (freq: number, dur: number) => {
        if (curSound !== 'off') playBeep(freq, dur);
      };

      // Post-sprint sample clock counts UP and alerts at +1, +3, +5, +7, +9, +11 min
      if (curPhase === 'postSprint') {
        for (const m of SAMPLE_MINUTES) {
          const markSec = m * 60;
          const key = `post-${markSec}`;
          if (totalSec >= markSec && !firedRef.current.has(key)) {
            firedRef.current.add(key);
            beep(980, 0.28);
          }
        }
        return;
      }

      // Countdown-based phases
      const remSec = curTarget - totalSec;

      // Split beeps (200 m / 400 m) only during step phase when soundMode === 'splits'
      if (curPhase === 'step' && curSound === 'splits' && marks.length > 0) {
        for (const mSec of marks) {
          if (mSec >= curTarget - 2) continue; // skip final finish mark (handled by finish beep)
          const key = `split-${mSec}`;
          if (totalSec >= mSec && !firedRef.current.has(key)) {
            firedRef.current.add(key);
            beep(560, 0.11);
          }
        }
      }

      // 3-2-1-GO countdown before VLamax sprint
      if (curPhase === 'sprintCountdown') {
        if (remSec <= 3 && remSec >= 1) {
          const k = `cd-${remSec}`;
          if (!firedRef.current.has(k)) {
            firedRef.current.add(k);
            beep(720, 0.12);
          }
        }
        if (remSec <= 0) {
          beep(1180, 0.36);
          const sprintDur = Math.max(5, nextSprintSecRef.current || 15);
          firedRef.current = new Set();
          baseElapsedRef.current = 0;
          startedAtRef.current = Date.now();
          setPhase('sprint');
          setTargetSec(sprintDur);
          setLabel(`V̇Lamax all-out sprint (${sprintDur} s) → daarna prikklok`);
          setElapsedMs(0);
        }
        return;
      }

      // Standard 10 s warning on step, rest, jog15, sit5
      if (curPhase !== 'sprint' && curTarget >= 25 && remSec === 10) {
        const k = `warn10`;
        if (!firedRef.current.has(k)) {
          firedRef.current.add(k);
          beep(660, 0.13);
        }
      }

      // Sprint finish -> optionally auto-transition straight into post-sprint sample clock!
      if (curPhase === 'sprint' && remSec <= 0) {
        beep(1140, 0.4);
        if (autoPost) {
          firedRef.current = new Set();
          baseElapsedRef.current = 0;
          startedAtRef.current = Date.now();
          setPhase('postSprint');
          setLabel('Post-sprint prikklok (+1 / +3 / +5 / +7 / +9 / +11 min)');
          setTargetSec(660);
          setElapsedMs(0);
        } else {
          startedAtRef.current = null;
          baseElapsedRef.current = curTarget * 1000;
          setElapsedMs(curTarget * 1000);
          setRunning(false);
        }
        return;
      }

      // General countdown completion: stop cleanly at 0 (for step, rest, jog15, sit5)
      if (remSec <= 0 && !firedRef.current.has('done')) {
        firedRef.current.add('done');
        beep(1040, 0.36);
        if (curPhase !== 'step') {
          // Stop rest/jog/sit cleanly at 0
          startedAtRef.current = null;
          baseElapsedRef.current = curTarget * 1000;
          setElapsedMs(curTarget * 1000);
          setRunning(false);
        }
      }
    }, 150);

    return () => window.clearInterval(id);
  }, [running]);

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const remainingSec = phase === 'postSprint' ? 0 : Math.max(0, targetSec - elapsedSec);
  const overtimeSec = phase !== 'postSprint' && targetSec > 0 && elapsedSec > targetSec ? elapsedSec - targetSec : 0;

  return {
    phase,
    stepIdx,
    label,
    targetSec,
    elapsedMs,
    elapsedSec,
    remainingSec,
    overtimeSec,
    running,
    soundMode,
    splitMarksSec,
    setSoundMode,
    setStepIdx,
    startPhase,
    toggle,
    reset,
    getCurrentElapsedSec,
  };
}

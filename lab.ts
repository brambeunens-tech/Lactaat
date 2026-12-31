export type Sex = 'M' | 'V';
export type TargetDistance = 'mid' | '5k' | '10k' | 'hm' | 'm' | 'all';
export type ShoeType = 'Trainer' | 'Carbon / superschoen' | 'Wedstrijdschoen' | 'Spikes';
export type PunctureSite = 'Oorlel' | 'Vinger';
export type TAlacMode = 'auto' | 'heck' | 'zero' | 'manual';
export type LT1Method = 'bsln03' | 'bsln04' | 'bsln05' | 'loglog' | 'ltratio' | 'obla2';
export type LT2Method = 'moddmax' | 'logpoly' | 'logexp' | 'dmax' | 'obla4' | 'bsln15';
export type FitType = 'poly3' | 'exp';
export type ZoneModel = 'modelc' | 'oly5';
export type AppTab = 'athletes' | 'prep' | 'step' | 'vlamax' | 'analysis' | 'metabolism' | 'settings';

export type TimerSoundMode = 'off' | 'basic' | 'splits';

export interface StopRuleConfig {
  laWarn: number;
  laHard: number;
  deltaJump: number;
  rpeHard: number;
}

export interface StepPoint {
  speed: number;
  laps: number;
  hr: number | '';
  la: number | '';
  rpe: number | '';
  completed: boolean;
  ignore: boolean;
  actualSec: number;
  measuredSec?: number | ''; // explicitly recorded elapsed run time (mm:ss -> sec)
  note?: string; // e.g., "tegenwind laatste 200 m", "2e prik"
}

export interface VLamaxData {
  laPre: number | '';
  tSprint: number;
  distSprint: number;
  tAlacMode: TAlacMode;
  tAlacManual: number;
  samples: Record<number, number | ''>; // minutes 1, 3, 5, 7, 9, 11
  sampledAtSec?: Record<number, number>; // exact elapsed sec post-sprint when drawn
}

export interface Athlete {
  id: string;
  name: string;
  sex: Sex;
  age: number;
  weightKg: number;
  bodyFatPct?: number;
  hrMax: number;
  targetDistance: TargetDistance;
  pb10k: string; // mm:ss
  defaultShoes: string;
  defaultShoeType: ShoeType;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LabTest {
  id: string;
  athleteId: string;
  date: string; // YYYY-MM-DD
  testTime?: string; // HH:MM (for 1-page Prep & Protocol PDF)
  meter: string;
  site: PunctureSite;
  shoes: string;
  shoeType: ShoeType;
  environment: string;
  restLa: number | '';
  targetStageMin: number; // 4.5 | 5 | 5.5
  restSec: number; // 45 | 60
  checklist?: boolean[]; // persisted per test
  stopRules?: StopRuleConfig;
  steps: StepPoint[];
  vlamax: VLamaxData;
  lt1Method: LT1Method;
  lt2Method: LT2Method;
  fitType: FitType;
  showChord: boolean;
  overrideLt1: number;
  overrideLt2: number;
  refSpeed: number;
  zoneModel: ZoneModel;
  // Metabolic / INSCYD model settings
  runningEconomy: number; // mL/kg/km (default 195)
  manualVo2max: number | ''; // optional lab-measured override
  fuelRacePreset: '10k' | 'hm' | 'm' | 'custom';
  fuelCustomKm: number;
  fuelCustomSpeed: number | '';
  fuelCarbLoaded: boolean;
  fuelGelGrams: number;
  coachNotes: string;
  updatedAt: string;
}

export interface MethodResult {
  key: string;
  label: string;
  type: 'LT1' | 'LT2' | 'LT1 / Ref' | 'LT2 / Ref';
  speed: number | null;
  lactate: number | null;
  hr: number | null;
  chord?: { x1: number; y1: number; x2: number; y2: number };
}

export interface DataPoint {
  x: number;
  y: number;
  idx: number;
  rpe: number | null;
}

export interface HRPoint {
  x: number;
  hr: number;
  rpe: number | null;
}

export interface QualityAlert {
  level: 'warn' | 'info' | 'ok';
  message: string;
}

export interface VLamaxAnalysis {
  vlamax: number | null;
  laPre: number | null;
  laPeak: number | null;
  peakMin: number | null;
  deltaLa: number | null;
  tAlac: number;
  tSprint: number;
  vSprintKmh: number | null;
  samples: Array<{ min: number; la: number }>;
  category: { short: string; tone: 'emerald' | 'sky' | 'amber' | 'rose'; advice: string } | null;
  peakWarning: string | null;
}

export interface LactateAnalysis {
  valid: boolean;
  pts: DataPoint[];
  ignoredPts: DataPoint[];
  hrPts: HRPoint[];
  xMin: number;
  xMax: number;
  minLa: number;
  poly3: (x: number) => number;
  expFn: (x: number) => number;
  activeFn: (x: number) => number;
  methods: Record<string, MethodResult>;
  lt1Speed: number | null;
  lt1HR: number | null;
  lt1La: number | null;
  lt1Label: string;
  lt2Speed: number | null;
  lt2HR: number | null;
  lt2La: number | null;
  lt2Label: string;
  activeChord?: { x1: number; y1: number; x2: number; y2: number };
  v2: number | null;
  v4: number | null;
  hf2: number | null;
  hf4: number | null;
  v2v4Ratio: number | null;
  hf2hf4Ratio: number | null;
  hrAtRef: number | null;
  laAtRef: number | null;
  beatsPerKmRef: number | null;
  vlamax: VLamaxAnalysis;
  alerts: QualityAlert[];
}

export interface MetabolicPoint {
  speed: number;
  vo2ss: number;       // mL/kg/min
  pctVo2max: number;   // %
  vLass: number;       // mmol/L/min (production)
  vLaoxMax: number;    // mmol/L/min (max clearance)
  netLactate: number;  // mmol/L/min
  fatOxGh: number;     // g/h
  fatOxGmin: number;   // g/min
  carbOxGh: number;    // g/h
  kcalPerH: number;
  pctFat: number;      // 0..100
  pctCarb: number;     // 0..100
}

export interface MetabolicProfile {
  valid: boolean;
  vo2max: number;         // mL/kg/min
  vo2maxSource: 'calibrated' | 'manual' | 'estimated';
  vlamaxUsed: number;     // mmol/L/s
  vlamaxIsEstimated: boolean;
  runningEconomy: number; // mL/kg/km
  mlssSpeed: number;      // km/h
  fuAtLt1Pct: number | null;
  fuAtLt2Pct: number;
  fatMax: {
    speed: number;
    fatOxGh: number;
    fatOxGmin: number;
    carbOxGh: number;
    pctVo2max: number;
    hr: number | null;
  };
  carbMax90Speed: number | null; // km/h where CHO reaches 90 g/h
  curve: MetabolicPoint[];
  atLt1: MetabolicPoint | null;
  atLt2: MetabolicPoint;
}

export interface WhatIfResult {
  simVo2max: number;
  simVlamax: number;
  simEconomy: number;
  simMlssSpeed: number;
  deltaMlssSpeed: number;
  deltaMlssPaceSec: number; // negative = faster
  simFuPct: number;
  simFatMaxGh: number;
  simMarathonCarbGh: number;
  baseMarathonCarbGh: number;
}

export interface RaceFuelPlan {
  label: string;
  distanceKm: number;
  speedKmh: number;
  durationSec: number;
  durationHours: number;
  carbOxGh: number;
  fatOxGh: number;
  kcalPerH: number;
  totalCarbGrams: number;
  totalKcal: number;
  usableGlycogenGrams: number;
  carbDeficitGrams: number;
  recommendedIntakeGh: number;
  gelSizeGrams: number;
  gelsTotal: number;
  gelIntervalMin: number | null;
  bonkKmWithoutFuel: number | null;
  bonkRisk: 'low' | 'moderate' | 'high';
  strategyNote: string;
}

export interface ZoneItem {
  code: string;
  name: string;
  color: string;
  lo: number | null;
  hi: number;
  useHR: boolean;
  desc: string;
  physio: string;
  why: string;
  feel: string;
  workouts: string;
  pitfall: string;
  paceStr: string;
  spdStr: string;
  split400Str: string;
  split200Str: string;
  hrStr: string;
}

export interface CoachBranding {
  practiceName: string;
  coachName: string;
  accentColor: string;
  logoDataUrl: string; // base64 PNG/SVG uploaded by coach
  contactLine: string;
}

export interface SupabaseSyncConfig {
  url: string;
  anonKey: string;
  email: string;
  lastSyncedAt: string | null;
}

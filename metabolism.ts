/**
 * INSCYD-stijl Metabolisch Simulatiemodel voor hardlopen
 * Gebaseerd op Mader & Heck (1986), Mader (2003), Hauser et al. (2014),
 * Ji, Sommer & Bloch (Medicina 2021) en Péronnet & Massicotte (1991) stoichiometrie.
 */

import type {
  Athlete,
  LabTest,
  LactateAnalysis,
  MetabolicPoint,
  MetabolicProfile,
  RaceFuelPlan,
  WhatIfResult,
} from '../types/lab';
import { interpolateHR } from './lactate';
import { speedToPaceSec } from './format';

const KS1 = 0.0631;   // 50%-activatieconstante oxidatieve fosforylatie (Mader / Hauser 2014)
const KS2 = 1.331;    // 50%-activatieconstante glycolyse (Mader / Hauser 2014)
const CEL = 0.02049;  // mmol lactaat geoxideerd per mL O2 (Hauser 2014 / Ji 2021)
const VOL_LA = 0.40;  // L H2O/kg lactaat-distributievolume (Hauser 2014)
const VO2_REST = 3.5; // mL/kg/min rust-zuurstofopname

/** Steady-state zuurstofvraag (mL/kg/min) als functie van loopsnelheid (km/u) en loopeconomie (mL/kg/km) */
export function vo2Demand(speedKmh: number, economyMlKgKm = 195): number {
  return VO2_REST + (speedKmh * economyMlKgKm) / 60;
}

/** Bruto lactaatproductie vLa_ss (mmol/L/min) volgens Hill-kinetiek (Mader 1986/2003, Hauser 2014, Ji 2021) */
export function lactateFormationRate(vo2ss: number, vo2max: number, vlamax: number): number {
  if (vo2ss <= 0) return 0;
  if (vo2ss >= vo2max * 0.999) return 60 * vlamax;
  const adpTerm = (vo2max - vo2ss) / (KS1 * vo2ss);
  return (60 * vlamax) / (1 + KS2 * Math.pow(adpTerm, 1.5));
}

/** Maximale lactaatoxidatie / -klaring vLa_ox,max (mmol/L/min) */
export function maxLactateOxidationRate(vo2ss: number): number {
  return (CEL / VOL_LA) * vo2ss;
}

/** Kalibreert VO2max (mL/kg/min) exact op gemeten MLSS/LT2-snelheid en VLamax */
export function solveVo2maxFromMlss(vLt2: number, vlamax: number, economy = 195): number {
  const vo2Lt2 = vo2Demand(vLt2, economy);
  let lo = vo2Lt2 * 1.03;
  let hi = vo2Lt2 * 1.75;
  for (let i = 0; i < 64; i++) {
    const mid = 0.5 * (lo + hi);
    if (lactateFormationRate(vo2Lt2, mid, vlamax) > maxLactateOxidationRate(vo2Lt2)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/** Berekent de MLSS-snelheid (km/u) waarbij vLa_ss = vLa_ox,max */
export function solveMlssSpeed(vo2max: number, vlamax: number, economy = 195): number {
  let lo = 6.0;
  let hi = 26.0;
  for (let i = 0; i < 64; i++) {
    const mid = 0.5 * (lo + hi);
    const vo2 = vo2Demand(mid, economy);
    if (vo2 >= vo2max * 0.995 || lactateFormationRate(vo2, vo2max, vlamax) > maxLactateOxidationRate(vo2)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/** Berekent het volledige substraat- en lactaatpunt bij één loopsnelheid */
export function evaluateMetabolicPoint(
  speed: number,
  vo2max: number,
  vlamax: number,
  weightKg: number,
  economy = 195
): MetabolicPoint {
  const vo2ss = Math.min(vo2max * 0.995, vo2Demand(speed, economy));
  const pctVo2max = (vo2ss / vo2max) * 100;
  const vLass = lactateFormationRate(vo2ss, vo2max, vlamax);
  const vLaoxMax = maxLactateOxidationRate(vo2ss);
  const netLactate = vLass - vLaoxMax;

  // Mader pyruvaatdeficiet -> vetverbranding; met realistische basale CHO-onderlaag (~15% bij lage intensiteit)
  const pureChoFrac = vLaoxMax > 0 ? Math.min(1, vLass / vLaoxMax) : 1;
  const choFrac = Math.min(1, 0.15 + 0.85 * pureChoFrac);
  const fatFrac = Math.max(0, 1 - choFrac);

  // Energie- en substraatstoichiometrie (Péronnet & Massicotte 1991):
  // 1 g CHO/glycogeen ≈ 0.829 L O2 (4.18 kcal), 1 g vet ≈ 2.019 L O2 (9.46 kcal)
  const vo2LPerH = ((vo2ss * weightKg) / 1000) * 60;
  const kcalPerL = 4.686 + 0.361 * choFrac;
  const kcalPerH = vo2LPerH * kcalPerL;

  let carbOxGh = (vo2LPerH * choFrac) / 0.829;
  const fatOxGh = (vo2LPerH * fatFrac) / 2.019;

  // Boven MLSS: extra anaerobe glycolyse verbruikt aanvullend spierglycogeen
  if (netLactate > 0) {
    const excessLaMmolH = netLactate * VOL_LA * weightKg * 60;
    carbOxGh += excessLaMmolH * 0.5 * 0.16214;
  }

  return {
    speed,
    vo2ss,
    pctVo2max,
    vLass,
    vLaoxMax,
    netLactate,
    fatOxGh,
    fatOxGmin: fatOxGh / 60,
    carbOxGh,
    kcalPerH,
    pctFat: fatFrac * 100,
    pctCarb: choFrac * 100,
  };
}

export function computeMetabolicProfile(
  test: LabTest,
  athlete: Athlete,
  analysis: LactateAnalysis
): MetabolicProfile {
  const economy = Math.max(165, Math.min(240, test.runningEconomy || 195));
  const weightKg = Math.max(40, athlete.weightKg || 70);
  const vlamaxMeasured = analysis.vlamax.vlamax;
  const vlamaxUsed = vlamaxMeasured !== null && vlamaxMeasured >= 0.12 ? vlamaxMeasured : 0.45;
  const vlamaxIsEstimated = vlamaxMeasured === null || vlamaxMeasured < 0.12;

  const lt2Speed = analysis.lt2Speed;
  if (!analysis.valid || !lt2Speed) {
    const dummyPt = evaluateMetabolicPoint(12, 58, vlamaxUsed, weightKg, economy);
    return {
      valid: false,
      vo2max: 58,
      vo2maxSource: 'estimated',
      vlamaxUsed,
      vlamaxIsEstimated,
      runningEconomy: economy,
      mlssSpeed: 12,
      fuAtLt1Pct: null,
      fuAtLt2Pct: 80,
      fatMax: { speed: 10.5, fatOxGh: 38, fatOxGmin: 0.63, carbOxGh: 65, pctVo2max: 60, hr: null },
      carbMax90Speed: null,
      curve: [],
      atLt1: null,
      atLt2: dummyPt,
    };
  }

  const manualVo2 = test.manualVo2max !== '' && isFinite(Number(test.manualVo2max)) && Number(test.manualVo2max) >= 30
    ? Number(test.manualVo2max)
    : null;

  const vo2max = manualVo2 ?? solveVo2maxFromMlss(lt2Speed, vlamaxUsed, economy);
  const vo2maxSource: MetabolicProfile['vo2maxSource'] = manualVo2 ? 'manual' : 'calibrated';
  const mlssSpeed = manualVo2 ? solveMlssSpeed(vo2max, vlamaxUsed, economy) : lt2Speed;

  const minSpd = Math.max(7.5, Math.floor((Math.min(analysis.xMin, mlssSpeed * 0.62) - 1) * 2) / 2);
  const maxSpd = Math.min(23.5, Math.ceil((Math.max(analysis.xMax, mlssSpeed * 1.15) + 0.5) * 2) / 2);

  const curve: MetabolicPoint[] = [];
  for (let s = minSpd; s <= maxSpd + 0.001; s += 0.25) {
    curve.push(evaluateMetabolicPoint(Math.round(s * 100) / 100, vo2max, vlamaxUsed, weightKg, economy));
  }

  // Exact FatMax (0.05 km/u resolutie)
  let bestFat = evaluateMetabolicPoint(minSpd, vo2max, vlamaxUsed, weightKg, economy);
  for (let s = Math.max(7.0, minSpd - 1); s <= mlssSpeed; s += 0.05) {
    const pt = evaluateMetabolicPoint(s, vo2max, vlamaxUsed, weightKg, economy);
    if (pt.fatOxGh > bestFat.fatOxGh) bestFat = pt;
  }

  // CarbMax (snelheid waarop koolhydraatverbranding = 90 g/u bereikt)
  let carbMax90Speed: number | null = null;
  for (let i = 0; i < curve.length - 1; i++) {
    if (curve[i].carbOxGh <= 90 && curve[i + 1].carbOxGh >= 90) {
      const f = (90 - curve[i].carbOxGh) / (curve[i + 1].carbOxGh - curve[i].carbOxGh || 1);
      carbMax90Speed = curve[i].speed + f * (curve[i + 1].speed - curve[i].speed);
      break;
    }
  }

  const atLt1 = analysis.lt1Speed ? evaluateMetabolicPoint(analysis.lt1Speed, vo2max, vlamaxUsed, weightKg, economy) : null;
  const atLt2 = evaluateMetabolicPoint(mlssSpeed, vo2max, vlamaxUsed, weightKg, economy);

  return {
    valid: true,
    vo2max,
    vo2maxSource,
    vlamaxUsed,
    vlamaxIsEstimated,
    runningEconomy: economy,
    mlssSpeed,
    fuAtLt1Pct: atLt1 ? atLt1.pctVo2max : null,
    fuAtLt2Pct: atLt2.pctVo2max,
    fatMax: {
      speed: bestFat.speed,
      fatOxGh: bestFat.fatOxGh,
      fatOxGmin: bestFat.fatOxGmin,
      carbOxGh: bestFat.carbOxGh,
      pctVo2max: bestFat.pctVo2max,
      hr: interpolateHR(analysis.hrPts, bestFat.speed, athlete.hrMax),
    },
    carbMax90Speed,
    curve,
    atLt1,
    atLt2,
  };
}

export function simulateWhatIf(
  profile: MetabolicProfile,
  weightKg: number,
  deltaVo2Pct: number,
  deltaVlamax: number,
  deltaEconomy: number
): WhatIfResult {
  const simVo2max = Math.max(35, profile.vo2max * (1 + deltaVo2Pct / 100));
  const simVlamax = Math.max(0.18, Math.min(1.1, profile.vlamaxUsed + deltaVlamax));
  const simEconomy = Math.max(165, Math.min(235, profile.runningEconomy + deltaEconomy));

  const simMlssSpeed = solveMlssSpeed(simVo2max, simVlamax, simEconomy);
  const deltaMlssSpeed = simMlssSpeed - profile.mlssSpeed;
  const basePaceSec = speedToPaceSec(profile.mlssSpeed) ?? 240;
  const simPaceSec = speedToPaceSec(simMlssSpeed) ?? 240;
  const deltaMlssPaceSec = simPaceSec - basePaceSec;
  const simFuPct = (vo2Demand(simMlssSpeed, simEconomy) / simVo2max) * 100;

  let simBestFat = 0;
  for (let s = 7.5; s <= simMlssSpeed; s += 0.1) {
    const f = evaluateMetabolicPoint(s, simVo2max, simVlamax, weightKg, simEconomy).fatOxGh;
    if (f > simBestFat) simBestFat = f;
  }

  // Marathon pace referentie (91.5% van basis MLSS) zodat je de directe besparing in g/u ziet op HETZELFDE tempo
  const marRefSpeed = profile.mlssSpeed * 0.915;
  const baseMarathonCarbGh = evaluateMetabolicPoint(marRefSpeed, profile.vo2max, profile.vlamaxUsed, weightKg, profile.runningEconomy).carbOxGh;
  const simMarathonCarbGh = evaluateMetabolicPoint(marRefSpeed, simVo2max, simVlamax, weightKg, simEconomy).carbOxGh;

  return {
    simVo2max,
    simVlamax,
    simEconomy,
    simMlssSpeed,
    deltaMlssSpeed,
    deltaMlssPaceSec,
    simFuPct,
    simFatMaxGh: simBestFat,
    simMarathonCarbGh,
    baseMarathonCarbGh,
  };
}

export function computeRaceFuelPlan(
  profile: MetabolicProfile,
  analysis: LactateAnalysis,
  athlete: Athlete,
  preset: '10k' | 'hm' | 'm' | 'custom',
  customKm: number,
  customSpeed: number | '',
  carbLoaded: boolean,
  gelSizeGrams: number
): RaceFuelPlan {
  const lt1 = analysis.lt1Speed ?? profile.mlssSpeed * 0.88;
  const lt2 = profile.mlssSpeed;

  const presets: Record<'10k' | 'hm' | 'm', { label: string; km: number; speed: number }> = {
    '10k': { label: '10 km', km: 10, speed: lt2 * 1.02 },
    hm: { label: 'Halve marathon', km: 21.0975, speed: lt2 * 0.965 },
    m: { label: 'Marathon', km: 42.195, speed: lt1 + 0.25 * (lt2 - lt1) },
  };

  const label = preset === 'custom' ? `Eigen race (${customKm} km)` : presets[preset].label;
  const distanceKm = preset === 'custom' ? Math.max(3, customKm || 30) : presets[preset].km;
  const defaultSpeed = preset === 'custom' ? lt1 + 0.25 * (lt2 - lt1) : presets[preset].speed;
  const speedKmh =
    customSpeed !== '' && isFinite(Number(customSpeed)) && Number(customSpeed) >= 6
      ? Number(customSpeed)
      : defaultSpeed;

  const durationHours = distanceKm / speedKmh;
  const durationSec = durationHours * 3600;
  const weightKg = Math.max(40, athlete.weightKg || 70);

  const pt = evaluateMetabolicPoint(speedKmh, profile.vo2max, profile.vlamaxUsed, weightKg, profile.runningEconomy);
  const totalCarbGrams = pt.carbOxGh * durationHours;
  const totalKcal = pt.kcalPerH * durationHours;

  // Bruikbare endogene glycogeenvoorraad (actieve beenspieren + lever, Burke et al. / Jeukendrup 2014):
  // Goed gestapeld (carb-loaded): ~6.2 g/kg bruikbaar voor bonk; normaal: ~4.7 g/kg
  const usableGlycogenGrams = Math.round(weightKg * (carbLoaded ? 6.2 : 4.7));
  // Veiligheidsmarge (~60 g) om hypoglykemie / laatste 5 km verval te vermijden
  const effectiveReserve = Math.max(120, usableGlycogenGrams - 60);
  const carbDeficitGrams = Math.max(0, totalCarbGrams - effectiveReserve);

  // Exogene koolhydraat-oxidatie-efficiëntie ≈ 80% (Jeukendrup 2014)
  let recommendedIntakeGh = 0;
  if (durationHours < 0.85) {
    recommendedIntakeGh = 0;
  } else if (durationHours < 1.35) {
    recommendedIntakeGh = Math.min(60, Math.max(30, Math.round((carbDeficitGrams / durationHours / 0.8) / 5) * 5));
  } else {
    const rawNeed = carbDeficitGrams > 0 ? carbDeficitGrams / durationHours / 0.8 : 45;
    // Praktische darmopnamegrens: 60 g/u (glucose) tot 90–105 g/u (1:0.8 glucose:fructose hydrogel)
    recommendedIntakeGh = Math.min(100, Math.max(55, Math.round(rawNeed / 5) * 5));
  }

  const gelSz = Math.max(15, gelSizeGrams || 30);
  const gelsTotal = recommendedIntakeGh > 0 ? Math.max(1, Math.round((recommendedIntakeGh * durationHours) / gelSz)) : 0;
  const gelIntervalMin = gelsTotal > 0 ? Math.max(15, Math.round((durationHours * 60) / (gelsTotal + 0.5))) : null;

  // Zonder voeding: op welke km raakt bruikbare voorraad op?
  const hoursUntilEmpty = pt.carbOxGh > 0 ? usableGlycogenGrams / pt.carbOxGh : 99;
  const kmUntilEmpty = hoursUntilEmpty * speedKmh;
  const bonkKmWithoutFuel = kmUntilEmpty < distanceKm ? Math.round(kmUntilEmpty * 10) / 10 : null;

  let bonkRisk: RaceFuelPlan['bonkRisk'] = 'low';
  if (bonkKmWithoutFuel !== null && carbDeficitGrams > 140) bonkRisk = 'high';
  else if (bonkKmWithoutFuel !== null || carbDeficitGrams > 40) bonkRisk = 'moderate';

  const gelWord = gelsTotal === 1 ? 'gel' : 'gels';
  let strategyNote: string;
  if (durationHours < 0.85) {
    strategyNote = 'Wedstrijd korter dan 50 min: eigen glycogeenvoorraad volstaat volledig. Hooguit 1 kleine slok sportdrank of carb-rinse indien gewenst.';
  } else if (recommendedIntakeGh <= 60) {
    strategyNote = `Richt op ${recommendedIntakeGh} g/u (${gelsTotal} ${gelWord} van ${gelSz} g, elke ~${gelIntervalMin} min). Enkelvoudige glucose/maltodextrine volstaat; start al na 25–30 min.`;
  } else if (recommendedIntakeGh <= 85) {
    strategyNote = `Richt op ${recommendedIntakeGh} g/u (${gelsTotal} ${gelWord} van ${gelSz} g, elke ~${gelIntervalMin} min). Gebruik bij voorkeur 2:1 of 1:0,8 glucose:fructose-gels en oefen dit minstens 4× op lange duurlopen.`;
  } else {
    strategyNote = `Hoge koolhydraatbehoefte (${recommendedIntakeGh} g/u, ${gelsTotal} ${gelWord} van ${gelSz} g, elke ~${gelIntervalMin} min). Gebruik 1:0,8 hydrogel/drankmix, train de maag ('gut training') en overweeg om VLamax verder te verlagen.`;
  }

  return {
    label,
    distanceKm,
    speedKmh,
    durationSec,
    durationHours,
    carbOxGh: pt.carbOxGh,
    fatOxGh: pt.fatOxGh,
    kcalPerH: pt.kcalPerH,
    totalCarbGrams,
    totalKcal,
    usableGlycogenGrams,
    carbDeficitGrams,
    recommendedIntakeGh,
    gelSizeGrams: gelSz,
    gelsTotal,
    gelIntervalMin,
    bonkKmWithoutFuel,
    bonkRisk,
    strategyNote,
  };
}

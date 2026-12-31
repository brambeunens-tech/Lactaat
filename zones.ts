import type { Athlete, HRPoint, LactateAnalysis, MetabolicProfile, ZoneItem, ZoneModel } from '../types/lab';
import { formatDuration, parseMMSS, speedToPaceStr, speedToSplitStr } from './format';
import { interpolateHR } from './lactate';

export function buildZones(
  lt1: number | null,
  lt2: number | null,
  vSprint: number | null,
  hrPts: HRPoint[],
  hrMax: number,
  model: ZoneModel
): ZoneItem[] {
  if (!lt1 || !lt2) return [];
  const safeLt1 = lt1;
  const safeLt2 = Math.max(lt2, lt1 + 0.5);

  const rawZones =
    model === 'oly5'
      ? (() => {
          const i1 = safeLt1 * 0.91;
          const i2 = safeLt1 * 1.0;
          const i3 = Math.max(i2 + 0.25, safeLt2 * 0.98);
          const i4 = Math.max(i3 + 0.25, safeLt2 * 1.03);
          const i5 = safeLt2 * 1.15;
          return [
            {
              code: 'I1', name: 'Lage intensiteit (Basis & Herstel)', color: '#16a34a', lo: null, hi: i1, useHR: true,
              desc: '~0,5–1,5 mmol/L · 55–72% HRmax · RPE < 11. Rustige duur, herstel en het grootste deel van de omvang.',
              physio: 'Stimuleert de aanmaak van haarvaten (capillarisatie) en mitochondriën in trage spiervezels (type 1), maximaliseert vetverbranding en versterkt pezen en gewrichten.',
              why: 'Vormt 75–85% van je totale weekomvang. Alleen door hier echt rustig te blijven, verteer je de sleuteltrainingen (I3–I5) en bouw je zonder overbelasting een steeds bredere aerobe motor.',
              feel: 'RPE < 11 (zeer licht) · Volledig ontspannen; je kunt moeiteloos hele zinnen praten en neusademhaling lukt grotendeels.',
              workouts: 'Rustige duurlopen 40–90+ min, herstelloopjes 30–45 min, loslopen/in- en uitlopen.',
              pitfall: 'Te snel lopen richting I2/I3 ("grijze zone"): je maakt ongemerkt extra vermoeidheid zonder extra duurwinst.',
            },
            {
              code: 'I2', name: 'Matige duur (tot LT1)', color: '#65a30d', lo: i1, hi: i2, useHR: true,
              desc: '~1,0–2,0 mmol/L · 72–82% HRmax · RPE 11–12. Vlotte/progressieve duur tot aan je aerobe drempel (LT1).',
              physio: 'Hoge aerobe doorstroming net onder en tot aan je eerste drempel (LT1). Traint zowel vet- als koolhydraatoxidatie (FatMax-gebied) en verbetert loopeconomie.',
              why: 'Onmisbaar voor halve marathon en marathon: tilt je aerobe drempel omhoog en bouwt spieruithouding op voor langere wedstrijden zonder oplopende verzuring.',
              feel: 'RPE 11–12 (redelijk licht) · Vlot en gecontroleerd; je spreekt nog vrij vlot in langere zinnen.',
              workouts: 'Progressieve duurloop (laatste 20–40 min in I2), marathon-specifieke blokken (bv. 2×20 min of 10–15 km vlot).',
              pitfall: 'Elke normale duurloop in I2 afwerken: houd dit bewust voor geplande vlotte/progressieve duurlopen.',
            },
            {
              code: 'I3', name: 'Sub-drempel (Noors drempelwerk)', color: '#d97706', lo: i2, hi: i3, useHR: true,
              desc: '~1,5–3,5 mmol/L · 82–87% HRmax · RPE 13–14. Noorse drempelintervallen tussen LT1 en net onder LT2.',
              physio: 'Traint de lactaat-shuttle (MCT-transporters) en maakt snelle type 2a-vezels aerober. Lactaatproductie en -verwerking blijven in stabiel evenwicht onder LT2.',
              why: 'De "sweet spot" met het hoogste rendement per eenheid vermoeidheid: je kunt hier veel kwalitatieve minuten (25–40 min per sessie) maken met relatief vlot herstel.',
              feel: 'RPE 13–14 (redelijk zwaar / "comfortably hard") · Korte zinnen lukken nog; je stopt elke herhaling met het gevoel nog 1–2 blokken te kunnen.',
              workouts: '5×6 min (1 min rust), 8–10×1000 m (60 s rust), 3×10 min (2 min rust), 20–25×400 m (30 s rust).',
              pitfall: 'Te hard starten waardoor je in I4 doorschiet (> 4 mmol/L) en het lactaat oploopt. Stuur streng op tempo én gevoel!',
            },
            {
              code: 'I4', name: 'Anaerobe drempel (rond LT2)', color: '#ea580c', lo: i3, hi: i4, useHR: true,
              desc: '~3,0–5,5 mmol/L · 87–92% HRmax · RPE 15–16. Korte blokken rond MLSS/LT2; beperkte totale duur.',
              physio: 'Belast de maximale lactaat-steady-state (MLSS) en verhoogt de buffercapaciteit van spier en bloed tegen verzuring.',
              why: 'Specifiek wedstrijdvoorbereidend voor 5 km en 10 km: je schuift je omslagpunt direct omhoog en leert hard lopen rond je maximale evenwichtstempo.',
              feel: 'RPE 15–16 (zwaar) · Praten beperkt zich tot enkele losse woorden, ademhaling is diep en ritmisch.',
              workouts: '4×5 min (2 min rust), 5–6×1000 m (90 s rust), 20 min aaneengesloten drempelloop in piekfase.',
              pitfall: 'Te vaak inplannen: kost 48–72 uur herstel. Gebruik gedoseerd naast het ruimere I3-werk.',
            },
            {
              code: 'I5', name: 'Hoge intensiteit / VO2max', color: '#dc2626', lo: i4, hi: i5, useHR: false,
              desc: '> 5,5 mmol/L · > 92% HRmax · RPE 17–20. VO2max-intervallen (3–5 min). Stuur op tempo, hartslag loopt achter!',
              physio: 'Maximaliseert het hartminuutvolume (slagvolume) en de maximale zuurstofopname (VO2max), plus rekrutering van snelle spiervezels.',
              why: 'Verhoogt je "aerobe plafond": hoe hoger je VO2max, hoe meer ruimte je drempels (LT1/LT2) krijgen om verder mee te groeien.',
              feel: 'RPE 17–20 (zeer zwaar) · Maximaal 1–2 woorden mogelijk; technisch netjes blijven lopen zonder all-out te verkrampen.',
              workouts: '5×3 min of 5×1000 m (2–3 min jog), 12×400 m (90 s rust), 30 s / 30 s of 60 s / 60 s blokken.',
              pitfall: 'Sturen op hartslag tijdens korte blokken (HR reageert te traag) of de eerste herhaling al all-out openen.',
            },
          ];
        })()
      : (() => {
          const vAR = safeLt1 * 0.84;
          const vD1 = safeLt1 * 0.91;
          const vD2 = safeLt1 * 0.97;
          const vTE = safeLt1 * 1.03;
          const vTI = Math.max(vTE + 0.3, safeLt2 * 0.96);
          const vDT = Math.max(vTI + 0.25, safeLt2 * 1.02);
          const vVO2 = safeLt2 * 1.15;
          const vMax = vSprint && vSprint > vVO2 ? vSprint : safeLt2 * 1.32;
          return [
            {
              code: 'AR', name: 'Actief Herstel', color: '#0284c7', lo: null, hi: vAR, useHR: true,
              desc: 'Actieve recuperatie, warming-up, cooling-down. Stimuleert doorbloeding zonder belasting.',
              physio: 'Verhoogt zacht de doorbloeding in spieren en pezen zonder extra spierschade of glycogeenuitputting.',
              why: 'Versnelt herstel na zware trainingen of wedstrijden en bereidt hart- en spiersysteem rustig voor tijdens in- en uitlopen.',
              feel: 'RPE 8–9 · Zeer licht; je voelt je na afloop frisser dan bij de start.',
              workouts: '20–40 min loslopen, 10–15 min inlopen/uitlopen rond sleuteltrainingen.',
              pitfall: 'Te snel lopen omdat het "te makkelijk" voelt — herstel heeft geen haast.',
            },
            {
              code: 'D1', name: 'Rustige Duur (Basis)', color: '#16a34a', lo: vAR, hi: vD1, useHR: true,
              desc: 'Basiszone (LSD, omvang, vetverbranding, belastbaarheid). Vlot herstel.',
              physio: 'Bouwt dichtheid van haarvaten (capillarisatie) en mitochondriën in type 1-vezels op en verbetert de vetverbranding (FatMax-aanloop).',
              why: 'De fundering van je hele trainingsplan: maakt grote omvang mogelijk met vlot herstel zodat je fris blijft voor intensievere prikkels.',
              feel: 'RPE 10–11 · Comfortabel en ontspannen; volledige zinnen praten gaat vlot.',
              workouts: 'Rustige duurlopen 45–90 min, lange rustige duurloop (LSD) op zondag.',
              pitfall: 'Ongemerkt wegglijden naar D2/TE waardoor je chronisch half-vermoeid raakt.',
            },
            {
              code: 'D2', name: 'Vlotte Duur', color: '#15803d', lo: vD1, hi: vD2, useHR: true,
              desc: 'Extensieve duurkwaliteit onder LT1. Vetten + koolhydraten, middellange/progressieve duurlopen.',
              physio: 'Verhoogt de aerobe doorstroming net onder LT1 en traint de samenwerking tussen vet- en koolhydraatverbranding (rond FatMax).',
              why: 'Geeft meer loopeconomie en specifieke spieruithouding dan D1, zonder dat lactaat boven basisniveau uitkomt.',
              feel: 'RPE 11–12 · Vlot en ritmisch ("lekker doorlopen"), praten blijft mogelijk.',
              workouts: 'Middellange vlotte duurloop 50–75 min, progressief einde (laatste 20–30 min in D2).',
              pitfall: 'Niet gebruiken op hersteldagen na een zware baantraining.',
            },
            {
              code: 'TE', name: 'Extensief Tempo (~LT1)', color: '#ca8a04', lo: vD2, hi: vTE, useHR: true,
              desc: 'Aerobe drempelzone (rond LT1). Maximaliseert type 1-vezels & marathon-uithouding.',
              physio: 'Maximale aerobe prikkel voor trage spiervezels precies rond je aerobe drempel (LT1); versterkt koolhydraat-efficiëntie.',
              why: 'Dé sleutelzone om je aerobe drempel naar rechts te schuiven (hoger V2/V4-percentage) en een sterk marathontempo te ondersteunen.',
              feel: 'RPE 13–14 · Gecontroleerd stevig; praten gaat nog in korte stukjes.',
              workouts: '2–3×15–20 min (2–3 min rust), 8–15 km aaneengesloten marathontempo-blok.',
              pitfall: 'Te lang doorlopen bij warmte of vermoeidheid zonder koolhydraataanvulling.',
            },
            {
              code: 'TI', name: 'Intensief Tempo (Sub-drempel)', color: '#ea580c', lo: vTE, hi: vTI, useHR: true,
              desc: 'Tussen LT1 en LT2 (sub-drempel / Noorse tempoblokken). Traint lactaat-shuttle & type 2a.',
              physio: 'Traint type 2a-spiervezels om lactaat als brandstof te hergebruiken (lactaat-shuttle) terwijl productie en verwerking in balans blijven.',
              why: 'Hoogste trainingsrendement voor 10 km t/m marathon: je bouwt veel drempelvolume op met duidelijk minder stress dan op of boven LT2.',
              feel: 'RPE 14–15 · Stevig maar beheerst ("comfortably hard"); je houdt altijd reserve over.',
              workouts: '3×10 min (2 min rust), 5×6 min (1 min rust), 8×1000 m (60 s rust), 20×400 m (30 s rust).',
              pitfall: 'Van TI ongemerkt een DT- of wedstrijdtraining maken door te snel te starten.',
            },
            {
              code: 'DT', name: 'Drempeltempo (~LT2)', color: '#c2410c', lo: vTI, hi: vDT, useHR: true,
              desc: 'Anaerobe drempelzone (MLSS). Korte tot middellange tempoblokken; hoog herstel nodig.',
              physio: 'Belast je maximale lactaat-steady-state (LT2/MLSS) en verbetert de verzuringsbuffer bij hoog wedstrijdtempo.',
              why: 'Direct bepalend voor 5 km- en 10 km-prestaties: verhoogt het tempo dat je 40–60 minuten kunt volhouden.',
              feel: 'RPE 16–17 · Zwaar en gefocust; korte woorden nog mogelijk, strakke ademhaling.',
              workouts: '4×5 min (2 min rust), 5–6×1000 m (90 s rust), 15–20 min tempoloop in wedstrijdvoorbereiding.',
              pitfall: 'Te vaak inplannen of combineren met onvoldoende herstel (48–72 u nodig).',
            },
            {
              code: 'VO2', name: 'Interval VO2max', color: '#dc2626', lo: vDT, hi: vVO2, useHR: false,
              desc: `Aerobe topcapaciteit (L: ${speedToPaceStr(lt2 * 1.04)} / M: ${speedToPaceStr(lt2 * 1.09)} / K: ${speedToPaceStr(lt2 * 1.14)}). Stuur op tempo!`,
              physio: 'Prikkelt maximaal het hartslagvolume en het zuurstofopnamevermogen (VO2max); verhoogt het aerobe plafond.',
              why: 'Door je VO2max op te trekken creëer je extra marge boven LT2 zodat je drempeltempo verder kan stijgen en je 3–10 km tempo makkelijker voelt.',
              feel: 'RPE 18–19 · Zeer zwaar maar technisch beheerst; duidelijke ademhalings- en beenbelasting.',
              workouts: `Lang (${speedToPaceStr(lt2 * 1.04)}): 5×1000 m · Middel (${speedToPaceStr(lt2 * 1.09)}): 6×600 m · Kort (${speedToPaceStr(lt2 * 1.14)}): 12×300–400 m.`,
              pitfall: 'Niet sturen op hartslag (die ijlt na); loop op exacte 400 m- of 200 m-tussentijden.',
            },
            {
              code: 'MAX', name: 'Snelheid & Sprint', color: '#4f46e5', lo: vVO2, hi: vMax, useHR: false,
              desc: 'Anaerobe capaciteit, basissnelheid & neuromusculaire efficiëntie (korte herhalingen, ruime rust).',
              physio: 'Optimaliseert zenuw-spieraansturing, paslengte/cadans, reactieve veerkracht en anaerobe kracht.',
              why: 'Maakt elk lager tempo economischer ("speed reserve") en zorgt voor een sterke eindsprint — zonder hoge totale omvang.',
              feel: 'RPE 17–20 (kort) · Explosief, ontspannen en technisch zuiver; nooit verkrampen.',
              workouts: '6–8×80–100 m strides (na D1), 6×150–200 m met volledige rust (2–3 min), korte heuvelsprints (8–10 s).',
              pitfall: 'Te weinig rust nemen (dan wordt het een verzurende lactaattraining) of uitvoeren met stijve/vermoeide hamstrings.',
            },
          ];
        })();

  return rawZones.map((z) => {
    const paceStr = !z.lo
      ? `Trager dan ${speedToPaceStr(z.hi)}`
      : z.code === 'MAX'
        ? `${speedToPaceStr(z.lo)} – ${speedToPaceStr(z.hi)}+`
        : `${speedToPaceStr(z.lo)} – ${speedToPaceStr(z.hi)}`;
    const spdStr = !z.lo ? `< ${z.hi.toFixed(1)}` : `${z.lo.toFixed(1)} – ${z.hi.toFixed(1)}`;
    const split400Str = !z.lo ? `> ${speedToSplitStr(z.hi, 400)}` : `${speedToSplitStr(z.lo, 400)} – ${speedToSplitStr(z.hi, 400)}`;
    const split200Str = !z.lo ? `> ${speedToSplitStr(z.hi, 200)}` : `${speedToSplitStr(z.lo, 200)} – ${speedToSplitStr(z.hi, 200)}`;
    let hrStr = 'Stuur op tempo';
    if (z.useHR && hrPts.length >= 2) {
      const hLo = z.lo ? interpolateHR(hrPts, z.lo, hrMax) : null;
      const hHi = interpolateHR(hrPts, z.hi, hrMax);
      if (hHi) hrStr = !hLo ? `< ${hHi} bpm` : `${hLo} – ${hHi} bpm`;
    }
    return { ...z, paceStr, spdStr, split400Str, split200Str, hrStr };
  });
}

export interface RacePredictionRow {
  label: string;
  pace: string;
  speed: string;
  finishOrHr: string;
}

export function buildRacePredictions(analysis: LactateAnalysis, metabolic: MetabolicProfile, hrMax: number): RacePredictionRow[] {
  if (!analysis.lt1Speed || !analysis.lt2Speed) return [];
  const lt1 = analysis.lt1Speed;
  const lt2 = analysis.lt2Speed;
  const rows: RacePredictionRow[] = [
    { label: '5 km', v: lt2 * 1.07, km: 5 },
    { label: '10 km', v: lt2 * 1.02, km: 10 },
    { label: 'Halve marathon', v: lt2 * 0.965, km: 21.0975 },
    { label: 'Marathon', v: lt1 + 0.25 * (lt2 - lt1), km: 42.195 },
  ].map((r) => ({
    label: r.label,
    pace: `${speedToPaceStr(r.v)}/km`,
    speed: r.v.toFixed(1),
    finishOrHr: formatDuration((r.km / r.v) * 3600),
  }));

  if (metabolic.valid) {
    const fLo = Math.max(8, metabolic.fatMax.speed - 0.6);
    const fHi = Math.min(lt1, metabolic.fatMax.speed + 0.6);
    const hLo = interpolateHR(analysis.hrPts, fLo, hrMax);
    const hHi = interpolateHR(analysis.hrPts, fHi, hrMax);
    rows.push({
      label: 'FatMax (Mader)',
      pace: `${speedToPaceStr(metabolic.fatMax.speed)}/km`,
      speed: `${metabolic.fatMax.fatOxGh.toFixed(0)} g/u`,
      finishOrHr: hLo && hHi ? `${hLo}–${hHi} bpm` : `${metabolic.fatMax.pctVo2max.toFixed(0)}% VO2`,
    });
  }
  return rows;
}

export function buildInterpretationTips(
  analysis: LactateAnalysis,
  metabolic: MetabolicProfile,
  athlete: Athlete
): Array<{ tone: 'warn' | 'ok' | 'info'; text: string }> {
  const tips: Array<{ tone: 'warn' | 'ok' | 'info'; text: string }> = [];
  const { v2v4Ratio, vlamax, lt2Speed } = analysis;
  const target = athlete.targetDistance;
  const isLong = target === 'hm' || target === 'm';
  const isShort = target === 'mid' || target === '5k';

  if (v2v4Ratio) {
    if (v2v4Ratio < 88) {
      tips.push({ tone: 'warn', text: `V2/V4 = ${v2v4Ratio.toFixed(1)}% (< 88%): aerobe basis blijft achter op de drempel. Meer omvang in D1/D2 (I1) en extensief tempo (TE) rond LT1.` });
    } else if (v2v4Ratio > 93) {
      tips.push({ tone: 'ok', text: `V2/V4 = ${v2v4Ratio.toFixed(1)}% (> 93%): zeer sterke aerobe basis; er is ruimte om VO2max en LT2 op te trekken (TI/DT/VO2-werk).` });
    } else {
      tips.push({ tone: 'ok', text: `V2/V4 = ${v2v4Ratio.toFixed(1)}%: evenwichtige balans (doel ±90–93%). Behoud de verhouding rustig/kwaliteit.` });
    }
  }

  if (vlamax.vlamax !== null) {
    const v = vlamax.vlamax;
    if (isLong && v >= 0.55) {
      tips.push({ tone: 'warn', text: `VLamax ${v.toFixed(2)} is hoog voor ${target === 'm' ? 'marathon' : 'halve marathon'}: hoger koolhydraatverbruik drukt LT2 omlaag. Temper VLamax met veel D1/D2 en lange TE/TI-blokken.` });
    } else if (isLong && v < 0.38) {
      tips.push({ tone: 'ok', text: `VLamax ${v.toFixed(2)}: sterk duur- en vetverbrandingsprofiel voor lange afstanden (hoge fractionele benutting van VO2max).` });
    } else if (isShort && v < 0.35) {
      tips.push({ tone: 'warn', text: `VLamax ${v.toFixed(2)} is laag voor korte afstanden: voeg 150–300 m herhalingen, heuvelsprints en VO2max-werk toe.` });
    } else if (target === '10k') {
      if (v > 0.6) tips.push({ tone: 'warn', text: `VLamax ${v.toFixed(2)} ligt aan de hoge kant voor 10 km (ideaal ±0,35–0,55): meer sub-drempelwerk en rustige omvang.` });
      else if (v < 0.3) tips.push({ tone: 'warn', text: `VLamax ${v.toFixed(2)} is laag voor 10 km: voeg wat VO2max- en snelheidsprikkels toe.` });
      else tips.push({ tone: 'ok', text: `VLamax ${v.toFixed(2)}: mooi in de ideale bandbreedte voor 10 km.` });
    } else {
      tips.push({ tone: 'ok', text: `VLamax ${v.toFixed(2)} (${vlamax.category?.short ?? ''}).` });
    }
  } else {
    tips.push({ tone: 'info', text: 'Vul de VLamax-sprint (Tab 3) in om het Mader-profiel op de individuele glycolyse te kalibreren.' });
  }

  if (metabolic.valid) {
    tips.push({
      tone: 'info',
      text: `Mader-profiel: VO2max ≈ ${metabolic.vo2max.toFixed(1)} mL/kg/min · LT2 op ${metabolic.fuAtLt2Pct.toFixed(1)}% VO2max · FatMax ${metabolic.fatMax.fatOxGh.toFixed(0)} g/u (${speedToPaceStr(metabolic.fatMax.speed)}/km).`,
    });
  }

  if (lt2Speed && athlete.pb10k) {
    const mins = parseMMSS(athlete.pb10k);
    if (mins) {
      const r = lt2Speed / (600 / mins);
      if (r < 0.93) tips.push({ tone: 'info', text: `LT2 = ${(r * 100).toFixed(0)}% van de 10 km-snelheid (verwacht ±96–99%): sterke anaerobe bijdrage of vermoeide testdag.` });
      else if (r > 1.01) tips.push({ tone: 'info', text: `LT2 ligt boven de 10 km-snelheid: de ingevulde 10 km-tijd lijkt aan verbetering toe!` });
    }
  }

  return tips;
}

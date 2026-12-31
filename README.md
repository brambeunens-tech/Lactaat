# PisteLab Pro — Lactaat, V̇Lamax & Metabolisch Prestatielab (PWA)

Professionele, **offline-first Progressive Web App** voor hardloopcoaches en sportlabs.

## Wat zit erin?
1. **Atleet-CRM & Seizoenstijdlijn:** Beheer meerdere atleten met hertest-herinnering (≥ 10 weken), multi-test trendgrafiek (LT1/LT2 evolutie) en directe curve-overlay.
2. **400 m-Pisteprotocol & Live Timer:** Automatische lineaire stapgenerator (4:00–6:00 min op volledige 400 m-ronden), donkere buitentimer met **Screen Wake Lock**, pieptonen en zweetfout-outlierknop (`Fit?`).
3. **V̇La_max Sprintmodule:** Actief/passief herstelprotocol, 15/20 s sprint, live `+1/+3/+5/+7/+9/+11 min` prikklok en Quittmann/Heck/Yang $t_{\text{alac}}$-modellen.
4. **INSCYD-stijl Metabolisch Profiel (Mader · Hauser 2014 · Ji 2021):**
   - Kalibreert $\dot{V}\text{O}_{2\max}$ op gemeten LT2 + $\dot{V}\text{La}_{\max}$ + loopeconomie (of optionele lab-$\dot{V}\text{O}_{2\max}$).
   - Lactaatproductie vs. -klaring ($v\text{La}_{ss}$ vs. $v\text{La}_{ox,\max}$ met MLSS-snijpunt).
   - Vet- & koolhydraatverbranding in g/u met **FatMax** en **CarbMax (90 g/u)**.
   - **"Wat-als?" Coach-simulator** (schuifregelaars voor $\dot{V}\text{O}_{2\max}$, $\dot{V}\text{La}_{\max}$ en loopeconomie).
   - **Wedstrijdvoedingsplan & Glycogeenbudget** (10 km / Halve marathon / Marathon / eigen race met concreet gel-schema en bonk-waarschuwing).
5. **Model C (8-zone) ↔ 5-zone Olympiatoppen + 4-pagina Executive Atleet-PDF** met eigen coach-logo en huiskleur.
6. **100% Offline-first (IndexedDB + Service Worker) + optionele Supabase Cloud-sync.**

## Lokaal starten
```bash
npm install
npm run dev
```

## Gratis online zetten als installeerbare PWA (Vercel — 2 minuten)
1. Upload deze map naar een nieuwe (privé of publieke) **GitHub repository**.
2. Ga naar [vercel.com](https://vercel.com), kies **Add New Project** → selecteer de repository → klik **Deploy**.
3. Open je nieuwe `https://...vercel.app`-link op je **iPhone, iPad, Android of laptop** en kies **"Zet op beginscherm" / "Installeer app"**.

## Optioneel: Cloud-sync activeren met Supabase (gratis)
1. Maak een gratis project aan op [supabase.com](https://supabase.com).
2. Open **SQL Editor**, plak de inhoud van `supabase/schema.sql` en klik **Run**.
3. Kopieer in Supabase → **Project Settings → API** je **Project URL** en **Anon/Publishable Key** naar het tabblad **Cloud & Branding** in PisteLab Pro, maak je coach-account aan en klik **Inloggen & Sync**.

## Standalone offline bestand bouwen
```bash
npm run build:standalone
```
Genereert één volledig zelfstandig HTML-bestand in `dist-standalone/index.html`.

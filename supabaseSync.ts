import type { Athlete, CoachBranding, LabTest } from '../types/lab';

export interface SupabaseSession {
  accessToken: string;
  userId: string;
  email: string;
}

function cleanUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function supabaseSignIn(
  url: string,
  anonKey: string,
  email: string,
  password: string
): Promise<SupabaseSession> {
  const base = cleanUrl(url);
  const res = await fetch(`${base}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: anonKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || `Login mislukt (HTTP ${res.status})`);
  }
  return {
    accessToken: data.access_token,
    userId: data.user?.id,
    email: data.user?.email || email.trim(),
  };
}

export async function supabaseSignUp(
  url: string,
  anonKey: string,
  email: string,
  password: string
): Promise<{ message: string; session: SupabaseSession | null }> {
  const base = cleanUrl(url);
  const res = await fetch(`${base}/auth/v1/signup`, {
    method: 'POST',
    headers: {
      apikey: anonKey.trim(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.msg || data.error_description || `Registratie mislukt (HTTP ${res.status})`);
  }
  if (data.access_token && data.user?.id) {
    return {
      message: 'Account aangemaakt en direct ingelogd.',
      session: { accessToken: data.access_token, userId: data.user.id, email: data.user.email },
    };
  }
  return {
    message: 'Account aangemaakt! Bevestig je e-mailadres in je inbox en log daarna in.',
    session: null,
  };
}

function mergeByUpdatedAt<T extends { id: string; updatedAt: string }>(local: T[], remote: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of remote) {
    const existing = map.get(item.id);
    if (!existing || Date.parse(item.updatedAt || '0') > Date.parse(existing.updatedAt || '0')) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export async function syncWithSupabase(params: {
  url: string;
  anonKey: string;
  session: SupabaseSession;
  localAthletes: Athlete[];
  localTests: LabTest[];
  localBranding: CoachBranding;
}): Promise<{
  athletes: Athlete[];
  tests: LabTest[];
  branding: CoachBranding;
  syncedAt: string;
}> {
  const base = cleanUrl(params.url);
  const headers = {
    apikey: params.anonKey.trim(),
    Authorization: `Bearer ${params.session.accessToken}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates',
  };

  // 1. Pull remote athletes & tests
  const [athRes, testRes, setRes] = await Promise.all([
    fetch(`${base}/rest/v1/athletes?select=payload`, { headers }),
    fetch(`${base}/rest/v1/lab_tests?select=payload`, { headers }),
    fetch(`${base}/rest/v1/coach_settings?select=payload`, { headers }),
  ]);

  if (!athRes.ok || !testRes.ok) {
    throw new Error(
      `Supabase sync fout (HTTP ${athRes.status}/${testRes.status}). Controleer of je het SQL-schema uit Instellingen hebt uitgevoerd in Supabase.`
    );
  }

  const remoteAthletes = ((await athRes.json()) as Array<{ payload: Athlete }>).map((r) => r.payload);
  const remoteTests = ((await testRes.json()) as Array<{ payload: LabTest }>).map((r) => r.payload);
  const remoteSettingsRows = setRes.ok ? ((await setRes.json()) as Array<{ payload: CoachBranding }>) : [];
  const mergedBranding = remoteSettingsRows[0]?.payload
    ? { ...remoteSettingsRows[0].payload, ...params.localBranding }
    : params.localBranding;

  // 2. Last-write-wins merge
  const mergedAthletes = mergeByUpdatedAt(params.localAthletes, remoteAthletes);
  const mergedTests = mergeByUpdatedAt(params.localTests, remoteTests).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );

  // 3. Push merged state back up via upsert
  if (mergedAthletes.length > 0) {
    const upAth = await fetch(`${base}/rest/v1/athletes`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        mergedAthletes.map((a) => ({
          id: a.id,
          user_id: params.session.userId,
          payload: a,
          updated_at: a.updatedAt || new Date().toISOString(),
        }))
      ),
    });
    if (!upAth.ok) throw new Error(`Kon atleten niet synchroniseren (HTTP ${upAth.status}).`);
  }

  if (mergedTests.length > 0) {
    const upTest = await fetch(`${base}/rest/v1/lab_tests`, {
      method: 'POST',
      headers,
      body: JSON.stringify(
        mergedTests.map((t) => ({
          id: t.id,
          athlete_id: t.athleteId,
          user_id: params.session.userId,
          test_date: t.date,
          payload: t,
          updated_at: t.updatedAt || new Date().toISOString(),
        }))
      ),
    });
    if (!upTest.ok) throw new Error(`Kon testen niet synchroniseren (HTTP ${upTest.status}).`);
  }

  await fetch(`${base}/rest/v1/coach_settings`, {
    method: 'POST',
    headers,
    body: JSON.stringify([
      {
        user_id: params.session.userId,
        payload: mergedBranding,
        updated_at: new Date().toISOString(),
      },
    ]),
  });

  return {
    athletes: mergedAthletes,
    tests: mergedTests,
    branding: mergedBranding,
    syncedAt: new Date().toISOString(),
  };
}

export const SUPABASE_SQL_SCHEMA = `-- Voer dit eenmalig uit in Supabase → SQL Editor
create table if not exists public.athletes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.lab_tests (
  id text primary key,
  athlete_id text not null references public.athletes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  test_date text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.coach_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.athletes enable row level security;
alter table public.lab_tests enable row level security;
alter table public.coach_settings enable row level security;

create policy "Coach owns athletes" on public.athletes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Coach owns lab_tests" on public.lab_tests
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Coach owns settings" on public.coach_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);`;

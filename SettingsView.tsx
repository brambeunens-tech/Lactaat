import React, { useRef, useState } from 'react';
import { Cloud, Copy, Download, Palette, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import type { CoachBranding, SupabaseSyncConfig } from '../types/lab';
import { SUPABASE_SQL_SCHEMA, type SupabaseSession, supabaseSignIn, supabaseSignUp } from '../db/supabaseSync';

interface SettingsViewProps {
  branding: CoachBranding;
  syncConfig: SupabaseSyncConfig;
  session: SupabaseSession | null;
  syncing: boolean;
  onUpdateBranding: (patch: Partial<CoachBranding>) => void;
  onUpdateSyncConfig: (patch: Partial<SupabaseSyncConfig>) => void;
  onSessionChange: (session: SupabaseSession | null) => void;
  onSyncNow: (sessionOverride?: SupabaseSession) => Promise<void>;
  onExportBackup: () => void;
  onImportBackup: (text: string) => void;
  onRequestResetDemo: () => void;
  onToast: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

const ACCENT_PRESETS = [
  { name: 'Klinisch Teal (Standaard)', hex: '#0f766e' },
  { name: 'Executive Marine', hex: '#1d4ed8' },
  { name: 'Smaragd Sportlab', hex: '#047857' },
  { name: 'Karmozijn Atletiek', hex: '#be123c' },
  { name: 'Grafiet Antraciet', hex: '#334155' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  branding,
  syncConfig,
  session,
  syncing,
  onUpdateBranding,
  onUpdateSyncConfig,
  onSessionChange,
  onSyncNow,
  onExportBackup,
  onImportBackup,
  onRequestResetDemo,
  onToast,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const logoRef = useRef<HTMLInputElement | null>(null);
  const [password, setPassword] = useState('');
  const [authStatus, setAuthStatus] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [showSql, setShowSql] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      onToast('Logo is groter dan 1,5 MB. Kies een kleiner PNG/SVG-bestand.', 'warn');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateBranding({ logoDataUrl: reader.result });
        onToast('Logo bijgewerkt in app en PDF-rapport.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCopySql = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA)
        .then(() => onToast('SQL-schema gekopieerd naar klembord.'))
        .catch(() => fallbackCopy());
    } else {
      fallbackCopy();
    }
    function fallbackCopy() {
      const ta = document.createElement('textarea');
      ta.value = SUPABASE_SQL_SCHEMA;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onToast('SQL-schema gekopieerd naar klembord.');
      } catch {
        onToast('Kopiëren lukte niet automatisch — selecteer de SQL-tekst handmatig.', 'warn');
      }
      document.body.removeChild(ta);
    }
  };

  const handleBackupImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onImportBackup(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleLogin = async (isSignUp: boolean) => {
    setAuthError('');
    setAuthStatus('');
    if (!syncConfig.url || !syncConfig.anonKey || !syncConfig.email || !password) {
      setAuthError('Vul eerst Supabase URL, Anon Key, e-mail en wachtwoord in.');
      return;
    }
    try {
      if (isSignUp) {
        const res = await supabaseSignUp(syncConfig.url, syncConfig.anonKey, syncConfig.email, password);
        setAuthStatus(res.message);
        if (res.session) {
          onSessionChange(res.session);
          await onSyncNow(res.session);
        }
      } else {
        const sess = await supabaseSignIn(syncConfig.url, syncConfig.anonKey, syncConfig.email, password);
        onSessionChange(sess);
        setAuthStatus('Ingelogd! Cloud-synchronisatie wordt uitgevoerd...');
        await onSyncNow(sess);
        setAuthStatus('Gesynchroniseerd met Supabase Cloud.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="stack">
      <div className="grid grid-2">
        {/* COACH BRANDING */}
        <section className="card stack">
          <div className="row-between">
            <h2 className="card-title">
              <Palette size={15} />
              <span>Eigen Coaching Branding (App &amp; 4-p. PDF)</span>
            </h2>
            <span className="badge badge-accent">White-label</span>
          </div>

          <div className="stack-sm">
            <div className="field">
              <label>Praktijk- of Clubnaam</label>
              <input
                className="input"
                value={branding.practiceName}
                onChange={(e) => onUpdateBranding({ practiceName: e.target.value })}
                placeholder="bv. Beunens Running Lab"
              />
            </div>

            <div className="field">
              <label>Naam coach (verschijnt in voettekst rapport)</label>
              <input
                className="input"
                value={branding.coachName}
                onChange={(e) => onUpdateBranding({ coachName: e.target.value })}
                placeholder="bv. Bram Beunens"
              />
            </div>

            <div className="field">
              <label>Contact- of sloganregel (optioneel)</label>
              <input
                className="input"
                value={branding.contactLine}
                onChange={(e) => onUpdateBranding({ contactLine: e.target.value })}
                placeholder="bv. www.jouwpraktijk.be · info@jouwpraktijk.be"
              />
            </div>

            <div className="field">
              <label>Huiskleur / Accentkleur</label>
              <div className="row" style={{ gap: 8 }}>
                {ACCENT_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={c.name}
                    onClick={() => onUpdateBranding({ accentColor: c.hex })}
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 99,
                      background: c.hex,
                      border: branding.accentColor === c.hex ? '3px solid var(--ink)' : '2px solid #ffffff',
                      boxShadow: '0 0 0 1px var(--border)',
                      cursor: 'pointer',
                    }}
                  />
                ))}
                <input
                  type="color"
                  value={branding.accentColor}
                  onChange={(e) => onUpdateBranding({ accentColor: e.target.value })}
                  style={{ width: 32, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  title="Kies eigen kleur"
                />
              </div>
            </div>

            <div className="field">
              <label>Eigen logo (PNG/SVG — verschijnt in header én Atleet-PDF)</label>
              <div className="row">
                <input ref={logoRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLogoUpload} />
                <button type="button" className="btn btn-subtle btn-sm" onClick={() => logoRef.current?.click()}>
                  <Upload size={13} />
                  <span>Logo uploaden</span>
                </button>
                {branding.logoDataUrl && (
                  <button type="button" className="btn btn-sm" onClick={() => onUpdateBranding({ logoDataUrl: '' })}>
                    Verwijder logo
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* SUPABASE CLOUD SYNC */}
        <section className="card stack">
          <div className="row-between">
            <h2 className="card-title">
              <Cloud size={15} />
              <span>Cloud-opslag (Supabase Sync · optioneel)</span>
            </h2>
            <span className={`badge ${session ? 'badge-emerald' : ''}`}>
              {session ? `Ingelogd (${session.email})` : 'Offline-only actief'}
            </span>
          </div>
          <p className="card-subtitle">
            Alle data wordt altijd eerst 100% veilig lokaal (IndexedDB) opgeslagen. Koppel hier een gratis Supabase-project om je atleten en testen automatisch te synchroniseren tussen laptop, iPad en gsm.
          </p>

          <div className="stack-sm">
            <div className="field">
              <label>Supabase Project URL</label>
              <input
                className="input mono"
                placeholder="https://xxxx.supabase.co"
                value={syncConfig.url}
                onChange={(e) => onUpdateSyncConfig({ url: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Supabase Publishable / Anon Key</label>
              <input
                className="input mono"
                placeholder="eyJhbGciOi..."
                value={syncConfig.anonKey}
                onChange={(e) => onUpdateSyncConfig({ anonKey: e.target.value })}
              />
            </div>

            <div className="grid-form-2" style={{ display: 'grid' }}>
              <div className="field">
                <label>Coach E-mail</label>
                <input
                  type="email"
                  className="input"
                  placeholder="coach@voorbeeld.be"
                  value={syncConfig.email}
                  onChange={(e) => onUpdateSyncConfig({ email: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Wachtwoord</label>
                <input
                  type="password"
                  className="input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="row">
              {!session ? (
                <>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => handleLogin(false)} disabled={syncing}>
                    Inloggen &amp; Sync
                  </button>
                  <button type="button" className="btn btn-subtle btn-sm" onClick={() => handleLogin(true)} disabled={syncing}>
                    Account aanmaken
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => onSyncNow()} disabled={syncing}>
                    <RefreshCw size={13} />
                    <span>{syncing ? 'Synchroniseren...' : 'Nu synchroniseren'}</span>
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onSessionChange(null)}>
                    Uitloggen
                  </button>
                </>
              )}
              <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setShowSql((s) => !s)}>
                {showSql ? 'Verberg SQL-schema' : 'Toon SQL-schema'}
              </button>
            </div>

            {syncConfig.lastSyncedAt && (
              <div className="muted mono" style={{ fontSize: 11 }}>
                Laatste cloud-sync: {new Date(syncConfig.lastSyncedAt).toLocaleString('nl-BE')}
              </div>
            )}
            {authStatus && <div className="callout callout-ok" style={{ fontSize: 12 }}>{authStatus}</div>}
            {authError && <div className="callout callout-danger" style={{ fontSize: 12 }}>{authError}</div>}

            {showSql && (
              <div className="stack-sm">
                <div className="row-between">
                  <span style={{ fontSize: 11.5, fontWeight: 700 }}>Plak dit eenmalig in Supabase → SQL Editor:</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-subtle"
                    onClick={handleCopySql}
                  >
                    <Copy size={12} />
                    <span>Kopieer SQL</span>
                  </button>
                </div>
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: 10,
                    borderRadius: 8,
                    background: '#0f172a',
                    color: '#e2e8f0',
                    fontSize: 10.5,
                    overflowX: 'auto',
                    maxHeight: 200,
                  }}
                >
                  {SUPABASE_SQL_SCHEMA}
                </pre>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* BACKUP & DATA MANAGEMENT */}
      <section className="card row-between">
        <div>
          <h3 className="card-title">
            <ShieldCheck size={15} />
            <span>Volledige Back-up &amp; Offline Veiligheid (JSON)</span>
          </h3>
          <p className="card-subtitle">
            Exporteer je volledige atletenbestand, alle testen en branding als één JSON-bestand — of zet een back-up terug op een ander toestel.
          </p>
        </div>
        <div className="row">
          <button type="button" className="btn btn-subtle btn-sm" onClick={onExportBackup}>
            <Download size={13} />
            <span>Export JSON back-up</span>
          </button>
          <input ref={fileRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleBackupImport} />
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload size={13} />
            <span>Import JSON</span>
          </button>
          <button
            id="btn-reset-demo"
            type="button"
            className="btn btn-sm"
            onClick={onRequestResetDemo}
          >
            Demodata herstellen
          </button>
        </div>
      </section>
    </div>
  );
};

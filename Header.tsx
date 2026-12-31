import React from 'react';
import { Activity, Cloud, CloudOff, Download, FilePlus2, Printer, Save } from 'lucide-react';
import type { Athlete, CoachBranding } from '../types/lab';

interface HeaderProps {
  branding: CoachBranding;
  activeAthlete: Athlete | null;
  activeTestDate: string;
  isOnline: boolean;
  cloudConnected: boolean;
  canInstallPWA: boolean;
  onInstallPWA: () => void;
  onNewTest: () => void;
  onSaveTest: () => void;
  onPrintPdf: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  branding,
  activeAthlete,
  activeTestDate,
  isOnline,
  cloudConnected,
  canInstallPWA,
  onInstallPWA,
  onNewTest,
  onSaveTest,
  onPrintPdf,
}) => {
  return (
    <header className="app-header">
      <div className="brand-lockup">
        <div className="brand-mark">
          {branding.logoDataUrl ? (
            <img src={branding.logoDataUrl} alt={branding.practiceName} />
          ) : (
            <Activity size={20} strokeWidth={2.3} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="brand-title-row">
            <h1>{branding.practiceName || 'PisteLab Pro'}</h1>
            <span className="badge badge-accent">PWA · Offline-first</span>
            <span
              className={`badge ${cloudConnected ? 'badge-emerald' : ''}`}
              title={cloudConnected ? 'Gekoppeld met Supabase cloud-sync' : 'Lokale IndexedDB opslag actief'}
            >
              {cloudConnected ? <Cloud size={11} /> : <CloudOff size={11} />}
              {cloudConnected ? 'Cloud-sync' : isOnline ? 'Lokaal opgeslagen' : 'Offline modus'}
            </span>
          </div>
          <p className="brand-meta">
            {activeAthlete
              ? `Actieve atleet: ${activeAthlete.name} · Test ${activeTestDate} · 400 m-piste + V̇Lamax + Mader-profiel`
              : '400 m-pisteprotocol · V̇Lamax · Mader/INSCYD-metabolisme · 4-p. Atleet-PDF'}
          </p>
        </div>
      </div>

      <div className="header-actions no-print">
        {canInstallPWA && (
          <button id="btn-install-pwa" type="button" className="btn btn-subtle" onClick={onInstallPWA}>
            <Download size={14} />
            <span>Installeer app</span>
          </button>
        )}
        <button id="btn-new-test" type="button" className="btn" onClick={onNewTest}>
          <FilePlus2 size={14} />
          <span>Nieuwe test</span>
        </button>
        <button id="btn-save-test" type="button" className="btn btn-subtle" onClick={onSaveTest}>
          <Save size={14} />
          <span>Opslaan</span>
        </button>
        <button id="btn-print-pdf" type="button" className="btn btn-executive" onClick={onPrintPdf}>
          <Printer size={14} />
          <span>Atleet-PDF (4 p.)</span>
        </button>
      </div>
    </header>
  );
};

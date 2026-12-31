import React from 'react';
import { Flame, Settings, Users } from 'lucide-react';
import type { AppTab } from '../types/lab';

interface WorkflowNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
  athleteCount: number;
}

export const WorkflowNav: React.FC<WorkflowNavProps> = ({ activeTab, onChange, athleteCount }) => {
  return (
    <nav className="workflow-nav no-print" aria-label="Hoofdnavigatie">
      <button
        id="nav-athletes"
        type="button"
        className={`nav-pill ${activeTab === 'athletes' ? 'active' : ''}`}
        onClick={() => onChange('athletes')}
      >
        <Users size={14} />
        <span>Atleten ({athleteCount})</span>
      </button>

      <button
        id="nav-prep"
        type="button"
        className={`nav-pill ${activeTab === 'prep' ? 'active' : ''}`}
        onClick={() => onChange('prep')}
      >
        <span className="nav-step-badge">1</span>
        <span>Voorbereiding</span>
      </button>

      <button
        id="nav-step"
        type="button"
        className={`nav-pill ${activeTab === 'step' ? 'active' : ''}`}
        onClick={() => onChange('step')}
      >
        <span className="nav-step-badge">2</span>
        <span>Live Staptest</span>
      </button>

      <button
        id="nav-vlamax"
        type="button"
        className={`nav-pill ${activeTab === 'vlamax' ? 'active' : ''}`}
        onClick={() => onChange('vlamax')}
      >
        <span className="nav-step-badge">3</span>
        <span>Herstel &amp; V&#775;La<sub>max</sub></span>
      </button>

      <button
        id="nav-analysis"
        type="button"
        className={`nav-pill ${activeTab === 'analysis' ? 'active' : ''}`}
        onClick={() => onChange('analysis')}
      >
        <span className="nav-step-badge">4</span>
        <span>Analyse &amp; Zones</span>
      </button>

      <button
        id="nav-metabolism"
        type="button"
        className={`nav-pill ${activeTab === 'metabolism' ? 'active' : ''}`}
        onClick={() => onChange('metabolism')}
      >
        <Flame size={14} />
        <span>Metabolisme &amp; Voeding</span>
      </button>

      <button
        id="nav-settings"
        type="button"
        className={`nav-pill ${activeTab === 'settings' ? 'active' : ''}`}
        onClick={() => onChange('settings')}
        style={{ marginLeft: 'auto' }}
      >
        <Settings size={14} />
        <span>Cloud &amp; Branding</span>
      </button>
    </nav>
  );
};

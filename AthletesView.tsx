import React, { useMemo, useState } from 'react';
import { CalendarClock, GitCompare, Plus, Search, Trash2, TrendingUp, UserPlus } from 'lucide-react';
import type { Athlete, LabTest, Sex, ShoeType, TargetDistance } from '../types/lab';
import { analyzeTest } from '../engine/lactate';
import { computeMetabolicProfile } from '../engine/metabolism';
import { speedToPaceStr, weeksSince } from '../engine/format';
import { SeasonTrendChart } from './Charts';

interface AthletesViewProps {
  athletes: Athlete[];
  tests: LabTest[];
  activeAthleteId: string;
  activeTestId: string;
  onSelectAthlete: (athleteId: string) => void;
  onCreateAthlete: (athlete: Omit<Athlete, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdateAthlete: (athlete: Athlete) => void;
  onRequestDeleteAthlete: (athlete: Athlete) => void;
  onOpenTest: (testId: string) => void;
  onStartNewTestForAthlete: (athleteId: string) => void;
  onCompareOverlay: (testId: string) => void;
  onRequestDeleteTest: (test: LabTest) => void;
}

const TARGET_LABELS: Record<TargetDistance, string> = {
  mid: '800–3000 m',
  '5k': '5 km',
  '10k': '10 km',
  hm: 'Halve marathon',
  m: 'Marathon / Ultra',
  all: 'Allround',
};

function initials(name: string): string {
  const cleaned = name.replace(/\(.*?\)/g, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (!parts.length) return 'AT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export const AthletesView: React.FC<AthletesViewProps> = ({
  athletes,
  tests,
  activeAthleteId,
  activeTestId,
  onSelectAthlete,
  onCreateAthlete,
  onUpdateAthlete,
  onRequestDeleteAthlete,
  onOpenTest,
  onStartNewTestForAthlete,
  onCompareOverlay,
  onRequestDeleteTest,
}) => {
  const [query, setQuery] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSex, setNewSex] = useState<Sex>('M');
  const [newAge, setNewAge] = useState(28);
  const [newWeight, setNewWeight] = useState(70);
  const [newHrMax, setNewHrMax] = useState(195);
  const [newTarget, setNewTarget] = useState<TargetDistance>('10k');
  const [newPb10k, setNewPb10k] = useState('40:00');
  const [newShoes, setNewShoes] = useState('Dagelijkse trainingsschoen');
  const [newShoeType, setNewShoeType] = useState<ShoeType>('Trainer');

  const filteredAthletes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return athletes;
    return athletes.filter((a) => a.name.toLowerCase().includes(q) || a.notes.toLowerCase().includes(q));
  }, [athletes, query]);

  const selectedAthlete = athletes.find((a) => a.id === activeAthleteId) ?? athletes[0] ?? null;

  const athleteTests = useMemo(() => {
    if (!selectedAthlete) return [];
    return tests
      .filter((t) => t.athleteId === selectedAthlete.id)
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [tests, selectedAthlete]);

  const analyzedList = useMemo(() => {
    if (!selectedAthlete) return [];
    return athleteTests.map((t) => {
      const a = analyzeTest(t, selectedAthlete);
      const m = computeMetabolicProfile(t, selectedAthlete, a);
      return { test: t, analysis: a, metabolic: m };
    });
  }, [athleteTests, selectedAthlete]);

  const trendRows = useMemo(
    () =>
      analyzedList
        .slice()
        .reverse()
        .map(({ test, analysis, metabolic }) => ({
          date: test.date,
          lt1: analysis.lt1Speed,
          lt2: analysis.lt2Speed,
          vlamax: analysis.vlamax.vlamax,
          vo2max: metabolic.valid ? metabolic.vo2max : null,
        })),
    [analyzedList]
  );

  const handleAddAthlete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateAthlete({
      name: newName.trim(),
      sex: newSex,
      age: newAge,
      weightKg: newWeight,
      hrMax: newHrMax,
      targetDistance: newTarget,
      pb10k: newPb10k,
      defaultShoes: newShoes,
      defaultShoeType: newShoeType,
      notes: '',
    });
    setNewName('');
    setShowNewForm(false);
  };

  return (
    <div className="crm-grid">
      {/* LEFT: ATHLETE LIST CRM */}
      <aside className="card stack">
        <div className="row-between">
          <h2 className="card-title">Atletenbestand</h2>
          <button
            id="btn-add-athlete"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowNewForm((v) => !v)}
          >
            <UserPlus size={13} />
            <span>Nieuw</span>
          </button>
        </div>

        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--ink-muted)' }} />
          <input
            id="crm-search"
            type="text"
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Zoek atleet..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {showNewForm && (
          <form onSubmit={handleAddAthlete} className="callout stack-sm" style={{ background: 'var(--surface-subtle)' }}>
            <div style={{ fontWeight: 700, fontSize: 12.5 }}>Nieuwe atleet aanmaken</div>
            <div className="field">
              <label>Volledige naam</label>
              <input className="input input-sm" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="bv. Jonas Vermeer" required />
            </div>
            <div className="grid-form-2" style={{ display: 'grid' }}>
              <div className="field">
                <label>Geslacht</label>
                <select className="select select-sm" value={newSex} onChange={(e) => setNewSex(e.target.value as Sex)}>
                  <option value="M">Man</option>
                  <option value="V">Vrouw</option>
                </select>
              </div>
              <div className="field">
                <label>Leeftijd</label>
                <input type="number" className="input input-sm mono" value={newAge} onChange={(e) => setNewAge(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Gewicht (kg)</label>
                <input type="number" step="0.5" className="input input-sm mono" value={newWeight} onChange={(e) => setNewWeight(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>HRmax (bpm)</label>
                <input type="number" className="input input-sm mono" value={newHrMax} onChange={(e) => setNewHrMax(Number(e.target.value))} />
              </div>
              <div className="field">
                <label>Doelafstand</label>
                <select className="select select-sm" value={newTarget} onChange={(e) => setNewTarget(e.target.value as TargetDistance)}>
                  {Object.entries(TARGET_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>10 km-tijd (mm:ss)</label>
                <input className="input input-sm mono" value={newPb10k} onChange={(e) => setNewPb10k(e.target.value)} />
              </div>
              <div className="field col-span-2">
                <label>Standaard loopschoen</label>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input className="input input-sm" value={newShoes} onChange={(e) => setNewShoes(e.target.value)} />
                  <select className="select select-sm" style={{ width: '44%' }} value={newShoeType} onChange={(e) => setNewShoeType(e.target.value as ShoeType)}>
                    <option value="Trainer">Trainer</option>
                    <option value="Carbon / superschoen">Carbon</option>
                    <option value="Wedstrijdschoen">Wedstrijd</option>
                    <option value="Spikes">Spikes</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowNewForm(false)}>Annuleren</button>
              <button type="submit" className="btn btn-primary btn-sm">Aanmaken</button>
            </div>
          </form>
        )}

        <div className="stack-sm">
          {filteredAthletes.map((a) => {
            const aTests = tests.filter((t) => t.athleteId === a.id).sort((x, y) => y.date.localeCompare(x.date));
            const lastDate = aTests[0]?.date;
            const wks = lastDate ? weeksSince(lastDate) : null;
            const needsRetest = wks !== null && wks >= 10;
            return (
              <div
                key={a.id}
                className={`athlete-card ${selectedAthlete?.id === a.id ? 'selected' : ''}`}
                onClick={() => onSelectAthlete(a.id)}
              >
                <div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                  <div className="avatar">{initials(a.name)}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }} className="truncate">{a.name}</div>
                    <div className="muted" style={{ fontSize: 11.5 }}>
                      {TARGET_LABELS[a.targetDistance]} · {aTests.length} {aTests.length === 1 ? 'test' : 'testen'}
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  {needsRetest ? (
                    <span className="badge badge-amber" title="Laatste test is ≥ 10 weken geleden">
                      <CalendarClock size={11} />
                      Hertest
                    </span>
                  ) : lastDate ? (
                    <span className="mono muted" style={{ fontSize: 11 }}>{lastDate}</span>
                  ) : (
                    <span className="badge">Nieuw</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      {/* RIGHT: ATHLETE DOSSIER + MULTI-TEST SEASON TIMELINE */}
      {selectedAthlete ? (
        <div className="stack">
          <div className="card stack">
            <div className="row-between">
              <div>
                <h2 className="card-title" style={{ fontSize: 16 }}>{selectedAthlete.name}</h2>
                <p className="card-subtitle">
                  {selectedAthlete.sex}, {selectedAthlete.age} j · {selectedAthlete.weightKg} kg · HRmax {selectedAthlete.hrMax} bpm · Doel: {TARGET_LABELS[selectedAthlete.targetDistance]} · 10 km: {selectedAthlete.pb10k}
                </p>
              </div>
              <div className="row">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => onStartNewTestForAthlete(selectedAthlete.id)}
                >
                  <Plus size={14} />
                  <span>Nieuwe pistetest starten</span>
                </button>
                <button
                  id="btn-delete-athlete"
                  type="button"
                  className="btn btn-sm"
                  style={{ color: athletes.length > 1 ? 'var(--rose)' : 'var(--ink-muted)', borderColor: athletes.length > 1 ? '#fecdd3' : 'var(--border)' }}
                  disabled={athletes.length <= 1}
                  title={athletes.length <= 1 ? 'Laatste atleet kan niet worden verwijderd' : 'Atleet verwijderen'}
                  onClick={() => onRequestDeleteAthlete(selectedAthlete)}
                >
                  <Trash2 size={13} />
                  <span>Verwijder</span>
                </button>
              </div>
            </div>

            <div className="grid-form-3" style={{ display: 'grid' }}>
              <div className="field">
                <label>Naam</label>
                <input
                  className="input input-sm"
                  value={selectedAthlete.name}
                  onChange={(e) => onUpdateAthlete({ ...selectedAthlete, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Gewicht (kg) / HRmax</label>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input
                    type="number"
                    step="0.5"
                    className="input input-sm mono"
                    value={selectedAthlete.weightKg}
                    onChange={(e) => onUpdateAthlete({ ...selectedAthlete, weightKg: Number(e.target.value) })}
                  />
                  <input
                    type="number"
                    className="input input-sm mono"
                    value={selectedAthlete.hrMax}
                    onChange={(e) => onUpdateAthlete({ ...selectedAthlete, hrMax: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div className="field">
                <label>Doelafstand / 10 km-tijd</label>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <select
                    className="select select-sm"
                    value={selectedAthlete.targetDistance}
                    onChange={(e) => onUpdateAthlete({ ...selectedAthlete, targetDistance: e.target.value as TargetDistance })}
                  >
                    {Object.entries(TARGET_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <input
                    className="input input-sm mono"
                    style={{ width: 84 }}
                    value={selectedAthlete.pb10k}
                    onChange={(e) => onUpdateAthlete({ ...selectedAthlete, pb10k: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="field">
              <label>Atleetprofiel &amp; coachnotities</label>
              <textarea
                rows={2}
                className="textarea"
                style={{ fontSize: 12.5 }}
                value={selectedAthlete.notes}
                onChange={(e) => onUpdateAthlete({ ...selectedAthlete, notes: e.target.value })}
                placeholder="Blessurehistoriek, trainingsachtergrond, schoenvoorkeur, doelen..."
              />
            </div>
          </div>

          {/* SEASON MULTI-TEST TREND CHART */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">
                <TrendingUp size={15} />
                <span>Seizoensevolutie — LT1 &amp; LT2 progressie</span>
              </h3>
              <span className="muted mono" style={{ fontSize: 11.5 }}>{athleteTests.length} testen geregistreerd</span>
            </div>
            <SeasonTrendChart rows={trendRows} />
          </div>

          {/* TEST HISTORY TABLE */}
          <div className="card card-flush">
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }} className="row-between">
              <h3 className="card-title">Testdossier van {selectedAthlete.name}</h3>
              <span className="muted" style={{ fontSize: 12 }}>Klik op Openen om een test te bekijken, of Vergelijk voor een curve-overlay</span>
            </div>
            <div className="table-wrap">
              <table className="data-table" style={{ fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '8px 8px' }}>Datum</th>
                    <th style={{ padding: '8px 7px' }}>LT1</th>
                    <th style={{ padding: '8px 7px' }}>LT2</th>
                    <th style={{ padding: '8px 7px' }}>V2/V4</th>
                    <th style={{ padding: '8px 7px' }}>V&#775;La<sub>max</sub></th>
                    <th style={{ padding: '8px 7px' }}>VO<sub>2max</sub></th>
                    <th style={{ padding: '8px 8px', textAlign: 'right' }}>Acties</th>
                  </tr>
                </thead>
                <tbody>
                  {analyzedList.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                        Nog geen testen voor deze atleet. Start een nieuwe pistetest hierboven.
                      </td>
                    </tr>
                  ) : (
                    analyzedList.map(({ test, analysis, metabolic }) => {
                      const isActive = test.id === activeTestId;
                      return (
                        <tr key={test.id} style={isActive ? { background: 'var(--accent-soft)' } : undefined}>
                          <td className="mono nowrap" style={{ fontWeight: 700, padding: '8px 8px' }}>
                            <div>{test.date} {isActive && <span className="badge badge-accent" style={{ marginLeft: 4, fontSize: 9.5, padding: '1px 6px' }}>Actief</span>}</div>
                            <div className="muted" style={{ fontSize: 10.5, fontWeight: 500, fontFamily: 'var(--font-sans)' }}>{test.shoes} ({test.shoeType})</div>
                          </td>
                          <td className="mono nowrap" style={{ padding: '8px 7px' }}>
                            {analysis.lt1Speed ? `${speedToPaceStr(analysis.lt1Speed)} (${analysis.lt1Speed.toFixed(1)})` : '—'}
                          </td>
                          <td className="mono nowrap" style={{ fontWeight: 700, padding: '8px 7px' }}>
                            {analysis.lt2Speed ? `${speedToPaceStr(analysis.lt2Speed)} (${analysis.lt2Speed.toFixed(1)})` : '—'}
                          </td>
                          <td className="mono nowrap" style={{ padding: '8px 7px' }}>
                            {analysis.v2v4Ratio ? `${analysis.v2v4Ratio.toFixed(1)}%` : '—'}
                          </td>
                          <td className="mono nowrap" style={{ padding: '8px 7px' }}>
                            {analysis.vlamax.vlamax !== null ? analysis.vlamax.vlamax.toFixed(2) : '—'}
                          </td>
                          <td className="mono nowrap" style={{ padding: '8px 7px' }}>
                            {metabolic.valid ? `${metabolic.vo2max.toFixed(1)}` : '—'}
                          </td>
                          <td className="nowrap" style={{ textAlign: 'right', padding: '8px 8px' }}>
                            <div className="row" style={{ justifyContent: 'flex-end', gap: 5, flexWrap: 'nowrap' }}>
                              <button type="button" className="btn btn-sm" onClick={() => onOpenTest(test.id)}>
                                Openen
                              </button>
                              {!isActive && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-subtle"
                                  title="Overlay vergelijken met actieve test"
                                  onClick={() => onCompareOverlay(test.id)}
                                >
                                  <GitCompare size={12} />
                                  <span>Overlay</span>
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-danger-ghost btn-delete-test"
                                title="Test verwijderen"
                                aria-label={`Test van ${test.date} verwijderen`}
                                onClick={() => onRequestDeleteTest(test)}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

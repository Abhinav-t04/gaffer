import { useEffect, useState } from 'react';
import { DIFFICULTY, clubById, migrate, planWeek, playWeek, resolveDecision, retire, setCupTeam, startNextSeason, applyDatabase, type Database, type Focus, type GameState, type Tactic } from '@gaffer/engine';
import { Finances, Transfers } from './screens/Economy';
import { StaffScreen } from './screens/Staff';
import { GalaxyScreen } from './screens/Galaxy';
import { MorePage, PRIMARY } from './screens/MorePage';
import { FacilitiesScreen } from './screens/Facilities';
import { Chirpr, Moments } from './screens/Story';
import { Backroom, Casino } from './screens/Dark';
import { Legacy } from './screens/Legacy';
import { Creator, DifficultyPick, newDraft, type Draft } from './screens/Setup';
import { Hub, Matchday } from './screens/Hub';
import { CupScreen, LeagueTable, SettingsScreen, Squad, Tactics } from './screens/Club';
import { TEXT_SCALE, load, loadDb, save, type Screen, type Session, type Settings } from './store';

const TABS: { id: Screen; label: string }[] = [
  { id: 'hub', label: 'Club hub' }, { id: 'squad', label: 'Squad' }, { id: 'tactics', label: 'Tactics' },
  { id: 'table', label: 'Table' }, { id: 'cup', label: 'Cup' }, { id: 'galaxy', label: 'Galaxy' }, { id: 'transfers', label: 'Transfers' }, { id: 'staff', label: 'Staff' }, { id: 'facilities', label: 'Facilities' }, { id: 'finances', label: 'Finances' },
  { id: 'chirpr', label: 'Chirpr' }, { id: 'moments', label: 'Legends' }, { id: 'casino', label: 'Casino' },
  { id: 'backroom', label: 'Backroom' }, { id: 'career', label: 'Career' },
  { id: 'settings', label: 'Settings' },
];

/** Apply the player's saved database edit (clubs and managers) to a new career. */
function withDb(g: GameState): GameState {
  const raw = loadDb();
  if (!raw) return g;
  try { return applyDatabase(g, JSON.parse(raw) as Database).state; } catch { return g; }
}

export function App() {
  const [session, setSession] = useState<Session>(() => {
    const saved = load();
    return { ...(saved.game ? { game: migrate(saved.game) } : {}), settings: saved.settings, screen: saved.game ? 'hub' : 'creator' };
  });
  const [draft, setDraft] = useState<Draft>(newDraft);
  const { game, settings, screen, report } = session;

  useEffect(() => { save({ ...(game ? { game } : {}), settings }); }, [game, settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = (settings.theme ?? 'Pitch').toLowerCase().replace(' ', '-');
    document.documentElement.style.fontSize = TEXT_SCALE[settings.textSize ?? 'Normal'];
  }, [settings.theme, settings.textSize]);

  const go = (s: Screen) => setSession(x => ({ ...x, screen: s }));
  const setGame = (g: GameState, s: Screen = 'hub') => setSession(x => ({ ...x, game: g, screen: s }));
  // The game keeps its own copy of the adult-content switch so the engine can swap content.
  const setSettings = (st: Settings) => setSession(x => ({ ...x, settings: st, ...(x.game ? { game: { ...x.game, adultContent: !st.familyFriendly } } : {}) }));
  const newCareer = () => { setDraft(newDraft()); setSession({ settings, screen: 'creator' }); };

  if (!game || screen === 'creator' || screen === 'difficulty') {
    return screen === 'difficulty'
      ? <DifficultyPick draft={draft} onBack={() => go('creator')} onStart={g => setGame(withDb({ ...g, adultContent: !settings.familyFriendly }))} />
      : <Creator draft={draft} setDraft={setDraft} onNext={() => go('difficulty')} />;
  }

  const club = clubById(game, game.userClubId)!;
  const over = game.sacked || !!game.flags?.retired;
  const play = (ids: string[], focus: Focus) => {
    const planned = planWeek(game, ids, focus, { adultContent: !settings.familyFriendly });
    const { state, report: r } = playWeek(planned);
    setSession(x => ({ ...x, game: state, report: r, screen: 'matchday' }));
  };

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <div className="brand">Gaffer</div>
          <span className="label">{club.name} · {game.gaffer.name} · {game.difficulty} · Season {game.season}<span className="hide-mobile"> · seed {game.seed}</span></span>
        </div>
        <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap' }} className="mono topstats">
          <span><span className="label">Budget </span>£{club.budget.toFixed(1)}M</span>
          <span><span className="label"><span className="hide-mobile">Gaffer </span>Points </span>{game.gafferPoints}</span>
          <span><span className="label">Fans </span>{Math.round(game.meters.fanMood)}</span>
        </div>
      </header>
      {screen !== 'matchday' && (
        <nav className="tabbar" aria-label="Main">
          {PRIMARY.map(t => <button key={t.id} aria-current={screen === t.id ? 'page' : undefined} onClick={() => { go(t.id); window.scrollTo({ top: 0 }); }}><span aria-hidden="true">{t.icon}</span>{t.label}</button>)}
          <button aria-current={!PRIMARY.some(t => t.id === screen) ? 'page' : undefined} onClick={() => { go('more'); window.scrollTo({ top: 0 }); }}><span aria-hidden="true">⋯</span>More</button>
        </nav>
      )}
      {screen === 'more' && <MorePage go={s => { go(s); window.scrollTo({ top: 0 }); }} />}
      {screen !== 'matchday' && (
        <nav className="nav main-nav" aria-label="Sections">
          {TABS.map(t => <button key={t.id} aria-current={screen === t.id ? 'page' : undefined}
            onClick={() => go(t.id)}>{t.label}</button>)}
        </nav>
      )}
      {(screen === 'career' || (screen === 'hub' && over)) && <Legacy game={game} onNewCareer={newCareer} />}
      {screen === 'hub' && !over && <Hub game={game} settings={settings} onPlay={play}
        onRetire={() => setGame(retire(game))}
        onCupTeam={strongest => setGame(setCupTeam(game, strongest))}
        onTutorial={step => setSettings({ ...settings, tutorialStep: step })}
        onResolve={(id, i) => { const r = resolveDecision(game, id, i); setGame(r.state); return r.message; }} onNextSeason={() => setGame(startNextSeason(game))} onNewCareer={newCareer} />}
      {screen === 'matchday' && report && <Matchday game={game} report={report} settings={settings} onDone={() => go('hub')} />}
      {screen === 'squad' && <Squad game={game} setGame={g => setGame(g, 'squad')} />}
      {screen === 'staff' && <StaffScreen game={game} setGame={g => setGame(g, 'staff')} />}
      {screen === 'tactics' && <Tactics game={game} onChange={(t: Tactic) => setGame({ ...game, tactics: { ...game.tactics, [game.userClubId]: t } }, 'tactics')} />}
      {screen === 'table' && <LeagueTable game={game} />}
      {screen === 'cup' && <CupScreen game={game} />}
      {screen === 'galaxy' && <GalaxyScreen game={game} />}
      {screen === 'facilities' && <FacilitiesScreen game={game} setGame={g => setGame(g, 'facilities')} />}
      {screen === 'transfers' && <Transfers game={game} setGame={g => setGame(g, 'transfers')} />}
      {screen === 'finances' && <Finances game={game} setGame={g => setGame(g, 'finances')} />}
      {screen === 'chirpr' && <Chirpr game={game} />}
      {screen === 'moments' && <Moments game={game} />}
      {screen === 'casino' && <Casino game={game} setGame={g => setGame(g, 'casino')} />}
      {screen === 'backroom' && <Backroom game={game} setGame={g => setGame(g, 'backroom')} />}
      {screen === 'settings' && <SettingsScreen settings={settings} setSettings={setSettings} onNewCareer={newCareer} ironman={DIFFICULTY[game.difficulty].ironman}
        game={game} onImport={g => setGame(migrate(g), 'settings')} />}
    </main>
  );
}

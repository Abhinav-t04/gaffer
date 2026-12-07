import { DIFFICULTY, MATCH, costToReach } from './config';
import { FREE_AGENT, SQUAD_MIN, applyFinances, autoResolve, boardTarget, expireContracts, generateWeekEvents, migrate, spendingCapUse } from './economy';
import { CLUBS, generateLeague, makePlayer } from './generate';
import { simulateMatch, triangle, type MatchOptions, type Side } from './match';
import { backroomWeek, emptyDark, generateDarkEvents } from './dark';
import { recordSeason } from './legacy';
import { checkAchievements } from './achievements';
import { pieWeek } from './clubhouse';
import { galaxyClubName, galaxySquad, galaxyTactic, isGalaxyClub, playGalaxyWeek, startGalaxy } from './galaxy';
import { defaultFacilities, facilitiesWeek, facilityLevel, ownerPatience } from './facilities';
import { esportsDecision, esportsWeek, kidAtIntake, marsWeek } from './oddities';
import { BREAK_AFTER, internationalBreak, nationalJobOffer, summerTournament } from './intl';
import { extrasWeek, titleParty, ultrasAfterMatch } from './extras';
import { defaultStaff, endLoans, growthBonus, squadWeek, staffEdge, staffLevel } from './squad';
import { cupUnderdogBoost, movers, playCupWeek, quickResult, startCup, tierClubs, tierName, userTier } from './leagues';
import { absWeek, afterUserMatch, ensureStory, generateStoryEvents, personalityTactic, setupUserMatch } from './story';
import { FORMATIONS, pickEleven } from './positions';
import { Rng } from './rng';
import type {
  Backstory, Club, Difficulty, Fixture, FormationName, Gaffer, GafferStat, GameState, MatchResult,
  Meters, Player, Style, TableRow, Tactic,
} from './types';

export const SEASON_WEEKS = 38;
const STATS: GafferStat[] = ['tactics', 'motivation', 'manManagement', 'discipline', 'media', 'negotiation', 'scouting', 'youth', 'fitness', 'luck'];

/** Starting builds from the creator mock (each about 310-330 points). */
export const BACKSTORY_BUILDS: Record<Backstory, number[]> = {
  'Ex-pro': [45, 75, 60, 40, 60, 35, 40, 40, 45, 40],
  'Laptop tactician': [80, 40, 45, 45, 30, 35, 60, 45, 50, 30],
  Influencer: [40, 55, 50, 30, 85, 55, 35, 35, 35, 45],
  'Ex-accountant': [45, 35, 45, 60, 30, 80, 55, 40, 40, 30],
};

export function makeGaffer(name: string, backstory: Backstory, stats?: Partial<Record<GafferStat, number>>): Gaffer {
  const base = BACKSTORY_BUILDS[backstory];
  const out = {} as Record<GafferStat, number>;
  STATS.forEach((k, i) => { out[k] = Math.max(20, Math.min(99, Math.round(stats?.[k] ?? base[i] ?? 20))); });
  return { name, backstory, stats: out };
}

export function gafferSpend(g: Gaffer): number {
  return STATS.reduce((a, k) => a + costToReach(g.stats[k]), 0);
}

/** Double round robin (circle method): 20 clubs, 38 weeks, 10 matches a week. */
export function makeFixtures(rng: Rng, clubIds: string[]): Fixture[] {
  const ids = rng.shuffle([...clubIds]);
  const n = ids.length;
  const rounds: [string, string][][] = [];
  for (let r = 0; r < n - 1; r++) {
    const round: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = ids[i] as string, b = ids[n - 1 - i] as string;
      round.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(round);
    ids.splice(1, 0, ids.pop() as string);
  }
  const fixtures: Fixture[] = [];
  rounds.forEach((round, r) => round.forEach(([h, a]) => fixtures.push({ week: r + 1, home: h, away: a })));
  rounds.forEach((round, r) => round.forEach(([h, a]) => fixtures.push({ week: r + n, home: a, away: h })));
  return fixtures;
}

/** Both tiers' league fixtures for a season. */
export function leagueFixtures(rng: Rng, clubs: Club[]): Fixture[] {
  return [1, 2].flatMap(tier => {
    const ids = clubs.filter(c => (c.tier ?? 1) === tier).map(c => c.id);
    return ids.length ? makeFixtures(rng, ids) : [];
  });
}

export interface NewGameOptions {
  seed: number;
  difficulty: Difficulty;
  gaffer: Gaffer;
  clubId?: string;
}

export function newGame(opts: NewGameOptions): GameState {
  if (gafferSpend(opts.gaffer) > 1000) throw new Error('Gaffer build costs more than 1,000 points');
  const rng = new Rng(opts.seed);
  const cfg = DIFFICULTY[opts.difficulty];
  const userClubId = opts.clubId ?? 'mut';
  const { clubs, players } = generateLeague(rng, cfg.startBudget, userClubId);
  if (opts.gaffer.backstory === 'Ex-accountant') {
    for (const p of players) if (p.clubId === userClubId) p.wage = Math.round(p.wage * 0.95);
  }
  const tactics: Record<string, Tactic> = {};
  for (const c of clubs) tactics[c.id] = aiTactic(rng, c, players.filter(p => p.clubId === c.id));
  const meters: Meters = { spirit: 70, stamina: 90, confidence: 60, boardTrust: 60, fanMood: 60 };
  if (opts.gaffer.backstory === 'Ex-pro') meters.spirit += 5;
  const state: GameState = {
    version: 1, seed: opts.seed, rngState: rng.state, difficulty: opts.difficulty, season: 1, week: 1,
    userClubId, gaffer: opts.gaffer, gafferPoints: 1000 - gafferSpend(opts.gaffer), meters,
    clubs, players, fixtures: leagueFixtures(rng, clubs), tactics,
    lossStreak: 0, weekEdge: 0, sacked: false, log: [`Season 1 begins. ${opts.gaffer.name} takes charge of ${clubs.find(c => c.id === userClubId)?.name}.`],
    finance: { ledger: [], seasonTransferSpend: 0, seasonTransferIncome: 0, seasonRevenue: 0, seasonWages: 0 },
    deductions: {}, pending: [],
    adultContent: true, managers: {}, grudges: {}, moments: [], chirps: [], loan: null, eventLog: {}, flags: {},
    dark: emptyDark(), career: [], cup: { alive: [], round: 1, userBest: 0 },
    staff: defaultStaff(opts.seed), setPieces: {}, academy: [], mentors: {}, poker: null, achievements: {}, haggle: null, intlBreaks: [],
    galaxy: { season: 1, groups: [], round: 7, userBest: 0 },
    facilities: defaultFacilities(), owner: { type: 'Owner AI', since: 1 },
  };
  startCup(state, rng);
  startGalaxy(state, rng, tierClubs(state, 1).sort((a, b) => b.rep - a.rep).slice(0, 4).map(c => c.id));
  state.rngState = rng.state;
  ensureStory(state);
  // Draw week 1's decisions from a separate stream so they never shift the season's results.
  const side = new Rng(opts.seed ^ 0x5eed);
  generateWeekEvents(state, side);
  generateStoryEvents(state, side, cfg.badEventShare);
  generateDarkEvents(state, side);
  return state;
}

/** AI picks the formation its squad fits best, and a style from its reputation. */
export function aiTactic(rng: Rng, club: Club, squad: Player[]): Tactic {
  let best: FormationName = '4-3-3', bestScore = -1;
  for (const f of Object.keys(FORMATIONS) as FormationName[]) {
    const score = pickEleven(squad, f).reduce((a, s) => a + s.rating, 0);
    if (score > bestScore) { bestScore = score; best = f; }
  }
  const style: Style = club.rep >= 80 ? rng.pick(['Press', 'Possession'] as const) : rng.pick(['Counter', 'Press', 'Possession'] as const);
  return { formation: best, mentality: club.rep >= 82 ? 'Attacking' : club.rep <= 62 ? 'Cautious' : 'Balanced', line: club.rep >= 82 ? 'High' : 'Normal', tempo: 'Normal', style };
}

/** League table for a tier (default: the user's tier). Cup ties do not count. */
export function table(state: GameState, tier: 1 | 2 = userTier(state)): TableRow[] {
  const rows = new Map<string, TableRow>(tierClubs(state, tier).map(c => [c.id, { clubId: c.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }]));
  for (const f of state.fixtures) {
    if (f.comp || f.homeGoals === undefined || f.awayGoals === undefined) continue;
    const h = rows.get(f.home), a = rows.get(f.away);
    if (!h || !a) continue;
    h.played++; a.played++; h.gf += f.homeGoals; h.ga += f.awayGoals; a.gf += f.awayGoals; a.ga += f.homeGoals;
    if (f.homeGoals > f.awayGoals) { h.won++; a.lost++; h.points += 3; }
    else if (f.homeGoals < f.awayGoals) { a.won++; h.lost++; a.points += 3; }
    else { h.drawn++; a.drawn++; h.points++; a.points++; }
  }
  for (const [id, pts] of Object.entries(state.deductions ?? {})) { const r = rows.get(id); if (r) r.points -= pts; }
  return [...rows.values()].sort((x, y) => y.points - x.points || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || x.clubId.localeCompare(y.clubId));
}

// ---------- Weekly actions ----------

export interface ActionDef {
  id: string;
  name: string;
  blurb: string;
  effects: Partial<Record<'spirit' | 'stamina' | 'confidence' | 'fanMood' | 'budget', number>>;
  /** Win-chance edge in percentage points before the difficulty multiplier. */
  edge: number;
  /** Only with adult humour on. */
  adult?: boolean;
  /** Only in Family-friendly mode (the clean swap of an adult action). */
  family?: boolean;
  /** Only before a home match. */
  homeOnly?: boolean;
}

export const ACTIONS: ActionDef[] = [
  { id: 'karaoke', name: 'Team karaoke night', blurb: 'Barry insists on ABBA. In Klingon.', effects: { spirit: 12, stamina: -4 }, edge: 2 },
  { id: 'double', name: 'Double sessions', blurb: 'Two trainings, one very tired squad.', effects: { stamina: -10 }, edge: 5 },
  { id: 'pods', name: 'Recovery pods', blurb: 'Cryo-naps. Someone saw the future.', effects: { stamina: 15 }, edge: 1 },
  { id: 'tape', name: 'Study the tape', blurb: 'They press high. Suspiciously high.', effects: { confidence: 4 }, edge: 4 },
  { id: 'presser', name: 'Hype press conference', blurb: 'Promise a win on hologram TV. 1 in 5 it backfires.', effects: { confidence: 10 }, edge: 3 },
  { id: 'sponsor', name: 'Hover-boot shoot', blurb: 'Easy money. The boots do not hover.', effects: { budget: 2.5, spirit: -5 }, edge: 0 },
  { id: 'nightout', name: 'Team night out', blurb: 'Spirit through the roof. Tomorrow is a problem.', effects: { spirit: 15 }, edge: 1, adult: true },
  { id: 'pyro', name: 'Fire up the ultras', blurb: 'Flares, smoke, noise. 30% a fine, 8% a closed stand.', effects: { fanMood: 6 }, edge: 4, adult: true, homeOnly: true },
  { id: 'tifo', name: 'Giant tifo display', blurb: 'A 200-metre banner of your face. Slightly unsettling.', effects: { fanMood: 5 }, edge: 2, family: true, homeOnly: true },
];

export type Focus = 'Attack' | 'Defence' | 'Fitness' | 'Balanced';
const FOCUS_EDGE: Record<Focus, number> = { Attack: 4, Defence: 3, Fitness: 2, Balanced: 2 };

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const clone = <T>(x: T): T => structuredClone(x);
const userSquad = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);

/** Apply this week's chosen actions and focus. Returns a new state. */
export function planWeek(state: GameState, actionIds: string[], focus: Focus = 'Balanced', opts: { adultContent?: boolean } = {}): GameState {
  const s = migrate(clone(state));
  const cfg = DIFFICULTY[s.difficulty];
  if (actionIds.length > cfg.actionsPerWeek) throw new Error(`Only ${cfg.actionsPerWeek} actions a week on ${s.difficulty}`);
  const rng = Rng.fromState(s.rngState);
  let edge = 0;
  for (const id of actionIds) {
    const a = ACTIONS.find(x => x.id === id);
    if (!a) throw new Error(`Unknown action ${id}`);
    if (a.adult && (opts.adultContent === false || !s.adultContent)) throw new Error(`${a.name} is off in Family-friendly mode`);
    if (a.family && s.adultContent && opts.adultContent !== false) throw new Error(`${a.name} is the Family-friendly version`);
    if (a.homeOnly && !s.fixtures.some(f => !f.comp && f.week === s.week && f.home === s.userClubId)) throw new Error(`${a.name} needs a home match`);
    if (id === 'pyro') s.flags.pyroWeek = absWeek(s.season, s.week);
    edge += a.edge;
    const fx = { ...a.effects };
    if (id === 'presser' && rng.chance(0.2)) { fx.confidence = -6; s.log.push('The hype press conference backfired. Chirpr is merciless.'); }
    s.meters.spirit = clamp(s.meters.spirit + (fx.spirit ?? 0));
    s.meters.confidence = clamp(s.meters.confidence + (fx.confidence ?? 0));
    s.meters.fanMood = clamp(s.meters.fanMood + (fx.fanMood ?? 0));
    const user = s.clubs.find(c => c.id === s.userClubId)!;
    user.budget = Math.round((user.budget + (fx.budget ?? 0)) * 10) / 10;
    if (fx.stamina) for (const p of userSquad(s)) p.fitness = clamp(p.fitness + fx.stamina);
    if (id === 'nightout') {
      for (const p of userSquad(s)) if (rng.chance(0.4)) p.fitness = clamp(p.fitness - 15);
      s.log.push('Night out. 40% of the squad turn up to training wearing sunglasses.');
      s.flags.nightOut = absWeek(s.season, s.week);
    }
  }
  edge += FOCUS_EDGE[focus];
  if (focus === 'Fitness') for (const p of userSquad(s)) p.fitness = clamp(p.fitness + 5);
  edge *= cfg.actionEdgeMultiplier;
  edge += Math.max(0, s.gaffer.stats.tactics - 50) * 0.1;
  s.weekEdge = Math.round(edge * 10) / 10;
  s.rngState = rng.state;
  return s;
}

// ---------- Playing a week ----------

export interface WeekReport {
  week: number;
  userMatch?: MatchResult;
  /** The user's midweek cup tie, if there was one. */
  userCupMatch?: MatchResult;
  /** The user's midweek Galaxy Cup game, if there was one. */
  userGalaxyMatch?: MatchResult;
  results: MatchResult[];
  position: number;
  sacked: boolean;
  notes: string[];
}

export function playWeek(state: GameState, userTactic?: Tactic): { state: GameState; report: WeekReport } {
  if (state.sacked) throw new Error('You have been sacked. Start a new career.');
  if (state.week > SEASON_WEEKS) throw new Error('Season is over');
  const s = migrate(clone(state));
  const cfg = DIFFICULTY[s.difficulty];
  const rng = Rng.fromState(s.rngState);
  if (userTactic) s.tactics[s.userClubId] = userTactic;
  const notes: string[] = [];
  // Unanswered press, board and transfer decisions take their default answer.
  autoResolve(s, rng);
  const suspendedBefore = new Set(s.players.filter(p => p.suspendedWeeks > 0).map(p => p.id));
  const results: MatchResult[] = [];
  let userMatch: MatchResult | undefined;
  const clubName = (id: string) => s.clubs.find(c => c.id === id)?.name ?? galaxyClubName(id);

  const myTier = userTier(s);
  const play = (f: Fixture, cupEdge = 0): MatchResult => {
    const isUser = f.home === s.userClubId || f.away === s.userClubId;
    const setup = isUser ? setupUserMatch(s, f, rng) : undefined;
    if (setup) notes.push(...setup.preNotes);
    const underdog = f.comp === 'cup' ? cupUnderdogBoost(s, f.home, f.away) : null;
    const side = (id: string): Side => {
      const tactic = id === s.userClubId ? { ...s.tactics[id]! } : isGalaxyClub(id) ? galaxyTactic(id) : personalityTactic(s, id, { ...s.tactics[id]! });
      // Hard modes: rivals counter the style you lean on.
      if (cfg.rivalsAdapt && id !== s.userClubId && isUser) {
        const mine = s.tactics[s.userClubId]!.style;
        const counter: Record<Style, Style> = { Press: 'Counter', Possession: 'Press', Counter: 'Possession' };
        if (rng.chance(0.5)) tactic.style = counter[mine];
      }
      const isMe = id === s.userClubId;
      const giant = underdog?.id === id ? underdog.boost * 60 : 0;
      // Cup rotation (default on): rest your players under 75 fitness if 14 others are fit to play.
      let squad = isGalaxyClub(id) ? galaxySquad(id) : s.players.filter(p => p.clubId === id);
      if (isMe && f.comp && !s.flags.cupStrongest) {
        const able = squad.filter(p => p.injuredWeeks === 0 && p.suspendedWeeks === 0);
        const tired = able.filter(p => p.fitness < 75).sort((x, y) => x.fitness - y.fitness);
        const rest = new Set(tired.slice(0, Math.max(0, able.length - 14)).map(p => p.id));
        squad = squad.filter(p => !rest.has(p.id));
      }
      return {
        clubId: id, clubName: clubName(id), squad, tactic,
        edge: giant + (isMe ? s.weekEdge + (s.meters.spirit - 60) * 0.05 + (setup?.edgeDelta ?? 0) + s.dark.week.edge + cupEdge + staffEdge(s) : 0),
        confidence: isMe ? s.meters.confidence : 60,
        ...(isMe ? { setPieces: { ...s.setPieces, coach: staffLevel(s, 'setpiece') } } : {}),
      };
    };
    const opts: MatchOptions = { injuryMultiplier: isUser ? cfg.injuryMultiplier : 1, commentary: isUser, ...(setup?.options ?? {}) };
    const r = simulateMatch(rng, side(f.home), side(f.away), opts);
    // The physio shortens your injuries: 10% per star above one.
    const physio = staffLevel(s, 'physio');
    const medical = facilityLevel(s, 'medical');
    if (isUser && (physio > 1 || medical !== 2)) for (const id of r.injuries) {
      const p = s.players.find(x => x.id === id && x.clubId === s.userClubId);
      if (p) p.injuredWeeks = Math.max(1, Math.ceil(p.injuredWeeks * (1 - 0.1 * (physio - 1)) * (1 - 0.08 * (medical - 2))));
    }
    return r;
  };

  for (const f of s.fixtures.filter(x => x.week === s.week && !x.comp)) {
    const isUser = f.home === s.userClubId || f.away === s.userClubId;
    if (s.clubs.find(c => c.id === f.home)?.tier !== myTier && !isUser) {
      // The other tier: a quick result from team strength.
      [f.homeGoals, f.awayGoals] = quickResult(rng, s, f.home, f.away);
      continue;
    }
    const r = play(f);
    f.homeGoals = r.homeGoals; f.awayGoals = r.awayGoals;
    results.push(r);
    if (isUser) userMatch = r;
  }

  // Midweek: the Hyper Cuppa. Two games in a week is what drains a squad.
  let userCupMatch: MatchResult | undefined;
  const cupWeek = playCupWeek(s, rng, f => {
    const r = play(f);
    userCupMatch = r;
    return [r.homeGoals, r.awayGoals];
  });
  if (userCupMatch && cupWeek.userTie) {
    const tie = cupWeek.userTie;
    const home = tie.home === s.userClubId;
    const opp = home ? tie.away : tie.home;
    const won = tie.winner === s.userClubId, lost = !!tie.winner && !won;
    const m = s.meters;
    if (won) {
      m.spirit = clamp(m.spirit + 3); m.confidence = clamp(m.confidence + 4); m.fanMood = clamp(m.fanMood + 3);
      s.gafferPoints += Math.round((tie.round === 5 ? 200 : 10) * cfg.gafferPointsMultiplier);
      if (tie.round === 5) {
        m.boardTrust = clamp(m.boardTrust + 10); m.fanMood = clamp(m.fanMood + 15);
        s.flags.cupWon = s.season;
      }
    } else if (lost) {
      const oppClub = s.clubs.find(c => c.id === opp)!, me = s.clubs.find(c => c.id === s.userClubId)!;
      const giantKilled = (oppClub.tier ?? 1) > (me.tier ?? 1) || oppClub.rep + 12 <= me.rep;
      m.confidence = clamp(m.confidence - 3);
      if (giantKilled) {
        m.fanMood = clamp(m.fanMood - 8); m.boardTrust = clamp(m.boardTrust - 4 * cfg.boardHarshness);
        cupWeek.notes.push(`Giant-killed by ${oppClub.name}. The memes are already out.`);
      }
    }
  }
  notes.push(...cupWeek.notes);

  // Midweek: the Galaxy Cup.
  let userGalaxyMatch: MatchResult | undefined;
  const gx = playGalaxyWeek(s, rng, f => { const r = play(f); userGalaxyMatch = r; return [r.homeGoals, r.awayGoals]; });
  if (userGalaxyMatch && gx.userTie) {
    const t = gx.userTie, mine = t.home === s.userClubId ? t.homeGoals! : t.awayGoals!, theirs = t.home === s.userClubId ? t.awayGoals! : t.homeGoals!;
    const m = s.meters;
    if (t.winner === s.userClubId || (!t.winner && mine > theirs)) {
      m.spirit = clamp(m.spirit + 3); m.confidence = clamp(m.confidence + 4); m.fanMood = clamp(m.fanMood + 3);
      s.gafferPoints += Math.round((t.round === 6 ? 300 : 20) * cfg.gafferPointsMultiplier);
      if (t.round === 6) { m.boardTrust = clamp(m.boardTrust + 12); m.fanMood = clamp(m.fanMood + 15); }
    } else if (mine < theirs || (t.winner && t.winner !== s.userClubId)) m.confidence = clamp(m.confidence - 3);
  }
  notes.push(...gx.notes);

  // Suspensions served, yellow-card bans, weekly recovery.
  for (const p of s.players) {
    if (suspendedBefore.has(p.id)) p.suspendedWeeks = Math.max(0, p.suspendedWeeks - 1);
    if (p.yellowCards >= 5) { p.yellowCards = 0; p.suspendedWeeks = Math.max(p.suspendedWeeks, 1); }
    if (p.injuredWeeks > 0) p.injuredWeeks--;
    const isUser = p.clubId === s.userClubId;
    const rec = MATCH.weeklyRecovery * (isUser ? cfg.staminaRecovery * (1 + (s.gaffer.stats.fitness - 50) / 200) : 1) + (isUser ? 1.5 * (staffLevel(s, 'physio') - 1) + 1.5 * (facilityLevel(s, 'training') - 2) : 0);
    p.fitness = clamp(Math.round(p.fitness + rec));
  }

  applyFinances(s);
  notes.push(...facilitiesWeek(s, rng));
  const pieNote = pieWeek(s, s.fixtures.some(f => !f.comp && f.week === s.week && f.home === s.userClubId));
  if (pieNote) notes.push(pieNote);

  // The user's result moves the meters, board and Gaffer Points.
  if (userMatch) {
    const home = userMatch.home === s.userClubId;
    const mine = home ? userMatch.homeGoals : userMatch.awayGoals;
    const theirs = home ? userMatch.awayGoals : userMatch.homeGoals;
    const gp = cfg.gafferPointsMultiplier;
    const m = s.meters;
    const motivation = 1 - (s.gaffer.stats.motivation - 50) / 150;
    if (mine > theirs) {
      m.spirit = clamp(m.spirit + 4); m.confidence = clamp(m.confidence + 6); m.fanMood = clamp(m.fanMood + 4);
      m.boardTrust = clamp(m.boardTrust + 3); s.lossStreak = 0; s.gafferPoints += Math.round(15 * gp);
    } else if (mine === theirs) {
      m.confidence = clamp(m.confidence - 1); m.boardTrust = clamp(m.boardTrust - 0.5);
    } else {
      m.spirit = clamp(m.spirit - 5 * motivation); m.confidence = clamp(m.confidence - 7);
      m.fanMood = clamp(m.fanMood - 5); m.boardTrust = clamp(m.boardTrust - 4 * cfg.boardHarshness * ownerPatience(s)); s.lossStreak++;
    }
    if (theirs === 0) s.gafferPoints += Math.round(5 * gp);
    if (s.gaffer.backstory === 'Influencer') m.fanMood = Math.max(40, m.fanMood);
    // Spirit drifts back toward 60, players' morale follows spirit.
    m.spirit = clamp(m.spirit + (60 - m.spirit) * 0.05);
    for (const p of userSquad(s)) p.morale = clamp(Math.round(p.morale + (m.spirit - p.morale) * 0.2));
    notes.push(`${clubName(userMatch.home)} ${userMatch.homeGoals}–${userMatch.awayGoals} ${clubName(userMatch.away)}`);
    notes.push(...afterUserMatch(s, rng, userMatch, gp));
    notes.push(...backroomWeek(s, rng, mine > theirs));
    notes.push(...ultrasAfterMatch(s, rng));
    if (s.flags.fairytale === s.season) m.spirit = Math.max(70, m.spirit);
  }

  // Board judges league position against reputation once the table settles.
  const t = table(s);
  const position = t.findIndex(r => r.clubId === s.userClubId) + 1;
  if (s.week >= 6) {
    const expected = tierClubs(s, myTier).sort((a, b) => b.rep - a.rep).findIndex(c => c.id === s.userClubId) + 1;
    s.meters.boardTrust = clamp(s.meters.boardTrust + (expected - position) * 0.15 * (position > expected ? cfg.boardHarshness * ownerPatience(s) : 1));
  }
  const m = s.meters;
  // Stamina meter = fitness of the likely starting XI, so a tired first team is not hidden by a fresh bench.
  const xi = pickEleven(userSquad(s), s.tactics[s.userClubId]!.formation);
  m.stamina = Math.round(xi.reduce((a, x) => a + x.player.fitness, 0) / Math.max(1, xi.length));
  for (const k of ['spirit', 'confidence', 'boardTrust', 'fanMood'] as const) m[k] = Math.round(m[k] * 10) / 10;

  if (s.lossStreak >= cfg.lossesToSack || m.boardTrust <= 0) {
    s.sacked = true;
    s.gafferPoints = Math.round(s.gafferPoints * 0.9);
    notes.push(s.lossStreak >= cfg.lossesToSack ? `Sacked after ${s.lossStreak} straight defeats.` : 'Sacked: the board has lost all trust.');
  }

  s.week++;
  s.weekEdge = 0;
  if (s.week > SEASON_WEEKS && !s.sacked) {
    if (s.dark.watchdogFlags > 0) {
      const pts = 3 * s.dark.watchdogFlags;
      s.deductions[s.userClubId] = (s.deductions[s.userClubId] ?? 0) + pts;
      notes.push(`Spending Watchdog: ${s.dark.watchdogFlags} casino flag${s.dark.watchdogFlags === 1 ? '' : 's'}, ${pts} points deducted.`);
    }
    // Spending cap: 3 points off for every 5% over.
    const cap = spendingCapUse(s);
    if (cap > 100) {
      const pts = 3 * Math.ceil((cap - 100) / 5);
      s.deductions[s.userClubId] = (s.deductions[s.userClubId] ?? 0) + pts;
      notes.push(`Spending cap breached (${cap}%): ${pts} points deducted.`);
    }
    const finalPos = table(s).findIndex(r => r.clubId === s.userClubId) + 1;
    const target = boardTarget(s);
    if (target !== undefined && finalPos > target) {
      s.meters.boardTrust = clamp(s.meters.boardTrust - 15);
      notes.push(`Missed the board's target of ${target}. Trust −15.`);
    }
    s.gafferPoints += Math.round(100 * cfg.gafferPointsMultiplier);
    const t2 = table(s).find(r => r.clubId === s.userClubId)!;
    if (s.flags.invincibles === s.season && t2.lost === 0) {
      s.gafferPoints += Math.round(500 * cfg.gafferPointsMultiplier);
      notes.push('INVINCIBLES. A whole season unbeaten. +500 Gaffer Points.');
    }
    notes.push(`Season ${s.season} survived. Final position: ${finalPos} in the ${tierName(myTier)}.`);
    if (myTier === 1 && finalPos > 17) notes.push('Relegated to the Second Division. The board is not happy.');
    if (myTier === 2 && finalPos <= 3) { notes.push('PROMOTED to the Hyperleague!'); s.gafferPoints += Math.round(150 * cfg.gafferPointsMultiplier); }
    recordSeason(s);
    const won = myTier === 1 && finalPos === 1 ? 'Title' : s.flags.galaxyWon === s.season ? 'Galaxy Cup' : s.flags.cupWon === s.season ? 'Cup' : myTier === 2 && finalPos <= 3 ? 'Promotion' : '';
    if (won) notes.push(...titleParty(s, rng, won));
    notes.push(...summerTournament(s, rng));
  }
  if (!s.sacked && s.week <= SEASON_WEEKS && BREAK_AFTER.includes(s.week - 1)) notes.push(...internationalBreak(s, rng, s.week - 1));
  if (!s.sacked && s.week <= SEASON_WEEKS) {
    if (s.week === 2) { const offer = nationalJobOffer(s); if (offer) s.pending.push(offer); }
    notes.push(...squadWeek(s, rng));
    const kid = kidAtIntake(s, rng); if (kid) notes.push(kid);
    const es = esportsDecision(s); if (es) s.pending.push(es);
    notes.push(...esportsWeek(s, rng), ...marsWeek(s, rng));
    generateWeekEvents(s, rng);
    extrasWeek(s);
    generateStoryEvents(s, rng, cfg.badEventShare);
    generateDarkEvents(s, rng);
  }
  notes.push(...checkAchievements(s));
  s.rngState = rng.state;
  s.log.push(...notes.map(n => `S${s.season} W${s.week - 1}: ${n}`));
  return { state: s, report: { week: s.week - 1, ...(userMatch ? { userMatch } : {}), ...(userCupMatch ? { userCupMatch } : {}), ...(userGalaxyMatch ? { userGalaxyMatch } : {}), results, position, sacked: s.sacked, notes } };
}

/**
 * Roll a finished season into the next: players age and develop, prize money
 * is paid by final position, the board half-resets, new fixtures are drawn.
 * Contracts renew automatically until the contracts system lands (build step 3).
 */
export function startNextSeason(state: GameState): GameState {
  if (state.sacked) throw new Error('You have been sacked. Start a new career.');
  if (state.week <= SEASON_WEEKS) throw new Error('The season is not over yet');
  if (state.flags?.retired) throw new Error('You have retired.');
  const s = migrate(clone(state));
  const rng = Rng.fromState(s.rngState);
  const final1 = table(s, 1), final2 = table(s, 2);
  const { down, up } = movers(final1, final2);
  for (const p of s.players) {
    p.age++;
    const a = p.attrs;
    if (p.age <= 23) {
      const room = Math.max(0, p.potential - (a.att + a.def + a.pac + a.tec + a.men) / 5);
      const mine = p.clubId === s.userClubId || p.loan?.from === s.userClubId;
      const grow = Math.min(room, rng.int(1, p.trait === 'Wonderkid' ? 6 : 4) + (mine ? growthBonus(s, p) : 0));
      for (const k of ['att', 'def', 'pac', 'tec', 'men'] as const) a[k] = Math.min(99, Math.round(a[k] + grow * (0.6 + rng.next() * 0.8)));
    } else if (p.age >= 31) {
      a.pac = Math.max(20, a.pac - rng.int(1, 4));
      a.att = Math.max(20, a.att - rng.int(0, 2));
      a.men = Math.min(99, a.men + 1);
    }
    p.fitness = 100; p.injuredWeeks = 0; p.suspendedWeeks = 0; p.yellowCards = 0;
  }
  const pay = (rows: { clubId: string }[], per: number) => rows.forEach((row, i) => {
    const club = s.clubs.find(c => c.id === row.clubId)!;
    club.budget = Math.round((club.budget + (rows.length - i) * per) * 10) / 10;
  });
  pay(final1, 2.5); pay(final2, 0.6);
  // Promotion and relegation: three up, three down. Parachute money softens the fall.
  for (const id of down) {
    const c = s.clubs.find(x => x.id === id)!;
    c.tier = 2; c.rep = Math.max(40, c.rep - 3); c.budget = Math.round((c.budget + 12) * 10) / 10;
  }
  for (const id of up) {
    const c = s.clubs.find(x => x.id === id)!;
    c.tier = 1; c.rep = Math.min(95, c.rep + 3); c.budget = Math.round((c.budget + 10) * 10) / 10;
  }
  const name = (id: string) => s.clubs.find(c => c.id === id)?.name ?? id;
  s.log.push(`Relegated: ${down.map(name).join(', ')}. Promoted: ${up.map(name).join(', ')}.`);
  if (down.includes(s.userClubId)) {
    s.meters.boardTrust = Math.max(5, s.meters.boardTrust - 20);
    s.log.push('Life in the Second Division. £12M parachute money. The board wants an instant bounce back.');
  }
  if (up.includes(s.userClubId)) {
    s.meters.boardTrust = Math.min(100, s.meters.boardTrust + 15);
    s.meters.fanMood = Math.min(100, s.meters.fanMood + 15);
  }
  const back = endLoans(s);
  if (back.length) s.log.push(`Back from loan: ${back.join(', ')}.`);
  s.academy = [];
  for (const [young, vet] of Object.entries(s.mentors)) {
    const y = s.players.find(p => p.id === young), v = s.players.find(p => p.id === vet);
    if (!y || !v || y.age > 21 || y.clubId !== s.userClubId || v.clubId !== s.userClubId) delete s.mentors[young];
  }
  const left = expireContracts(s, rng);
  if (left.length) s.log.push(`Contracts ran out: ${left.join(', ')} left on a free.`);
  refillSquads(s, rng);
  s.meters.boardTrust = Math.round(s.meters.boardTrust + (60 - s.meters.boardTrust) * 0.5);
  s.finance.seasonTransferSpend = 0; s.finance.seasonTransferIncome = 0; s.finance.seasonRevenue = 0; s.finance.seasonWages = 0;
  s.deductions = {};
  s.pending = [];
  s.meters.stamina = 100;
  s.season++;
  s.week = 1;
  s.lossStreak = 0;
  s.weekEdge = 0;
  s.fixtures = leagueFixtures(rng, s.clubs);
  startCup(s, rng);
  startGalaxy(s, rng, final1.slice(0, 4).map(r => r.clubId).filter(id => s.clubs.find(c => c.id === id)?.tier === 1));
  for (const c of s.clubs) if (c.id !== s.userClubId) s.tactics[c.id] = aiTactic(rng, c, s.players.filter(p => p.clubId === c.id));
  for (const k of Object.keys(s.grudges)) s.grudges[k] = Math.round((s.grudges[k] ?? 0) * 0.7);
  s.log.push(`Season ${s.season} begins.`);
  generateWeekEvents(s, rng);
  s.dark.watchdogFlags = 0; s.dark.casinoNet = 0; s.dark.casinoWorst = 0; s.dark.blackjack = null;
  generateStoryEvents(s, rng, DIFFICULTY[s.difficulty].badEventShare);
  generateDarkEvents(s, rng);
  s.rngState = rng.state;
  return s;
}

/** AI clubs sign free agents back to 22; your club gets academy kids if below the minimum. */
function refillSquads(s: GameState, rng: Rng): void {
  let n = s.players.reduce((m, p) => Math.max(m, Number(p.id.slice(1)) || 0), 0);
  for (const club of s.clubs) {
    const squad = () => s.players.filter(p => p.clubId === club.id);
    if (club.id !== s.userClubId) {
      while (squad().length < 22) {
        const free = s.players.filter(p => p.clubId === FREE_AGENT).sort((a, b) => b.attrs.tec + b.attrs.def - a.attrs.tec - a.attrs.def)[0];
        if (free && rng.chance(0.7)) { free.clubId = club.id; free.contractYears = rng.int(1, 3); continue; }
        const pos = rng.pick(['CB', 'CM', 'ST', 'LB', 'RB', 'GK', 'LW', 'RW'] as const);
        s.players.push(makePlayer(rng, `p${++n}`, club.id, pos, club.rep - 8, `Academy ${pos} ${n}`, 1));
      }
    } else {
      while (squad().length < SQUAD_MIN) {
        const pos = rng.pick(['CB', 'CM', 'ST', 'LB', 'RB', 'GK'] as const);
        const kid = makePlayer(rng, `p${++n}`, club.id, pos, club.rep - 15, `Academy ${pos} ${n}`, 2);
        kid.age = rng.int(17, 19);
        s.players.push(kid);
        s.log.push(`Academy kid ${kid.name} promoted to fill the squad.`);
      }
    }
  }
}

export function clubById(state: GameState, id: string): Club | undefined {
  return state.clubs.find(c => c.id === id);
}

export { CLUBS, triangle };

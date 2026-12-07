/**
 * Achievements (v1.1). Each is a check on the game state; new ones are
 * recorded with the season and week they were earned, and pay Gaffer Points.
 */
import { DIFFICULTY } from './config';
import type { GameState } from './types';

export interface Achievement { id: string; name: string; desc: string; check: (s: GameState) => boolean }

const mine = (s: GameState) => s.players.filter(p => p.clubId === s.userClubId);
const leagueResults = (s: GameState) => s.fixtures
  .filter(f => !f.comp && f.homeGoals !== undefined && (f.home === s.userClubId || f.away === s.userClubId))
  .sort((a, b) => a.week - b.week)
  .map(f => { const h = f.home === s.userClubId; const m = h ? f.homeGoals! : f.awayGoals!, t = h ? f.awayGoals! : f.homeGoals!; return { m, t }; });

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-win', name: 'Off the mark', desc: 'Win your first league match.', check: s => leagueResults(s).some(r => r.m > r.t) || s.career.some(c => c.won > 0) },
  { id: 'thrashing', name: 'Thrashing', desc: 'Win a league match by five or more.', check: s => leagueResults(s).some(r => r.m - r.t >= 5) },
  { id: 'unbeaten-10', name: 'Ten without defeat', desc: 'Go ten league matches unbeaten in a season.', check: s => { let run = 0; for (const r of leagueResults(s)) { run = r.m >= r.t ? run + 1 : 0; if (run >= 10) return true; } return false; } },
  { id: 'champions', name: 'Champions', desc: 'Win the Hyperleague.', check: s => s.career.some(c => c.position === 1 && (c.tier ?? 1) === 1) },
  { id: 'cup', name: 'Cup winners', desc: 'Win the Hyper Cuppa.', check: s => s.career.some(c => c.cup === 6) || s.flags.cupWon !== undefined },
  { id: 'double', name: 'The Double', desc: 'League and cup in the same season.', check: s => s.career.some(c => c.position === 1 && (c.tier ?? 1) === 1 && c.cup === 6) },
  { id: 'giant-killer', name: 'Giant-killer', desc: 'Knock a club with 15+ more reputation out of the cup.', check: s => s.fixtures.some(f => f.comp === 'cup' && f.winner === s.userClubId && (s.clubs.find(c => c.id === (f.home === s.userClubId ? f.away : f.home))?.rep ?? 0) >= (s.clubs.find(c => c.id === s.userClubId)?.rep ?? 0) + 15) },
  { id: 'galaxy', name: 'Kings of the Galaxy', desc: 'Win the Galaxy Cup.', check: s => s.flags.galaxyWon !== undefined },
  { id: 'stadium', name: 'Theatre of Hover-Dreams', desc: 'Build the stadium to level 5.', check: s => (s.facilities?.levels.stadium ?? 3) >= 5 },
  { id: 'rug-pull', name: 'Rugged', desc: 'Survive a crypto owner vanishing with the money.', check: s => s.flags.rugPull !== undefined },
  { id: 'promoted', name: 'Up we go', desc: 'Win promotion from the Second Division.', check: s => s.career.some(c => c.move === 'up') },
  { id: 'survivor', name: 'Survived Christmas', desc: 'Finish a season on Sacked by Christmas.', check: s => s.difficulty === 'Sacked by Christmas' && s.career.length > 0 },
  { id: 'decade', name: 'A decade in the dugout', desc: 'Reach season 10.', check: s => s.season >= 10 },
  { id: 'academy', name: 'Homegrown', desc: 'Sign a prospect from the academy.', check: s => mine(s).some(p => p.academy) },
  { id: 'loan-ranger', name: 'Loan ranger', desc: 'Send a player out on loan.', check: s => s.players.some(p => p.loan?.from === s.userClubId) },
  { id: 'dream-team', name: 'Dream backroom', desc: 'Every staff role at 3 stars or more.', check: s => Object.values(s.staff ?? {}).length === 6 && Object.values(s.staff).every(m => m.level >= 3) },
  { id: 'collector', name: 'Collector', desc: 'Collect five Legends moments in one career.', check: s => new Set(s.moments.map(m => m.id)).size >= 5 },
  { id: 'high-roller', name: 'High roller', desc: 'Be £10M up at the casino in a season.', check: s => s.dark.casinoNet >= 10 },
  { id: 'cleaned-out', name: 'Card shark', desc: 'Clean a player out at poker night.', check: s => !!s.flags.cleanedOut },
  { id: 'long-shot', name: 'Long shot', desc: 'Win a robo-dog bet at odds of 10 or more.', check: s => !!s.flags.longShot },
  { id: 'party', name: 'What happens on the bus', desc: 'Survive a trophy parade.', check: s => s.flags.bender !== undefined },
  { id: 'clean', name: 'Clean hands', desc: 'Finish a season without a single Backroom deal.', check: s => s.career.length > 0 && s.dark.lastDealAbs < 0 && s.dark.evidence === 0 },
];

/** Record newly earned achievements; returns their names. Each pays 25 Gaffer Points (difficulty-scaled). */
export function checkAchievements(s: GameState): string[] {
  s.achievements ??= {};
  const out: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (s.achievements[a.id] || !a.check(s)) continue;
    s.achievements[a.id] = { season: s.season, week: Math.min(38, s.week) };
    s.gafferPoints += Math.round(25 * DIFFICULTY[s.difficulty].gafferPointsMultiplier);
    out.push(`Achievement: ${a.name}. ${a.desc}`);
  }
  return out;
}

/** Cup team choice: rotate tired players (default) or play the strongest side. */
export function setCupTeam(state: GameState, strongest: boolean): GameState {
  const s = structuredClone(state);
  if (strongest) s.flags.cupStrongest = 1; else delete s.flags.cupStrongest;
  return s;
}

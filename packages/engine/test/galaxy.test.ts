import { describe, expect, it } from 'vitest';
import { GALAXY_WEEKS, SEASON_WEEKS, galaxyGroups, galaxySquad, makeGaffer, newGame, playWeek, seasonScore, startNextSeason } from '../src/index';
import type { GameState } from '../src/index';

const g = makeGaffer('Galaxy', 'Ex-pro');
const full = (s: GameState) => { for (let w = 0; w < SEASON_WEEKS; w++) { s.lossStreak = 0; s = playWeek({ ...s, pending: [] }).state; s.sacked = false; } return s; };

describe('Galaxy Cup', () => {
  it('runs groups, quarter-finals, semis and a final', () => {
    const s = full(newGame({ seed: 81, difficulty: 'Sunday League', gaffer: g, clubId: 'lvp' }));
    const gx = s.fixtures.filter(f => f.comp === 'galaxy');
    expect(gx.filter(f => f.round! <= 3)).toHaveLength(24);
    expect(gx.filter(f => f.round === 4)).toHaveLength(4);
    expect(gx.filter(f => f.round === 5)).toHaveLength(2);
    expect(gx.filter(f => f.round === 6)).toHaveLength(1);
    expect(gx.every(f => f.homeGoals !== undefined)).toBe(true);
    expect(gx.every(f => f.week === GALAXY_WEEKS[f.round!])).toBe(true);
    expect(s.galaxy.winner).toBeDefined();
    expect(galaxyGroups(s).every(t => t.every(r => r.p === 3))).toBe(true);
    expect(s.career[0]!.galaxy).toBeGreaterThanOrEqual(1);
    expect(gx.some(f => f.home === 'lvp' || f.away === 'lvp')).toBe(true);
  });
  it('qualifies next season from the final top four', () => {
    const s = full(newGame({ seed: 82, difficulty: 'Sunday League', gaffer: g }));
    const n = startNextSeason(s);
    const home = n.galaxy.groups.map(x => x[0]);
    expect(home).toHaveLength(4);
    for (const id of home) expect(n.clubs.find(c => c.id === id)?.tier).toBe(1);
    expect(n.galaxy.userBest).toBe(home.includes('mut') ? 1 : 0);
  });
  it('foreign squads are stable and never stored', () => {
    expect(galaxySquad('gx-rmd').map(p => p.name)).toEqual(galaxySquad('gx-rmd').map(p => p.name));
    const s = newGame({ seed: 83, difficulty: 'Gaffer', gaffer: g });
    expect(s.players.some(p => p.clubId.startsWith('gx-'))).toBe(false);
  });
  it('a Galaxy win is worth 250 legacy points', () => {
    const base = { season: 1, clubId: 'mut', position: 5, points: 60, won: 17, drawn: 9, lost: 12, gf: 55, ga: 45 };
    expect(seasonScore({ ...base, galaxy: 7 }) - seasonScore(base)).toBe(250);
  });
});

import { describe, expect, it } from 'vitest';
import {
  CUP_WEEKS, SEASON_WEEKS, Rng, careerSummary, makeGaffer, migrate, newGame, playWeek, quickResult, seasonScore,
  shootout, startNextSeason, table, tierClubs,
} from '../src/index';
import type { GameState } from '../src/index';

const gaffer = makeGaffer('Tiers', 'Ex-pro');
const fullSeason = (s: GameState) => { for (let w = 0; w < SEASON_WEEKS; w++) { s = playWeek(s).state; s.sacked = false; } return s; };

describe('two tiers', () => {
  it('plays a full season in both tiers', () => {
    const s = fullSeason(newGame({ seed: 7, difficulty: 'Sunday League', gaffer }));
    for (const tier of [1, 2] as const) {
      const t = table(s, tier);
      expect(t).toHaveLength(20);
      expect(t.every(r => r.played === 38)).toBe(true);
    }
    // The user's table is the default.
    expect(table(s).some(r => r.clubId === 'mut')).toBe(true);
  });

  it('sends three down and brings three up', () => {
    const s = fullSeason(newGame({ seed: 8, difficulty: 'Sunday League', gaffer }));
    const down = table(s, 1).slice(-3).map(r => r.clubId), up = table(s, 2).slice(0, 3).map(r => r.clubId);
    const n = startNextSeason(s);
    for (const id of down) expect(n.clubs.find(c => c.id === id)?.tier).toBe(2);
    for (const id of up) expect(n.clubs.find(c => c.id === id)?.tier).toBe(1);
    expect(tierClubs(n, 1)).toHaveLength(20);
    expect(n.fixtures.filter(f => !f.comp)).toHaveLength(760);
  });

  it('a relegated user plays the next season in the Second Division', () => {
    let s = fullSeason(newGame({ seed: 9, difficulty: 'Sunday League', gaffer }));
    // Force the user into the drop zone by deducting points.
    s.deductions.mut = 200;
    s = startNextSeason(s);
    expect(s.clubs.find(c => c.id === 'mut')?.tier).toBe(2);
    expect(table(s).some(r => r.clubId === 'lcz' || r.clubId === 'ltn')).toBe(true);
    s = playWeek(s).state;
    expect(s.fixtures.some(f => !f.comp && f.week === 1 && (f.home === 'mut' || f.away === 'mut') && f.homeGoals !== undefined)).toBe(true);
  });

  it('quick results score about 2.7 goals a match', () => {
    const s = newGame({ seed: 10, difficulty: 'Gaffer', gaffer });
    const rng = new Rng(5);
    const ids = tierClubs(s, 2).map(c => c.id);
    let goals = 0, home = 0, draw = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const h = ids[i % 20]!, a = ids[(i * 7 + 3) % 20]!;
      if (h === a) continue;
      const [x, y] = quickResult(rng, s, h, a);
      goals += x + y; if (x > y) home++; else if (x === y) draw++;
    }
    expect(goals / n).toBeGreaterThan(2.3);
    expect(goals / n).toBeLessThan(3.2);
    expect(home / n).toBeGreaterThan(0.36);
    expect(draw / n).toBeGreaterThan(0.18);
  });
});

describe('Hyper Cuppa', () => {
  it('runs 32 clubs down to one winner by week 36, with replays and penalties', () => {
    const s = fullSeason(newGame({ seed: 11, difficulty: 'Sunday League', gaffer }));
    const cup = s.fixtures.filter(f => f.comp === 'cup');
    expect(cup.filter(f => f.round === 1 && !f.replay)).toHaveLength(16);
    expect(cup.filter(f => f.round === 5 && !f.replay)).toHaveLength(1);
    expect(s.cup.round).toBe(6);
    expect(s.cup.winner).toBeDefined();
    for (const f of cup) {
      expect(f.homeGoals).toBeDefined();
      if (f.round! >= 3) expect(f.winner).toBeDefined();
      if (f.replay) expect(f.week).toBe(CUP_WEEKS[f.round!]! + 1);
    }
  });

  it('includes the user every season and records the best round', () => {
    const s = fullSeason(newGame({ seed: 12, difficulty: 'Sunday League', gaffer }));
    expect(s.fixtures.some(f => f.comp === 'cup' && f.round === 1 && (f.home === 'mut' || f.away === 'mut'))).toBe(true);
    expect(s.cup.userBest).toBeGreaterThanOrEqual(1);
    expect(s.career[0]!.cup).toBe(s.cup.userBest);
  });

  it('shoot-outs always have a winner', () => {
    const s = newGame({ seed: 13, difficulty: 'Gaffer', gaffer });
    const rng = new Rng(2);
    for (let i = 0; i < 300; i++) { const [h, a] = shootout(rng, s, 'mut', 'mct'); expect(h).not.toBe(a); }
  });

  it('scores cups and promotion in the legacy', () => {
    const base = { season: 1, clubId: 'mut', points: 60, won: 18, drawn: 6, lost: 14, gf: 50, ga: 40 };
    expect(seasonScore({ ...base, position: 8, cup: 6 }) - seasonScore({ ...base, position: 8 })).toBe(150);
    expect(seasonScore({ ...base, position: 2, tier: 2, move: 'up' })).toBeGreaterThan(seasonScore({ ...base, position: 2, tier: 2 }));
    const s = newGame({ seed: 14, difficulty: 'Gaffer', gaffer });
    s.career = [{ ...base, position: 8, cup: 6 }];
    expect(careerSummary(s).cups).toBe(1);
  });
});

describe('old saves', () => {
  it('gain a Second Division mid-season and keep playing', () => {
    let s = newGame({ seed: 15, difficulty: 'Gaffer', gaffer });
    for (let w = 0; w < 5; w++) s = playWeek(s).state;
    // Shape of a v1.0 save: one tier, no cup.
    const old = structuredClone(s) as Partial<GameState> & GameState;
    old.clubs = old.clubs.filter(c => c.tier === 1).map(c => { const { tier: _t, ...rest } = c; return rest; });
    old.players = old.players.filter(p => old.clubs.some(c => c.id === p.clubId) || p.clubId === 'free');
    old.fixtures = old.fixtures.filter(f => !f.comp && old.clubs.some(c => c.id === f.home));
    delete (old as Partial<GameState>).cup;
    const m = migrate(old);
    expect(tierClubs(m, 2)).toHaveLength(20);
    expect(table(m, 2).every(r => r.played === 5)).toBe(true);
    let x = m;
    for (let w = 0; w < 3; w++) x = playWeek(x).state;
    expect(table(x, 1).find(r => r.clubId === 'mut')!.played).toBe(8);
  });
});

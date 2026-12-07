import { describe, expect, it } from 'vitest';
import {
  BACKSTORY_BUILDS, CLUBS, DIFFICULTY, Rng, SEASON_WEEKS, costToReach, gafferSpend, generateLeague, makeFixtures,
  makeGaffer, newGame, planWeek, playWeek, positionFit, simulateMatch, startNextSeason, table, triangle,
} from '../src/index';
import type { Backstory, GameState, Tactic } from '../src/index';

const gaffer = makeGaffer('Test Gaffer', 'Ex-pro');
const play = (s: GameState, weeks: number) => {
  for (let i = 0; i < weeks; i++) s = playWeek(s).state;
  return s;
};

describe('Rng', () => {
  it('replays the same sequence for the same seed', () => {
    const a = new Rng(42), b = new Rng(42);
    expect(Array.from({ length: 5 }, () => a.next())).toEqual(Array.from({ length: 5 }, () => b.next()));
  });
  it('resumes from a saved state', () => {
    const a = new Rng(7);
    a.next();
    const b = Rng.fromState(a.state);
    expect(b.next()).toBe(a.next());
  });
  it('keeps int() inside its bounds', () => {
    const r = new Rng(1);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
});

describe('positions', () => {
  it('matches the fit table in the systems bible', () => {
    expect(positionFit('ST', 'ST')).toBe(1);
    expect(positionFit('LB', 'RB')).toBe(0.94);
    expect(positionFit('CM', 'AM')).toBe(0.84);
    expect(positionFit('CB', 'ST')).toBe(0.66);
  });
  it('runs the tactics triangle', () => {
    expect(triangle('Press', 'Possession')).toBe(1);
    expect(triangle('Possession', 'Counter')).toBe(1);
    expect(triangle('Counter', 'Press')).toBe(1);
    expect(triangle('Press', 'Counter')).toBe(-1);
    expect(triangle('Press', 'Press')).toBe(0);
  });
});

describe('league', () => {
  it('generates two tiers of 20 parody clubs with 22 players each and unique names', () => {
    const { clubs, players } = generateLeague(new Rng(1), 40, 'mut');
    expect(clubs).toHaveLength(40);
    expect(clubs.filter(c => c.tier === 1)).toHaveLength(20);
    expect(players).toHaveLength(880);
    expect(new Set(players.map(p => p.name)).size).toBe(880);
    expect(clubs.find(c => c.id === 'mut')?.budget).toBe(40);
  });
  it('builds a double round robin: 380 matches, each pair home and away', () => {
    const fx = makeFixtures(new Rng(3), CLUBS.map(c => c.id));
    expect(fx).toHaveLength(380);
    for (let w = 1; w <= SEASON_WEEKS; w++) {
      const week = fx.filter(f => f.week === w);
      expect(week).toHaveLength(10);
      expect(new Set(week.flatMap(f => [f.home, f.away])).size).toBe(20);
    }
    const pairs = new Set(fx.map(f => `${f.home}>${f.away}`));
    expect(pairs.size).toBe(380);
  });
});

describe('match engine', () => {
  const tactic: Tactic = { formation: '4-3-3', mentality: 'Balanced', line: 'Normal', tempo: 'Normal', style: 'Press' };

  it('averages 2.3 to 3.3 goals a match between two equal sides', () => {
    const rng = new Rng(11);
    let goals = 0;
    const n = 600;
    for (let i = 0; i < n; i++) {
      const { players } = generateLeague(new Rng(5), 40, 'mut');
      const sq = (id: string) => players.filter(p => p.clubId === id);
      const r = simulateMatch(rng,
        { clubId: 'cpl', clubName: 'A', squad: sq('cpl'), tactic, edge: 0, confidence: 60 },
        { clubId: 'evt', clubName: 'B', squad: sq('evt'), tactic, edge: 0, confidence: 60 });
      goals += r.homeGoals + r.awayGoals;
    }
    const avg = goals / n;
    expect(avg).toBeGreaterThan(2.3);
    expect(avg).toBeLessThan(3.3);
  });

  it('lets the weakest club beat the strongest 8-22% of the time', () => {
    const rng = new Rng(12);
    let wins = 0;
    const n = 800;
    for (let i = 0; i < n; i++) {
      const { players } = generateLeague(new Rng(i + 1), 40, 'mut');
      const sq = (id: string) => players.filter(p => p.clubId === id);
      const r = simulateMatch(rng,
        { clubId: 'bnl', clubName: 'Burnlee', squad: sq('bnl'), tactic, edge: 0, confidence: 60 },
        { clubId: 'mct', clubName: 'Citeh', squad: sq('mct'), tactic, edge: 0, confidence: 60 });
      if (r.homeGoals > r.awayGoals) wins++;
    }
    expect(wins / n).toBeGreaterThan(0.08);
    expect(wins / n).toBeLessThan(0.22);
  });

  it('turns a positive edge into more wins', () => {
    const run = (edge: number) => {
      const rng = new Rng(99);
      let w = 0;
      for (let i = 0; i < 600; i++) {
        const { players } = generateLeague(new Rng(1), 40, 'mut');
        const sq = (id: string) => players.filter(p => p.clubId === id);
        const r = simulateMatch(rng,
          { clubId: 'cpl', clubName: 'A', squad: sq('cpl'), tactic, edge, confidence: 60 },
          { clubId: 'evt', clubName: 'B', squad: sq('evt'), tactic, edge: 0, confidence: 60 });
        if (r.homeGoals > r.awayGoals) w++;
      }
      return w / 600;
    };
    expect(run(15)).toBeGreaterThan(run(0) + 0.05);
  });
});

describe('season loop', () => {
  it('replays an identical season from the same seed', () => {
    const a = play(newGame({ seed: 2089, difficulty: 'Gaffer', gaffer }), 6);
    const b = play(newGame({ seed: 2089, difficulty: 'Gaffer', gaffer }), 6);
    expect(table(a)).toEqual(table(b));
    expect(a.rngState).toBe(b.rngState);
  });

  it('keeps the table consistent with the results', () => {
    const s = play(newGame({ seed: 5, difficulty: 'Sunday League', gaffer }), 10);
    const t = table(s);
    for (const r of t) {
      expect(r.points).toBe(r.won * 3 + r.drawn);
      expect(r.played).toBe(10);
    }
    expect(t.reduce((a, r) => a + r.gf, 0)).toBe(t.reduce((a, r) => a + r.ga, 0));
  });

  it('does not change the state passed in', () => {
    const s = newGame({ seed: 8, difficulty: 'Gaffer', gaffer });
    const before = JSON.stringify(s);
    playWeek(s);
    planWeek(s, ['tape']);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('limits weekly actions by difficulty', () => {
    const s = newGame({ seed: 1, difficulty: 'Sacked by Christmas', gaffer });
    expect(DIFFICULTY['Sacked by Christmas'].actionsPerWeek).toBe(2);
    expect(() => planWeek(s, ['tape', 'pods', 'karaoke'])).toThrow();
    expect(planWeek(s, ['tape', 'pods']).weekEdge).toBeGreaterThan(0);
  });

  it('blocks adult actions in Family-friendly mode', () => {
    const s = newGame({ seed: 1, difficulty: 'Gaffer', gaffer });
    expect(() => planWeek(s, ['nightout'], 'Balanced', { adultContent: false })).toThrow();
    expect(() => planWeek(s, ['nightout'])).not.toThrow();
  });

  it('refuses to play on once you are sacked', () => {
    const s = { ...newGame({ seed: 1, difficulty: 'Gaffer', gaffer }), sacked: true };
    expect(() => playWeek(s)).toThrow(/sacked/);
  });

  it('plays a full season to the end', () => {
    const s = newGame({ seed: 3, difficulty: 'Sunday League', gaffer });
    let st = s;
    for (let w = 0; w < SEASON_WEEKS && !st.sacked; w++) st = playWeek(st).state;
    if (!st.sacked) {
      expect(st.week).toBe(SEASON_WEEKS + 1);
      expect(() => playWeek(st)).toThrow(/over/);
    }
  });
});

describe('multi-season careers', () => {
  it('rolls into season 2 with new fixtures, older players and prize money', () => {
    let s = newGame({ seed: 21, difficulty: 'Sunday League', gaffer });
    for (let w = 0; w < SEASON_WEEKS; w++) { s = playWeek(s).state; s.sacked = false; }
    const budget = s.clubs.find(c => c.id === s.userClubId)!.budget;
    const age = s.players[0]!.age;
    const next = startNextSeason(s);
    expect(next.season).toBe(2);
    expect(next.week).toBe(1);
    expect(next.fixtures.every(f => f.homeGoals === undefined)).toBe(true);
    expect(next.players[0]!.age).toBe(age + 1);
    expect(next.clubs.find(c => c.id === s.userClubId)!.budget).toBeGreaterThan(budget);
    expect(() => playWeek(next)).not.toThrow();
  });
  it('refuses to start a new season early', () => {
    expect(() => startNextSeason(newGame({ seed: 1, difficulty: 'Gaffer', gaffer }))).toThrow(/not over/);
  });
});

describe('gaffer creator', () => {
  it('costs 185 points to take one stat from 20 to 99', () => {
    expect(costToReach(99)).toBe(185);
  });
  it('fits every backstory inside 1,000 points', () => {
    for (const b of Object.keys(BACKSTORY_BUILDS) as Backstory[]) {
      expect(gafferSpend(makeGaffer('x', b))).toBeLessThanOrEqual(1000);
    }
  });
  it('rejects a build over 1,000 points', () => {
    const greedy = makeGaffer('x', 'Ex-pro', { tactics: 99, motivation: 99, manManagement: 99, discipline: 99, media: 99, negotiation: 99 });
    expect(() => newGame({ seed: 1, difficulty: 'Gaffer', gaffer: greedy })).toThrow(/1,000/);
  });
});

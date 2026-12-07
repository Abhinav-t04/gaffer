import { describe, expect, it } from 'vitest';
import { FACILITIES, Rng, facilitiesWeek, facilityLevel, makeGaffer, newGame, ownerPatience, playWeek, startUpgrade, upgradeCost, weeklyIncome } from '../src/index';
import type { GameState } from '../src/index';

const g = makeGaffer('Build', 'Ex-pro');
const start = (seed = 91) => newGame({ seed, difficulty: 'Sunday League', gaffer: g });
const budget = (s: GameState) => s.clubs.find(c => c.id === 'mut')!.budget;

describe('facilities', () => {
  it('pays up front, builds over weeks, one project at a time', () => {
    const s = start();
    const r = startUpgrade(s, 'medical');
    expect(budget(r.state)).toBeCloseTo(budget(s) - upgradeCost(2), 1);
    expect(startUpgrade(r.state, 'training').state).toBe(r.state);
    let x = r.state;
    const weeks = FACILITIES.find(f => f.id === 'medical')!.weeks;
    for (let i = 0; i < weeks; i++) x = playWeek({ ...x, pending: [] }).state;
    expect(facilityLevel(x, 'medical')).toBe(3);
    expect(x.facilities.build).toBeNull();
  });
  it('a bigger stadium means more gate money', () => {
    const s = start(92);
    const club = s.clubs.find(c => c.id === 'mut')!;
    const big = structuredClone(s); big.facilities.levels.stadium = 5;
    expect(weeklyIncome(big, club, true).gate).toBeGreaterThan(weeklyIncome(s, club, true).gate);
  });
});

describe('owners', () => {
  it('start with the Owner AI and sometimes change hands at week 19', () => {
    const s = start(93);
    expect(s.owner.type).toBe('Owner AI');
    let changed = 0;
    for (let i = 0; i < 100; i++) {
      const x = structuredClone(s); x.week = 19;
      facilitiesWeek(x, new Rng(i));
      if (x.owner.type !== 'Owner AI') changed++;
    }
    expect(changed).toBeGreaterThan(8);
    expect(changed).toBeLessThan(35);
  });
  it('a crypto owner can rug-pull, and patience differs by owner', () => {
    const s = start(94);
    s.owner = { type: 'Crypto bro', since: 1 };
    expect(ownerPatience(s)).toBeGreaterThan(1);
    let pulled = false;
    for (let i = 0; i < 200 && !pulled; i++) { const x = structuredClone(s); facilitiesWeek(x, new Rng(i)); if (x.flags.rugPull) { pulled = true; expect(x.owner.type).toBe('Owner AI'); } }
    expect(pulled).toBe(true);
    s.owner = { type: 'Fan co-op', since: 1 };
    expect(ownerPatience(s)).toBeLessThan(1);
  });
});

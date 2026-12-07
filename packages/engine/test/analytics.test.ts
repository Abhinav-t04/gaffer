import { describe, expect, it } from 'vitest';
import { dailySeed, goalReplay, makeGaffer, newGame, passNetwork, playWeek, shotSummary, xgTimeline } from '../src/index';

const g = makeGaffer('Stats', 'Ex-pro');

describe('match analytics', () => {
  it('records shots that add up to the score and the xG', () => {
    let s = newGame({ seed: 51, difficulty: 'Gaffer', gaffer: g });
    for (let w = 0; w < 6; w++) {
      const r = playWeek({ ...s, pending: [] });
      s = r.state; s.sacked = false;
      const m = r.report.userMatch!;
      expect(m.shots?.length).toBeGreaterThan(0);
      expect(m.lineups?.home).toHaveLength(11);
      for (const side of ['home', 'away'] as const) {
        const sum = shotSummary(m, side);
        // Own goals, howlers and moment goals are not shots, so shots can only fall short of the score.
        expect(sum.goals).toBeLessThanOrEqual(side === 'home' ? m.homeGoals : m.awayGoals);
        expect(sum.xg).toBeCloseTo(side === 'home' ? m.homeXg : m.awayXg, 0);
      }
      const t = xgTimeline(m);
      expect(t[t.length - 1]!.minute).toBe(90);
    }
  });
  it('builds a pass network and goal replays', () => {
    let s = newGame({ seed: 52, difficulty: 'Gaffer', gaffer: g });
    let done = false;
    for (let w = 0; w < 10 && !done; w++) {
      const r = playWeek({ ...s, pending: [] }); s = r.state; s.sacked = false;
      const m = r.report.userMatch!;
      expect(passNetwork(m.lineups!.home, 'Possession').length).toBeGreaterThan(passNetwork(m.lineups!.home, 'Counter').length - 1);
      const goal = m.shots!.find(x => x.outcome === 'goal');
      if (goal) {
        const f = goalReplay(m, goal);
        expect(f.length).toBeGreaterThanOrEqual(2);
        expect(f[f.length - 1]!.y).toBe(0);
        expect(goalReplay(m, goal)).toEqual(f);
        done = true;
      }
    }
    expect(done).toBe(true);
  });
  it('gives everyone the same daily seed', () => {
    expect(dailySeed('2026-12-07')).toBe(dailySeed('2026-12-07'));
    expect(dailySeed('2026-12-07')).not.toBe(dailySeed('2026-12-08'));
  });
});

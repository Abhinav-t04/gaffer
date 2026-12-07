import { describe, expect, it } from 'vitest';
import { DIFFICULTY, SEASON_WEEKS, careerSummary, makeGaffer, newGame, playWeek, retire, seasonScore, startNextSeason } from '../src/index';
import type { GameState } from '../src/index';

const gaffer = makeGaffer('Legacy', 'Ex-pro');
const fullSeason = (s: GameState) => { for (let w = 0; w < SEASON_WEEKS; w++) { s.lossStreak = 0; s.meters.boardTrust = Math.max(s.meters.boardTrust, 50); s = playWeek(s).state; s.sacked = false; } return s; };

describe('career and legacy', () => {
  it('records each finished season once', () => {
    let s = fullSeason(newGame({ seed: 41, difficulty: 'Sunday League', gaffer }));
    expect(s.career).toHaveLength(1);
    expect(s.career[0]!.won + s.career[0]!.drawn + s.career[0]!.lost).toBe(SEASON_WEEKS);
    s = fullSeason(startNextSeason(s));
    expect(s.career.map(c => c.season)).toEqual([1, 2]);
  });

  it('scores finishes, titles and moments, times the difficulty multiplier', () => {
    expect(seasonScore({ season: 1, clubId: 'mut', position: 1, points: 90, won: 28, drawn: 6, lost: 4, gf: 80, ga: 30 })).toBe(200 + 90 + 300);
    expect(seasonScore({ season: 1, clubId: 'mut', position: 4, points: 70, won: 20, drawn: 10, lost: 8, gf: 60, ga: 40 })).toBe(170 + 70 + 100);
    const s = fullSeason(newGame({ seed: 42, difficulty: 'Hard Graft', gaffer }));
    const sum = careerSummary(s);
    const raw = seasonScore(s.career[0]!) + s.moments.length * 25;
    expect(sum.score).toBe(Math.round(raw * DIFFICULTY['Hard Graft'].scoreMultiplier));
  });

  it('counts the season in progress on the legacy screen', () => {
    let s = newGame({ seed: 43, difficulty: 'Gaffer', gaffer });
    for (let w = 0; w < 5; w++) s = playWeek(s).state;
    const sum = careerSummary(s);
    expect(sum.seasons).toHaveLength(1);
    expect(sum.seasons[0]!.partial).toBe(true);
    expect(sum.won + sum.drawn + sum.lost).toBe(5);
  });

  it('lets you retire only at the end of a season, and then stops the career', () => {
    const s = newGame({ seed: 44, difficulty: 'Sunday League', gaffer });
    expect(() => retire(s)).toThrow();
    const done = retire(fullSeason(s));
    expect(careerSummary(done).status).toBe('retired');
    expect(() => startNextSeason(done)).toThrow(/retired/);
  });
});

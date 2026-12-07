/**
 * Career record and legacy score (build step 6). A season is recorded when
 * it ends; the legacy screen adds the current season so far.
 */
import { DIFFICULTY } from './config';
import { table } from './season';
import type { CareerSeason, GameState } from './types';

export function recordSeason(s: GameState): void {
  s.career ??= [];
  if (s.career.some(c => c.season === s.season)) return;
  const t = table(s);
  const i = t.findIndex(r => r.clubId === s.userClubId);
  const r = t[i]!;
  s.career.push({ season: s.season, clubId: s.userClubId, position: i + 1, points: r.points, won: r.won, drawn: r.drawn, lost: r.lost, gf: r.gf, ga: r.ga });
}

/** Points for one season: league finish, points won, and bonuses for titles and the top four. */
export function seasonScore(c: CareerSeason): number {
  return (21 - c.position) * 10 + c.points + (c.position === 1 ? 300 : c.position <= 4 ? 100 : 0);
}

export interface CareerSummary {
  seasons: (CareerSeason & { partial: boolean })[];
  titles: number;
  bestFinish: number;
  won: number;
  drawn: number;
  lost: number;
  moments: number;
  /** Final score: seasons + moments, times the difficulty's score multiplier. */
  score: number;
  status: 'active' | 'sacked' | 'retired';
}

export function careerSummary(s: GameState): CareerSummary {
  const rows: (CareerSeason & { partial: boolean })[] = (s.career ?? []).map(c => ({ ...c, partial: false }));
  if (!rows.some(r => r.season === s.season) && s.week > 1) {
    const t = table(s);
    const i = t.findIndex(r => r.clubId === s.userClubId);
    const r = t[i]!;
    rows.push({ season: s.season, clubId: s.userClubId, position: i + 1, points: r.points, won: r.won, drawn: r.drawn, lost: r.lost, gf: r.gf, ga: r.ga, partial: true });
  }
  const full = rows.filter(r => !r.partial);
  const moments = s.moments?.length ?? 0;
  const raw = full.reduce((a, r) => a + seasonScore(r), 0) + rows.filter(r => r.partial).reduce((a, r) => a + r.points, 0) + moments * 25;
  return {
    seasons: rows,
    titles: full.filter(r => r.position === 1).length,
    bestFinish: full.length ? Math.min(...full.map(r => r.position)) : 0,
    won: rows.reduce((a, r) => a + r.won, 0),
    drawn: rows.reduce((a, r) => a + r.drawn, 0),
    lost: rows.reduce((a, r) => a + r.lost, 0),
    moments,
    score: Math.round(raw * DIFFICULTY[s.difficulty].scoreMultiplier),
    status: s.sacked ? 'sacked' : s.flags?.retired ? 'retired' : 'active',
  };
}

/** Retire at the end of a season. */
export function retire(s: GameState): GameState {
  if (s.week <= 38) throw new Error('You can retire at the end of a season');
  const x = structuredClone(s);
  x.flags.retired = x.season;
  x.log.push(`${x.gaffer.name} retires after ${x.season} season${x.season === 1 ? '' : 's'}.`);
  return x;
}

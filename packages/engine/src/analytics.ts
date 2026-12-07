/**
 * Match analytics and goal replays (v1.1). Built from the shots and line-ups
 * the engine records for the user's matches. The pass network is a model
 * estimate from positions, technique and playing style: the engine does not
 * simulate individual passes.
 */
import { hash01 } from './hash';
import type { LineupSpot, MatchResult, Shot, Style } from './types';

export interface XgPoint { minute: number; home: number; away: number }

/** Cumulative xG by minute, with a point at every shot. */
export function xgTimeline(m: MatchResult): XgPoint[] {
  const pts: XgPoint[] = [{ minute: 0, home: 0, away: 0 }];
  let h = 0, a = 0;
  for (const s of [...(m.shots ?? [])].sort((x, y) => x.minute - y.minute)) {
    if (s.side === 'home') h += s.xg; else a += s.xg;
    pts.push({ minute: s.minute, home: Math.round(h * 100) / 100, away: Math.round(a * 100) / 100 });
  }
  pts.push({ minute: 90, home: Math.round(h * 100) / 100, away: Math.round(a * 100) / 100 });
  return pts;
}

export interface PassLink { a: string; b: string; weight: number }

const STYLE_PASSING: Record<Style, number> = { Possession: 1.3, Press: 1, Counter: 0.75 };

/** Estimated passing links between teammates: closer and more technical pairs link more. */
export function passNetwork(spots: LineupSpot[], style: Style = 'Press'): PassLink[] {
  const links: PassLink[] = [];
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    const p = spots[i]!, q = spots[j]!;
    const dist = Math.hypot(p.x - q.x, p.y - q.y);
    if (dist > 42) continue;
    const gk = p.pos === 'GK' || q.pos === 'GK' ? 0.5 : 1;
    const w = ((p.tec + q.tec) / 2 / 70) * (1 - dist / 46) * STYLE_PASSING[style] * gk;
    if (w > 0.12) links.push({ a: p.id, b: q.id, weight: Math.round(w * 100) / 100 });
  }
  return links.sort((x, y) => y.weight - x.weight);
}

export interface ShotSummary { shots: number; onTarget: number; goals: number; xg: number; bigChances: number }

export function shotSummary(m: MatchResult, side: 'home' | 'away'): ShotSummary {
  const s = (m.shots ?? []).filter(x => x.side === side);
  return {
    shots: s.length,
    onTarget: s.filter(x => x.outcome === 'goal' || x.outcome === 'saved').length,
    goals: s.filter(x => x.outcome === 'goal').length,
    xg: Math.round(s.reduce((a, x) => a + x.xg, 0) * 100) / 100,
    bigChances: s.filter(x => x.xg >= 0.3).length,
  };
}

export interface ReplayFrame { x: number; y: number; who?: string }

/**
 * A 2D replay of a goal: a short build-up through teammates, then the shot.
 * Coordinates: x across 0-100, y 0 = the goal being attacked, 100 = own goal.
 * The build-up is picked deterministically from the line-up and the shot.
 */
export function goalReplay(m: MatchResult, shot: Shot): ReplayFrame[] {
  const team = (m.lineups?.[shot.side] ?? []).filter(s => s.pos !== 'GK');
  const shooter = team.find(s => s.id === shot.playerId);
  const end: ReplayFrame = { x: shot.x, y: Math.max(2, shot.d * 0.95), ...(shooter ? { who: shooter.name } : {}) };
  const goal: ReplayFrame = { x: 50 + (hash01(`${shot.minute}:${shot.playerId}:g`) - 0.5) * 9, y: 0 };
  if (shot.kind === 'pen') return [{ x: 50, y: 11, ...(shooter ? { who: shooter.name } : {}) }, goal];
  if (shot.kind === 'corner') {
    const left = shot.x < 50;
    return [{ x: left ? 0 : 100, y: 0, who: 'Corner' }, end, goal];
  }
  if (shot.kind === 'fk') return [{ x: shot.x, y: Math.max(18, shot.d), ...(shooter ? { who: shooter.name } : {}) }, goal];
  const others = team.filter(s => s.id !== shot.playerId);
  const frames: ReplayFrame[] = [];
  let y = 70;
  for (let k = 0; k < 3 && others.length; k++) {
    const band = others.filter(s => s.y <= y + 10 && s.y >= y - 30);
    const pool = band.length ? band : others;
    const p = pool[Math.floor(hash01(`${shot.minute}:${shot.playerId}:${k}`) * pool.length)]!;
    frames.push({ x: p.x, y: p.y * 0.9, who: p.name });
    y = p.y - 20;
  }
  return [...frames, end, goal];
}

/** Daily challenge seed: the same for everyone on a given date (YYYY-MM-DD). */
export function dailySeed(date: string): number {
  return Math.floor(hash01(`gaffer-daily:${date}`) * 2_000_000_000) + 1;
}

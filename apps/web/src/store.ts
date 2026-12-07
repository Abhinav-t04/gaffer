import type { GameState, WeekReport } from '@gaffer/engine';

export type Screen = 'creator' | 'difficulty' | 'hub' | 'matchday' | 'squad' | 'tactics' | 'table' | 'cup' | 'staff' | 'transfers' | 'finances' | 'chirpr' | 'moments' | 'casino' | 'backroom' | 'career' | 'settings';
export type MatchSpeed = 'Slow' | 'Normal' | 'Fast' | 'Instant';

export interface Settings {
  /** Adult humour is on by default; Family-friendly mode turns it off. */
  familyFriendly: boolean;
  matchSpeed: MatchSpeed;
  /** Owner AI briefing: steps seen in a first career. */
  tutorialStep: number;
}

export interface Saved {
  game?: GameState;
  settings: Settings;
}

const KEY = 'gaffer.save.v1';
export const DEFAULT_SETTINGS: Settings = { familyFriendly: false, matchSpeed: 'Normal', tutorialStep: 0 };

/** One save slot. On Sacked by Christmas this is the ironman slot: no loading old saves. */
export function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { settings: DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Saved;
    return { ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } };
  } catch {
    return { settings: DEFAULT_SETTINGS };
  }
}

export function save(data: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked (private mode): the game keeps running in memory.
  }
}

export const SPEED_MS: Record<MatchSpeed, number> = { Slow: 350, Normal: 120, Fast: 40, Instant: 0 };

export interface Session {
  game?: GameState;
  report?: WeekReport;
  screen: Screen;
  settings: Settings;
}

export interface HallEntry {
  id: string;
  name: string;
  club: string;
  difficulty: string;
  seasons: number;
  titles: number;
  score: number;
  status: string;
  date: string;
}

const HALL = 'gaffer.hall.v1';

export function loadHall(): HallEntry[] {
  try { return JSON.parse(localStorage.getItem(HALL) ?? '[]') as HallEntry[]; } catch { return []; }
}

export function addToHall(e: HallEntry): HallEntry[] {
  const list = loadHall().filter(x => x.id !== e.id);
  list.push(e);
  list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, 20);
  try { localStorage.setItem(HALL, JSON.stringify(top)); } catch { /* storage blocked */ }
  return top;
}

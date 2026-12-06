import type { Difficulty } from './types';

/** Every tunable number per difficulty lives here (systems bible: Balancing rules). */
export interface DifficultyConfig {
  actionsPerWeek: number;
  startBudget: number;
  wageMultiplier: number;
  /** Consecutive league losses before the board sacks you. */
  lossesToSack: number;
  injuryMultiplier: number;
  staminaRecovery: number;
  actionEdgeMultiplier: number;
  scoutError: number;
  badEventShare: number;
  rivalsAdapt: boolean;
  gafferPointsMultiplier: number;
  /** Multiplier on how fast board trust falls after a loss. */
  boardHarshness: number;
  scoreMultiplier: number;
  ironman: boolean;
}

export const DIFFICULTY: Record<Difficulty, DifficultyConfig> = {
  'Sunday League': {
    actionsPerWeek: 4, startBudget: 80, wageMultiplier: 0.8, lossesToSack: 8,
    injuryMultiplier: 0.5, staminaRecovery: 1.3, actionEdgeMultiplier: 1.5,
    scoutError: 2, badEventShare: 0.2, rivalsAdapt: false, gafferPointsMultiplier: 1.6,
    boardHarshness: 0.5, scoreMultiplier: 0.5, ironman: false,
  },
  Gaffer: {
    actionsPerWeek: 3, startBudget: 40, wageMultiplier: 1, lossesToSack: 5,
    injuryMultiplier: 1, staminaRecovery: 1, actionEdgeMultiplier: 1,
    scoutError: 4, badEventShare: 0.4, rivalsAdapt: false, gafferPointsMultiplier: 1,
    boardHarshness: 1, scoreMultiplier: 1, ironman: false,
  },
  'Hard Graft': {
    actionsPerWeek: 3, startBudget: 25, wageMultiplier: 1.15, lossesToSack: 5,
    injuryMultiplier: 1.5, staminaRecovery: 0.85, actionEdgeMultiplier: 0.8,
    scoutError: 6, badEventShare: 0.55, rivalsAdapt: true, gafferPointsMultiplier: 0.75,
    boardHarshness: 1.1, scoreMultiplier: 1.75, ironman: false,
  },
  'Sacked by Christmas': {
    actionsPerWeek: 2, startBudget: 12, wageMultiplier: 1.3, lossesToSack: 3,
    injuryMultiplier: 2, staminaRecovery: 0.7, actionEdgeMultiplier: 0.5,
    scoutError: 10, badEventShare: 0.7, rivalsAdapt: true, gafferPointsMultiplier: 0.5,
    boardHarshness: 1.35, scoreMultiplier: 3, ironman: true,
  },
};

/** Match engine constants (systems bible: Match engine). */
export const MATCH = {
  baseChanceRate: 0.12,
  midExponent: 0.9,
  attackExponent: 2.0,
  baseXg: 0.074,
  minXg: 0.03,
  maxXg: 0.45,
  homeAdvantage: 1.2,
  triangleEdge: 0.08,
  edgeCap: 0.2,
  yellowPerTeamMinute: 1.75 / 90,
  redPerTeamMinute: 0.06 / 90,
  penaltyPerTeamMinute: 0.14 / 90,
  penaltyConversion: 0.76,
  injuryPerTeamMinute: 0.175 / 90,
  woodworkShare: 0.06,
  ownGoalPerTeamMinute: 0.04 / 90,
  howlerPerTeamMinute: 0.025 / 90,
  seagullPerMatch: 0.03,
  staminaDrainPerMinute: 0.32,
  /** Fitness regained per week; a full week almost undoes one match. */
  weeklyRecovery: 31,
} as const;

/** Cost of raising a Gaffer stat by one point from `level` (bible: creator). */
export function gafferPointCost(level: number): number {
  return level < 50 ? 1 : level < 70 ? 2 : level < 85 ? 3 : 5;
}

export function costToReach(level: number, from = 20): number {
  let c = 0;
  for (let l = from; l < level; l++) c += gafferPointCost(l);
  return c;
}

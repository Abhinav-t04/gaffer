/**
 * Headless balancing harness (systems bible: Balancing rules).
 * Plays full seasons on every difficulty with two simple play styles and
 * prints sacking rates, finishing positions and Gaffer Points earned.
 *
 *   npm run harness            # 1,000 seasons per difficulty and style
 *   npm run harness -- 200     # quicker run
 *   npm run harness -- 200 Gaffer   # one difficulty
 */
import {
  DIFFICULTY, SEASON_WEEKS, makeGaffer, newGame, planWeek, playWeek, table,
  type Difficulty, type GameState,
} from '../src/index';

type Style = 'average' | 'good';

function chooseActions(s: GameState, style: Style): { ids: string[]; focus: 'Attack' | 'Fitness' | 'Balanced' } {
  const slots = DIFFICULTY[s.difficulty].actionsPerWeek;
  if (style === 'average') return { ids: [], focus: 'Balanced' };
  // A sensible manager: rest when tired, lift spirit when low, never flog a tired squad.
  const st = s.meters.stamina, order: string[] = [];
  if (st < 80) order.push('pods');
  order.push('tape');
  if (s.meters.spirit < 65) order.push('karaoke');
  if (st >= 92) order.push('double');
  order.push('presser', 'pods', 'karaoke');
  const ids = [...new Set(order)].slice(0, slots);
  return { ids, focus: st < 80 ? 'Fitness' : 'Balanced' };
}

function runSeason(seed: number, difficulty: Difficulty, style: Style) {
  let s = newGame({ seed, difficulty, gaffer: makeGaffer('Harness', 'Laptop tactician') });
  const startGp = s.gafferPoints;
  let sackedWeek = 0;
  for (let w = 1; w <= SEASON_WEEKS; w++) {
    const plan = chooseActions(s, style);
    s = planWeek(s, plan.ids, plan.focus);
    s = playWeek(s).state;
    if (s.sacked) { sackedWeek = w; break; }
  }
  const pos = table(s).findIndex(r => r.clubId === s.userClubId) + 1;
  return { sackedWeek, pos, gp: s.gafferPoints - startGp };
}

const n = Number(process.argv[2] ?? 1000);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`Gaffer balancing harness: ${n} seasons per difficulty and style (Manchester Untied, reputation 5th)\n`);
console.log('| Difficulty | Style | Sacked in season 1 | Sacked before week 17 | Avg finish (survivors) | Gaffer Points earned |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const d of (process.argv[3] ? [process.argv[3]] : Object.keys(DIFFICULTY)) as Difficulty[]) {
  for (const style of ['average', 'good'] as Style[]) {
    let sacked = 0, early = 0, posSum = 0, posN = 0, gp = 0;
    for (let i = 0; i < n; i++) {
      const r = runSeason(1000 + i, d, style);
      if (r.sackedWeek) { sacked++; if (r.sackedWeek < 17) early++; } else { posSum += r.pos; posN++; }
      gp += r.gp;
    }
    console.log(`| ${d} | ${style} | ${pct(sacked / n)} | ${pct(early / n)} | ${posN ? (posSum / posN).toFixed(1) : '-'} | ${Math.round(gp / n)} |`);
  }
}

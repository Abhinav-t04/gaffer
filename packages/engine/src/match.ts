import { MATCH } from './config';
import { FORMATIONS, GROUP, pickEleven, positionFit, slotRating, unitStrength, type Selection, type Units } from './positions';
import type { Rng } from './rng';
import type { MatchEvent, MatchResult, Mentality, Player, Style, Tactic, Tempo } from './types';

export interface Side {
  clubId: string;
  clubName: string;
  squad: Player[];
  tactic: Tactic;
  /** Edge from actions, Gaffer stats and Backroom, in win-chance percentage points. */
  edge: number;
  /** Team confidence 0-100. */
  confidence: number;
}

export interface MatchOptions {
  injuryMultiplier?: number;
  /** Record commentary for every event (user's match); off for background matches. */
  commentary?: boolean;
}

const MENTALITY: Record<Mentality, { own: number; opp: number }> = {
  Cautious: { own: 0.85, opp: 0.9 },
  Balanced: { own: 1, opp: 1 },
  Attacking: { own: 1.12, opp: 1.08 },
  'All-out': { own: 1.25, opp: 1.2 },
};

const TEMPO: Record<Tempo, number> = { Slow: 0.8, Normal: 1, Fast: 1.2, Chaos: 1.5 };

/** Press beats Possession, Possession beats Counter, Counter beats Press. */
export function triangle(a: Style, b: Style): number {
  if (a === b) return 0;
  const beats: Record<Style, Style> = { Press: 'Possession', Possession: 'Counter', Counter: 'Press' };
  return beats[a] === b ? 1 : -1;
}

const SHOOTER_WEIGHT = { G: 0, D: 0.4, F: 0.4, M: 1.2, A: 3, W: 3, S: 5 } as const;

const LINES = {
  goal: [
    '{p} scores! The away end loses its mind.',
    'GOAL. {p} smashes it in off the bar.',
    '{p} rolls it into the corner like he is bored. Goal.',
    'Goal! {p} celebrates by pretending to answer a hologram phone.',
    '{p} heads it in. Nobody marked him. Somebody will be shouted at.',
  ],
  save: ['{p} shoots, and the keeper tips it over.', '{p} forces a save. Corner.', 'Big chance for {p}. Blocked!'],
  miss: ['{p} skies it into the hover-deck.', '{p} drags it wide.', '{p} scuffs it. The drone camera zooms in on his face.'],
  woodwork: ['{p} hits the post!', 'Off the bar from {p}! The seagulls scatter.'],
  yellow: ['Yellow card for {p}.', '{p} goes into the book for a cynical tug.'],
  red: ['RED CARD. {p} is off.', '{p} sees red and blames the hover-ref.'],
  penGoal: ['Penalty scored by {p}. Cool as you like.'],
  penMiss: ['{p} misses the penalty! Straight at the keeper.'],
  injury: ['{p} is down and needs treatment. He cannot carry on.'],
  ownGoal: ['Own goal! {p} turns it into his own net.'],
  howler: ['Keeper howler! {p} lets a tame shot through his legs.'],
  seagull: ['A seagull lands on the penalty spot and refuses to move. Play stops.'],
} as const;

interface Live {
  side: Side;
  xi: Selection[];
  bench: Player[];
  energy: Map<string, number>;
  subsLeft: number;
  windowsLeft: number;
  units: Units;
  goals: number;
  xg: number;
  yellows: Map<string, number>;
}

function line(rng: Rng, key: keyof typeof LINES, name: string): string {
  return rng.pick(LINES[key]).replace('{p}', name);
}

function refreshUnits(l: Live): void {
  for (const s of l.xi) {
    const real = s.player.fitness;
    s.player.fitness = l.energy.get(s.player.id) ?? real;
    s.rating = slotRating(s.player, s.slot.pos);
    s.player.fitness = real;
  }
  l.units = unitStrength(l.xi, l.side.tactic.formation);
}

function substitute(l: Live, outIndex: number): Player | undefined {
  if (l.subsLeft <= 0 || l.bench.length === 0) return undefined;
  const sel = l.xi[outIndex];
  if (!sel) return undefined;
  let best: Player | undefined, bestR = -1;
  for (const p of l.bench) {
    const r = slotRating(p, sel.slot.pos);
    if (r > bestR) { bestR = r; best = p; }
  }
  if (!best) return undefined;
  l.bench = l.bench.filter(p => p !== best);
  l.xi[outIndex] = { slot: sel.slot, player: best, fit: positionFit(best.pos, sel.slot.pos), rating: bestR };
  l.energy.set(best.id, best.fitness);
  l.subsLeft--;
  return best;
}

function pickShooter(rng: Rng, l: Live): Selection {
  const weights = l.xi.map(s => SHOOTER_WEIGHT[GROUP[s.slot.pos]] * (0.5 + s.player.attrs.att / 100));
  return rng.weighted(l.xi, weights);
}

/** Win-chance edge (percentage points) turned into chance-rate multipliers, capped at ±20. */
function edgeMultipliers(edge: number): { own: number; opp: number } {
  const e = Math.max(-MATCH.edgeCap * 100, Math.min(MATCH.edgeCap * 100, edge)) / 100;
  return { own: 1 + e * 1.1, opp: 1 - e * 0.55 };
}

export function simulateMatch(rng: Rng, home: Side, away: Side, opts: MatchOptions = {}): MatchResult {
  const injuryMult = opts.injuryMultiplier ?? 1;
  const commentary = opts.commentary ?? false;
  const events: MatchEvent[] = [];
  const injuries: string[] = [];
  const reds: string[] = [];

  const make = (side: Side): Live => {
    const xi = pickEleven(side.squad, side.tactic.formation);
    const inXi = new Set(xi.map(s => s.player.id));
    const bench = side.squad.filter(p => !inXi.has(p.id) && p.injuredWeeks === 0 && p.suspendedWeeks === 0);
    const l: Live = {
      side, xi, bench, energy: new Map(side.squad.map(p => [p.id, p.fitness])),
      subsLeft: 5, windowsLeft: 3, units: { def: 1, mid: 1, att: 1 }, goals: 0, xg: 0, yellows: new Map(),
    };
    refreshUnits(l);
    return l;
  };
  const H = make(home), A = make(away);
  const say = (minute: number, kind: MatchEvent['kind'], side: 'home' | 'away' | 'none', text: string, playerId?: string) => {
    if (commentary || kind === 'goal' || kind === 'penalty-goal' || kind === 'own-goal' || kind === 'howler' || kind === 'red' || kind === 'injury') {
      events.push({ minute, kind, side, text, ...(playerId ? { playerId } : {}) });
    }
  };
  say(0, 'kickoff', 'none', `Kick-off: ${home.clubName} v ${away.clubName}.`);

  const seagullMinute = rng.chance(MATCH.seagullPerMatch) ? rng.int(5, 85) : -1;
  const addedFirst = rng.int(0, 3), addedSecond = rng.int(1, 6);
  const total = 90 + addedFirst + addedSecond;

  for (let t = 1; t <= total; t++) {
    const minute = t <= 45 + addedFirst ? Math.min(t, 45) : Math.min(t - addedFirst, 90);
    if (t === 45 + addedFirst + 1) say(45, 'halftime', 'none', `Half time: ${home.clubName} ${H.goals}–${A.goals} ${away.clubName}.`);
    if (t === seagullMinute) say(minute, 'seagull', 'none', line(rng, 'seagull', ''));

    for (const [me, op, sideName] of [[H, A, 'home'], [A, H, 'away']] as const) {
      const myT = me.side.tactic, opT = op.side.tactic;
      const myEdge = edgeMultipliers(me.side.edge), opEdge = edgeMultipliers(op.side.edge);
      const mid = Math.pow(me.units.mid / op.units.mid, MATCH.midExponent);
      let rate = MATCH.baseChanceRate * mid * MENTALITY[myT.mentality].own * MENTALITY[opT.mentality].opp;
      rate *= myEdge.own * opEdge.opp * (1 + MATCH.triangleEdge * triangle(myT.style, opT.style));
      if (sideName === 'home') rate *= MATCH.homeAdvantage;
      if (opT.line === 'Deep') rate *= 1.05;
      if (opT.line === 'High') rate *= 0.95;
      if (rng.chance(Math.min(1, rate))) {
        const shooter = pickShooter(rng, me);
        let xg = MATCH.baseXg * Math.pow(me.units.att / op.units.def, MATCH.attackExponent) * Math.exp(0.45 * rng.gauss());
        if (opT.line === 'High') xg *= 1.12;
        if (opT.line === 'Deep') xg *= 0.9;
        xg = Math.max(MATCH.minXg, Math.min(MATCH.maxXg, xg));
        me.xg += xg;
        const finishing = (0.9 + me.side.confidence / 500) * (0.85 + shooter.player.attrs.att / 333);
        const name = shooter.player.name;
        if (rng.chance(xg * finishing)) {
          me.goals++;
          say(minute, 'goal', sideName, line(rng, 'goal', name), shooter.player.id);
        } else if (rng.chance(MATCH.woodworkShare * (shooter.player.trait === 'Unlucky' ? 2 : 1))) {
          say(minute, 'woodwork', sideName, line(rng, 'woodwork', name), shooter.player.id);
        } else if (commentary && rng.chance(0.35)) {
          say(minute, 'chance', sideName, line(rng, rng.chance(0.5) ? 'save' : 'miss', name), shooter.player.id);
        }
      }

      // Penalties
      if (rng.chance(MATCH.penaltyPerTeamMinute * MENTALITY[myT.mentality].own)) {
        const taker = me.xi.reduce((a, b) => (b.player.attrs.men + b.player.attrs.att > a.player.attrs.men + a.player.attrs.att ? b : a));
        me.xg += 0.76;
        const conv = MATCH.penaltyConversion + (taker.player.attrs.men - 70) / 400;
        if (rng.chance(conv)) { me.goals++; say(minute, 'penalty-goal', sideName, line(rng, 'penGoal', taker.player.name), taker.player.id); }
        else say(minute, 'penalty-miss', sideName, line(rng, 'penMiss', taker.player.name), taker.player.id);
      }

      // Cards
      if (rng.chance(MATCH.yellowPerTeamMinute) && me.xi.length > 0) {
        const s = rng.pick(me.xi);
        const n = (me.yellows.get(s.player.id) ?? 0) + 1;
        me.yellows.set(s.player.id, n);
        s.player.yellowCards++;
        if (n >= 2) {
          me.xi = me.xi.filter(x => x !== s);
          reds.push(s.player.id);
          s.player.suspendedWeeks = Math.max(s.player.suspendedWeeks, 1);
          say(minute, 'red', sideName, `Second yellow for ${s.player.name}. Off he goes.`, s.player.id);
          refreshUnits(me);
        } else say(minute, 'yellow', sideName, line(rng, 'yellow', s.player.name), s.player.id);
      }
      if (rng.chance(MATCH.redPerTeamMinute) && me.xi.length > 7) {
        const weights = me.xi.map(s => (s.player.trait === 'Hothead' ? 3 : 1) * (s.slot.pos === 'GK' ? 0.2 : 1));
        const s = rng.weighted(me.xi, weights);
        me.xi = me.xi.filter(x => x !== s);
        reds.push(s.player.id);
        s.player.suspendedWeeks = Math.max(s.player.suspendedWeeks, rng.int(1, 3));
        say(minute, 'red', sideName, line(rng, 'red', s.player.name), s.player.id);
        refreshUnits(me);
      }

      // Injuries
      const injP = MATCH.injuryPerTeamMinute * injuryMult;
      if (rng.chance(injP) && me.xi.length > 0) {
        const weights = me.xi.map(s => {
          const e = me.energy.get(s.player.id) ?? 100;
          return (e < 25 ? 3 : 1) * (s.player.trait === 'Injury-prone' ? 2 : 1) * (s.player.trait === 'Hard as nails' ? 0.5 : 1);
        });
        const s = rng.weighted(me.xi, weights);
        const idx = me.xi.indexOf(s);
        s.player.injuredWeeks = rng.weighted([1, 2, 4, 8, 12], [40, 25, 18, 12, 5]);
        injuries.push(s.player.id);
        say(minute, 'injury', sideName, line(rng, 'injury', s.player.name) + ` (${s.player.injuredWeeks} wk)`, s.player.id);
        if (!substitute(me, idx)) me.xi = me.xi.filter(x => x !== s);
        refreshUnits(me);
      }

      // Own goals and howlers go to the other side.
      if (rng.chance(MATCH.ownGoalPerTeamMinute)) {
        const defs = me.xi.filter(s => ['D', 'F'].includes(GROUP[s.slot.pos]));
        if (defs.length) { const d = rng.pick(defs); op.goals++; say(minute, 'own-goal', sideName === 'home' ? 'away' : 'home', line(rng, 'ownGoal', d.player.name), d.player.id); }
      }
      if (rng.chance(MATCH.howlerPerTeamMinute * (me.side.confidence < 40 ? 2 : 1))) {
        const gk = me.xi.find(s => s.slot.pos === 'GK');
        if (gk) { op.goals++; say(minute, 'howler', sideName === 'home' ? 'away' : 'home', line(rng, 'howler', gk.player.name), gk.player.id); }
      }
    }

    // Fitness drain and refresh every 15 minutes; substitutions at 60 and 75.
    for (const l of [H, A]) {
      const drain = MATCH.staminaDrainPerMinute * TEMPO[l.side.tactic.tempo];
      for (const s of l.xi) {
        const hard = s.player.trait === 'Hard as nails' ? 0.8 : 1;
        l.energy.set(s.player.id, Math.max(0, (l.energy.get(s.player.id) ?? 100) - drain * hard));
      }
      if ((minute === 60 || minute === 75) && l.windowsLeft > 0) {
        l.windowsLeft--;
        const tired = l.xi
          .map((s, i) => ({ i, e: l.energy.get(s.player.id) ?? 100, gk: s.slot.pos === 'GK' }))
          .filter(x => !x.gk && x.e < 55)
          .sort((a, b) => a.e - b.e)
          .slice(0, 2);
        for (const x of tired) substitute(l, x.i);
      }
      if (minute % 15 === 0) refreshUnits(l);
    }
  }

  say(90, 'fulltime', 'none', `Full time: ${home.clubName} ${H.goals}–${A.goals} ${away.clubName}.`);

  // Carry fitness into the week.
  for (const l of [H, A]) for (const p of l.side.squad) p.fitness = Math.round(l.energy.get(p.id) ?? p.fitness);

  return {
    home: home.clubId, away: away.clubId, homeGoals: H.goals, awayGoals: A.goals,
    homeXg: Math.round(H.xg * 100) / 100, awayXg: Math.round(A.xg * 100) / 100,
    events, injuries, reds,
  };
}

export { FORMATIONS };

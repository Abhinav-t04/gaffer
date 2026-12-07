import { MATCH } from './config';
import { FORMATIONS, GROUP, pickEleven, positionFit, slotRating, unitStrength, type Selection, type Units } from './positions';
import type { Rng } from './rng';
import type { MatchEvent, MatchResult, Shot, Mentality, Player, Style, Tactic, Tempo, Weather } from './types';

export interface Side {
  clubId: string;
  clubName: string;
  squad: Player[];
  tactic: Tactic;
  /** Edge from actions, Gaffer stats and Backroom, in win-chance percentage points. */
  edge: number;
  /** Team confidence 0-100. */
  confidence: number;
  /** Named set-piece takers and the set-piece coach's stars (v1.1). */
  setPieces?: { penalties?: string; corners?: string; freeKicks?: string; coach?: number };
}

export interface HalfTimeResult {
  homeEdge?: number;
  awayEdge?: number;
  lines?: { text: string; kind: 'talk' | 'moment'; momentId?: string }[];
}

export interface MatchOptions {
  injuryMultiplier?: number;
  /** Record commentary for every event (user's match); off for background matches. */
  commentary?: boolean;
  /** Referee strictness x derby factor. */
  cardMultiplier?: number;
  weather?: Weather;
  referee?: string;
  /** Which side is the user's, for Legends moments. */
  userSide?: 'home' | 'away';
  /** Legends moments allowed to fire in this match. */
  allowMoments?: string[];
  onHalfTime?: (homeGoals: number, awayGoals: number) => HalfTimeResult | void;
  /** Multiply one side's chance rate from a minute onward (93:20). */
  lateBoost?: { side: 'home' | 'away'; from: number; mult: number };
  /** The Slip: the user's captain slips and the opponent scores. */
  slip?: boolean;
}

const WEATHER_RATE: Record<Weather, number> = { Clear: 1, Rain: 0.96, Wind: 0.97, Snow: 0.93, Fog: 0.92 };
const WEATHER_LINE: Record<Weather, string> = {
  Clear: 'Clear skies over the dome.',
  Rain: 'It is absolutely hosing down. The hover-drones are wearing tiny raincoats.',
  Wind: 'A howling wind. Goal kicks are coming back like boomerangs.',
  Snow: 'Snow on the pitch. Someone has brought out the orange ball from 1996.',
  Fog: 'Thick fog. The away end cannot see the pitch and is chanting at a lamp post.',
};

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
  const cardMult = opts.cardMultiplier ?? 1;
  const weather: Weather = opts.weather ?? 'Clear';
  const allowed = new Set(opts.allowMoments ?? []);
  const moments: MatchResult['moments'] = [];
  const fire = (id: string, side: 'home' | 'away', playerId?: string): boolean => {
    if (!allowed.has(id)) return false;
    allowed.delete(id);
    moments.push({ id, side, ...(playerId ? { playerId } : {}) });
    return true;
  };
  const events: MatchEvent[] = [];
  const shots: Shot[] = [];
  // Shot location from xG and the shooter's slot, with no extra random draws (results stay identical).
  const shotAt = (minute: number, side: 'home' | 'away', s: Selection, xg: number, outcome: Shot['outcome'], kind: Shot['kind']) => {
    if (!commentary) return;
    const j = (minute * 37 + s.player.attrs.tec * 11 + shots.length * 7) % 23 - 11;
    const d = kind === 'pen' ? 11 : Math.max(kind === 'fk' ? 18 : 5, Math.min(32, Math.round(6 + (0.4 - xg) * 48 + (j % 5))));
    const x = kind === 'pen' ? 50 : Math.max(8, Math.min(92, Math.round(50 + (s.slot.x - 50) * (kind === 'corner' ? 0.25 : 0.5) + j)));
    shots.push({ minute, side, playerId: s.player.id, xg: Math.round(xg * 100) / 100, outcome, kind, x, d });
  };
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
  const H0 = [...H.xi], A0 = [...A.xi];
  const say = (minute: number, kind: MatchEvent['kind'], side: 'home' | 'away' | 'none', text: string, playerId?: string, momentId?: string) => {
    if (commentary || ['goal', 'penalty-goal', 'own-goal', 'howler', 'red', 'injury', 'moment', 'talk', 'disallowed'].includes(kind)) {
      events.push({ minute, kind, side, text, ...(playerId ? { playerId } : {}), ...(momentId ? { momentId } : {}) });
    }
  };
  say(0, 'kickoff', 'none', `Kick-off: ${home.clubName} v ${away.clubName}.${opts.referee ? ` Referee: ${opts.referee}.` : ''}`);
  if (weather !== 'Clear') say(0, 'weather', 'none', WEATHER_LINE[weather]);
  const userSide = opts.userSide;
  const slipMinute = opts.slip ? rng.int(30, 85) : -1;

  const seagullMinute = rng.chance(MATCH.seagullPerMatch) ? rng.int(5, 85) : -1;
  const addedFirst = rng.int(0, 3), addedSecond = rng.int(1, 6);
  const total = 90 + addedFirst + addedSecond;

  for (let t = 1; t <= total; t++) {
    const minute = t <= 45 + addedFirst ? Math.min(t, 45) : Math.min(t - addedFirst, 90);
    if (t === 45 + addedFirst + 1) {
      say(45, 'halftime', 'none', `Half time: ${home.clubName} ${H.goals}–${A.goals} ${away.clubName}.`);
      const ht = opts.onHalfTime?.(H.goals, A.goals);
      if (ht) {
        H.side.edge += ht.homeEdge ?? 0;
        A.side.edge += ht.awayEdge ?? 0;
        for (const l of ht.lines ?? []) {
          if (l.momentId && userSide && !fire(l.momentId, userSide)) continue;
          say(45, l.kind, userSide ?? 'none', l.text, undefined, l.momentId);
        }
      }
    }
    if (t === slipMinute && userSide) {
      const op = userSide === 'home' ? A : H;
      const me = userSide === 'home' ? H : A;
      const cap = me.xi.find(s => s.player.trait === 'Leader') ?? me.xi[0];
      if (cap && fire('slip', userSide, cap.player.id)) {
        op.goals++;
        say(minute, 'goal', userSide === 'home' ? 'away' : 'home', `THE SLIP. ${cap.player.name} loses his footing on halfway and they walk it in. Chirpr will never let this go.`, cap.player.id, 'slip');
      }
    }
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
      rate *= WEATHER_RATE[weather];
      if (opts.lateBoost && opts.lateBoost.side === sideName && minute >= opts.lateBoost.from) rate *= opts.lateBoost.mult;
      // Hand of Dios: level or behind after 50', retro night, VAR off.
      if (userSide === sideName && minute > 50 && me.goals <= op.goals && allowed.has('hand-of-dios') && rng.chance(0.004 / 40)) {
        const s = pickShooter(rng, me);
        fire('hand-of-dios', sideName, s.player.id);
        me.goals++;
        say(minute, 'goal', sideName, `THE HAND OF DIOS. ${s.player.name} punches it in. VAR is off for retro night. The ref gives it!`, s.player.id, 'hand-of-dios');
      }
      if (rng.chance(Math.min(1, rate))) {
        let shooter = pickShooter(rng, me);
        // About one chance in five is a set piece: the taker's technique and the set-piece coach matter.
        const spRoll = rng.next();
        const sp = spRoll < 0.12 ? 'corner' : spRoll < 0.22 ? 'fk' : null;
        let spMult = 1, deliverer: Selection | undefined;
        if (sp) {
          const named = (id?: string) => (id ? me.xi.find(s => s.player.id === id) : undefined);
          const outfield = me.xi.filter(s => s.slot.pos !== 'GK');
          const bestTec = outfield.reduce<Selection | undefined>((a, b) => (!a || b.player.attrs.tec > a.player.attrs.tec ? b : a), undefined);
          const coach = 1 + 0.05 * ((me.side.setPieces?.coach ?? 1) - 1);
          if (sp === 'fk') {
            const taker = named(me.side.setPieces?.freeKicks) ?? bestTec;
            if (taker) { shooter = taker; spMult = (0.7 + taker.player.attrs.tec / 233) * coach; }
          } else {
            deliverer = named(me.side.setPieces?.corners) ?? bestTec;
            const aerial = outfield.filter(s => s !== deliverer);
            if (deliverer && aerial.length) {
              shooter = rng.weighted(aerial, aerial.map(s => Math.max(1, s.player.attrs.def + s.player.attrs.att - 90)));
              spMult = (0.75 + deliverer.player.attrs.tec / 280) * coach;
            }
          }
        }
        let xg = MATCH.baseXg * Math.pow(me.units.att / op.units.def, MATCH.attackExponent) * Math.exp(0.45 * rng.gauss()) * spMult;
        if (opT.line === 'High') xg *= 1.12;
        if (opT.line === 'Deep') xg *= 0.9;
        xg = Math.max(MATCH.minXg, Math.min(MATCH.maxXg, xg));
        me.xg += xg;
        const finishing = (0.9 + me.side.confidence / 500) * (0.85 + shooter.player.attrs.att / 333);
        const name = shooter.player.name;
        const wonder = userSide === sideName && shooter.player.attrs.tec >= 85 && allowed.has('halfway') && rng.chance(0.005);
        const kind: Shot['kind'] = sp ?? 'open';
        if (wonder) {
          shotAt(minute, sideName, shooter, xg, 'goal', kind);
          fire('halfway', sideName, shooter.player.id);
          me.goals++;
          say(minute, 'goal', sideName, `${name} spots the keeper off his line and scores FROM HIS OWN HALF. Halfway-line wonder!`, shooter.player.id, 'halfway');
        } else if (rng.chance(xg * finishing)) {
          shotAt(minute, sideName, shooter, xg, 'goal', kind);
          if (allowed.has('ghost-goal') && rng.chance(0.01)) {
            fire('ghost-goal', sideName, shooter.player.id);
            say(minute, 'disallowed', sideName, `${name} scores, the ball is a yard over the line... and goal-line tech is on strike. NO GOAL. The Ghost Goal strikes again.`, shooter.player.id, 'ghost-goal');
          } else {
            me.goals++;
            const text = sp === 'fk' ? `${name} steps up to the free kick... and curls it into the top corner!`
              : sp === 'corner' && deliverer ? `${deliverer.player.name} whips in the corner and ${name} heads it home!`
              : line(rng, 'goal', name);
            say(minute, 'goal', sideName, text, shooter.player.id);
          }
        } else if (rng.chance(MATCH.woodworkShare * (shooter.player.trait === 'Unlucky' ? 2 : 1)) && (shotAt(minute, sideName, shooter, xg, 'post', kind), true)) {
          say(minute, 'woodwork', sideName, line(rng, 'woodwork', name), shooter.player.id);
        } else if (commentary && rng.chance(0.35)) {
          const saved = rng.chance(0.5);
          shotAt(minute, sideName, shooter, xg, saved ? 'saved' : 'miss', kind);
          say(minute, 'chance', sideName, line(rng, saved ? 'save' : 'miss', name), shooter.player.id);
        } else shotAt(minute, sideName, shooter, xg, (minute + shooter.player.attrs.tec) % 2 ? 'saved' : 'miss', kind);
      }

      // Penalties
      if (rng.chance(MATCH.penaltyPerTeamMinute * MENTALITY[myT.mentality].own)) {
        const taker = me.xi.find(s => s.player.id === me.side.setPieces?.penalties)
          ?? me.xi.reduce((a, b) => (b.player.attrs.men + b.player.attrs.att > a.player.attrs.men + a.player.attrs.att ? b : a));
        me.xg += 0.76;
        const panenka = userSide === sideName && taker.player.trait === 'Big-game' && fire('panenka', sideName, taker.player.id);
        const conv = panenka ? 0.8 : MATCH.penaltyConversion + (taker.player.attrs.men - 70) / 400;
        const scored = rng.chance(conv);
        shotAt(minute, sideName, taker, 0.76, scored ? 'goal' : 'saved', 'pen');
        if (scored) {
          me.goals++;
          say(minute, 'penalty-goal', sideName, panenka ? `THE PANENKA. ${taker.player.name} chips it down the middle. Ice cold.` : line(rng, 'penGoal', taker.player.name), taker.player.id, panenka ? 'panenka' : undefined);
        } else say(minute, 'penalty-miss', sideName, panenka ? `${taker.player.name} tries a Panenka and the keeper just... stands there and catches it. Oh dear.` : line(rng, 'penMiss', taker.player.name), taker.player.id, panenka ? 'panenka' : undefined);
      }

      // Cards
      if (rng.chance(MATCH.yellowPerTeamMinute * cardMult) && me.xi.length > 0) {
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
      if (rng.chance(MATCH.redPerTeamMinute * cardMult) && me.xi.length > 7) {
        const weights = me.xi.map(s => (s.player.trait === 'Hothead' ? 3 : 1) * (s.slot.pos === 'GK' ? 0.2 : 1));
        const s = rng.weighted(me.xi, weights);
        me.xi = me.xi.filter(x => x !== s);
        reds.push(s.player.id);
        let ban = rng.int(1, 3);
        let text = line(rng, 'red', s.player.name);
        if (userSide === sideName && s.player.trait === 'Hothead') {
          if (s.slot.pos === 'ST' && me.goals < op.goals && rng.chance(0.1) && fire('bite', sideName, s.player.id)) {
            ban = 10; text = `${s.player.name} has BITTEN a defender. On the shoulder. In 2089. Ten-match ban incoming.`;
          } else if (rng.chance(0.03) && fire('kungfu', sideName, s.player.id)) {
            ban = 9; text = `Sent off, ${s.player.name} hears something from the crowd and launches a KUNG-FU KICK into the stand. Nine-match ban.`;
          }
        }
        s.player.suspendedWeeks = Math.max(s.player.suspendedWeeks, ban);
        say(minute, 'red', sideName, text, s.player.id, ban === 10 ? 'bite' : ban === 9 ? 'kungfu' : undefined);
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
    events, injuries, reds, moments,
    ...(commentary ? {
      shots,
      lineups: {
        home: H0.map(s => ({ id: s.player.id, name: s.player.name, pos: s.slot.pos, x: s.slot.x, y: s.slot.y, tec: s.player.attrs.tec })),
        away: A0.map(s => ({ id: s.player.id, name: s.player.name, pos: s.slot.pos, x: s.slot.x, y: s.slot.y, tec: s.player.attrs.tec })),
      },
    } : {}),
    ...(opts.referee ? { referee: opts.referee } : {}),
    weather,
  };
}

export { FORMATIONS };

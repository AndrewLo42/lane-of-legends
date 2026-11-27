import { clampToLane } from '../lane';
import type { Unit, Vec2 } from '../types';
import { dirTo, dist, ticks, toward } from '../util';
import { gap, type World } from '../world';
import { at, champsAndMinions } from './common';
import type { Kit } from './types';

/**
 * Nobbin, the Sapper: a gleeful goblin demolitionist. He hops in on three charges, slaps a sticky bomb
 * on you, sparks it with his attacks and hops out. A bomb on a champion is a hot potato: hit him and it's
 * his problem; he can pass it straight back. Boot punts a bombed minion over the wave, and Carpet Bomb
 * scatters a minefield to kick people into.
 */

/** Short Fuse: each attack on a bombed enemy adds a spark (fuse shorter, blast bigger). */
const SPARK = { max: 3, shave: 0.4, grow: 0.15, minLeft: 0.25 };
/** Hot Potato: a pass leaves at least this much fuse, and the bomb can't be passed again for `lock`. */
const POTATO = { minFuse: 0.5, lock: 0.25 };
const Q = { base: [95, 140, 185, 230, 275], ad: 0.9, cost: 40, cd: [7, 6.5, 6, 5.5, 5], range: 3, pick: 1.6, fuse: 2, radius: 2, windup: 0.15, minion: 1.5, refund: 12, charges: 2, gap: 0.5 };
const W = { base: [40, 70, 100, 130, 160], ad: 0.4, cost: 50, cd: [12, 11, 10, 9, 8], range: 2, pick: 1.6, knock: 3, knockSpeed: 16, punt: 6, puntSpeed: 12, windup: 0.12 };
const E = { hop: 2.5, speed: 22, gap: 0.35, max: 3, recharge: [8, 7.5, 7, 6.5, 6], shield: 30, shieldHp: 0.04, shieldFor: 1 };
const R = {
  base: [60, 100], ad: 0.3, cost: 100, cd: [90, 70], range: 8, radius: 5, count: 9, windup: 0.3,
  arm: 0.75, life: 4, trigger: 0.8, blast: 1.5, repeat: 0.5, chain: 0.12, spacing: 1.2,
};

interface Bomb {
  carrierId: number;
  /** Where it is (kept up to date, so it still blows if its carrier dies or leaves). */
  pos: Vec2;
  fuseEnd: number;
  sparks: number;
  rank: number;
  /** The enemy champion who passed it onto Nobbin (the blast is theirs). */
  passerId?: number;
  /** No passing again before this tick. */
  lockedUntil: number;
  /** On a minion Boot punted: it blows when the minion lands. */
  punted?: boolean;
}

interface Mine {
  zoneId: number;
  pos: Vec2;
  armAt: number;
  /** Blows by itself at this tick (or sooner, if something steps on it or a blast sets it off). */
  endAt: number;
  /** Which Carpet Bomb it came from (a unit takes full damage from the first blast, half from the rest). */
  cast: number;
  rank: number;
}

interface NobbinData {
  bombs: Bomb[];
  mines: Mine[];
  casts: number;
  /** `${cast}:${unitId}` -> blasts taken from that Carpet Bomb. */
  hits: Record<string, number>;
}
const data = (u: Unit) => {
  const d = u.champ!.data as Partial<NobbinData>;
  d.bombs ??= [];
  d.mines ??= [];
  d.casts ??= 0;
  d.hits ??= {};
  return d as NobbinData;
};

/** Nobbin's bomb on `u`, if it carries one. */
export const bombOn = (self: Unit, u: Unit) => data(self).bombs.find((b) => b.carrierId === u.id);
export const bombsOf = (self: Unit) => data(self).bombs;
export const minesOf = (self: Unit) => data(self).mines;

const qDamage = (rank: number, self: Unit) => at(Q.base, rank) + Q.ad * self.damage;

/** Keep the carrier's `bomb` status (what the renderer and HUD read) in step with the bomb. */
function tag(world: World, self: Unit, b: Bomb) {
  const u = world.get(b.carrierId);
  if (!u) return;
  u.statuses = u.statuses.filter((s) => !(s.kind === 'bomb' && s.sourceId === self.id));
  u.statuses.push({ kind: 'bomb', value: b.sparks, sourceId: self.id, until: b.fuseEnd });
}

function untag(world: World, self: Unit, b: Bomb) {
  const u = world.get(b.carrierId);
  if (u) u.statuses = u.statuses.filter((s) => !(s.kind === 'bomb' && s.sourceId === self.id));
}

/** Move the bomb onto `to` (Hot Potato), keeping its sparks and at least a little fuse. */
function pass(world: World, self: Unit, b: Bomb, to: Unit, passer?: Unit) {
  untag(world, self, b);
  b.carrierId = to.id;
  b.pos = { ...to.pos };
  b.passerId = passer?.id;
  b.fuseEnd = Math.max(b.fuseEnd, world.tick + ticks(POTATO.minFuse));
  b.lockedUntil = world.tick + ticks(POTATO.lock);
  tag(world, self, b);
  world.addFx({ kind: 'boot', pos: to.pos, radius: 0.6, team: self.team });
}

/** Set off any of his mines within `radius` of `pos` (a moment later, so the chain ripples outward). */
function setOffMines(world: World, self: Unit, pos: Vec2, radius: number) {
  for (const m of data(self).mines) {
    if (dist(m.pos, pos) <= radius && m.endAt > world.tick + ticks(R.chain)) m.endAt = world.tick + ticks(R.chain);
  }
}

/** The Sticky Bomb goes off. On an enemy: Nobbin's blast. Passed back onto Nobbin: it hurts him and his side, credited to whoever passed it. */
function blast(world: World, self: Unit, b: Bomb) {
  untag(world, self, b);
  const carrier = world.get(b.carrierId);
  const pos = carrier && !carrier.dead ? carrier.pos : b.pos;
  const dmg = qDamage(b.rank, self) * (1 + SPARK.grow * b.sparks);
  const radius = Q.radius * (1 + SPARK.grow * b.sparks * 0.5);
  world.addFx({ kind: 'boom', pos, radius, team: self.team });
  if (b.carrierId === self.id) {
    const passer = world.get(b.passerId) ?? null;
    const hurt = world.units.filter(
      (u) => !u.dead && u.team === self.team && (u.kind === 'champion' || u.kind === 'minion') && dist(u.pos, pos) <= radius + u.radius,
    );
    for (const u of hurt) world.dealDamage(passer, u, dmg, { proc: true });
  } else {
    // Minions take extra (it's his wave clear), and each one it kills refunds a little mana.
    let kills = 0;
    for (const u of world.enemiesInCircle(self.team, pos, radius)) {
      world.dealDamage(self, u, u.kind === 'minion' ? dmg * Q.minion : dmg, { slot: 0 });
      if (u.kind === 'minion' && u.dead) kills++;
    }
    const c = self.champ!;
    if (kills && !self.dead) c.mana = Math.min(c.maxMana, c.mana + kills * Q.refund);
  }
  setOffMines(world, self, pos, radius);
}

/** A Carpet Bomb mine goes off. */
function explode(world: World, self: Unit, m: Mine) {
  const d = data(self);
  d.mines = d.mines.filter((o) => o !== m);
  world.removeZone(m.zoneId);
  world.addFx({ kind: 'boom', pos: m.pos, radius: R.blast, team: self.team });
  const dmg = at(R.base, m.rank) + R.ad * self.damage;
  for (const u of world.enemiesInCircle(self.team, m.pos, R.blast)) {
    const key = `${m.cast}:${u.id}`;
    const n = d.hits[key] ?? 0;
    d.hits[key] = n + 1;
    world.dealDamage(self, u, n === 0 ? dmg : dmg * R.repeat, { slot: 3 });
  }
  setOffMines(world, self, m.pos, R.blast);
  if (!d.mines.some((o) => o.cast === m.cast)) {
    for (const k of Object.keys(d.hits)) if (k.startsWith(`${m.cast}:`)) delete d.hits[k];
  }
}

/** The enemy a unit-targeted ability would pick when aimed at `aim`: closest to the cursor, in reach. */
function pick(world: World, self: Unit, aim: Vec2, range: number, radius: number, ok: (u: Unit) => boolean = () => true) {
  return world.units
    .filter((u) => world.canAttack(self, u) && champsAndMinions(u) && u.kind !== 'pet' && gap(self, u) <= range && dist(u.pos, aim) <= radius + u.radius && ok(u))
    .sort((a, b) => dist(a.pos, aim) - dist(b.pos, aim))[0];
}

const qTarget = (world: World, self: Unit, aim: Vec2) => pick(world, self, aim, Q.range, Q.pick, (u) => !bombOn(self, u));
const wTarget = (world: World, self: Unit, aim: Vec2) => pick(world, self, aim, W.range, W.pick);

/** Spots for Carpet Bomb's mines: one on the centre, the rest scattered round it, not too bunched. */
function minefield(world: World, center: Vec2): Vec2[] {
  const spots: Vec2[] = [clampToLane(center, 0.5)];
  for (let tries = 0; spots.length < R.count && tries < 200; tries++) {
    const a = world.rng.next() * Math.PI * 2;
    const r = Math.sqrt(world.rng.next()) * R.radius;
    const p = clampToLane({ x: center.x + Math.cos(a) * r, y: center.y + Math.sin(a) * r }, 0.5);
    if (spots.every((s) => dist(s, p) >= R.spacing)) spots.push(p);
  }
  return spots;
}

export const NOBBIN: Kit = {
  id: 'nobbin',
  name: 'Nobbin',
  title: 'the Sapper',
  blurb:
    'A gleeful goblin demolitionist. He hops in, slaps a sticky bomb on you and hops away cackling. A bomb on a champion ' +
    'is a hot potato: hit him and it is his problem. Catch him with no hops left and he is a very small goblin.',
  color: '#e0913a',
  reach: 'melee',
  stats: {
    hp: 680, hpPerLevel: 100, mana: 320, manaPerLevel: 45, manaRegen: 2.2, damage: 64, damagePerLevel: 3.9,
    attackInterval: 0.72, attackSpeedPerLevel: 0.03, windup: 0.18, range: 1.8, projectileSpeed: 0, speed: 6.5, radius: 0.5,
  },
  passive: {
    name: 'Short Fuse',
    icon: '✸',
    describe: () =>
      `Each of Nobbin's attacks on an enemy carrying his bomb adds a spark (up to ${SPARK.max}): the fuse burns ` +
      `${SPARK.shave}s shorter and the blast grows ${SPARK.grow * 100}%.`,
  },
  levelOrder: [3, 0, 2, 1],
  abilities: [
    {
      name: 'Sticky Bomb',
      icon: '💣',
      maxRank: 5,
      cost: () => Q.cost,
      cooldown: () => Q.gap,
      charges: { max: Q.charges, recharge: (r) => at(Q.cd, r) + 3 },
      castTime: Q.windup,
      aim: { shape: 'target', range: Q.range },
      target: qTarget,
      damage: qDamage,
      describe: (r, self) =>
        `${Q.charges} charges (each back in ${at(Q.cd, r) + 3}s). Slap a bomb on an enemy within ${Q.range} units (one of his bombs per unit). After ${Q.fuse}s it blows for ${Math.round(qDamage(r, self))} damage ` +
        `to it and its allies within ${Q.radius} units (minions take ${Q.minion * 100}%, and each one it kills refunds ${Q.refund} mana). Hot Potato: while it's on a champion, if they hit Nobbin with an attack ` +
        `it jumps onto him (and he can pass it back the same way). Whoever holds it at zero takes the blast.`,
      cast: ({ world, self, at: aim, rank }) => {
        const t = qTarget(world, self, aim);
        if (!t) return;
        const b: Bomb = { carrierId: t.id, pos: { ...t.pos }, fuseEnd: world.tick + ticks(Q.fuse), sparks: 0, rank, lockedUntil: world.tick };
        data(self).bombs.push(b);
        tag(world, self, b);
        world.addFx({ kind: 'swing', pos: self.pos, dir: self.facing, radius: 1.5, angle: 1, team: self.team });
      },
    },
    {
      name: 'Boot',
      icon: '🥾',
      maxRank: 5,
      cost: () => W.cost,
      cooldown: (r) => at(W.cd, r),
      castTime: W.windup,
      aim: { shape: 'target', range: W.range },
      target: wTarget,
      damage: (r, self) => at(W.base, r) + W.ad * self.damage,
      describe: (r, self) =>
        `Kick an adjacent enemy. A champion is knocked back ${W.knock} units for ` +
        `${Math.round(NOBBIN.abilities[1].damage!(r, self))} damage. A minion is punted ${W.punt} units like a ball; ` +
        `if it carries his bomb, the bomb blows when it lands.`,
      cast: ({ world, self, at: aim, rank }) => {
        const t = wTarget(world, self, aim);
        if (!t) return;
        const dir = dirTo(self.pos, t.pos);
        world.addFx({ kind: 'boot', pos: t.pos, dir: Math.atan2(dir.y, dir.x), radius: 1, team: self.team });
        if (t.kind === 'champion') {
          world.dealDamage(self, t, NOBBIN.abilities[1].damage!(rank, self), { slot: 1 });
          if (!t.dead) world.pull(t, { x: t.pos.x + dir.x * W.knock, y: t.pos.y + dir.y * W.knock }, W.knockSpeed);
          return;
        }
        // A minion flies (no damage: Boot doesn't change who last-hits the wave).
        world.pull(t, { x: t.pos.x + dir.x * W.punt, y: t.pos.y + dir.y * W.punt }, W.puntSpeed);
        const b = bombOn(self, t);
        if (b && t.forced) b.punted = true;
      },
    },
    {
      name: 'Skip',
      icon: '»',
      maxRank: 5,
      cost: () => 0,
      cooldown: () => E.gap,
      charges: { max: E.max, recharge: (r) => at(E.recharge, r) },
      castTime: 0,
      aim: { shape: 'dash', range: E.hop },
      describe: (r) =>
        `A quick hop of ${E.hop} units toward the cursor, shielding him for ${E.shield} (+${E.shieldHp * 100}% max health) for ` +
        `${E.shieldFor}s. Holds ${E.max} charges, each coming back on its own ` +
        `${at(E.recharge, r)}s timer.`,
      cast: ({ world, self, at: aim }) => {
        world.dash(self, toward(self.pos, aim, E.hop), E.speed);
        // A small shield per hop (replacing the last hop's, so they don't stack).
        self.statuses = self.statuses.filter((s) => !(s.kind === 'shield' && s.sourceId === self.id));
        world.addStatus(self, { kind: 'shield', value: E.shield + E.shieldHp * self.maxHp, sourceId: self.id, seconds: E.shieldFor });
      },
    },
    {
      name: 'Carpet Bomb',
      icon: '☄',
      maxRank: 2,
      cost: () => R.cost,
      cooldown: (r) => at(R.cd, r),
      castTime: R.windup,
      aim: { shape: 'circle', range: R.range, radius: R.radius },
      damage: (r, self) => at(R.base, r) + R.ad * self.damage,
      describe: (r, self) =>
        `Toss ${R.count} bombs across an area. They arm after ${R.arm}s, then blow when an enemy steps on one (or after ` +
        `${R.life}s) for ${Math.round(NOBBIN.abilities[3].damage!(r, self))} damage around them. A unit takes full damage from ` +
        `the first blast and ${R.repeat * 100}% from the rest. A blast sets off mines near it.`,
      onWindup: ({ world, self, at: aim }) => {
        const c = dist(self.pos, aim) <= R.range ? aim : toward(self.pos, aim, R.range);
        world.telegraph({ team: self.team, shape: 'circle', pos: c, dir: 0, length: R.radius, width: 0 }, R.windup + R.arm);
      },
      cast: ({ world, self, at: aim, rank }) => {
        const d = data(self);
        const cast = ++d.casts;
        const center = dist(self.pos, aim) <= R.range ? aim : toward(self.pos, aim, R.range);
        for (const p of minefield(world, center)) {
          const z = world.addZone('mine', self, p, R.trigger, R.arm + R.life + 0.5);
          d.mines.push({ zoneId: z.id, pos: p, armAt: world.tick + ticks(R.arm), endAt: world.tick + ticks(R.arm + R.life), cast, rank });
        }
      },
    },
  ],

  onAttackHit: (world, self, target) => {
    // Hot Potato: holding his own bomb, a hit on an enemy champion passes it to them.
    const mine = bombOn(self, self);
    if (mine && target.kind === 'champion' && world.tick >= mine.lockedUntil) {
      pass(world, self, mine, target);
      return;
    }
    // Short Fuse.
    const b = bombOn(self, target);
    if (!b || b.sparks >= SPARK.max) return;
    b.sparks++;
    b.fuseEnd = Math.max(world.tick + ticks(SPARK.minLeft), b.fuseEnd - ticks(SPARK.shave));
    tag(world, self, b);
  },

  onHurt: (world, self, src, _amount, from) => {
    // Hot Potato: an enemy champion carrying his bomb hits him with an attack, and it's his.
    if (!from.attack || src?.kind !== 'champion' || src.team === self.team) return;
    const b = bombOn(self, src);
    if (b && world.tick >= b.lockedUntil) pass(world, self, b, self, src);
  },

  onTick: (world, self) => {
    const d = data(self);
    for (const b of [...d.bombs]) {
      const carrier = world.get(b.carrierId);
      const gone = !carrier || carrier.dead;
      if (!gone) b.pos = { ...carrier.pos };
      const landed = b.punted && carrier && !carrier.forced;
      if (gone || landed || world.tick >= b.fuseEnd) {
        d.bombs = d.bombs.filter((o) => o !== b);
        blast(world, self, b);
      }
    }
    for (const m of [...d.mines]) {
      if (!d.mines.includes(m)) continue; // already set off by a chain this tick
      const stepped = world.tick >= m.armAt && world.enemiesInCircle(self.team, m.pos, R.trigger).length > 0;
      if (stepped || world.tick >= m.endAt) explode(world, self, m);
    }
  },

  onDeath: (world, self) => {
    // His kit stops ticking while he's dead, so everything he left lit goes off as he falls (rather than
    // hanging in the air until he's back): bombs on enemies blow, his mines go up. One on himself just fizzles.
    const d = data(self);
    for (const b of [...d.bombs]) {
      d.bombs = d.bombs.filter((o) => o !== b);
      if (b.carrierId === self.id) untag(world, self, b);
      else blast(world, self, b);
    }
    for (const m of [...d.mines]) if (d.mines.includes(m)) explode(world, self, m);
  },
};

export const NOBBIN_TUNING = { SPARK, POTATO, Q, W, E, R };

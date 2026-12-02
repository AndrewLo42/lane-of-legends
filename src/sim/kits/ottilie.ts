import type { Unit, Vec2 } from '../types';
import { dirTo, dist, segmentDistance, ticks, toward } from '../util';
import type { World } from '../world';
import { at, champsAndMinions } from './common';
import type { Aim, Kit } from './types';

/**
 * Ottilie, the Stargazer: a snowy-owl seer with a brass astrolabe, the roster's long-range
 * artillery mage. Standing still settles her lens and stretches every ability's reach. Falling Star
 * drops a delayed blast (with a bullseye), Comet Tail cuts the lane with a slowing trail, Lens Flare
 * stuns the first enemy it hits and quickens her step, and Constellation links every Star she's left
 * into a stunning web.
 */

/** Steady Lens: still this long and her abilities reach `bonus` times further; moving longer than `grace` loses it. */
const LENS = { settle: 1, bonus: 1.3, grace: 0.2, moved: 0.02 };
const Q = { base: [90, 135, 180, 225, 270], ad: 0.6, cost: 55, cd: [7, 6.5, 6, 5.5, 5], range: 10, radius: 1.8, delay: 0.8, windup: 0.2, bullseye: 0.6, bullMult: 1.5, minion: 1.4, refund: 10 };
const W = { base: [70, 110, 150, 190, 230], ad: 0.4, cost: 70, cd: [12, 11.25, 10.5, 9.75, 9], range: 11, speed: 12, width: 0.9, windup: 0.2, trail: 2.5, trailRadius: 0.6, trailStep: 0.8, slow: 0.35 };
const E = { base: [50, 80, 110, 140, 170], ad: 0.3, cost: 60, cd: [16, 15, 14, 13, 12], range: 8, speed: 26, width: 0.6, windup: 0.15, stun: 0.75, haste: 0.25, hasteFor: 1.5 };
const R = { base: [150, 250], ad: 0.6, cost: 100, cd: [100, 80], range: 12, link: 16, max: 5, warn: 0.5, width: 0.6, stun: 1, windup: 0.25, blast: 1.5 };
/** A Star: where one of her stars landed, glowing for `life` seconds (Constellation links them). */
const STAR = { life: 4, radius: 0.6 };

interface OttilieData {
  /** Where she stood last tick, and how long she's been still / moving (ticks). */
  last?: Vec2;
  still?: number;
  moving?: number;
  /** Comet Tail in flight: its missile, and where the trail last dropped a piece. */
  comet?: { id: number; drop: Vec2 };
}
const data = (u: Unit) => u.champ!.data as OttilieData;

export const lensOn = (u: Unit) => u.statuses.some((s) => s.kind === 'lens');
/** An ability's reach right now (Steady Lens stretches it). */
const reach = (u: Unit, base: number) => base * (lensOn(u) ? LENS.bonus : 1);
export const starsOf = (world: World, self: Unit) => world.zones.filter((z) => z.kind === 'star' && z.ownerId === self.id);
export const trailOf = (world: World, self: Unit) => world.zones.filter((z) => z.kind === 'trail' && z.ownerId === self.id);

function star(world: World, self: Unit, pos: Vec2) {
  world.addZone('star', self, pos, STAR.radius, STAR.life);
}

function setLens(world: World, self: Unit, on: boolean) {
  const cur = self.statuses.find((s) => s.kind === 'lens');
  if (on && !cur) {
    world.addStatus(self, { kind: 'lens', value: LENS.bonus, sourceId: self.id, seconds: 3600 });
    world.addFx({ kind: 'glint', pos: self.pos, team: self.team });
  } else if (!on && cur) {
    world.removeStatus(self, cur);
  }
}

/** The Stars Constellation would link right now (newest `max` within reach, in the order they fell). */
export function constellation(world: World, self: Unit, extra?: Vec2): Vec2[] {
  const points = starsOf(world, self)
    .filter((z) => dist(z.pos, self.pos) <= R.link)
    .sort((a, b) => a.start - b.start || a.id - b.id)
    .map((z) => z.pos);
  if (extra) points.push(extra);
  return points.slice(-R.max);
}

const lensAim = (base: Aim) => (self: Unit): Aim => {
  if (!lensOn(self)) return base;
  if (base.shape === 'circle') return { ...base, range: base.range * LENS.bonus };
  if (base.shape === 'line') return { ...base, length: base.length * LENS.bonus };
  return base;
};

const QAIM: Aim = { shape: 'circle', range: Q.range, radius: Q.radius };
const WAIM: Aim = { shape: 'line', length: W.range, width: W.width };
const EAIM: Aim = { shape: 'line', length: E.range, width: E.width };
const RAIM: Aim = { shape: 'circle', range: R.range, radius: R.blast };

export const OTTILIE: Kit = {
  id: 'ottilie',
  name: 'Ottilie',
  title: 'the Stargazer',
  blurb:
    'Long-range artillery mage. Stand still to steady her lens and reach further, drop stars from across the lane, ' +
    'and link the Stars she leaves into a constellation that stuns. Helpless once you reach her.',
  color: '#9bb8ff',
  autoStyle: 'mote',
  stats: {
    hp: 600, hpPerLevel: 88, mana: 400, manaPerLevel: 50, manaRegen: 2.8, damage: 54, damagePerLevel: 3.1,
    attackInterval: 0.85, attackSpeedPerLevel: 0.015, windup: 0.22, range: 5.5, projectileSpeed: 17, speed: 6.3, radius: 0.55,
  },
  passive: {
    name: 'Steady Lens',
    icon: '◎',
    describe: () =>
      `Standing still for ${LENS.settle}s settles Ottilie's lens: her abilities reach ${Math.round((LENS.bonus - 1) * 100)}% further until she moves. ` +
      `Casting doesn't unsettle her. Her astrolabe glints while it's on.`,
  },
  levelOrder: [3, 0, 1, 2],
  abilities: [
    {
      name: 'Falling Star',
      icon: '✦',
      maxRank: 5,
      cost: () => Q.cost,
      cooldown: (r) => at(Q.cd, r),
      castTime: Q.windup,
      aim: QAIM,
      liveAim: lensAim(QAIM),
      damage: (r, self) => at(Q.base, r) + Q.ad * self.damage,
      describe: (r, self) =>
        `Mark a spot up to ${Q.range} away (${Math.round(Q.range * LENS.bonus)} with the lens). After ${Q.delay}s a star lands there for ` +
        `${Math.round(OTTILIE.abilities[0].damage!(r, self))} damage; ${Math.round((Q.bullMult - 1) * 100)}% more right at the centre. ` +
        `Minions take ${Q.minion * 100}%, and each one it kills refunds ${Q.refund} mana. It leaves a Star for ${STAR.life}s.`,
      cast: ({ world, self, at: aim, rank }) => {
        const p = toward(self.pos, aim, reach(self, Q.range));
        world.telegraph({ team: self.team, shape: 'circle', pos: p, dir: 0, length: Q.radius, width: 0 }, Q.delay);
        world.after(Q.delay, () => {
          world.addFx({ kind: 'starfall', pos: p, radius: Q.radius, team: self.team });
          const base = OTTILIE.abilities[0].damage!(rank, self);
          for (const e of world.enemiesInCircle(self.team, p, Q.radius)) {
            const bull = dist(e.pos, p) <= Q.bullseye ? Q.bullMult : 1;
            world.dealDamage(self, e, base * bull * (e.kind === 'minion' ? Q.minion : 1), { slot: 0 });
            if (e.dead && e.kind === 'minion' && !self.dead) self.champ!.mana = Math.min(self.champ!.maxMana, self.champ!.mana + Q.refund);
          }
          star(world, self, p);
        });
      },
    },
    {
      name: 'Comet Tail',
      icon: '☄',
      maxRank: 5,
      cost: () => W.cost,
      cooldown: (r) => at(W.cd, r),
      castTime: W.windup,
      aim: WAIM,
      liveAim: lensAim(WAIM),
      damage: (r, self) => at(W.base, r) + W.ad * self.damage,
      describe: (r, self) =>
        `A slow comet flies up to ${W.range} (${Math.round(W.range * LENS.bonus)} with the lens), through minions, and stops at the first champion ` +
        `for ${Math.round(OTTILIE.abilities[1].damage!(r, self))} damage. Its trail slows enemies ${W.slow * 100}% for ${W.trail}s, ` +
        `and it leaves a Star where it stops.`,
      cast: ({ world, self, at: aim, rank }) => {
        world.fireLine(self, {
          style: 'comet', dir: dirTo(self.pos, aim), speed: W.speed, range: reach(self, W.range), width: W.width,
          canHit: (u) => u.kind === 'champion',
          onHit: (t) => {
            world.dealDamage(self, t, OTTILIE.abilities[1].damage!(rank, self), { slot: 1 });
          },
          onEnd: (pos) => {
            star(world, self, pos);
            const d = data(self);
            if (d.comet) world.addZone('trail', self, pos, W.trailRadius, W.trail);
            d.comet = undefined;
          },
        });
        data(self).comet = { id: world.missiles[world.missiles.length - 1].id, drop: { ...self.pos } };
      },
    },
    {
      name: 'Lens Flare',
      icon: '✺',
      maxRank: 5,
      cost: () => E.cost,
      cooldown: (r) => at(E.cd, r),
      castTime: E.windup,
      aim: EAIM,
      liveAim: lensAim(EAIM),
      damage: (r, self) => at(E.base, r) + E.ad * self.damage,
      describe: (r, self) =>
        `Focus a beam of starlight up to ${E.range} away (${Math.round(E.range * LENS.bonus)} with the lens) that stops at the first enemy: ` +
        `${Math.round(OTTILIE.abilities[2].damage!(r, self))} damage, and a champion is stunned for ${E.stun}s. ` +
        `Casting it gives her ${E.haste * 100}% move speed for ${E.hasteFor}s.`,
      cast: ({ world, self, at: aim, rank }) => {
        world.addStatus(self, { kind: 'haste', value: E.haste, sourceId: self.id, seconds: E.hasteFor });
        world.fireLine(self, {
          style: 'glare', dir: dirTo(self.pos, aim), speed: E.speed, range: reach(self, E.range), width: E.width, canHit: champsAndMinions,
          onHit: (t) => {
            world.dealDamage(self, t, OTTILIE.abilities[2].damage!(rank, self), { slot: 2 });
            if (!t.dead && t.kind === 'champion') world.addStatus(t, { kind: 'stun', value: 1, sourceId: self.id, seconds: E.stun });
          },
        });
      },
    },
    {
      name: 'Constellation',
      icon: '✧',
      maxRank: 2,
      cost: () => R.cost,
      cooldown: (r) => at(R.cd, r),
      castTime: R.windup,
      aim: RAIM,
      liveAim: lensAim(RAIM),
      damage: (r, self) => at(R.base, r) + R.ad * self.damage,
      describe: (r, self) =>
        `Call one more Star up to ${R.range} away (its landing hits a circle of radius ${R.blast}), then link her Stars within ${R.link} (up to ${R.max}, in the order they fell). ` +
        `After ${R.warn}s the lines flare: enemies on a line or a Star take ${Math.round(OTTILIE.abilities[3].damage!(r, self))} damage ` +
        `and are stunned for ${R.stun}s.`,
      cast: ({ world, self, at: aim, rank }) => {
        const p = toward(self.pos, aim, reach(self, R.range));
        const points = constellation(world, self, p);
        star(world, self, p);
        for (const s of points) world.telegraph({ team: self.team, shape: 'circle', pos: s, dir: 0, length: s === p ? R.blast : STAR.radius, width: 0 }, R.warn);
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1];
          const b = points[i];
          world.telegraph({ team: self.team, shape: 'line', pos: a, dir: Math.atan2(b.y - a.y, b.x - a.x), length: dist(a, b), width: R.width * 2 }, R.warn);
        }
        world.after(R.warn, () => {
          for (let i = 1; i < points.length; i++) {
            const a = points[i - 1];
            const b = points[i];
            world.addFx({ kind: 'starline', pos: a, dir: Math.atan2(b.y - a.y, b.x - a.x), radius: Math.max(0.5, dist(a, b)), team: self.team });
          }
          for (const s of points) world.addFx({ kind: 'starfall', pos: s, radius: STAR.radius * 1.5, team: self.team });
          const amount = OTTILIE.abilities[3].damage!(rank, self);
          for (const e of world.units) {
            if (e.dead || e.team === self.team || (e.kind !== 'champion' && e.kind !== 'minion' && e.kind !== 'pet') || !world.isTargetable(e)) continue;
            const onStar = points.some((s) => dist(s, e.pos) <= STAR.radius + e.radius) || dist(p, e.pos) <= R.blast + e.radius;
            const onLine = !onStar && points.some((s, i) => i > 0 && segmentDistance(e.pos, points[i - 1], s).d <= R.width + e.radius);
            if (!onStar && !onLine) continue;
            world.dealDamage(self, e, amount, { slot: 3 });
            if (!e.dead && e.kind === 'champion') world.addStatus(e, { kind: 'stun', value: 1, sourceId: self.id, seconds: R.stun });
          }
        });
      },
    },
  ],
  onTick: (world, self) => {
    const d = data(self);
    // Steady Lens: count still and moving ticks.
    const moved = d.last ? dist(d.last, self.pos) > LENS.moved : false;
    d.last = { ...self.pos };
    if (moved) {
      d.moving = (d.moving ?? 0) + 1;
      if (d.moving > ticks(LENS.grace)) d.still = 0;
    } else {
      d.moving = 0;
      d.still = (d.still ?? 0) + 1;
    }
    setLens(world, self, (d.still ?? 0) >= ticks(LENS.settle));

    // Comet Tail: drop trail pieces behind the comet as it flies.
    if (d.comet) {
      const m = world.missiles.find((x) => x.id === d.comet!.id);
      if (!m) d.comet = undefined;
      else if (dist(m.pos, d.comet.drop) >= W.trailStep) {
        world.addZone('trail', self, { ...m.pos }, W.trailRadius, W.trail);
        d.comet.drop = { ...m.pos };
      }
    }
    // The trail slows enemies standing in it.
    const trail = trailOf(world, self);
    if (trail.length) {
      for (const e of world.units) {
        if (e.dead || e.team === self.team || (e.kind !== 'champion' && e.kind !== 'minion')) continue;
        if (!trail.some((z) => dist(z.pos, e.pos) <= z.radius + e.radius)) continue;
        const cur = world.status(e, 'slow', self.id);
        if (cur && cur.until - world.tick > ticks(0.15)) continue;
        if (cur) world.removeStatus(e, cur);
        world.addStatus(e, { kind: 'slow', value: W.slow, sourceId: self.id, seconds: 0.4 });
      }
    }
  },
  onDeath: (world, self) => {
    for (const z of [...starsOf(world, self), ...trailOf(world, self)]) world.removeZone(z.id);
    const lens = self.statuses.find((s) => s.kind === 'lens');
    if (lens) world.removeStatus(self, lens);
    self.champ!.data = {};
  },
};

export const OTTILIE_TUNING = { LENS, Q, W, E, R, STAR };

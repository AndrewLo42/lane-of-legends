import * as THREE from 'three';
import { holdingSpear } from '../sim/kits/aurelle';
import { leapOf } from '../sim/kits/gerrit';
import { radiant, sunrise } from '../sim/kits/lumen';
import { ARROW_LOOK, drawFraction, drawing, nextArrow, overcharged, volleyReady } from '../sim/kits/fennick';
import { panicking, riding, thistleOf } from '../sim/kits/pip';
import type { KitId, Team, Unit, Vec2 } from '../sim/types';
import { TICK_HZ, type World } from '../sim/world';
import { AnimatedModel } from './animatedModel';
import { hasModel, instantiate, type ModelName } from './assets';
import { RIGS } from './rigs';
import { KITS } from '../sim/kits';
import { Chain, TONGUE_HEIGHT, Tongue, Trail, buildMissile, type MissileLook } from './missiles';
import { TEAM_COLOR, placeholderFor } from './scene';

/** Unit → Meshy model and its in-game height (metres); placeholders are used when none is loaded. */
function modelFor(u: Unit): { name: ModelName; height: number } | undefined {
  if (u.kind === 'minion') return u.role === 'melee' ? { name: 'minion_melee', height: 1.25 } : { name: 'minion_caster', height: 1.5 };
  if (u.kind === 'tower') return { name: 'tower', height: 7.2 };
  if (u.kind === 'nexus') return { name: 'nexus', height: 6.2 };
  // Champions are oversized next to structures, as in League, so they read from the MOBA camera.
  // Tock is a big clockwork knight, Gormund a hulking minotaur; Mabel a small mouse.
  if (u.champ) return { name: `champ_${u.champ.kit}`, height: CHAMP_HEIGHT[u.champ.kit] ?? 2.5 };
  if (u.kind === 'pet') return u.pet?.species === 'bramble' ? undefined : { name: 'pet_thistle', height: THISTLE_HEIGHT }; // Bramble: placeholder dog
  return undefined;
}
const CHAMP_HEIGHT: Partial<Record<KitId, number>> = { tock: 2.8, gormund: 3.1, mabel: 2.0, pip: 1.9, gerrit: 2.7, lumen: 2.4, fennick: 2.4, nobbin: 1.9, ottilie: 1.75 };
const WHITE = new THREE.Color(0xffffff);
/** Whistled minions (Hollis's Q) glow this colour. */
const RALLY_GLOW = new THREE.Color(0xffd36b);
/** Gormund's Labyrinth Rage: he grows this much while it lasts. */
const RAGE_GROWTH = 1.3;
const SLOT_CLIP = ['CastQ', 'CastW', 'CastE', 'CastR'];
/** A dead champion's body stays visible this long (its death clip), then hides until respawn. */
const CHAMP_CORPSE_SECONDS = 2.5;
/** How long a dead minion lingers to play its death clip, then how long it takes to sink away. */
const CORPSE_SECONDS = 2.4;
const SINK_SECONDS = 0.5;
/** A destroyed structure shakes, tilts and sinks into the ground over this long. */
const COLLAPSE_SECONDS = 1.6;

interface UnitView {
  obj: THREE.Object3D;
  /** Nobbin's Sticky Bomb stuck to this unit: the bomb and its fizzing fuse spark. */
  bomb?: { g: THREE.Group; spark: THREE.Mesh };
  lens?: THREE.Mesh;
  /** Lazily built status visuals: shield bubble, root ring, stun stars. */
  bubble?: THREE.Mesh;
  root?: THREE.Mesh;
  stun?: THREE.Object3D;
  /** Rage (red) or Ghost (pale) aura at the feet. */
  aura?: THREE.Mesh;
  /** Ignite: a flame over the head. */
  flame?: THREE.Mesh;
  /** Tagged by a Tether: a line back to the caster. */
  tether?: THREE.Line;
  /** Mabel's stings: bees buzzing around the target, one per sting (up to five). */
  stings?: THREE.Group;
  /** Honeyed: an amber ring at the feet. */
  honey?: THREE.Mesh;
  /** Arlo's Triangulate bearings: gold rune pips, one per stack. */
  bearings?: THREE.Group;
  /** Aurelle's Arsenal Ascendant: spectral lances circling her. */
  lances?: THREE.Group;
  /** Aurelle's spear stuck in this unit. */
  impaled?: THREE.Mesh;
  /** Sable's Reaping window on this unit: a gold crescent overhead and a chain ring at the feet. */
  reaping?: THREE.Group;
  /** Mark indicator: a ring at the feet and a petal overhead, in the marker's colour. */
  mark?: { ring: THREE.Mesh; petal: THREE.Mesh; color: string };
  prev: Vec2;
  prevFacing: number;
  /** The team it was tinted for: a minion Hollis herds changes sides, and its view is rebuilt in the new colour. */
  team: Team;
  /** Materials with their resting emissive, for the hit flash. */
  mats: { m: THREE.MeshStandardMaterial; emissive: THREE.Color; intensity: number }[];
  /** Skeletal animation, when the unit uses a Meshy model instead of a placeholder. */
  anim?: AnimatedModel;
  /** Moves props after the animation updates (the caster's staff to its hand; Tock's pendulum floats). */
  syncProps?: (dt?: number) => void;
  /** Swings a floating prop (Tock's pendulum) on attacks and casts. */
  swingProp?: () => void;
  lastAttackSeen?: number;
  /** Alternates Attack / Attack2 so swings don't look identical. */
  attacks?: number;
  lastCastSeen?: number;
  /** Seconds since a champion died (null while alive). */
  deadFor?: number | null;
  /** Lumen: her crown's candle flames (her model; null on the placeholder), or the placeholder's halo, and Sunrise's sun. */
  flames?: THREE.Mesh | null;
  halo?: THREE.Mesh;
  sun?: THREE.Group;
  /** Fennick: the ring closing in as he draws Longshot, and Overcharge's three-colour aura. */
  draw?: THREE.Mesh;
  prism?: THREE.Group;
  /** Thistle's code-driven hop: cycle phase, this frame's lift and squash, and an attack lunge timer. */
  hop?: { phase: number; lift: number; squash: number; lunge: number };
}

interface MissileView {
  obj: THREE.Object3D;
  prev: Vec2;
  look: MissileLook;
  trail?: Trail;
  chain?: Chain;
  tongue?: Tongue;
  /** Seconds since it was thrown (spins, wing flaps). */
  age: number;
}

const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

/** Height of a unit's health bar anchor above its feet. */
export const BAR_HEIGHT: Record<Unit['kind'], number> = { champion: 3.0, minion: 1.6, tower: 7.6, nexus: 6.6, pet: 1.9 };

const FROZEN = new THREE.Color(0xd8fffb);
/** Champions that float instead of walking, and how high (Aurelle). */
const FLOAT_HEIGHT: Partial<Record<KitId, number>> = { aurelle: 0.35 };
/** Thistle's model height, and where his saddle sits (Pip stands on it while riding, like a tiny surfer). */
const THISTLE_HEIGHT = 1.25;
const RIDE_HEIGHT = THISTLE_HEIGHT * 0.873;
/** Thistle's hops: per second while walking (faster while panicking), how high, and how hard he squashes. */
const HOP = { rate: 2.2, panicRate: 3.4, height: 0.28, squash: 0.14 };
/** How fast a floater's idle plays while she glides (1 = normal). */
const GLIDE_IDLE_SPEED = 0.3;

/**
 * Mirrors the sim into the scene: creates and removes meshes as units and missiles come and go,
 * interpolates positions between ticks, and adds cheap feedback (attack lunge, hit flash).
 */
export class WorldView {
  private units = new Map<number, UnitView>();
  /** Dead minions playing their death clip before they're removed. */
  private corpses: { v: UnitView; age: number; collapse: boolean }[] = [];
  private missiles = new Map<number, MissileView>();
  /** Trails of missiles that just landed, fading out. */
  private fadingTrails: Trail[] = [];
  /** Tongues snapping back after their tip landed. */
  private retracting: Tongue[] = [];

  constructor(private scene: THREE.Scene, private world: World) {
    this.sync();
  }

  /** Call right before each sim step so interpolation has the previous tick's positions. */
  snapshot() {
    this.sync();
    for (const u of this.world.units) {
      const v = this.units.get(u.id)!;
      v.prev = { ...u.pos };
      v.prevFacing = u.facing;
    }
    for (const m of this.world.missiles) {
      const v = this.missiles.get(m.id);
      if (v) v.prev = { ...m.pos };
    }
  }

  /** Add views for new things, drop views for things that are gone. */
  private sync() {
    const live = new Set<number>();
    for (const u of this.world.units) {
      live.add(u.id);
      const have = this.units.get(u.id);
      if (have && have.team === u.team) continue;
      if (have) {
        this.removeView(have);
        this.units.delete(u.id);
      }
      const model = modelFor(u);
      // Champions keep their own colours (health bars show the team); everything else wears it.
      const tint = u.champ ? null : new THREE.Color(TEAM_COLOR[u.team]);
      const built = model && hasModel(model.name) ? instantiate(model.name, model.height, tint) : null;
      const obj = built?.root ?? placeholderFor(u);
      const anim = built?.clips.length ? new AnimatedModel(built.model, built.clips, RIGS.meshy) : undefined;
      anim?.setBase('Idle');
      obj.userData.structure = u.kind === 'tower' || u.kind === 'nexus';
      // Structures never turn; show their front to the MOBA camera (which looks toward -z).
      obj.rotation.y = obj.userData.structure ? -Math.PI / 2 : -u.facing;
      obj.userData.unitId = u.id;
      const mats: UnitView['mats'] = [];
      obj.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (m?.isMeshStandardMaterial) mats.push({ m, emissive: m.emissive.clone(), intensity: m.emissiveIntensity });
      });
      this.scene.add(obj);
      this.units.set(u.id, { obj, prev: { ...u.pos }, prevFacing: u.facing, team: u.team, mats, anim, syncProps: built?.syncProps, swingProp: built?.swingProp, lastAttackSeen: u.lastAttackTick });
    }
    for (const [id, v] of this.units) {
      if (live.has(id)) continue;
      this.units.delete(id);
      if (v.anim?.playOnce('Death', { persistent: true }) || v.obj.userData.structure) {
        v.obj.userData.unitId = undefined; // not pickable while dying
        this.corpses.push({ v, age: 0, collapse: !v.anim });
      } else {
        this.removeView(v);
      }
    }

    const liveMissiles = new Set<number>();
    for (const m of this.world.missiles) {
      liveMissiles.add(m.id);
      if (this.missiles.has(m.id)) continue;
      const look = buildMissile(m);
      const obj = look.obj;
      obj.position.set(m.pos.x, look.height, m.pos.y);
      obj.userData.height = look.height;
      this.scene.add(obj);
      const trail = look.trail ? new Trail(look.trail.color, look.trail.width, look.trail.life) : undefined;
      if (trail) this.scene.add(trail.mesh);
      const chain = look.chain ? new Chain() : undefined;
      if (chain) this.scene.add(chain.group);
      const tongue = look.tongue ? new Tongue() : undefined;
      if (tongue) this.scene.add(tongue.mesh);
      this.missiles.set(m.id, { obj, prev: { ...m.pos }, look, trail, chain, tongue, age: 0 });
    }
    for (const [id, v] of this.missiles) {
      if (liveMissiles.has(id)) continue;
      this.removeMissile(v);
      this.missiles.delete(id);
    }
  }

  private removeMissile(v: MissileView) {
    this.scene.remove(v.obj);
    v.obj.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
      if ((o as THREE.Sprite).isSprite) ((o as THREE.Sprite).material as THREE.Material).dispose();
    });
    for (const { m } of v.look.mats) m.dispose();
    v.chain?.dispose();
    if (v.tongue) {
      v.tongue.retract();
      this.retracting.push(v.tongue);
    }
    if (v.trail) this.fadingTrails.push(v.trail); // let the ribbon fade out behind where it landed
  }

  private removeView(v: UnitView) {
    this.scene.remove(v.obj);
    if (v.tether) {
      this.scene.remove(v.tether);
      v.tether.geometry.dispose();
    }
    v.anim?.dispose();
    v.obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry?.dispose();
      for (const mat of [m.material].flat()) mat.dispose();
    });
  }

  /** Place everything at `alpha` (0..1) of the way from the previous tick to the current one. */
  update(alpha: number, dt: number) {
    this.sync();
    const tick = this.world.tick;
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.age += dt;
      if (c.collapse) {
        // Shake, lean over and sink: a quick, readable "it's gone".
        const k = Math.min(1, c.age / COLLAPSE_SECONDS);
        const o = c.v.obj;
        o.position.y = -k * k * 8;
        o.rotation.z = k * 0.35;
        o.position.x += Math.sin(c.age * 60) * 0.04 * (1 - k);
        if (c.age >= COLLAPSE_SECONDS) {
          this.removeView(c.v);
          this.corpses.splice(i, 1);
        }
        continue;
      }
      c.v.anim!.update(dt);
      c.v.syncProps?.(dt);
      const sink = c.age - (CORPSE_SECONDS - SINK_SECONDS);
      if (sink > 0) c.v.obj.position.y = -sink * 1.2;
      if (c.age >= CORPSE_SECONDS) {
        this.removeView(c.v);
        this.corpses.splice(i, 1);
      }
    }
    for (const u of this.world.units) {
      const v = this.units.get(u.id)!;
      if (v.anim && u.champ) {
        // Champions play their death clip, stay down briefly, then hide until they respawn.
        if (u.dead && v.deadFor == null) {
          v.deadFor = 0;
          v.anim.playOnce('Death', { persistent: true });
        } else if (!u.dead && v.deadFor != null) {
          v.deadFor = null;
          v.anim.stopOverlay();
        }
        if (v.deadFor != null) v.deadFor += dt;
        v.obj.visible = !u.dead || (v.deadFor ?? 0) < CHAMP_CORPSE_SECONDS;
      } else {
        v.obj.visible = !u.dead;
      }
      v.obj.position.set(v.prev.x + (u.pos.x - v.prev.x) * alpha, 0, v.prev.y + (u.pos.y - v.prev.y) * alpha);
      // Blinks and rewinds teleport: don't smear them across the lane.
      if (Math.hypot(u.pos.x - v.prev.x, u.pos.y - v.prev.y) > 3) v.obj.position.set(u.pos.x, 0, u.pos.y);
      if (u.speed > 0) v.obj.rotation.y = -lerpAngle(v.prevFacing, u.facing, alpha); // sim angle runs the other way round +Y
      // Floaters (Aurelle) hover off the ground with a slow bob and glide instead of running.
      const hover = u.champ && !u.dead ? FLOAT_HEIGHT[u.champ.kit] : undefined;
      if (hover != null) v.obj.position.y = hover + Math.sin(performance.now() / 600 + u.id) * 0.08;
      if (u.kind === 'pet' && u.pet?.species !== 'bramble') this.hopVisuals(u, v, dt);
      if (u.champ?.kit === 'lumen') this.lumenVisuals(u, v);
      if (u.champ?.kit === 'fennick') this.fennickVisuals(u, v);
      if (u.champ?.kit === 'gerrit' && !u.dead) {
        // Fallen Standards: the leap arcs through the air.
        const leap = leapOf(u);
        if (leap) {
          const total = Math.max(0.01, Math.hypot(leap.to.x - leap.from.x, leap.to.y - leap.from.y));
          const k = 1 - Math.min(1, Math.hypot(leap.to.x - u.pos.x, leap.to.y - u.pos.y) / total);
          v.obj.position.y = Math.sin(Math.PI * k) * Math.min(2.4, 0.6 + total * 0.3);
        }
      }
      if (u.champ?.kit === 'pip' && !u.dead && riding(u)) {
        // Up on Thistle's back, riding his hops.
        const toad = this.units.get(thistleOf(this.world, u)?.id ?? -1)?.hop;
        v.obj.position.y = RIDE_HEIGHT * (toad?.squash ?? 1) + (toad?.lift ?? 0);
      }
      if (u.champ?.kit === 'aurelle') this.aurelleVisuals(u, v);
      if (u.champ?.kit === 'gormund') {
        // Labyrinth Rage: swell up over a fifth of a second, shrink back when it ends.
        const goal = !u.dead && u.statuses.some((s) => s.kind === 'unstoppable' && s.until > tick) ? RAGE_GROWTH : 1;
        const s = v.obj.scale.x + (goal - v.obj.scale.x) * Math.min(1, dt * 10);
        v.obj.scale.setScalar(s);
      }

      if (v.anim) {
        // Skeletal: run/walk while moving, idle otherwise, one-shot clips for attacks and casts.
        const moving = !u.dead && Math.hypot(u.pos.x - v.prev.x, u.pos.y - v.prev.y) > 1e-3;
        // Library cycles are paced for a ~1.8 m human (walk ≈ 3.2 m/s, run ≈ 5.8 m/s); match the unit's pace.
        const gait = v.anim.has('Run') ? 'Run' : 'Walk';
        // Pip riding Thistle stands on his back and lets the toad do the walking.
        const riderIdle = u.champ?.kit === 'pip' && riding(u);
        const glides = hover != null; // floaters keep their idle pose while they move, slowed right down so its
        // hand gestures come round rarely and she reads as calmly gliding
        v.anim.setBase(moving && !glides && !riderIdle ? gait : 'Idle', moving ? (glides ? GLIDE_IDLE_SPEED : u.speed / (gait === 'Run' ? 5.8 : 3.2)) : 1);
        const cast = u.champ?.lastCast;
        if (cast && cast.tick !== v.lastCastSeen && !u.dead) {
          v.lastCastSeen = cast.tick;
          const name = SLOT_CLIP[cast.slot];
          const clip = v.anim.clip(name);
          // Trimmed cast clips peak mid-way: land that peak when the ability fires.
          const timeScale = clip ? THREE.MathUtils.clamp((clip.duration * 0.5) / Math.max(cast.time, 0.25), 0.8, 2.5) : 1;
          v.anim.playOnce(name, { timeScale });
          v.swingProp?.();
          v.lastAttackSeen = u.lastAttackTick;
        } else if (u.lastAttackTick !== v.lastAttackSeen && !u.dead) {
          v.lastAttackSeen = u.lastAttackTick;
          v.attacks = (v.attacks ?? 0) + 1;
          const name = v.attacks % 2 === 0 && v.anim.has('Attack2') ? 'Attack2' : 'Attack';
          const clip = v.anim.clip(name);
          const interval = u.attackInterval * 0.9;
          v.anim.playOnce(name, { timeScale: clip ? Math.max(1, clip.duration / interval) : 1 });
          v.swingProp?.();
        }
        v.anim.update(dt);
        v.syncProps?.(dt);
      } else {
        // Placeholder: a quick lean toward the target that springs back. Casting leans back a little.
        const sinceAttack = (tick - u.lastAttackTick + alpha) / u.windupTicks;
        const lunge = u.speed > 0 && sinceAttack < 2 ? Math.sin(Math.min(1, sinceAttack / 2) * Math.PI) * 0.25 : 0;
        v.obj.rotation.z = u.champ?.casting ? 0.15 : -lunge;
      }

      // Hit flash; a minion Hollis has whistled onto a target glows gold, pulsing.
      const flash = Math.max(0, 1 - (tick - u.lastHurtTick + alpha) / 4);
      const rally = u.kind === 'minion' && u.statuses.some((s) => s.kind === 'rally' && s.until > tick) ? 0.45 + Math.sin(performance.now() / 90) * 0.2 : 0;
      for (const { m, emissive, intensity } of v.mats) {
        m.emissive.copy(emissive);
        if (rally) m.emissive.lerp(RALLY_GLOW, rally);
        m.emissive.lerp(WHITE, flash * 0.7);
        m.emissiveIntensity = Math.max(intensity, flash, rally);
      }

      this.statusVisuals(u, v, dt);

      const spin = v.obj.getObjectByName('spin');
      if (spin) spin.rotation.y += dt * 0.6;
      const gear = v.obj.getObjectByName('gear');
      if (gear) gear.rotation.z += dt * (u.champ?.dash ? 12 : 1.5);
    }

    for (const m of this.world.missiles) {
      const v = this.missiles.get(m.id);
      if (!v) continue;
      const frozen = m.frozenBy != null;
      const x = frozen ? m.pos.x : v.prev.x + (m.pos.x - v.prev.x) * alpha;
      const z = frozen ? m.pos.y : v.prev.y + (m.pos.y - v.prev.y) * alpha;
      const h = v.obj.userData.height as number;
      // Tower shots drop toward their target's chest height.
      v.obj.position.set(x, m.style === 'tower' ? v.obj.position.y + (1.1 - v.obj.position.y) * Math.min(1, dt * 6) : h, z);
      v.obj.rotation.y = -Math.atan2(m.dir.y, m.dir.x);
      for (const { m: mat, color } of v.look.mats) mat.color.copy(frozen ? FROZEN : color);
      if (frozen) v.obj.position.y += Math.sin(performance.now() / 60 + m.id) * 0.03; // shiver in place
      if (!frozen) {
        v.age += dt;
        v.look.animate?.(v.age);
      }
      v.trail?.update(v.obj.position, dt);
      if (v.tongue) {
        // From the mouth of the thrower's toad (Pip's Thistle) to the tip.
        const toad = this.world.units.find((u) => u.pet?.ownerId === m.sourceId);
        const tv = toad && this.units.get(toad.id);
        const base = tv ? tv.obj.position.clone() : this.units.get(m.sourceId)?.obj.position.clone() ?? v.obj.position.clone();
        const face = toad ? toad.facing : Math.atan2(m.dir.y, m.dir.x);
        const reach = 0.95 * (tv?.obj.scale.x ?? 1);
        const mouth = base.add(new THREE.Vector3(Math.cos(face) * reach, 0, Math.sin(face) * reach)).setY(base.y + TONGUE_HEIGHT * (tv?.obj.scale.y ?? 1));
        // The tip sets off from Pip's centre: until it has passed the mouth, show it at the mouth.
        const out = v.obj.position.clone().sub(mouth);
        if (out.x * Math.cos(face) + out.z * Math.sin(face) < 0) v.obj.position.set(mouth.x, v.obj.position.y, mouth.z);
        v.tongue.update(mouth, v.obj.position);
      }
      if (v.chain) {
        // From the thrower's hand (or chest height on placeholder figures) to the hook.
        const src = this.units.get(m.sourceId);
        const hand = src?.obj.getObjectByName('RightHand');
        const from = hand ? hand.getWorldPosition(new THREE.Vector3()) : src ? src.obj.position.clone().setY(1.2) : v.obj.position;
        v.chain.update(from, v.obj.position);
      }
    }
    this.retracting = this.retracting.filter((t) => {
      if (t.step(dt)) return true;
      t.dispose();
      return false;
    });
    this.fadingTrails = this.fadingTrails.filter((t) => {
      if (t.update(null, dt)) return true;
      t.dispose();
      return false;
    });
  }

  /** Mabel's stings (orbiting bees) and honey (an amber ring). */
  private beeVisuals(u: Unit, v: UnitView) {
    const now = performance.now() / 1000;
    const stings = u.statuses.filter((s) => s.kind === 'sting' && s.until > this.world.tick).length;
    if (stings && !v.stings) {
      v.stings = new THREE.Group();
      const body = new THREE.MeshBasicMaterial({ color: 0xf2b632 });
      for (let i = 0; i < 5; i++) {
        const bee = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6).scale(1.5, 1, 1), body);
        bee.name = `bee${i}`;
        v.stings.add(bee);
      }
      v.stings.position.y = 1.3;
      v.obj.add(v.stings);
    }
    if (v.stings) {
      v.stings.visible = stings > 0;
      v.stings.children.forEach((bee, i) => {
        bee.visible = i < stings;
        const a = now * 6 + (i / 5) * Math.PI * 2;
        const r = u.radius + 0.25;
        bee.position.set(Math.cos(a) * r, Math.sin(now * 11 + i) * 0.2, Math.sin(a) * r);
        bee.rotation.y = -a;
      });
    }
    const honeyed = u.statuses.some((s) => s.kind === 'honey' && s.until > this.world.tick);
    if (honeyed && !v.honey) {
      v.honey = new THREE.Mesh(new THREE.RingGeometry(u.radius, u.radius + 0.3, 24), new THREE.MeshBasicMaterial({ color: 0xf2a516, transparent: true, opacity: 0.75, depthWrite: false }));
      v.honey.rotation.x = -Math.PI / 2;
      v.honey.position.y = 0.07;
      v.obj.add(v.honey);
    }
    if (v.honey) v.honey.visible = honeyed;

    const bearings = u.statuses.find((s) => s.kind === 'bearing' && s.until > this.world.tick)?.value ?? 0;
    if (bearings && !v.bearings) {
      v.bearings = new THREE.Group();
      const gold = new THREE.MeshBasicMaterial({ color: 0xffd76a });
      for (let i = 0; i < 2; i++) v.bearings.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.11), gold));
      v.bearings.position.y = 1.6;
      v.obj.add(v.bearings);
    }
    if (v.bearings) {
      v.bearings.visible = bearings > 0;
      v.bearings.children.forEach((pip, i) => {
        pip.visible = i < bearings;
        const a = now * 3 + i * Math.PI;
        pip.position.set(Math.cos(a) * (u.radius + 0.3), 0, Math.sin(a) * (u.radius + 0.3));
      });
    }
  }

  /**
   * Aurelle: her floating spear (hidden while it's thrown), a ring of spectral lances during Arsenal
   * Ascendant, and a spear stuck in whoever she impaled (drawn on them, below).
   */
  private aurelleVisuals(u: Unit, v: UnitView) {
    const held = v.obj.getObjectByName('heldSpear');
    if (held) held.visible = holdingSpear(u) && !u.statuses.some((s) => s.kind === 'arsenal');
    const arsenal = u.statuses.some((s) => s.kind === 'arsenal' && s.until > this.world.tick);
    if (arsenal && !v.lances) {
      v.lances = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: 0xe6dcff, transparent: true, opacity: 0.6 });
      for (let i = 0; i < 6; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.09, 1.3, 6), mat);
        l.rotation.z = Math.PI; // points down
        v.lances.add(l);
      }
      v.lances.position.y = 1.6;
      v.obj.add(v.lances);
    }
    if (v.lances) {
      v.lances.visible = arsenal;
      const t = performance.now() / 1000;
      v.lances.children.forEach((l, i) => {
        const a = t * 1.5 + (i / 6) * Math.PI * 2;
        l.position.set(Math.cos(a) * 1.2, Math.sin(t * 3 + i) * 0.1, Math.sin(a) * 1.2);
      });
    }
  }

  /** A spear stuck in a unit Aurelle impaled. */
  private impaleVisual(u: Unit, v: UnitView) {
    const on = u.statuses.some((s) => s.kind === 'impale' && s.until > this.world.tick);
    if (on && !v.impaled) {
      v.impaled = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.1, 1.5, 6), new THREE.MeshBasicMaterial({ color: 0xc9b6ff }));
      v.impaled.position.set(-0.2, 1.3, 0.1);
      v.impaled.rotation.z = 1.1;
      v.obj.add(v.impaled);
    }
    if (v.impaled) v.impaled.visible = on;
  }

  /** Sable's Reaping window: a crescent over the head and a ring at the feet, so both sides see the follow-up coming. */
  private reapingVisual(u: Unit, v: UnitView) {
    const on = u.statuses.some((s) => s.kind === 'reaping' && s.until > this.world.tick);
    if (on && !v.reaping) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xe6c86b, transparent: true, opacity: 0.9, depthWrite: false });
      v.reaping = new THREE.Group();
      const moon = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 18, Math.PI * 1.2), mat);
      moon.position.y = BAR_HEIGHT[u.kind] + 0.9;
      moon.rotation.z = Math.PI * 0.9;
      moon.name = 'moon';
      const ring = new THREE.Mesh(new THREE.TorusGeometry(u.radius + 0.3, 0.05, 6, 28), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      v.reaping.add(moon, ring);
      v.obj.add(v.reaping);
    }
    if (!v.reaping) return;
    v.reaping.visible = on;
    const moon = v.reaping.getObjectByName('moon');
    if (moon) moon.position.y = BAR_HEIGHT[u.kind] + 0.9 + Math.sin(performance.now() / 250) * 0.08;
  }

  /** Rage/Ghost aura, Ignite's flame, and the Tether line. */
  private summonerVisuals(u: Unit, v: UnitView) {
    const now = performance.now() / 1000;
    const rage = u.statuses.some((s) => s.kind === 'rage');
    const haste = u.statuses.some((s) => s.kind === 'haste');
    if ((rage || haste) && !v.aura) {
      v.aura = new THREE.Mesh(new THREE.RingGeometry(u.radius + 0.1, u.radius + 0.45, 32), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      v.aura.rotation.x = -Math.PI / 2;
      v.aura.position.y = 0.06;
      v.obj.add(v.aura);
    }
    if (v.aura) {
      v.aura.visible = rage || haste;
      const m = v.aura.material as THREE.MeshBasicMaterial;
      m.color.set(rage ? 0xff4a3d : 0xd9f4ff);
      m.opacity = 0.45 + Math.sin(now * 8) * 0.15;
    }

    const burning = u.statuses.some((s) => s.kind === 'grievous');
    if (burning && !v.flame) {
      v.flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8), new THREE.MeshBasicMaterial({ color: 0xff7a2e, transparent: true, opacity: 0.85 }));
      v.flame.position.y = 2.6;
      v.obj.add(v.flame);
    }
    if (v.flame) {
      v.flame.visible = burning;
      v.flame.scale.set(1, 0.8 + Math.sin(now * 14) * 0.25, 1);
    }

    const tag = u.statuses.find((s) => s.kind === 'tether' && s.until > this.world.tick);
    const caster = tag && this.units.get(tag.sourceId);
    if (tag && caster && !v.tether) {
      v.tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xc9f2ff }));
      this.scene.add(v.tether);
    }
    if (v.tether) {
      v.tether.visible = !!(tag && caster);
      if (tag && caster) {
        const a = v.obj.position;
        const b = caster.obj.position;
        v.tether.geometry.setFromPoints([new THREE.Vector3(a.x, 1.1, a.z), new THREE.Vector3(b.x, 1.1, b.z)]);
      }
    }
  }

  /**
   * Fennick: his arrowhead (placeholder) glows the colour of the next arrow, a ring closes in on him as
   * he draws Longshot (bright when it's full), and three coloured rings orbit him during Overcharge.
   */
  private fennickVisuals(u: Unit, v: UnitView) {
    const tip = v.obj.getObjectByName('arrowtip') as THREE.Mesh | undefined;
    if (tip) {
      const mat = tip.material as THREE.MeshStandardMaterial;
      const color = ARROW_LOOK[nextArrow(u)].color;
      mat.color.set(color);
      mat.emissive.set(color);
      mat.emissiveIntensity = volleyReady(this.world, u) ? 2.5 + Math.sin(performance.now() / 80) : 1.2;
    }
    if (!v.draw) {
      v.draw = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 40), new THREE.MeshBasicMaterial({ color: 0x9ff0c8, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
      v.draw.rotation.x = -Math.PI / 2;
      v.draw.position.y = 0.07;
      v.obj.add(v.draw);
    }
    const k = drawFraction(u);
    v.draw.visible = !u.dead && drawing(u);
    v.draw.scale.setScalar(2.2 - k * 1.3);
    const ring = v.draw.material as THREE.MeshBasicMaterial;
    ring.opacity = k >= 1 ? 0.95 : 0.35 + k * 0.4;
    ring.color.set(k >= 1 ? 0xffffff : 0x9ff0c8);
    const on = !u.dead && overcharged(this.world, u);
    if (on && !v.prism) {
      v.prism = new THREE.Group();
      [0x8fd8ff, 0xff8a3d, 0xffe14a].forEach((color, i) => {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 6, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
        r.rotation.set(Math.PI / 2 + (i - 1) * 0.5, (i * Math.PI) / 3, 0);
        r.position.y = 1.2;
        v.prism!.add(r);
      });
      v.obj.add(v.prism);
    }
    if (v.prism) {
      v.prism.visible = on;
      if (on) v.prism.rotation.y = performance.now() / 300;
    }
  }

  /**
   * Lumen: her crown's candle flames flicker, and blaze taller and whiter while she's Radiant (the placeholder
   * figure has a halo that does the same), and the burning sun around her during Sunrise.
   */
  private lumenVisuals(u: Unit, v: UnitView) {
    const blaze = radiant(u);
    const t = performance.now();
    if (v.flames === undefined) {
      v.flames = (v.obj.getObjectByName('CandleFlames') as THREE.Mesh | undefined) ?? null;
      // Her own material, so one Lumen going Radiant doesn't light up the other's crown in a mirror match.
      if (v.flames) v.flames.material = (v.flames.material as THREE.MeshStandardMaterial).clone();
    }
    if (v.flames) {
      const mat = v.flames.material as THREE.MeshStandardMaterial;
      // Brightness and colour only: the flames are one mesh on her head bone, so scaling would slide them off the candles.
      const flicker = Math.sin(t / 70 + u.id) * 0.06 + Math.sin(t / 43 + u.id * 2) * 0.04;
      mat.emissive.set(blaze ? 0xfff0c0 : 0xff9a2a);
      mat.emissiveIntensity = (blaze ? 4.5 + Math.sin(t / 150) : 2.2) + flicker * 8;
      v.flames.visible = !u.dead;
    } else {
      if (!v.halo) {
        v.halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }));
        v.halo.rotation.x = Math.PI / 2;
        v.halo.position.y = (CHAMP_HEIGHT.lumen ?? 2.5) + 0.25;
        v.obj.add(v.halo);
      }
      const halo = v.halo.material as THREE.MeshBasicMaterial;
      halo.color.set(blaze ? 0xffffff : 0xffe08a);
      v.halo.scale.setScalar(blaze ? 1.25 + Math.sin(t / 150) * 0.08 : 1);
      v.halo.visible = !u.dead;
    }
    const on = !u.dead && sunrise(this.world, u);
    if (on && !v.sun) {
      v.sun = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffb53a, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }));
      ball.position.y = 1.2;
      const rim = new THREE.Mesh(new THREE.RingGeometry(2.85, 3, 48), new THREE.MeshBasicMaterial({ color: 0xffd46a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.06;
      v.sun.add(ball, rim);
      v.obj.add(v.sun);
    }
    if (v.sun) {
      v.sun.visible = on;
      if (on) v.sun.scale.setScalar(1 + Math.sin(performance.now() / 120) * 0.03);
    }
  }

  /**
   * Thistle has no skeleton: he hops while moving (lift and squash-and-stretch), breathes while still,
   * lunges when he bites, and trembles while he panics.
   */
  private hopVisuals(u: Unit, v: UnitView, dt: number) {
    const h = (v.hop ??= { phase: 0, lift: 0, squash: 1, lunge: 0 });
    const moving = Math.hypot(u.pos.x - v.prev.x, u.pos.y - v.prev.y) > 1e-3;
    const scared = panicking(this.world, u);
    if (u.lastAttackTick !== v.lastAttackSeen) {
      v.lastAttackSeen = u.lastAttackTick;
      h.lunge = 0.25;
    }
    h.lunge = Math.max(0, h.lunge - dt);
    if (moving) {
      h.phase += dt * (scared ? HOP.panicRate : HOP.rate);
    } else if (h.phase % 1 !== 0) {
      // Finish the hop in progress, then sit.
      const next = Math.ceil(h.phase);
      h.phase = Math.min(next, h.phase + dt * HOP.rate);
    }
    const s = Math.abs(Math.sin(Math.PI * h.phase)); // 0 on the ground, 1 at the top of a hop
    const breathe = moving ? 0 : Math.sin(performance.now() / 380 + u.id) * 0.025;
    const land = moving ? Math.pow(1 - s, 6) : 0; // a squash right as he lands
    const lunge = h.lunge > 0 ? Math.sin((h.lunge / 0.25) * Math.PI) : 0;
    h.lift = HOP.height * s;
    h.squash = 1 + HOP.squash * s - HOP.squash * land + breathe - 0.08 * lunge;
    const wide = 1 / Math.sqrt(h.squash);
    v.obj.scale.set(wide, h.squash, wide);
    v.obj.position.y += h.lift;
    if (lunge) {
      v.obj.position.x += Math.cos(u.facing) * 0.25 * lunge;
      v.obj.position.z += Math.sin(u.facing) * 0.25 * lunge;
    }
    if (scared) {
      v.obj.position.x += (Math.random() - 0.5) * 0.06;
      v.obj.position.z += (Math.random() - 0.5) * 0.06;
    }
  }

  /** Shield bubble, a ring of water while rooted, circling stars while stunned, and summoner spell effects. */
  private statusVisuals(u: Unit, v: UnitView, dt: number) {
    const shielded = u.statuses.some((s) => s.kind === 'shield');
    const rooted = u.statuses.some((s) => s.kind === 'root');
    const stunned = u.statuses.some((s) => s.kind === 'stun');
    if (shielded && !v.bubble) {
      v.bubble = new THREE.Mesh(new THREE.SphereGeometry(u.radius + 0.6, 20, 14), new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.25, depthWrite: false }));
      v.bubble.position.y = 1.1;
      v.obj.add(v.bubble);
    }
    if (rooted && !v.root) {
      v.root = new THREE.Mesh(new THREE.TorusGeometry(u.radius + 0.25, 0.12, 6, 20), new THREE.MeshBasicMaterial({ color: 0x7fe0ff, transparent: true, opacity: 0.8 }));
      v.root.rotation.x = Math.PI / 2;
      v.root.position.y = 0.25;
      v.obj.add(v.root);
    }
    if (stunned && !v.stun) {
      v.stun = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: 0xffe066 }));
        star.position.set(Math.cos((i / 3) * Math.PI * 2) * 0.5, 0, Math.sin((i / 3) * Math.PI * 2) * 0.5);
        v.stun.add(star);
      }
      v.stun.position.y = 2.3;
      v.obj.add(v.stun);
    }
    this.markVisual(u, v, dt);
    this.bombVisual(u, v);
    this.lensVisual(u, v);
    this.summonerVisuals(u, v);
    this.beeVisuals(u, v);
    this.impaleVisual(u, v);
    this.reapingVisual(u, v);
    if (v.bubble) v.bubble.visible = shielded;
    if (v.root) v.root.visible = rooted;
    if (v.stun) {
      v.stun.visible = stunned;
      v.stun.rotation.y += dt * 5;
    }
  }

  /** Ottilie's Steady Lens: a twinkling glint off her astrolabe while it's settled (both players see it). */
  private lensVisual(u: Unit, v: UnitView) {
    const on = !u.dead && u.statuses.some((s) => s.kind === 'lens');
    if (on && !v.lens) {
      v.lens = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      v.obj.add(v.lens);
    }
    if (!v.lens) return;
    v.lens.visible = on;
    if (!on) return;
    const t = performance.now() / 1000;
    v.lens.position.set(u.radius * 0.75, 0.8, 0); // on her astrolabe
    v.lens.scale.setScalar(1 + Math.sin(t * 9) * 0.35);
  }

  /**
   * Nobbin's Sticky Bomb: a black bomb stuck to the carrier's chest with a fuse spark that blinks faster as
   * it runs down. It swells a little with each spark (Short Fuse).
   */
  private bombVisual(u: Unit, v: UnitView) {
    const st = u.statuses.find((x) => x.kind === 'bomb' && x.until > this.world.tick);
    if (st && !v.bomb) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshStandardMaterial({ color: 0x22222a, roughness: 0.4, metalness: 0.4 }));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0x8a8f98, metalness: 0.7 }));
      cap.position.y = 0.3;
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 5), new THREE.MeshStandardMaterial({ color: 0xc9b07a }));
      fuse.position.set(0.04, 0.44, 0);
      fuse.rotation.z = -0.4;
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      spark.position.set(0.1, 0.56, 0);
      g.add(ball, cap, fuse, spark);
      v.obj.add(g);
      v.bomb = { g, spark };
    }
    if (!v.bomb) return;
    v.bomb.g.visible = !!st && !u.dead;
    if (!st || u.dead) return;
    const left = (st.until - this.world.tick) / TICK_HZ;
    const t = performance.now() / 1000;
    const blink = Math.sin(t * Math.PI * 2 * (left < 0.6 ? 10 : left < 1.2 ? 5 : 2.5)) > 0;
    v.bomb.spark.visible = blink;
    v.bomb.spark.scale.setScalar(1 + Math.random() * 0.5);
    const height = u.kind === 'champion' ? 1.15 : 0.85;
    v.bomb.g.position.set(u.radius * 0.6, height + Math.sin(t * 9) * 0.03, 0);
    v.bomb.g.scale.setScalar(1 + 0.15 * st.value + (left < 0.4 ? Math.sin(t * 40) * 0.08 : 0));
  }

  /**
   * Marked units (Lisha's E/R, Arlo's W) wear a pulsing ring at their feet and a spinning petal
   * overhead, coloured for whoever marked them, fading out over the mark's last second.
   */
  private markVisual(u: Unit, v: UnitView, dt: number) {
    const st = u.statuses.find((x) => x.kind === 'mark' && x.until > this.world.tick);
    const marker = st && this.world.get(st.sourceId);
    const color = marker?.champ ? KITS[marker.champ.kit].color : '#ffffff';
    if (st && (!v.mark || v.mark.color !== color)) {
      if (v.mark) v.obj.remove(v.mark.ring, v.mark.petal);
      const mat = () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(u.radius + 0.35, 0.07, 6, 28), mat());
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.08;
      // A four-pointed petal (a flattened octahedron) floating above the head.
      const petal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), mat());
      petal.scale.set(1, 1.5, 0.35);
      petal.position.y = BAR_HEIGHT[u.kind] + 0.9;
      v.obj.add(ring, petal);
      v.mark = { ring, petal, color };
    }
    if (!v.mark) return;
    v.mark.ring.visible = v.mark.petal.visible = !!st;
    if (!st) return;
    const left = (st.until - this.world.tick) / TICK_HZ;
    const fade = Math.min(1, left); // fade over the last second
    const pulse = 1 + Math.sin(performance.now() / 120) * 0.08;
    v.mark.ring.scale.setScalar(pulse);
    (v.mark.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade;
    (v.mark.petal.material as THREE.MeshBasicMaterial).opacity = 0.95 * fade;
    v.mark.petal.rotation.y += dt * 3;
    // Bob gently above the health bar (which is drawn at BAR_HEIGHT and would hide anything lower).
    v.mark.petal.position.y = BAR_HEIGHT[u.kind] + 0.9 + Math.sin(performance.now() / 300) * 0.08;
  }

  /** Remove everything this view added to the scene. */
  dispose() {
    for (const v of this.units.values()) this.removeView(v);
    for (const c of this.corpses) this.removeView(c.v);
    this.corpses = [];
    for (const v of this.missiles.values()) this.removeMissile(v);
    for (const t of this.fadingTrails) t.dispose();
    this.fadingTrails = [];
    for (const t of this.retracting) t.dispose();
    this.retracting = [];
    this.units.clear();
    this.missiles.clear();
  }

  /** Rendered (interpolated) position of a unit. */
  positionOf(id: number) {
    return this.units.get(id)?.obj.position;
  }

  /** The unit under a screen-space ray, if any. */
  pick(ray: THREE.Raycaster): number | null {
    const objs = [...this.units.values()].filter((v) => v.obj.visible).map((v) => v.obj);
    for (const hit of ray.intersectObjects(objs, true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && o.userData.unitId == null) o = o.parent;
      if (o) return o.userData.unitId as number;
    }
    return null;
  }
}

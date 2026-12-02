# Shelved champion designs

Kits we've agreed on but haven't built yet, with the reason each one is waiting.

## Pip & Thistle, the Odd Couple

**Status:** built and in the roster. Pip has a model (a BlenderKit kid, see `assets-src/blenderkit/pip/`), and Thistle a custom toad (`assets-src/blenderkit/thistle/`). See `src/sim/kits/pip.ts`. Changes from the design below: the dismounted W is **Puff Up** instead of the taunt (Thistle hops to a spot and puffs up: damage reduction and a slow around him, no size change), and Thistle is a *pet* unit for the whole duel (carried, untargetable, while Pip rides). Since then: Thistle regenerates out of combat and takes 80% of the damage he soaks for Pip, and a bot plays him (about 47% bot vs bot). Still to do: nothing outstanding (Pip via the BlenderKit rig swap; Thistle rigged or animated in code).

**Pitch.** Pip is a tiny sprout-knight child with a pot-lid shield and a slingshot. Thistle is a giant, anxious, spiky toad who would rather be anywhere else. On Thistle, Pip fights as a fast melee bruiser. On foot, Pip is a fragile ranged poker while Thistle stays nearby and soaks hits. They'd be the roster's first front-liner: everyone else wins by dodging, kiting or bursting.

### Passive: Best Friends
- Thistle has his own health bar. While Pip is riding, damage hits Thistle first.
- If Thistle reaches 0, he panics: he throws Pip off and bounds away. He then recovers for about 12s before Pip can ride him again.
- Only Pip's death counts as a champion death. Breaking the toad and then catching the kid is the opponent's win path.

### Mounted (melee, fast, tanky)
- **Auto:** tongue slaps.
- **Q, Gulp:** a tongue skillshot.
  - On a minion: Thistle swallows it, which counts as Pip's last hit, and heals Thistle.
  - On the enemy champion: yanks them a few units in.
- **W, Hop:** a short leap to a point, with a small splash on landing.
- **E, Hop Off:** Pip vaults backward off Thistle and switches to the on-foot kit.

### Dismounted (ranged, squishy)
- **Auto:** slingshot pebbles, at about 5 range.
- **Thistle while Pip is on foot:** he hops after whatever Pip attacks, and minions and turrets prefer to hit him. He acts as a bodyguard.
- **Q, Pebble Burst:** a short cone of three pebbles.
- **W, Hey, Over Here!:** Thistle croaks, and the enemy champion is forced to attack him for 1.5s. This is Pip's peel.
- **E, Saddle Up:** Pip runs to Thistle and climbs back on. Only works while Thistle isn't panicking.

### R: Big Leap
Thistle jumps high and crashes onto a target area, knocking up everyone there.
- **Mounted:** Pip rides along, so it's an engage.
- **Dismounted:** Thistle jumps alone, so Pip can set up the knock-up from safety.

### Intended duel flow
1. Ride in and trade.
2. When Thistle runs low, hop off and poke from behind him while he soaks hits.
3. Saddle back up for the all-in and finish with Big Leap.

The opponent's choice is whether to burn down the toad or dive past him onto the kid.

### Notes for building it
- **Comparison to Kled:** his mount also has its own health, but he only dismounts when it breaks. Here, dismounting is a choice, and the on-foot kit uses the toad as a bodyguard.
- **Model:** the open problem.
  - Current idea: leave Thistle unrigged and animate him in code. Toads move in squash-and-stretch hops anyway: crouch, launch, land, wobble.
  - Only Pip needs a Meshy rig and animations. While mounted, Pip stands on Thistle's back like a tiny surfer, so no riding pose is needed.
  - Alternatives: a quadruped rig from elsewhere, or a CC0 toad model.
- **Sim work, the biggest lift since summoner spells:**
  - Thistle becomes a second unit while Pip is on foot.
  - Minions and turrets need to prefer targeting him.
  - The forced-attack croak needs a status.
  - Mounted damage needs a routing rule: Thistle's health absorbs it first.
  - The bot needs judgement for when to mount and dismount.
- **Open questions:**
  - Should Pip be stronger on foot?
  - Should Thistle be able to die for good in a fight, rather than only panicking?

## Vesper, the Veiled

**Status:** a concept we liked, shelved while we build others. Not workshopped in detail yet.

**Pitch.** A masked stage magician who fights with misdirection. Fragile; she wins by making you swing at the wrong target.

- **Passive, Encore:** after reappearing from stealth, her next attack or ability crits for bonus damage.
- **Q, Card Fan:** a narrow cone of three cards; several cards on the same target stack bonus damage.
- **W, Vanish:** invisible for 2s, leaving a decoy where she stood that repeats her last command (keeps walking, or "attacks" her target for no damage). Taking damage ends the stealth early.
- **E, Switcheroo:** swap places with her decoy (within range): the escape, or the ambush.
- **R, Grand Illusion:** three decoys burst out around her and scatter; she's invisible for 1.5s among them, and her first hit out of it roots for 1s.

**The duel:** guess which Vesper is real; guess wrong and she swaps in behind you.

**Counterplay:** short stealth that damage breaks, revealed near towers, decoys die in one hit (area damage clears them).

**Notes for building it:**
- Invisibility: enemies can't target her and their clients don't draw her. Online, the server must leave her position out of the opponent's snapshots, or players could cheat.
- Decoys: pet-like units with no brain (like Thistle without the riding).
- The bot has to guess which one is real.
- Model: a BlenderKit humanoid with a cape and mask; decoys reuse it, ghostly.
- **Open question:** should decoys deal any damage, or be pure illusions?

## Kestrel, the Twin Fang

**Status:** a concept we liked, shelved while we build others. Not workshopped in detail yet.

**Pitch.** A duelist with two weapons and no mana: the highest skill ceiling on the roster.

- **Passive, Flow:** switching stance within 2s of casting an ability empowers the next ability in the new stance (a cross-stance combo).
- **Spear stance** (reach 3, slower, harder hits): Q Lunge Thrust (a long line stab), W Sweep (a cone that knocks back), E Vault (a short pole-vault).
- **Twin dagger stance** (melee, fast attacks): Q Flurry (several quick strikes on one target), W Parry (block the next hit; counter if one lands within 1s), E Shadow Step (a short dash that resets on a kill).
- **R, Swap Stance:** a 3s cooldown; it ranks up at 6 and 11, improving his stats in both stances instead of unlocking a big ultimate.

**The duel:** poke with spear reach, then swap in for a dagger all-in, with Flow bonuses between swaps.

**Counterplay:** his stance is readable (you see which weapon he holds), and he has no ultimate burst.

**Notes for building it:**
- Pip's two-ability-set system (`otherForm`, each form keeping its own Q/W cooldowns) already does most of the work; Parry is a new status.
- The bot needs a combo plan.
- Model: a BlenderKit humanoid with two weapon props that swap visibility.
- **Open question:** keep R as just the stance swap, or give him a real ultimate and move the swap to a passive cooldown?

## Corvin, the Collector

**Status:** a concept we liked, shelved while we build others. Not workshopped in detail yet. One of two ranged auto-attack hyper carry ideas (with Fennick); the roster has no true one yet (Arlo comes closest).

**Pitch.** A crow-masked bounty hunter who takes a trophy from everything he kills. Weak early, a monster late: the roguelike run itself is his scaling.

- **Passive, Trophies:** last hits give a feather, champion takedowns give five. Every 10 feathers: permanent bonus attack damage and a little range. **In a run, trophies carry over between duels**, so he's weak in duel 1 and a monster by duel 5. Online 1v1 is a single duel, so there they only scale within it.
- **Q, Ricochet:** an empowered attack that bounces to a second target (farms waves, pokes over them).
- **W, Snare:** a hidden trap that roots; his only peel.
- **E, Reload Roll:** a short roll that resets his attack timer.
- **R, Deadeye:** a long-range shot after a short channel; more damage the lower the target's health, and kills grant bonus trophies.

**The duel:** survive, farm, outscale. The opponent has to punish him early.

**Counterplay:** all-in him before the stacks add up; his only peel is a trap you can see coming.

**Notes for building it:**
- Trophies need to persist in the run state between duels (like relics and augments), plus a cap or diminishing returns so duel 5 isn't hopeless.
- The bot needs kiting (attack, step back, attack), which no bot does well yet; other ranged champions would benefit too.
- Model: a BlenderKit humanoid with a long coat, a crow mask and a crossbow or long rifle.
- **Open question:** should feathers also come from relics or augments, or only from kills?

## Fennick, the Tinker-Archer

**Status:** built and in the roster, with a Meshy model (a fennec-fox tinker) and a Blender bow. See `src/sim/kits/fennick.ts`. Changes from the sketch below: **Q Longshot** is press-and-hold (draws from 6 to 12 range over 1.25s; a full draw pierces, hits harder and carries his next arrow), **W Volley** fires all three arrows on his next attack and skips the quiver ahead one, **E Snare Shot** is a net arrow (slow, then a root if they're still in it) instead of a dash, since most of the roster already has movement, and **R Overcharge** adds a fading burst of move speed. The original sketch:

**Pitch.** A gadgeteer whose quiver rotates through frost, fire and spark arrows. He wins by timing which arrow lands when it matters.

- **Passive, Quiver:** each attack uses the next arrow in the rotation: frost slows, fire burns, spark chains to a nearby minion. The HUD shows which arrow is next.
- **Q:** fires the next arrow, overcharged.
- **W:** skips ahead in the rotation.
- **E:** a dash that leaves a trail of the current element.
- **R:** for a few seconds, every attack applies all three effects.

**The duel:** count the rotation and line up frost for the chase, fire for the trade.

**Counterplay:** the rotation is readable (the next arrow shows on his bow), so trade when a weak arrow is up.

**Notes for building it:**
- Uses only existing statuses (slow, burn), so it's the cheapest of the hyper carry ideas to build. The arrow indicator could reuse Lumen's meter bar or a small icon.
- Spark's chain needs a short bounce helper (Corvin's Ricochet could share it).
- The bot needs kiting, as with Corvin, plus a rule for skipping to the right arrow.
- Model: a BlenderKit humanoid with goggles, a satchel and a mechanical bow; the arrow tips change color.
- **Open question:** is the R too similar to the passive? An alternative is a turret that fires the current arrow type.

## Hollis, the Shepherd

**Status:** built, experimental (placeholder shepherd and sheepdog, no BlenderKit model yet). See `src/sim/kits/hollis.ts` and the README. Herded minions do count as his CS. Changes from the sketch below, from a first balance pass (his bot won 3% at first): health 760 (+110) and AD 68 (+4.5); whistled minions also deal 50% more damage to their target; Crook 70–210 (+60% AD), Bramble's nip 60–200 (+50% AD), the bite 20 (+30% AD) once a second; Hollis himself takes 15% less damage with 2+ minions near him; Stampede has two ranks like every ultimate (175 / 300 (+60% AD), 90 / 70s cooldown). The Flock no longer makes minions take less damage (it would change how waves are last-hit); they only move faster. Bot vs bot now about 35%, every win on CS.

**Pitch.** A gentle old shepherd with a crook, a weathered smock and a sheepdog called Bramble at his heel. He's the roster's only **wave controller**: he decides whether the lane freezes, slow-pushes or crashes into a tower. Every other champion fights *alongside* the minions; Hollis fights *through* them. That matters here more than in League, because 45 CS and a tower are two of the three ways to win a duel.

**Stats (melee, a reach of 2.4 with the crook):** health 720 (+105 per level), mana 300 (+40), mana regen 2.4, attack damage 62 (+4), attack interval 0.85s (+2% attack speed per level), move speed 6.3.

### Passive: The Flock
- Allied minions within 6 units of Hollis move 15% faster and take 15% less damage from champions, so his wave is hard to shove while he stands with it.
- Bramble, his sheepdog, follows him and bites whatever Hollis attacks, for 12 (+20% AD) damage every 1.2s. Bramble is a pet that can't be targeted, like Thistle while Pip rides him.

### Q: Whistle
- **Cost / cooldown:** 30 mana; 7 / 6.5 / 6 / 5.5 / 5s.
- Every allied minion within 7 units switches to the enemy nearest the cursor, champion or minion, and attacks 30% faster for 3s.
- Whistled at a champion, the wave becomes a real threat: a full wave is about 2 melee and 3 casters (14 and 24 damage per hit).
- **Telegraph:** the minions' eyes glow, so the target sees it coming.

### W: Crook
- **Cost / cooldown:** 55 mana; 13 / 12 / 11 / 10 / 9s.
- A hook along a line (range 8, width 0.8) that catches the first enemy it touches.
- **A minion:** yanked to Hollis and *herded*: it joins his side for 5s with half its health, then wanders off and dies. When it dies or the time runs out, it counts as Hollis's last hit (CS and gold). One guaranteed CS each cooldown, and one the enemy loses.
- **A champion:** pulled 2.5 units toward Hollis (`world.pull`) for 60 / 90 / 120 / 150 / 180 (+50% AD) damage, and slowed 30% for 1s.

### E: Bramble
- **Cost / cooldown:** 40 mana; 14 / 13 / 12 / 11 / 10s.
- Bramble bounds to a target area (range 7, radius 2.5).
- **Enemy minions there** are herded 3 units back toward their own tower. That stops a wave crashing into Hollis's tower, or holds a freeze in place.
- **An enemy champion there** is nipped for 50 / 80 / 110 / 140 / 170 (+40% AD) damage and slowed 25% for 1.5s.
- Bramble trots back to Hollis afterwards.

### R: Stampede
- **Cost / cooldown:** 100 mana; 90 / 75 / 60s.
- After a 0.4s wind-up, a herd of spectral sheep thunders from Hollis down the lane in a band 6 wide, travelling 20 units at 12 per second.
- **Enemies hit:** 150 / 250 / 350 (+60% AD) damage, shoved aside toward the lane's edge, and slowed 40% for 1.5s.
- **Allied minions the herd passes:** they charge with it, gaining 40% move speed and 30% damage reduction for 6s.
- It clears the enemy wave and sends his own crashing into the tower. It's his tower-taking button, not just a damage spell.

### How the duel plays
- **Early:** freeze the wave near his tower with Bramble and steal CS with Crook. The enemy has to walk up into his minions to farm.
- **When he's ahead:** Whistle his wave onto the enemy champion whenever they step in to last-hit. Each trade is several minion hits plus Hollis.
- **To close:** Stampede clears their wave and charges his own minions into the tower, so he wins on CS or the tower rather than kills.

### Counterplay
- **His power is his wave:** clear his minions and he's a modest melee champion with one hook. Champions that push fast (Mabel, Maren) shut him down.
- **Crook:** it's a skillshot that stops at the first thing it hits, so standing behind your own minions blocks it. A minion caught that way still counts against you, though.
- **Whistle:** its glowing eyes give you time to step back out of the wave's range.
- **Stampede:** it runs straight down the lane, so it can be sidestepped toward the walls.

### Notes for building it
- **Whistle:** needs a minion target override, a forced target with an expiry that minion AI in `world.ts` respects over its usual aggro (the same hook would serve a future taunt).
- **Herding a minion:** a temporary team change with an owner for the kill credit. Check the online snapshot carries `team` per unit; it does for champions and minions. Also check the 45-CS win rule counts the credited kill.
- **Bramble:** reuses the pet system (`spawnPet`, as for Thistle) with a follow-and-bite brain. E is a short dash for the pet, not for Hollis.
- **Stampede:** a wide projectile that moves down the lane (`spawnProjectile` with a `canHit` that also boosts allies). Arlo's Skyline Barrage is the closest existing effect.
- **Bot:** a first pass can use simple rules:
  - Bramble an enemy wave that's about to reach his tower.
  - Crook a minion that's on low health, or a champion who's in range and unshielded.
  - Whistle when the enemy is within 5 of his wave and Hollis has more than 50% health.
  - Stampede when the tower is within 20 and his wave has at least 3 minions.
  - Wave-state play (freeze or push on purpose) is a stretch goal.
- **Model:** a BlenderKit elderly humanoid with a smock, a satchel and a crook (as a hand prop, like Gerrit's halberd), plus a quadruped dog for Bramble. A BlenderKit dog, rigged, would be new work: Thistle was animated in code.
- **Open questions:**
  - Should herded minions count as Hollis's CS? It's the most distinctive part of the kit, but strong in a CS race. The fallback: they give gold, but not CS.
  - Is Whistle onto a champion too strong early? Alternative: at ranks 1–2 it works only on minions.

## Nobbin, the Sapper

**Status:** built and in the roster, with a Meshy model (a goblin sapper with a bomb backpack, concept `461f7325`). See `src/sim/kits/nobbin.ts` and the README. Decided while building: Hot Potato works from any range (the open question below); Boot doesn't damage minions (so it doesn't change last-hitting) and keeps a punted bomb's sparks; a bomb on a minion that dies blows on the spot; everything he left lit goes off when he dies (his kit doesn't tick while he's dead). First balance pass (his bot won 1% at first): health 680 (+100), AD 64 (+3.9), Sticky Bomb 95–275 (+90% AD) on a 7–5s cooldown, Skip recharging in 8–6s. Second pass (bot at 15%): Sticky Bomb hits minions for 150% and refunds 12 mana per minion it kills (wave clear, so he can farm from behind the wave), each Skip hop shields him (30 + 4% max health, 1s), and his bot keeps a hop spare against melee champions to escape dives. Bot vs bot then about 32%. Third pass: Sticky Bomb got **2 charges** (each recharging in 10–8s, 0.5s apart). With its first recharge (7–5s) he won 53%, too strong; a 125% minion bonus made no real difference, so it stayed at 150% and the recharge was slowed instead. Bot vs bot now about 49% over 32 duels a matchup.

**Pitch.** A gleeful goblin demolitionist with soot goggles and a backpack of round bombs. He hops in, slaps a bomb on you, and hops away cackling. A melee skirmisher who wins in short bursts: hop, plant, spark, pop. The silly part is also the counterplay: a bomb on a champion is a **hot potato** you can pass back.

**Stats (melee, a reach of 1.8; a small goblin):** health 600 (+92 per level), mana 320 (+45), mana regen 2.2, attack damage 60 (+3.6), attack interval 0.72s (+3% attack speed per level), move speed 6.5, radius 0.5.

### Passive: Short Fuse
- Each of his attacks on a bombed enemy adds a **spark** (up to 3): the fuse burns 0.4s shorter and the blast grows 15%.
- So he wants to stay and swing rather than plant and run.

### Q: Sticky Bomb
- **Cost / cooldown:** 40 mana; 8 / 7.5 / 7 / 6.5 / 6s.
- Slaps a bomb on an enemy within 3 units (champion or minion). After a 2s fuse it blows for 70 / 110 / 150 / 190 / 230 (+80% AD) to the carrier and its allies within 2 units.
- The bomb fizzes and ticks so everyone sees the fuse.
- **Hot Potato (champions only):** while the bomb is on an enemy champion, if they land an attack on Nobbin it jumps onto *him*, keeping its remaining fuse (at least 0.5s) and its sparks. Nobbin can pass it straight back the same way. Each pass makes the fuse more desperate, and whoever holds it at zero takes the blast.

### W: Boot
- **Cost / cooldown:** 50 mana; 12 / 11 / 10 / 9 / 8s.
- A kick at an adjacent enemy (range 2):
  - **A champion:** knocked back 3 units for 40 / 70 / 100 / 130 / 160 (+40% AD). It kicks a bombed champion out of reach of passing the bomb back.
  - **A minion:** punted like a ball 6 units toward the cursor, landing after 0.5s. A **bombed minion** blows the moment it lands, so he can send a bomb flying over the wave into the enemy champion.
- A punted minion that lands on a mine sets it off.

### E: Skip (3 charges)
- No mana: three charges, each recharging on its own in 9 / 8.5 / 8 / 7.5 / 7s, with 0.35s between hops.
- A short hop of 2.5 units toward the cursor. One hop in, plant, two hops out, or any mix.

### R: Carpet Bomb
- **Cost / cooldown:** 100 mana; 90 / 70s (two ranks, like every ultimate).
- He tosses 9 bombs across a circle (radius 5, up to 8 away). They arm after 0.75s, then blow when an enemy (champion or minion) steps within 0.8 of one, or by themselves after 4s.
- Each blast hits 60 / 100 (+30% AD) in a radius of 1.5. A unit takes full damage from the first blast and half from each further blast in the same Carpet Bomb, so standing in the middle hurts but isn't certain death.
- A blast sets off any mine within its radius, so they chain.

### How the duel plays
- **Early:** trade in short bursts. Hop in, Sticky Bomb, a couple of attacks to spark it, hop out before they can pass it back.
- **Into a wave:** bomb a minion next to the enemy and Boot it over. It's poke that walks around the wave.
- **All in:** Carpet Bomb the ground under them, Boot them into the mines, Sticky Bomb them as they come out.

### Counterplay
- **Hot Potato:** answer a bomb by trading back and passing it to him. He takes his own blast if he's slow to pass it again.
- **His hops are his life:** catch him with no charges left and he's a squishy melee champion with a short reach.
- **The bomb is loud:** the fuse is visible, so step away from your minions to keep the blast from splashing them.
- **Carpet Bomb:** the mines take 0.75s to arm. Walk out of the circle or through the gaps.

### Notes for building it
- **Charges:** no ability has charges yet. E needs a small charges system: a count, a per-charge recharge timer, and a recast gap, with the HUD showing the count on the button.
- **The bomb:** a new status (`bomb`) on the carrier with a fuse, an owner and a spark count. Hot Potato hooks the attack-landed path in `world.ts`: if the attacker carries Nobbin's bomb and the target is Nobbin (or the other way round, with champions on both ends), move the status.
- **Boot:** champions use the existing knockback or push. A punted minion is a short scripted flight (no collisions in flight) that triggers its bomb on landing.
- **Mines:** a new zone kind (`mine`) with an arm time, a trigger radius, a timeout and a chain rule. The diminishing damage needs a per-cast hit count on each unit.
- **Bot:**
  - Hop in when a charge is spare and the enemy is in Q range; Sticky Bomb; attack to spark it; hop out on the last charges.
  - Pass the bomb back when it carries one and Nobbin is in reach.
  - Boot a bombed minion when the enemy champion is within 6 of it.
  - Carpet Bomb when the enemy is below half health or rooted or slowed.
- **Model:** Meshy, a goblin sapper: big ears, soot goggles, a leather apron, and a huge backpack of round bombs with fuses. The bombs (the held one, the stuck-on one, the mines) are three.js props, with fizzing fuse sparks and a wobble.
- **Open questions:**
  - Ranged champions can pass the bomb back from their full attack range. Should Hot Potato need the attacker within 3 units?
  - Should Boot on a champion carrying a bomb also reset the bomb's sparks, or keep them?

## Ottilie, the Stargazer

**Status:** built and in the roster, with a Meshy model (a snowy-owl seer, concept `f24e430b`; no telescope prop, since her arms are wings: the lens glints off her astrolabe). See `src/sim/kits/ottilie.ts` and the README. Built as specced below; the open questions took their defaults (the lens extends abilities only, Stars are always visible, Constellation stuns). Decided while building: Comet Tail's trail is a row of small zones dropped behind the comet as it flies; Constellation stuns champions only (minions take the damage); her Stars and trail vanish when she dies. First bot pass: about 2%. Her stars hit few champions (bots step out of a 1s telegraph), she traded basic attacks up close and lost, and Falling Star softened minions without finishing them. Balance pass: health 600 (+88), AD 54 (+3.1); Falling Star 90–270 (+60% AD), a 0.8s delay and radius 1.8, 150% to minions with a 10-mana refund per minion it kills; Constellation's called Star hits a radius of 1.5; her bot keeps out of the enemy's reach and drops stars where they'll finish minions. Bot vs bot then about 44% over 32 duels a matchup, nearly all on CS. **E reworked:** Take Wing (a flutter that landed settled) became **Lens Flare**, a fast beam that stops at the first enemy and stuns a champion for 0.75s, and gives her 25% move speed for 1.5s (60 mana, 16–12s). She has no dash now; the stun is her answer to divers. That took her to 54%; a slower Lens Flare (14–10s to 16–12s) barely moved it, so Falling Star's minion bonus came down to 140%. Bot vs bot now about 47%. The roster's first true long-range artillery mage. Maren and Mabel reach 9, but they fight at mid range. Ottilie wants to sit well behind her wave and drop things on you from 10–13 away.

**Pitch.** A small, round owl astronomer in a midnight-blue robe sewn with silver stars, with a brass telescope nearly as long as she is. She doesn't fight you, she *observes* you: plants her feet, lines up the lens, and the sky does the rest. Dangerous while she's settled, helpless once you reach her.

**Stats (ranged, attack range 5.5; small and squishy):** health 560 (+82 per level), mana 400 (+50), mana regen 2.8, attack damage 50 (+2.8), attack interval 0.85s (+1.5% attack speed per level), move speed 6.3, radius 0.55. Her attack is a little mote of starlight.

### Passive: Steady Lens
- Standing still for 1s settles her lens: her abilities get **+30% range** while she stays put. Casting doesn't unsettle her, but moving does (after a 0.2s grace, so small shuffles don't count).
- While it's on, her telescope glints, a bright flare everyone can see. The enemy always knows when she's at full reach.
- It extends abilities only, not her basic attack.

### Q: Falling Star
- **Cost / cooldown:** 55 mana; 7 / 6.5 / 6 / 5.5 / 5s.
- Marks a circle (radius 1.6) up to 10 away (13 with the lens). After **1s** a star lands there for 80 / 120 / 160 / 200 / 240 (+50% AD).
- **Bullseye:** a unit within 0.6 of the centre takes 50% more.
- Minions take 75%, so it softens waves without clearing them alone.
- The star stays where it landed as a glowing **Star** for 4s (see Constellation).
- How it differs from Maren's Tide Surge: a longer wait, a longer reach, and a reward for precision (the bullseye) rather than a slow.

### W: Comet Tail
- **Cost / cooldown:** 70 mana; 12 / 11.25 / 10.5 / 9.75 / 9s.
- A slow comet (speed 12, width 0.9) flies in a line up to 11 (14 with the lens). It passes through minions and stops at the first champion, dealing 70 / 110 / 150 / 190 / 230 (+40% AD).
- It leaves a **trail** behind it for 2.5s. Enemies in the trail are slowed by 35%.
- Where the comet stops (on a champion, or at the end of its range), it leaves a Star.
- The trail is her lane-cutter: comet across the lane, then Falling Star on whichever side they step to.

### E: Lens Flare
- **Cost / cooldown:** 60 mana; 16 / 15 / 14 / 13 / 12s.
- She focuses a beam of starlight through her telescope: a fast, narrow skillshot up to 8 away (10.4 with the lens) that stops at the first enemy. 50 / 80 / 110 / 140 / 170 (+30% AD), and a champion is **stunned for 0.75s**.
- Casting it gives her 25% move speed for 1.5s, hit or miss. Running breaks the lens, so she chooses between getting away and staying settled.
- Her answer to divers (stun, then walk off), and her setup for a sure Falling Star. Standing behind your minions blocks it.
- (Originally **Take Wing**, a 4-unit flutter that landed her already settled; replaced so she has a stun instead of a dash.)

### R: Constellation
- **Cost / cooldown:** 100 mana; 100 / 80s (two ranks).
- She calls one more Star at a point up to 12 away (15 with the lens). Then every Star of hers within 16 of her (up to 5, oldest first) links up in the order they fell, drawing glowing lines between them.
- After a 0.5s warning the lines flare. Enemies on any line, or on a Star, take 150 / 250 (+60% AD) and are **stunned for 1s**. A unit is hit at most once per cast.
- With a single Star it's just a circle hit. The more she's set up, the bigger the web.

### How the duel plays
- **Early:** she sits behind her wave, settles, and pokes with Falling Star. Each bullseye is a big chunk. She's weak at last-hitting under pressure, so she trades CS for health leads.
- **Mid:** Comet Tail cuts off the path back to the enemy's wave. Stars pile up where she's been landing them, so the lane slowly fills with a pattern.
- **To close:** with two or three Stars down around the enemy, Constellation turns the board into a cage: a stun, then a full-range Falling Star on the stunned target.

### Counterplay
- **Make her move:** any pressure that forces her to step loses the lens, and her ranges shrink by a quarter. Walking at her is the answer.
- **Read the glint:** her telescope flare says when she's at full reach. Step back out of it.
- **The 1s wait:** Falling Star is easy to sidestep if you're watching. The bullseye only lands on someone standing still.
- **Count her Stars:** Constellation only cages you if Stars are near you. Walk away from the pattern before she casts.
- **Hide behind your wave:** minions block Lens Flare. Once it's spent she has nothing to stop a dive but her trail's slow.

### Notes for building it
- **Steady Lens:** a new status (`lens`), granted after 1s of no movement and removed on movement past the grace. Range bonuses read it in the cast path (aim range × 1.3).
- **Falling Star:** reuses the delayed circle hit (as Maren's Q) plus a bullseye check. Its Star is a new zone kind (`star`) with an owner, a birth tick and a 4s life.
- **Comet Tail:** a projectile (`spawnProjectile`) that drops `trail` zone segments as it flies (or one long line zone, cut to its length on impact), plus a Star where it stops.
- **Constellation:** gather the caster's Stars, sort by birth tick, and hit-test each unit against the line segments (point-to-segment distance ≤ 0.6) and the Star circles. Everything is deterministic and fits the 30 Hz sim. Online snapshots already carry zones.
- **Bot:**
  - Hold still behind the wave to settle before casting, unless the enemy is within 6.
  - Falling Star the enemy's predicted position (`aimAfter` with 1s), preferring targets that are attacking or last-hitting (standing still).
  - Comet Tail between the enemy and their wave or tower.
  - Lens Flare a melee champion closing inside 4, then walk off on the speed boost.
  - Constellation when 2+ Stars sit within 3 of the enemy, or as a finisher.
  - Kiting would help her a lot; no bot does it well yet (also noted for Corvin).
- **Model:** Meshy, a small round owl in a star-sewn robe and spectacles. The telescope is a hand prop built in Blender (as Fennick's bow is), so it stays crisp and can carry the glint. Stars, trails and constellation lines are three.js effects (soft additive sprites and line segments).
- **Open questions:**
  - Should Steady Lens also extend her basic attack range, so she can farm safely from further back?
  - Should Stars be visible to the enemy from the moment they land (fairer) or only when she starts Constellation (scarier)? The spec above shows them always.
  - Is a 1s stun on every line too strong in a 1v1? The fallback is a root.

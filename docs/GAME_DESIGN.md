# Stick Warriors — Game Design, Progression Architecture & Milestone Roadmap

## Design Philosophy

**Stick Warriors** pairs the tactile nostalgia of a hand-drawn school notebook flipbook on plain, unlined paper (~9 fps ink line boil, ballpoint pen & graphite strokes, multi-plane margin parallax) with a systemic 2D brawler built around **meaningful combat economy choices**, **persistent 4-stat martial mastery**, and **fighting styles that change every move**.

This is the fighting version of the game. The version with Combat Paths, energy weapons and plans for a Journey mode lives on the `journey` branch. The two save under different names and refuse to play each other online.

Every round asks the player to balance immediate tactical power against permanent growth:
- **Spend Combat Points now** (`100 CP`) to play an auto combo, **or**
- **Hold Combat Points to the bell** so every `25 CP` unspent converts into `1` permanent **Skill Point** invested across `Speed`, `Strength`, `Endurance`, and `Intuition`.

---

## 1. In the Game Now

### 1.1 Playable 1v1 Arena Mode & Dual-Platform Controls
- **Immediate 1v1 Duel Loop**: Best-of-3 round flow with a 3, 2, 1 countdown between rounds, dynamic 1v1 auto-zooming framing (`DuelCameraController`), hitstop impact frames, floating hand-lettered comic callouts, and three live Sparring AI behaviors (`AI Brawler`, `Active Guard`, `Training Dummy`).
- **Desktop & Mobile Parity**: Full keyboard controls (`WASD`/Arrows, `Space` jump, `Ctrl` crouch, `J` punch, `K` kick, `L` tap-dodge / hold-guard, `I` auto combo) paired with two hand-drawn thumb sticks on mobile.
- **Two-Stick Touch Controls** (tuned in `src/input/stickConfig.ts`):
  - The sticks stay fixed in the bottom corners. The thumb is measured from the drawn center, so touching a zone directly triggers it.
  - **Left stick**: move, jump, leap, backflip, crouch, roll (down-back) and slide attack (down-forward).
  - **Right stick, kick side** (top to bottom): high, higher, straight, lower, leg kick (sweep while crouching), stomp.
  - **Right stick, hit side** (bottom to top): low hit, body shot, straight punch, elbow, hook, uppercut.
  - **Hold up** for an auto combo. **Down** blocks. Letting go returns the stick to the center, which is neutral.
  - **Tap the center** up close to grapple (`G` on a keyboard). The center lights up when the opponent is in range.
  - The sticks show icons only: fist, foot, explosion, shield and grabbing hand. The full move list is in the menu.
- **Special-Ready Flames**: hand-drawn flames surround any fighter with an auto combo ready.
- **Menu**: the style picker comes first, with what each spot on the right stick does in that style. Below it are the modes, the fighter's look and the controls. It opens by itself until a player has picked a style.

### 1.2 Persistent 4-Stat Skill Structure (`0..10` per Stat)
Persisted in `localStorage` (`stickwarriors.fighting.v1`) via `PlayerProfile`, core fighter attributes carry across matches and modes (`MAX_STAT = 10`):

| Stat | Per-Point Effect (`STAT_EFFECTS`) | Max Cap (`10 / 10`) | Tactical Role |
| :--- | :--- | :--- | :--- |
| **Speed** | `+4%` move/dodge speed, `-3%` attack recovery | `+40%` mobility, `-30%` recovery | Footsies spacing, whiff punishment, faster frame recovery |
| **Strength** | `+6%` physical attack damage | `+60%` physical damage | Heavy combo scaling, faster crate breaking & KO thresholds |
| **Endurance** | `+12` Max HP, `+3%` damage resist, `+5%` stamina regen | `+120` HP, `30%` mitigation, `+50%` stamina regen | Frontline durability and sustained dodge/block stamina |
| **Intuition** | `+4.5%` passive **Auto-Guard** chance | `45%` passive Auto-Guard | Reflexively snaps neutral (`idle`/`walk`) fighters into guard, blocking 70% of hit damage (`AUTO-GUARD!`) |

### 1.3 Combat Points Meter, Auto Combos & End-of-Round Skill Conversion
Implemented in `src/progression/CombatPoints.ts` and `src/sim/Fighter.ts`:
- **Meter Cap & Costs**: `MAX_COMBAT_POINTS = 300`, `SPECIAL_COST = 100`, `POINTS_PER_SKILL_POINT = 25`.
- **Earning & Losing CP**:
  - Clean physical strikes award base move points (`jab: 6`, `cross: 8`, `front_kick: 9`, `low_sweep: 9`, `air_kick: 10`, `uppercut: 11`, `high_kick: 11`) plus `+3 × (comboCount - 1)` combo momentum.
  - **Input memory**: one attack press made during another move (or during hitstop) is remembered and plays as soon as that move allows. Light strikes chain early; heavier strikes play the next move when they finish.
  - **Blocking**: a manual block stops 90% of hit damage and an Intuition Auto-Guard stops 70%, so timing a block yourself is always at least as good. Blocks show no text.
  - **Perfect block**: a manual block raised within `150ms` of a hit landing takes no damage, staggers the attacker for `420ms`, and earns `+8 CP`. The AI rival cannot perfect block.
  - Attacking into a block still awards `+1 CP` chip pressure; executing a clean block awards the defender `+3 CP`.
  - Taking unblocked damage deducts `round(damage × 1.2)` CP, rewarding clean defense when banking for Skill Points.
  - Auto combos spend meter or a stored charge, and earn `0 CP`.
- **Auto combos**: `100 CP` (or `1` stored Special Charge) plays the style's combo. See 1.5.
- **Between-Round Skill Allocation**: At round end, unused CP converts at `floor(unusedCP / 25)` into permanent Skill Points presented in the notebook Skill Allocation modal before the countdown to the next round.

### 1.4 Persistent Special Carryover vs. Session-Only Arena Power-Ups
- **Persistent Special Charges (`special_charge` / `★`)**: Picked-up Special Charge items increment `storedSpecials` and **carry across rounds and levels** in `PlayerProfile` if unspent.
- **Session-Only Arena Buffs (`speed_boost`)**: Arena power-ups like the `+35%` Speed Boost (`6.5s` duration with sketched torso speed streaks) and dropped stage weapons last strictly for the active round/session.

### 1.5 Fighting Styles
A style decides which move each press gives, how strong it is, and how the fighter stands. It never decides how they look. Everything about a style lives in `src/data/styles.ts`, and [Fight moves](FIGHT_MOVES.md) lists every move.

| Style | Wins by | Struggles with |
| :--- | :--- | :--- |
| **Street Fighting** | Rough punches up close that fill the stun meter | Long-range kicks |
| **Muay Thai** | A clinch it stays in for knees and elbows, and shin kicks that hurt through a block | Slow feet and slow kicks, so quick opponents |
| **Taekwondo** | Pushes and pulls that set up kicks, and a front leg that stays up between them | Little damage up close, so anyone who gets past the pushes |

- **Stance**: street fighters hunch forward, Muay Thai fighters stand tall with a high guard and a tapping front foot, and taekwondo fighters hop side-on with low hands.
- **Auto combos**: each style has one for now. The camera moves in while it lands, and the last hit gets a big drawing. Up to three more per style will come with ranks.
- **Computer opponents** follow their style's plan: how far away they like to be, and how often they use each move. The Arena rival gets a random style each match, and so does every Horde enemy.
- **Balance**: `src/sim/styles.test.ts` plays 120 fights between computer opponents for each pair of styles, and fails if one wins more than 65% of them. It catches big problems only. Only real play shows what is fun.
- **Later**: karate, jujitsu and mixed martial arts, a 1v1 tournament with ranks, and more to wear.

### 1.6 Dynamic 2D Stage Structures & Living 5-Layer Notebook Parallax
- **Two Distinct 2D Obstacle Archetypes (`ObstacleField`)**:
  1. **Pass-Through Elevated Platform (`bench` at `x = -460`)**: Fighters can sprint freely past it on the main ground plane or jump atop its surface (`groundY - 58`) for elevated skirmishing; walking off either edge smoothly hands control back to gravity.
  2. **Solid Destructible Barrier (`crate` at `x = 460`, `30 HP`)**: Blocks ground movement (`clampHorizontal`) so fighters must vault over it, perch on top of it (`groundY - 74`), or smash through it (rendering progressive hand-drawn ink cracks and splinter bursts) to pop out an item pickup.
- **Living Environmental Motion (`NotebookStage`)**: All 5 parallax layers (`scrollFactor 0.05` paper base through `1.22` foreground doodles) retain CPU-friendly ~9 fps boil caching while animating wind-swaying midground tree canopies, rippling rooftop & bleacher flags/pennants, and drifting paper clouds/airplanes.

### 1.7 Full Avatar Customization & Stage-1 vs. Armored Silhouette
- **5 Notebook Ink Swatches**: `Blue Pen`, `Red Pen`, `Graphite`, `Emerald Marker`, and `Black Ink`.
- **Head Fill & Headgear**: Toggle **Hollow** vs. **Solid** ink-filled heads and equip `None`, `Headband` (with trailing ribbons), `Cap`, or angular visor `Helmet`.
- **No-Hands Raw Stick vs. Inverted-Triangle (`▽`) Armor + Hands**:
  - **Unarmored (Stage 1 Default)**: Pure classic notebook stick limbs with **no hands** at wrist endpoints.
  - **Armored (`hasArmor: true`)**: Renders a cross-hatched **upside-down inverted triangle (`▽`)** torso plate tapering from broad shoulders to waist, accompanied by sketched geometric hand/fist shapes at both wrists.

### 1.8 Stun Meter & Targeted Limb / Reaction Hobbling
- **Stun Threshold**: Unblocked strikes add `18..45` stun damage to `stunMeter` (decaying at `18/sec`). Reaching `100` triggers a `1.1s` **`stunned`** state with orbiting ink stars above the fighter's head.
- **Tactical Hobbles (`ActiveHobbles`)**:
  - **Leg Hobble (`LIMP` — leg kicks and sweeps, `4.2s`, or `6.5s` from Muay Thai)**: `-30%` kick damage, `-28%` walk speed, `-14%` jump height, and an uneven limping gait.
  - **Arm Disable (`ARM NUMB` — `uppercut` / `high_kick`, `3.6s`)**: `-30%` punch damage with jittery hurt-arm spark ticks.

### 1.9 Grapples
The first tap grabs at once. The hold waits `240ms` for each further tap, then plays the matching move. Values live in `GRAPPLE` and `GRAPPLE_MOVES` in `src/data/gameDesign.ts`.

| Taps | Street Fighting | Muay Thai | Taekwondo |
| :--- | :--- | :--- | :--- |
| 1 | Headbutt | The clinch | Shove away |
| 2 | Knee | Clinch dump | Knee |
| 3 | Flip | Clinch dump | Flip |

Holding grapple and rolling starts two more moves. The roll can be on the left stick (down-back or down-forward) or with the thumb that's holding the center.

| Input | Move | Damage | Effect | Planned tier |
| :--- | :--- | :--- | :--- | :--- |
| Tap, press again within `300ms` and hold, then roll back | Roll throw | `18` | Rolls backward and throws the opponent overhead; weaker with a limp | 2 |
| Hold, then roll down-forward near a stunned opponent on the ground | Ground and pound | `4 × 6` | Gets on top, punches four times, steps off; weaker with a numb arm | 2 |

- The Muay Thai clinch doesn't wait for taps. The fighter holds on for up to `1.7s`, each press throws a knee or an elbow, and the held fighter presses anything to break free sooner. Values live in `CLINCH` in `src/data/gameDesign.ts`.
- For the other styles, holding after a tap also keeps an opponent in the clinch, for up to `1s`.
- The flip and the roll throw leave the opponent stunned on the ground for `2s`, and the clinch dump for `1.7s`. Ordinary strikes still miss them there; only a ground and pound reaches them.
- With no room behind, both throws land the opponent in front instead.
- If no one is in range, the roll, slide or strike happens as usual.
- Grabs beat blocking. They miss an opponent who is jumping, dodging, knocked down, in the middle of an auto combo, or already striking.
- After a grapple lands, that fighter can't be grabbed again for `1.1s`.
- Computer opponents use the tap grapples only.
- While blocking, a fighter sometimes catches a kick and throws the kicker back. See [Fight moves](FIGHT_MOVES.md), which lists every move.

### 1.10 Fight Simulation
The rules live in `src/sim` and never touch Phaser or drawing. `npm test` runs their tests.
- `FightSim.step(inputs)` advances the fight by 1/60 second. `inputs` maps fighter ids to an `InputState`.
- Any number of fighters can join with `addFighter()`. Each has a `team`; teammates can't hurt each other. One strike hits only the closest opponent it reaches.
- Each step reports events, such as strikes and pickups. `FightScene` turns them into effects.
- `ArenaMatch` adds Arena's rounds on top, and `HordeMatch` adds Horde's waves.
- `FightScene` holds what every mode's screen shares. `ArenaScene` and `HordeScene` add the rest.
- The same inputs and the same seeded `random` give the same fight, which online play and replays can rely on.

### 1.11 Horde Mode
Endless waves until the player falls, then an end screen with the wave reached, knockouts and a retry. Values live in `src/data/hordeWaves.ts`. **They are all first guesses**, apart from the rank multipliers in `ENEMY_RANKS`.

- **Waves**: wave 1 is 2 Grunts, and each wave adds one enemy, up to 10. Minions join from wave 2 and Warriors from wave 4. One Elite leads every fifth wave.
- **Crowd**: 2 enemies are on the page at once at first, then 3, then 4. Only the closest 1 to 3 may attack; the rest keep their distance until their turn.
- **Enemy strength**: health is the rank's share of a normal fighter's, times `0.45`. Skills are the rank's share of the player's own, plus a point every 4 waves. Lower ranks also attack, block and use auto combos less often, and Grunts never chain strikes.
- **Between waves**: the player heals 30%. Every third wave is a break: 60% healing, a new crate, and unused Combat Points become Skill Points.
- Falling ends the run without turning unused Combat Points into Skill Points.

### 1.12 Online 1v1
Two players join the same best of three with a four-letter code. The code lives in `src/net`, `src/scenes/OnlineScene.ts`, `src/ui/OnlineLobby.ts` and `server/relay.ts`.

- **How it stays in step**: each device runs the whole fight itself, and only controls are sent. A step runs once both players' controls for it have arrived (`LockstepSession`). The host picks one random seed for both, so chance-based moves match.
- **Controls act a little late on purpose**, by 2 to 12 steps (33 to 200ms) depending on the connection, so most messages arrive before they are needed.
- **Relay**: `attachRelay()` pairs players by code and passes messages on without reading them. It runs inside `npm run dev` and `npm run preview`. Playing over the internet needs it on a hosted server, behind the same address as the game. The menu hides Online 1v1 where no relay answers.
- **Safety check**: the two games compare the state of the fight twice a second, and stop the match if they ever differ.
- **Even fight**: Skills and stored Specials don't count, and nothing earned online is saved. Look and fighting style do count, as chosen before the match.
- **Fair at the same instant**: when two strikes land on the same step, both hit, and both fighters can be knocked out. When both fighters grab on the same step, they take turns at winning it. These rules apply in every mode.
- Raise `GAME_VERSION` in `MatchConnection.ts` whenever fight rules or messages change, so old and new versions refuse to play each other.
- Rules in `src/sim` must not use `Math.random`, or `Math.sin` and other functions that browsers may round differently. Use the fight's own `random` and the versions in `src/sim/math.ts`.

### 1.13 Known Balance Work
- Every fighter now starts with `200` HP, doubled from `100` so rounds last long enough to earn and use auto combos. Longer rounds also leave more unspent Combat Points, so skill gains may need slowing.

### 1.14 Four-Tier Enemy Rank Hierarchy (`ENEMY_RANKS`)
- **Grunt (`0.65×` HP, `0.35×` skill scale)**: Swarm fodder with telegraphed single strikes and low block frequency.
- **Minion (`0.85×` HP, `0.60×` skill scale)**: Pack flankers using 2-hit chains and mid-zone blocks.
- **Warrior (`1.00×` HP, `0.90×` skill scale)**: Combatants matching baseline Arena duelists.
- **Elite (`1.25×` HP, `1.00×` skill match + `+10%` `skillMatchBonus`, `maxPerRound: 1`)**: Mirrors the player's invested Skill Points plus an extra `+10%` edge, strictly capped at **1 Elite per round** to anchor high-tension mini-boss encounters.

---

## 2. Later

- **Widening arenas**: later Horde waves open up more of the notebook.
- **Fuller Horde breaks**: several items to choose from, and changing style before the next waves.
- **Ordinary weapons**, such as a staff, as an upgrade.

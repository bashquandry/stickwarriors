# Stick Warriors — Game Design, Progression Architecture & Milestone Roadmap

## Design Philosophy

**Stick Warriors** pairs the tactile nostalgia of a hand-drawn school notebook flipbook on plain, unlined paper (~9 fps ink line boil, ballpoint pen & graphite strokes, multi-plane margin parallax) with a systemic 2D brawler built around **meaningful combat economy choices**, **persistent 4-stat martial mastery**, and **distinct Combat Path equipment rules**.

Every round asks the player to balance immediate tactical power against permanent growth:
- **Spend Combat Points now** (`100 CP`) to unleash super-armored Special techniques and break stalemates, **or**
- **Hold Combat Points to the bell** so every `25 CP` unspent converts into `1` permanent **Skill Point** invested across `Speed`, `Strength`, `Endurance`, and `Intuition`.

---

## 1. Incorporated Now — Test Level v2 (1v1 Arena Lab)

Test Level v2 delivers the vertical-slice **1v1 Arena Mode** combat and progression sandbox, proving out the core feel, persistent profile loop, environmental interaction, and path-identity rules.

### 1.1 Playable 1v1 Arena Mode & Dual-Platform Controls
- **Immediate 1v1 Duel Loop**: Best-of-3 round flow with a 3, 2, 1 countdown between rounds, dynamic 1v1 auto-zooming framing (`DuelCameraController`), hitstop impact frames, floating hand-lettered comic callouts, and three live Sparring AI behaviors (`AI Brawler`, `Active Guard`, `Training Dummy`).
- **Desktop & Mobile Parity**: Full keyboard controls (`WASD`/Arrows, `Space` jump, `Ctrl` crouch, `J` punch, `K` kick, `L` tap-dodge / hold-guard, `I` Special) paired with two hand-drawn thumb sticks on mobile.
- **Two-Stick Touch Controls** (tuned in `src/input/stickConfig.ts`):
  - The sticks stay fixed in the bottom corners. The thumb is measured from the drawn center, so touching a zone directly triggers it.
  - **Left stick**: move, jump, leap, backflip, crouch, roll (down-back) and slide attack (down-forward).
  - **Right stick, kick side** (top to bottom): high, higher, straight, lower, leg kick (sweep while crouching), stomp.
  - **Right stick, hit side** (bottom to top): low hit, body shot, straight punch, elbow, hook, uppercut.
  - **Hold up** for a Special. **Down** blocks. Letting go returns the stick to the center, which is neutral.
  - **Tap the center** up close to grapple (`G` on a keyboard). The center lights up when the opponent is in range.
  - The sticks show icons only: fist, foot, explosion, shield and grabbing hand. The full move list is in the menu.
- **Special-Ready Flames**: hand-drawn flames surround any fighter with a Special ready.
- **Mode Selector & Lab Drawers**: In-game notebook overlays expose Arena Mode and Horde Mode alongside a roadmap preview for Journey Mode, plus live Avatar & Combat Path switching without losing match flow.

### 1.2 Persistent 4-Stat Skill Structure (`0..10` per Stat)
Persisted in `localStorage` (`stickwarriors.profile.v2`) via `PlayerProfile`, core fighter attributes carry across matches and modes (`MAX_STAT = 10`):

| Stat | Per-Point Effect (`STAT_EFFECTS`) | Max Cap (`10 / 10`) | Tactical Role |
| :--- | :--- | :--- | :--- |
| **Speed** | `+4%` move/dodge speed, `-3%` attack recovery | `+40%` mobility, `-30%` recovery | Footsies spacing, whiff punishment, faster frame recovery |
| **Strength** | `+6%` physical attack damage | `+60%` physical damage | Heavy combo scaling, faster crate breaking & KO thresholds |
| **Endurance** | `+12` Max HP, `+3%` damage resist, `+5%` stamina regen | `+120` HP, `30%` mitigation, `+50%` stamina regen | Frontline durability and sustained dodge/block stamina |
| **Intuition** | `+4.5%` passive **Auto-Guard** chance | `45%` passive Auto-Guard | Reflexively snaps neutral (`idle`/`walk`) fighters into guard, blocking 70% of hit damage (`AUTO-GUARD!`) |

### 1.3 Combat Points Meter, Specials & End-of-Round Skill Conversion
Implemented in `src/progression/CombatPoints.ts` and `src/sim/Fighter.ts`:
- **Meter Cap & Costs**: `MAX_COMBAT_POINTS = 300`, `SPECIAL_COST = 100`, `POINTS_PER_SKILL_POINT = 25`.
- **Earning & Losing CP**:
  - Clean physical strikes award base move points (`jab: 6`, `cross: 8`, `front_kick: 9`, `low_sweep: 9`, `air_kick: 10`, `uppercut: 11`, `high_kick: 11`) plus `+3 × (comboCount - 1)` combo momentum.
  - **Input memory**: one attack press made during another move (or during hitstop) is remembered and plays as soon as that move allows. Light strikes chain early; heavier strikes play the next move when they finish.
  - **Blocking**: a manual block stops 90% of hit damage and an Intuition Auto-Guard stops 70%, so timing a block yourself is always at least as good. Blocks show no text.
  - **Perfect block**: a manual block raised within `150ms` of a hit landing takes no damage, staggers the attacker for `420ms`, and earns `+8 CP`. The AI rival cannot perfect block.
  - Attacking into a block still awards `+1 CP` chip pressure; executing a clean block awards the defender `+3 CP`.
  - Taking unblocked damage deducts `round(damage × 1.2)` CP, rewarding clean defense when banking for Skill Points.
  - Specials (`special_rush`, `cyber_shot`) spend meter/charges and refund `0 CP`.
- **Haymaker Rush Special**: Spending `100 CP` (or `1` stored Special charge) launches a 3-pulse super-armored forward rush dealing heavy damage, knockback, stun buildup, and blast daze.
- **Between-Round Skill Allocation**: At round end, unused CP converts at `floor(unusedCP / 25)` into permanent Skill Points presented in the notebook Skill Allocation modal before the countdown to the next round.

### 1.4 Persistent Special Carryover vs. Session-Only Arena Power-Ups
- **Persistent Special Charges (`special_charge` / `★`)**: Picked-up Special Charge items increment `storedSpecials` and **carry across rounds and levels** in `PlayerProfile` if unspent.
- **Session-Only Arena Buffs (`speed_boost`)**: Arena power-ups like the `+35%` Speed Boost (`6.5s` duration with sketched torso speed streaks) and dropped stage weapons last strictly for the active round/session.

### 1.5 Path-Locked Weapon Frustration Demo (`Cyber Gun`)
- Stage crates drop the sketched **`cyber_gun`** energy pistol to demonstrate strict Combat Path weapon proficiency:
  - **Cyber Path**: Smoothly arms `2` ranged **`cyber_shot`** lightning-beam charges fired with the **Fire** button (`F`). The **Swap** button (`Q`) switches between the gun and bare hands. Both buttons show only while the gun is loaded, and Special always throws the Haymaker Rush.
  - **Non-Cyber Paths (`Street Brawler`, `Fighter`, `Soldier`, `Mystic`)**: Triggers a `680ms` comic **`frustrated`** state — the stick warrior shakes the unfamiliar raygun under a scribbled `@#$!` spiral before hurling it away onto the notebook floor (`WRONG PATH! *THROWS GUN*`).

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
  - **Leg Hobble (`LIMP` — `low_sweep`, `4.2s`)**: `-30%` kick damage, `-28%` walk speed, `-14%` jump height, and an uneven limping gait.
  - **Arm Disable (`ARM NUMB` — `uppercut` / `high_kick`, `3.6s`)**: `-30%` punch damage with jittery hurt-arm spark ticks.
  - **Blast Daze (`SLOW` — `special_rush`, `3.6s`)**: `+28%` attack recovery duration with wavy temple daze lines.

### 1.9 Grapples
The first tap grabs at once. The hold waits `240ms` for each further tap, then plays the matching move. Values live in `GRAPPLE` and `GRAPPLE_MOVES` in `src/data/gameDesign.ts`.

| Taps | Move | Damage | Effect | Planned tier |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Headbutt | `10` | Knocks back | 1 (starter) |
| 2 | Knee | `14` | Knocks back further; weaker with a limp | 1 (starter) |
| 3 | Flip | `20` | Throws the opponent over and knocks them down; weaker with a numb arm | 3 |

Holding grapple and rolling starts two more moves. The roll can be on the left stick (down-back or down-forward) or with the thumb that's holding the center.

| Input | Move | Damage | Effect | Planned tier |
| :--- | :--- | :--- | :--- | :--- |
| Tap, press again within `300ms` and hold, then roll back | Roll throw | `18` | Rolls backward and throws the opponent overhead; weaker with a limp | 2 |
| Hold, then roll down-forward near a stunned opponent on the ground | Ground and pound | `4 × 6` | Gets on top, punches four times, steps off; weaker with a numb arm | 2 |

- Holding after a tap also keeps an opponent in the clinch, for up to `1s`.
- The flip and the roll throw leave the opponent stunned on the ground for `2s`. Ordinary strikes still miss them there; only a ground and pound reaches them.
- With no room behind, both throws land the opponent in front instead.
- If no one is in range, the roll, slide or strike happens as usual.
- All five are unlocked for testing. More moves, such as trips and elbows, will unlock through progression.
- Grabs beat blocking. They miss an opponent who is jumping, dodging, knocked down, using a special, or already striking.
- After a grapple lands, that fighter can't be grabbed again for `1.1s`.
- The AI rival does not grapple yet.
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
- **Enemy strength**: health is the rank's share of a normal fighter's, times `0.45`. Skills are the rank's share of the player's own, plus a point every 4 waves. Lower ranks also attack, block and use Specials less often, and Grunts never chain strikes.
- **Between waves**: the player heals 30%. Every third wave is a break: 60% healing, a new crate, and unused Combat Points become Skill Points.
- Falling ends the run without turning unused Combat Points into Skill Points.

### 1.12 Online 1v1
Two players join the same best of three with a four-letter code. The code lives in `src/net`, `src/scenes/OnlineScene.ts`, `src/ui/OnlineLobby.ts` and `server/relay.ts`.

- **How it stays in step**: each device runs the whole fight itself, and only controls are sent. A step runs once both players' controls for it have arrived (`LockstepSession`). The host picks one random seed for both, so chance-based moves match.
- **Controls act a little late on purpose**, by 2 to 12 steps (33 to 200ms) depending on the connection, so most messages arrive before they are needed.
- **Relay**: `attachRelay()` pairs players by code and passes messages on without reading them. It runs inside `npm run dev` and `npm run preview`. Playing over the internet needs it on a hosted server, behind the same address as the game. The menu hides Online 1v1 where no relay answers.
- **Safety check**: the two games compare the state of the fight twice a second, and stop the match if they ever differ.
- **Even fight**: Skills and stored Specials don't count, and nothing earned online is saved. Look and Combat Path do count, as chosen before the match.
- **Fair at the same instant**: when two strikes land on the same step, both hit, and both fighters can be knocked out. When both fighters grab on the same step, they take turns at winning it. These rules apply in every mode.
- Raise `GAME_VERSION` in `MatchConnection.ts` whenever fight rules or messages change, so old and new versions refuse to play each other.
- Rules in `src/sim` must not use `Math.random`, or `Math.sin` and other functions that browsers may round differently. Use the fight's own `random` and the versions in `src/sim/math.ts`.

### 1.13 Known Balance Work
- Every fighter now starts with `200` HP, doubled from `100` so rounds last long enough to earn and use Specials. Longer rounds also leave more unspent Combat Points, so skill gains may need slowing.

---

## 2. Architected Now & Slated for Upcoming Milestones

The data schemas in `src/data/gameDesign.ts` and state transitions in `src/progression/PlayerProfile.ts` already encode the mathematical contracts for Stages 2 and 3 of development.

### 2.1 Journey Mode & Boss Betrayal Scaling (Milestone 3 / Stage 2)
- **Multi-Round Co-op & Competitive Campaign**: Side-scrolling multi-encounter stages culminating in narrative Boss chambers.
- **Boss Betrayal Formula**: At boss turning points, players face high-stakes allegiance/betrayal modifiers governed by `bossBetrayalMultiplier(level)`:
  $$\text{Multiplier}(\text{level}) = 1 + 0.10 \times \max(1, \text{level})$$
  - **Level 1**: `1.1×` (`+10%` stat/reward amplification)
  - **Level 15**: `2.5×` (`+150%`)
  - **Level 30**: `4.0×` (`+300%` apex betrayal showdown)

### 2.2 Horde Mode — Next Additions (Milestone 4 / Stage 3)
The playable version is described in 1.11. Still to come:
- **Widening Arenas**: Later waves open up more of the notebook.
- **Fuller Build Breaks**: Multi-item supply crates, swapping path loadouts, and placing/repairing field barricades before the next surge.

### 2.3 Complete 4-Path Loadout Decks & "Got Your Back" Defense Items
`COMBAT_PATHS` defines exact slot budgets per specialization:

| Combat Path | Small Weapons | Large Weapons | "Got Your Back" Defense | Throwables | Magic Abilities | Max Specials |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Street Brawler (`unchosen`)** | 0 | 0 | 0 | 0 | 0 | 1 |
| **Fighter (`fighter`)** | 3 | 1 | 2 | 0 | 0 | 2 |
| **Soldier (`soldier`)** | 2 | 2 | 2 | 10 | 0 | 2 |
| **Cyber (`cyber`)** | 2 | 2 | 2 | 10 | 0 | 2 |
| **Mystic (`mystic`)** | 2 | 1 | 2 | 0 | 5 | 2 |

- **"Got Your Back" Defense Deck (2 Slots across all chosen paths)**: Reactive defensive gadgets and co-op assist triggers (auto-counter flashbangs, kinetic parry wards, mystic barrier seals, emergency stun-breakers) that fire automatically or on guard-cancel when pressured or saving a downed partner.

### 2.4 Four-Tier Enemy Rank Hierarchy (`ENEMY_RANKS`)
- **Grunt (`0.65×` HP, `0.35×` skill scale)**: Swarm fodder with telegraphed single strikes and low block frequency.
- **Minion (`0.85×` HP, `0.60×` skill scale)**: Pack flankers using 2-hit chains and mid-zone blocks.
- **Warrior (`1.00×` HP, `0.90×` skill scale)**: Full path-equipped combatants matching baseline Arena duelists.
- **Elite (`1.25×` HP, `1.00×` skill match + `+10%` `skillMatchBonus`, `maxPerRound: 1`)**: Mirrors the player's invested Skill Points plus an extra `+10%` edge, strictly capped at **1 Elite per round** to anchor high-tension mini-boss encounters.

### 2.5 Boss Path-Switch Encounters
- Certain Journey Mode bosses challenge or tempt the player into **switching Combat Paths** mid-campaign.
- Already enforced in `PlayerProfile.setCombatPath()`: transitioning from one chosen path to another **preserves all hard-earned martial fundamentals** (`stats`, `appearance`, base `unlockedMoves`, `totalXp`) while **resetting path-specific stored gear** (`storedSpecials` and path-exclusive techniques), ensuring path switches feel consequential without erasing core character growth.

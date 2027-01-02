# Stick Warriors — Game Design, Progression Architecture & Milestone Roadmap

## Design Philosophy

**Stick Warriors** pairs the tactile nostalgia of a hand-drawn school notebook flipbook on plain, unlined paper (~9 fps ink line boil, ballpoint pen & graphite strokes, multi-plane margin parallax) with a systemic 2D brawler built around **meaningful combat economy choices**, **levels where every point spent is a choice**, and **fighting styles that change every move**.

This is the fighting version of the game. The version with Combat Paths, energy weapons and plans for a Journey mode lives on the `journey` branch. The two save under different names and refuse to play each other online.

Every round asks the player what to become:
- **Points** are earned for landing different moves, and are spent after every round on power or on learning moves. There are never enough to max everything.
- **Combat Points** are separate. They fill the auto combo meter during a fight, and are never traded for anything else.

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
  - **Hold up** for an auto combo. **Down** blocks, and pulling the left stick back while blocking slips or dodges. A hit followed by a kick at the same height is a combination kick. Letting go returns the stick to the center, which is neutral.
  - **In the air, and while holding an opponent**, each side has just three choices: high, middle and low.
  - **Tap or hold the center** up close to grab (`G` on a keyboard). The thumb can slide straight from there to a choice. The center lights up when the opponent is in range.
  - The sticks show icons only: fist, foot, explosion, shield and grabbing hand. The full move list is in `docs/FIGHT_MOVES.md`.
- **Style and rank**: each fighter's style and rank are written beside their health gauge. The rank is their level in that style, or in Horde the enemy's rank (Grunt, Minion, Warrior or Elite). Online, each player's game sends it for show only.
- **Where you are**: small boxes at the top center show the fight and round. Modes without zones show only the round, and Horde shows its wave.
- **USB Controllers** (`src/input/gamepad.ts`, tuned by `GAMEPAD` in `src/input/stickConfig.ts`): the two sticks push the same on-screen sticks, with the same zones. The first button press only wakes the controller.
  - **Buttons**, by their Xbox names: clicking the left stick in, `LT` or `A` jumps; clicking the right stick in, `RT` or `Y` grabs; `X` hit, `B` kick, `LB` dodge, `Menu` opens the menu. Block and auto combo have no button by default, as they are down and up on the right stick. The D-pad moves too. Tilting the left stick up or down aims `X` and `B` high or low. Down and `B` is the style's own low kick, or a sweep in Street Fighting.
  - **Right stick pushes** (`src/input/stickPush.ts`): a full push attacks at once. A lighter one attacks when it stops going outward, so it lands on the angle that was meant. Letting the stick partly back and pushing again is another attack, so fast repeats don't have to reach the middle.
  - **The left stick needs a clearer tilt to duck, slide or jump** than on the screen, so a thumb resting on it doesn't turn kicks into sweeps.
  - **While holding an opponent**, the right stick has six wide zones and needs a shorter push. Straight down is the low hit, which flips or throws in every style.
  - **Menus** (`src/ui/GamepadMenu.ts`): left stick or D-pad to move, `A` to pick, `B` to go back, `LB` and `RB` to change tab. An online join code still has to be typed.
  - 8BitDo controllers work in any mode. Their other modes number the buttons differently from Xbox mode, so they have their own layout, by the letters printed on them.
  - Other controllers the browser doesn't recognize get the most common USB layout. **Settings > Change buttons** sets what each button does, except the menu button. The defaults are in `src/data/padButtons.ts`.
- **Special-Ready Highlight**: the top slice of the right stick is colored in and pulses while the player has an auto combo ready. The ring around each health gauge also turns amber. Nothing is drawn on the fighters.
- **Menu** (`src/ui/MainMenu.ts`): four short pages behind tabs, each fitting a phone without scrolling. It opens by itself until a player has started a fight from it.
  - **Fighter**: ink, headgear, head and armor, with a live drawing of the fighter.
  - **Fight**: play mode, the progress through the zones, and the fighting style in the free modes.
  - **Stats**: zones cleared, fights won, best Horde wave and K.O.s, each style's level and wins, and power. A fight is a whole best-of-three match, in the zones, 1v1 or online. 1v1 matches where the opponent was set to block or stand still don't count.
  - **Settings**: on-screen sticks, how the 1v1 opponent acts, and a short list of controls.

### 1.2 Zones, Points and Power
The main mode (`career`), and the one the game opens in. The numbers and the order moves are learned in are in `src/data/career.ts`, the rules are in `src/progression/Career.ts`, and the screen is `src/scenes/CareerScene.ts`. Progress is saved under `stickwarriors.fighting.v1`.

- **Zones**: `3` zones of `5` fights, and each fight is the best of `3` rounds. All are open from the start, in any order, and each can be fought again. The next fight comes whether the last was won or lost. `3` wins out of the `5` clear the zone, and then the player picks any zone. Fewer wins repeat it.
- **Styles**: everyone fights in Street Fighting, against street fighters, until they have cleared their first zone. Before each later zone the player picks one style for all of it, known or new.
- **Training**: after any fight the player can train for `3` rounds first, and then the next fight follows however it went. Street Fighting trains by boxing, and every other style has its own place (`src/world/trainingPlaces.ts`). Training once in a style unlocks its combination kicks for good. Training pays a third of the points.
- **Opponents** use about 75% to 110% of the player's own power and know about as many moves, easiest first (`FIGHT_PLANS`). Fight 3 is against two at once, or three in Street Fighting after clearing zones `3` times. They take turns, and each has less health. Each failed try at a zone makes its opponents slightly easier.

- **Places** (`ZONES` in `src/data/places.ts`): each fight of a zone has its own place. **Schoolyard**: basketball court, school bathroom, hallway, bus stop, classroom. **The Streets**: sidewalk in front of brownstones, empty lot, graffiti tunnel, construction site, coffee shop. **Underground**: warehouse, junkyard, betting ring, car meet, rooftop. The zone's name shows in the menu, on its result and where a zone is picked, never in the fight. The other modes use the basketball court.

**Points** (`POINTS`): each different move that lands cleanly in a round earns `1`, and a move from the latest set earns `2`. Repeating a move earns nothing more. `8` points fill one slot, about one a round. Points are always whole numbers. After every round they are spent on power or skill, and what is left carries over.

**Power**: Speed, Strength, Endurance and Intuition each have `10` slots per go at a zone, added to a permanent total of up to `50`. Every `10` is a plus. Power works in steps, at `7` slots and at each plus, so each one can be felt. Each plus adds a little less than the one before. `PLUS_GAINS` turns power into these effects (`STAT_EFFECTS`):

| Power | Effect of each effect point | Effect points at 1 and at 5 pluses |
| :--- | :--- | :--- |
| **Speed** | `+4%` move and dodge speed, `-3%` attack recovery, `+2%` faster wind-up | `3.75` and `13` |
| **Strength** | `+6%` damage | `3` and `12` |
| **Endurance** | `+12` health, `+3%` damage resisted, `+5%` stamina regen | `1.5` and `5.2` |
| **Intuition** | `+4.5%` chance of an auto-guard | `3` and `10.6` |

**Skill and style levels**: `10` slots of Skill teach the style's next set of moves and raise its level by one. Every style has `5` sets in a set order, so every style goes from level 1 to level 6. Skill and moves belong to the style and are never lost.
- Pressing for a move that isn't known yet plays the nearest known one.
- Until a fighter knows a throw, grabbing a dizzy opponent pulls them to the ground, where the ground moves work.
- **Only Street Fighting's order was chosen by Stefan. The other five are placeholders.**

**Once every zone has been cleared**, 1v1, Boxing, Training and Horde open, and they stay open when zones are added. A zone fought again pays in full (`REPLAYS_PAY_IN_FULL`), up to `50` in each power. Online is always open, with every move known.

**Testing**: add `?points=1` to the address to fill a slot with every point, and `?unlock` to open every mode, style and move. Both work together, as `?points=1&unlock`.

**Saves from when there were ten levels** keep their power, moves, points and record. Levels 1 to 3 became the zones, so wins there count, and someone in one of them carries on. Anyone further picks a zone. Saves from before the levels start over, and a copy stays under `stickwarriors.fighting.before-levels`.

### 1.3 Combat Points Meter & Auto Combos
Implemented in `src/progression/CombatPoints.ts` and `src/sim/Fighter.ts`:
- **Meter Cap & Costs**: `MAX_COMBAT_POINTS = 300`, `SPECIAL_COST = 100`.
- **Earning & Losing CP**:
  - Clean physical strikes award base move points (`jab: 6`, `cross: 8`, `front_kick: 9`, `low_sweep: 9`, `air_kick: 10`, `uppercut: 11`, `high_kick: 11`) plus `+3 × (comboCount - 1)` combo momentum.
  - **Input memory**: one attack press made during another move (or during hitstop) is remembered and plays as soon as that move allows. Light strikes chain early; heavier strikes play the next move when they finish.
  - **Blocking**: a manual block stops 90% of hit damage and an Intuition Auto-Guard stops 70%, so timing a block yourself is always at least as good. It works against every strike, high or low, until the guard wears out. Then it breaks and leaves the fighter open for `700ms` (`GUARD` in `src/data/gameDesign.ts`). Blocks show no text until then.
  - **Perfect block**: a manual block pressed as the attack is being thrown takes no damage, grabs the leg or arm, takes the attacker to the ground and earns `+8 CP`. A block that was already up is an ordinary block. The AI rival cannot perfect block.
  - Attacking into a block still awards `+1 CP` chip pressure; executing a clean block awards the defender `+3 CP`.
  - Taking unblocked damage deducts `round(damage × 1.2)` CP.
  - Auto combos spend meter or a stored charge, and earn `0 CP`.
- **Auto combos**: `100 CP` (or `1` stored Special Charge) plays the style's combo. See 1.5.
- Unspent Combat Points carry over to the next round.

### 1.4 Persistent Special Carryover vs. Session-Only Arena Power-Ups
- **Persistent Special Charges (`special_charge` / `★`)**: Picked-up Special Charge items increment `storedSpecials` and **carry across rounds and zones** in `PlayerProfile` if unspent.
- **Session-Only Arena Buffs (`speed_boost`)**: Arena power-ups like the `+35%` Speed Boost (`6.5s` duration with sketched torso speed streaks) and dropped stage weapons last strictly for the active round/session.

### 1.5 Fighting Styles
A style decides which move each press gives, how strong it is, and how the fighter stands. It never decides how they look. Everything about a style lives in `src/data/styles.ts`, and [Fight moves](FIGHT_MOVES.md) lists every move.

| Style | Wins by | Struggles with |
| :--- | :--- | :--- |
| **Street Fighting** | Rough punches up close that fill the stun meter | Long-range kicks |
| **Muay Thai** | A clinch it stays in for knees and elbows, and shin kicks that hurt through a block | Slow feet and slow kicks, so quick opponents |
| **Taekwondo** | Pushes and pulls that set up kicks, and a front leg that stays up between them | Little damage up close, so anyone who gets past the pushes |
| **Karate** | A lunge from far away that lands one clean punch and slides back out, and a timed block that leaves them stunned on the ground | Anyone who stays close, since a missed lunge leaves it open |
| **Capoeira** | Going from one spin into a different one to build momentum, and cartwheeling past attacks | Weak single kicks, and losing its momentum when it blocks or gets hit |
| **Kung Fu** (Hung Gar) | Pouring one strike into the next, with a stance that sinks until light hits can't stop it | Light single strikes, and losing its flow to a heavy hit, a shove or a pause |

- **Stance**: street fighters hunch forward, Muay Thai fighters stand tall with a high guard and a tapping front foot, taekwondo fighters hop side-on with low hands, karate fighters stand still in a long, low stance, capoeira fighters sway from foot to foot without stopping, and kung fu fighters circle both hands without stopping and sink lower as their moves flow.
- **Auto combos**: each style has one for now. The camera moves in while it lands, and the last hit gets a big drawing. Up to three more per style will come with ranks.
- **Computer opponents** follow their style's plan: how far away they like to be, and how often they use each move. The Arena rival gets a random style each match, and so does every Horde enemy.
- **Balance**: `src/sim/styles.test.ts` plays 120 fights between computer opponents for each pair of styles, and fails if one wins more than 65% of them. It catches big problems only. Only real play shows what is fun.
- **Later**: jujitsu and mixed martial arts, a 1v1 tournament with ranks, and more to wear.

### 1.6 Dynamic 2D Stage Structures & Living 5-Layer Notebook Parallax
- **Things in the way** (`PROP_KINDS` and `PLACE_PROPS` in `src/data/places.ts`, rules in `src/sim/Obstacles.ts`). All of them can be stood on, and broken ones come back each round:

| Kind | Blocks the way | Health |
| :--- | :--- | :--- |
| Bench | No | Never breaks |
| Crate | Yes | `30` |
| Trash can | Yes | `24` |
| Desk, café table | No | `14` |
| Steel drum | Yes | `30` |
| Tires, pallet of bricks, air conditioner | No | Never breaks |
| Car, sports car | No | Never breaks, but dents |

  Strikes break them, and so does a fighter who is knocked or thrown into one fast enough (`CRASH_PX_PER_STEP`). Some hold an item.
- **Cars**: the trunk, roof and hood are each their own height to stand on. Fights on the ground walk past a car and leave it alone. Anyone who lands knocked down on it, or is finished with a ground move there, dents the part they are on, up to `MAX_DENTS` times. The roof caves in and the windows crack, and the hood crumples. Cars are mended each round. The computer jumps up after a player who stands on something, and comes back down after them.
- **Places**: the court is part of the page (`NotebookStage` and `src/world/court.ts`, with a hoop at each end), and the others are in `src/world/schoolPlaces.ts`, `src/world/streetPlaces.ts` and `src/world/undergroundPlaces.ts`, drawn with `src/world/placePen.ts`. A layer of paper fades each place so the fighters stand out. The students in the bus windows cheer by swapping between two drawings.
- **Motion (`NotebookStage`)**: outdoors the trees sway, the flags ripple and the clouds drift.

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
A tap or a hold on the center grabs at once, and the fighter keeps hold. While holding, the hit side and the kick side each have a high, middle and low choice. There are no tap counts or rolls to remember. Each style's choices are in `grapples` in `src/data/styles.ts`, and the tables are in [Fight moves](FIGHT_MOVES.md#holding-an-opponent).

- Light hits keep the hold, so they can be repeated. Throws, trips and big hits end it.
- A hold lasts `1.1s` to `1.7s`, longest for Muay Thai. The held fighter presses anything to break free sooner. Values live in `HOLD` in `src/data/gameDesign.ts`.
- Throws leave the opponent stunned on the ground for up to `2s`, and trips for `1.3s`. Ordinary strikes miss them there. A grab next to them picks one of three moves at random: a head smash, a stomp, or the style's own, which is a ground and pound or a punch down.
- While holding, tapping the center again does nothing.
- Each style has its own flip. Only a throw where the attacker also lands on their back takes the opponent over their head.
- With no room behind for a throw, the attacker pushes forward to make some.
- Grabs beat blocking. They miss an opponent who is jumping, dodging, knocked down, in the middle of an auto combo, or already striking.
- After a grapple lands, that fighter can't be grabbed again for `1.1s`.
- Computer opponents use every grapple, and break out of holds.
- While blocking, a fighter sometimes catches a kick and throws the kicker back. See [Fight moves](FIGHT_MOVES.md), which lists every move.

### 1.10 Fight Simulation
The rules live in `src/sim` and never touch Phaser or drawing. `npm test` runs their tests.
- `FightSim.step(inputs)` advances the fight by 1/60 second. `inputs` maps fighter ids to an `InputState`.
- Any number of fighters can join with `addFighter()`. Each has a `team`; teammates can't hurt each other. One strike hits only the closest opponent it reaches.
- Each step reports events, such as strikes and pickups. `FightScene` turns them into effects.
- `ArenaMatch` adds rounds on top, for the zones, training and 1v1, and `HordeMatch` adds Horde's waves.
- `FightScene` holds what every mode's screen shares. `CareerScene`, `ArenaScene`, `TrainingScene`, `BoxingScene` and `HordeScene` add the rest.
- The same inputs and the same seeded `random` give the same fight, which online play and replays can rely on.

### 1.11 Horde Mode
Endless waves until the player falls, then an end screen with the wave reached, knockouts and a retry. Values live in `src/data/hordeWaves.ts`. **They are all first guesses**, apart from the rank multipliers in `ENEMY_RANKS`.

- **Waves**: wave 1 is 2 Grunts, and each wave adds one enemy, up to 10. Minions join from wave 2 and Warriors from wave 4. One Elite leads every fifth wave.
- **Crowd**: 2 enemies are on the page at once at first, then 3, then 4. Only the closest 1 to 3 may attack; the rest keep their distance until their turn.
- **Enemy strength**: health is the rank's share of a normal fighter's, times `0.45`. Skills are the rank's share of the player's own, plus a point every 4 waves. Lower ranks also attack, block and use auto combos less often, and Grunts never chain strikes.
- **Between waves**: the player heals 30%. Every third wave is a break: 60% healing, and a new crate.

### 1.12 Boxing
A best of three where both fighters can only punch. It is Street Fighting's training, and a mode of its own once the zones are cleared (`BoxingScene` extends `TrainingScene`).

- **Rules**: the `boxing` entry in `src/data/styles.ts`, marked `fistsOnly`. Kick presses throw power punches, jumps and rolls become slips, and grabs do nothing. Blocks follow the usual rules, but a perfect block only pulls the puncher off balance. The punches are listed in `docs/FIGHT_MOVES.md`.
- **Ring**: ropes and corner posts (`BoxingRing`) close to the fighters, with no bench, crate or items.
- **Record**: wins count under Boxing on the Stats page. The chosen fighting style isn't used or changed.
- The numbers are first guesses. It can't be played online yet.

### 1.13 Online 1v1
Two players join the same best of three with a four-letter code. The code lives in `src/net`, `src/scenes/OnlineScene.ts`, `src/ui/OnlineLobby.ts` and `server/relay.ts`.

- **How it stays in step**: each device runs the whole fight itself, and only controls are sent. A step runs once both players' controls for it have arrived (`LockstepSession`). The host picks one random seed for both, so chance-based moves match.
- **Controls act a little late on purpose**, by 2 to 12 steps (33 to 200ms) depending on the connection, so most messages arrive before they are needed.
- **Relay**: `attachRelay()` pairs players by code and passes messages on without reading them. It runs inside `npm run dev` and `npm run preview`. Playing over the internet needs it on a hosted server, behind the same address as the game. The menu hides Online 1v1 where no relay answers.
- **Safety check**: the two games compare the state of the fight twice a second, and stop the match if they ever differ.
- **Even fight**: Power, learned moves and stored Specials don't count, and nothing earned online is saved. Look and fighting style do count, as chosen before the match.
- **Fair at the same instant**: when two strikes land on the same step, both hit, and both fighters can be knocked out. When both fighters grab on the same step, they take turns at winning it. These rules apply in every mode.
- Raise `GAME_VERSION` in `MatchConnection.ts` whenever fight rules or messages change, so old and new versions refuse to play each other.
- Rules in `src/sim` must not use `Math.random`, or `Math.sin` and other functions that browsers may round differently. Use the fight's own `random` and the versions in `src/sim/math.ts`.

### 1.14 Known Balance Work
- Every fighter now starts with `200` HP, doubled from `100` so rounds last long enough to earn and use auto combos. The numbers for zones, points and power come from fights between computer opponents, and need real play.

### 1.15 Four-Tier Enemy Rank Hierarchy (`ENEMY_RANKS`)
- **Grunt (`0.65×` HP, `0.35×` skill scale)**: Swarm fodder with telegraphed single strikes and low block frequency.
- **Minion (`0.85×` HP, `0.60×` skill scale)**: Pack flankers using 2-hit chains and mid-zone blocks.
- **Warrior (`1.00×` HP, `0.90×` skill scale)**: Combatants matching baseline Arena duelists.
- **Elite (`1.25×` HP, `1.00×` skill match + `+10%` `skillMatchBonus`, `maxPerRound: 1`)**: Mirrors the player's power plus an extra `+10%` edge, strictly capped at **1 Elite per round** to anchor high-tension mini-boss encounters.

---

## 2. Later

- **Story mode (coming soon)**: a rival, stages and MMA around today's zones. The older plan is in [Story mode](STORY_MODE.md).
- **Widening arenas**: later Horde waves open up more of the notebook.
- **Fuller Horde breaks**: several items to choose from, and changing style before the next waves.
- **Ordinary weapons**, such as a staff, as an upgrade.

# Fight moves

Every move a fighter can do now. When you add or change a move, update this page too: `npm test` fails if a strike or grapple is missing here or shows the wrong damage.

The numbers are for a fighter with no Skill points, and an opponent who isn't blocking. The fighter starts with `200` health.

## Fighting styles

Each fighter has one of three styles. The controls are the same in all of them, and the style decides which move comes out. A spot on the right stick always attacks at the same height, whatever the style. The one exception is taekwondo's raised leg, described below.

| Press | Street Fighting | Muay Thai | Taekwondo |
| :--- | :--- | :--- | :--- |
| Straight punch, then again | Jab, then cross | Jab, then cross | **Two-handed push** |
| Hook spot | Hook | **Slicing elbow** | **Arm pull** |
| Elbow spot | Elbow | **Chopping elbow** | **Quick push** |
| Uppercut spot | Uppercut | **Rising elbow** | **Turning push** |
| Body shot spot | Body shot | **Long knee** | **Body punch** |
| Low hit | Low hit | Low hit | **Cut kick** |
| High kick | High kick | **High shin kick** | **Spinning hook kick** |
| Higher kick | High kick | **High shin kick** | **Axe kick** |
| Straight kick | Front kick, called a push kick | **Teep** | **Quick kick** |
| Lower kick | Lower kick, called a rib kick | **Rib shin kick** | **Back kick** |
| Leg kick spot | Leg kick | **Low shin kick**, with a longer limp | **Cut kick** |
| Stomp spot | Stomp | **Low shin kick** | **Cut kick** |
| Hit in the air | Air punch | **Flying knee** | **Flying kick** |
| Kick in the air | Flying kick | **Flying knee** | **Tornado kick** |
| Grapple, 1 tap | Headbutt | **The clinch** | **Shove away** |
| Grapple, 2 taps | Knee | **Clinch dump** | Knee |
| Grapple, 3 taps | Flip | The same as 2 taps | Flip |
| Surprise strikes | None | Spinning elbow | Double round kick |

Sweeps, slides, roll throws, ground and pound, and all defense are shared.

| | Street Fighting | Muay Thai | Taekwondo |
| :--- | ---: | ---: | ---: |
| Walking speed | 100% | 88% | 108% |
| Punch and elbow damage | 100% | 110% | 100% |
| Kick and knee strike damage | 100% | 115% | 90% |
| Stun from punches and elbows | 125% | 100% | 80% |
| Limp from leg hits | 4.2 s | 6.5 s | 4.2 s |
| Blocked kicks caught | 5% | 15% | 5% |

The damage in the tables below is before these percentages. Everything above is set in `src/data/styles.ts`, and the numbers are first guesses.

### Muay Thai's clinch

One tap of grapple locks both hands behind the opponent's neck, and the fighter keeps hold.

- Any kick spot throws a **knee**, and any hit spot throws an **elbow**. Keep pressing for more.
- Tapping grapple again **dumps** them on the ground. Rolling back does a roll throw instead.
- The arc over both heads shows how much grip is left. It lasts `1.7` seconds, and each press by the held fighter takes `0.13` seconds off.
- When the grip runs out, the two are pushed apart. The fighter who was holding is open for `0.22` seconds.

### Muay Thai's shin kicks

These swing the whole leg through the target. A block at the right height still lets 30% of the damage through, instead of 10%.

### Taekwondo's raised leg

After a cut kick, quick kick or quick high kick, the front foot stays up for `380` ms.

- Pressing the same spot again plays the next height: low, middle, high, then low again.
- Pressing another kick spot plays that kick, so a quick kick can lead straight into a spinning one.
- The foot comes down after `4` quick kicks in a row.

### Off balance

An arm pull drags the opponent forward, and a turning push spins them half around. Until they recover, about half a second later, they can't act and the next hit does 25% more damage.

## How strikes work

- **Touch**: the right stick has punches on its left half (the hit side) and kicks on its right half.
- **Startup** is the time between the press and the first moment the move can hit.
- **Height** decides what stops the move:

| Height | Standing block | Crouching block | Crouching, without blocking |
| :--- | :--- | :--- | :--- |
| High | Stops it | Ducks under it | Ducks under it |
| Mid | Stops it | Stops it | Gets hit |
| Low | Gets hit | Stops it | Gets hit |

- A press made during another move is remembered and plays next. Moves marked "chains early" let a different move follow sooner.
- Strikes fill the opponent's stun meter. A full meter leaves them dizzy for `1.1` seconds.
- A **limp** slows walking and weakens kicks for `4.2` seconds, or longer from a Muay Thai fighter. A **numb arm** weakens punches for `3.6` seconds.

## Punches

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Jab | `jab` | Hit side, straight | `J` | Mid | 6 | 52 ms | Fastest straight punch. Chains into a cross. |
| Cross | `cross` | Straight again, right after a jab | `J` after a jab | Mid | 9 | 72 ms | Reaches further than the jab. |
| Hook | `hook` | Hit side, above the elbow | `U` | High | 10 | 74 ms | Misses a crouching opponent. |
| Elbow | `elbow` | Hit side, just above straight | `Y` | Mid | 8 | 45 ms | Very fast, with short reach. Chains early. |
| Uppercut | `uppercut` | Hit side, top | `W`+`J` | High | 12 | 78 ms | Launches the opponent and numbs their arm. |
| Rising elbow | `rising_elbow` | Muay Thai: hit side, top | `W`+`J` | High | 12 | 62 ms | Quicker than an uppercut, with shorter reach. Fills the stun meter quickly. |
| Slicing elbow | `slicing_elbow` | Muay Thai: hit side, above the elbow | `U` | High | 10 | 56 ms | Cuts across the face. Short reach. |
| Chopping elbow | `chopping_elbow` | Muay Thai: hit side, just above straight | `Y` | Mid | 14 | 104 ms | Slow, but fills the stun meter quickly. |
| Body shot | `body_shot` | Hit side, below straight | `S`+`J` | Mid | 8 | 64 ms | Ducks under high attacks. Chains early. |
| Low hit | `low_punch` | Hit side, bottom, or straight while crouching | `Ctrl`+`J` | Low | 7 | 56 ms | Ducks under high attacks. Chains early. |

## Pushes and pulls

These are taekwondo's hit side. They do little damage, and make room or an opening for a kick.

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Two-handed push | `two_hand_push` | Hit side, straight | `J` | Mid | 4 | 74 ms | Sends them back to kicking distance, even through a block. |
| Quick push | `quick_push` | Hit side, just above straight | `Y` | Mid | 2 | 42 ms | The fastest strike in the game, for interrupting. Works through a block. Chains early. |
| Turning push | `shoulder_push` | Hit side, top | `W`+`J` | High | 3 | 66 ms | Turns them around, off balance. |
| Arm pull | `arm_pull` | Hit side, above the elbow | `U` | High | 3 | 64 ms | Drags them forward, off balance, while the fighter steps back. |
| Body punch | `body_punch` | Hit side, below straight | `S`+`J` | Mid | 10 | 68 ms | The style's only punch. |

## Kicks

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Front kick | `front_kick` | Kick side, straight | `K` | Mid | 10 | 82 ms | Pushes the opponent well back. |
| Teep | `teep` | Muay Thai: kick side, straight | `K` | Mid | 9 | 118 ms | A slow, leaning shove with the foot. Very long reach, and pushes them far back even through a block. |
| Long knee | `long_knee` | Muay Thai: hit side, below straight | `S`+`J` | Mid | 12 | 86 ms | Drives forward a long way. |
| High shin kick | `shin_high` | Muay Thai: kick side, top, or between high and straight | `W`+`K` or `O` | High | 17 | 124 ms | The strongest single strike. Numbs the arm. Hurts through a block. |
| Rib shin kick | `shin_body` | Muay Thai: kick side, below straight | None | Mid | 14 | 108 ms | Hurts through a block. |
| Low shin kick | `shin_low` | Muay Thai: kick side, near the bottom | `M` or `N` | Low | 10 | 92 ms | Causes a long limp. Hurts through a block. |
| Quick kick | `quick_kick` | Taekwondo: kick side, straight | `K` | Mid | 7 | 50 ms | The front foot stays up afterwards. Chains early. |
| Quick high kick | `quick_high_kick` | Taekwondo: the same spot again after a quick kick | `K` after a quick kick | High | 8 | 56 ms | The front foot stays up afterwards. Chains early. |
| High kick | `high_kick` | Kick side, top | `W`+`K` | High | 12 | 88 ms | Numbs the arm. |
| Spinning hook kick | `hook_kick` | Taekwondo: kick side, top | `W`+`K` | High | 16 | 122 ms | Fills the stun meter quickly. |
| Back kick | `back_kick` | Taekwondo: kick side, below straight | None | Mid | 15 | 104 ms | Pushes back further than any other kick. |
| Roundhouse kick | `roundhouse_kick` | No style yet | None | High | 15 | 106 ms | Pushes the opponent well back and numbs the arm. |
| Axe kick | `axe_kick` | Taekwondo: kick side, between high and straight | `O` | High | 15 | 124 ms | The heel drops from above, so it reaches jumping opponents. Slow, but fills the stun meter quickly. |
| Higher kick | `higher_kick` | Kick side, between high and straight | `O` | High | 14 | 102 ms | Reaches jumping opponents. Numbs the arm. |
| Lower kick | `lower_kick` | Kick side, below straight | None | Mid | 9 | 70 ms | Hits the ribs. Chains early. |
| Side kick | `side_kick` | No style yet | None | Mid | 13 | 92 ms | Long, and pushes well back. |
| Cut kick | `cut_kick` | Taekwondo: kick side, near the bottom, or hit side, bottom | `M`, `N` or `Ctrl`+`J` | Low | 6 | 50 ms | Stops someone stepping in. The front foot stays up afterwards. Chains early. |
| Leg kick | `leg_kick` | Kick side, near the bottom | `M` | Low | 8 | 64 ms | Causes a limp. Chains early. |
| Sweep | `low_sweep` | Straight, lower or leg kick while crouching | `S`+`K` or `Ctrl`+`K` | Low | 10 | 88 ms | Knocks down and causes a limp. Ducks under high attacks. |
| Stomp | `stomp` | Kick side, bottom | `N` | Low | 9 | 54 ms | Short reach, but fills the stun meter quickly. Chains early. |

## Air and sliding attacks

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Air punch | `air_punch` | Any hit while in the air | `J`, `U` or `Y` while in the air | Mid | 9 | 50 ms | One air attack per jump. |
| Flying kick | `air_kick` | Any kick while in the air | `K`, `O`, `M` or `N` while in the air | Mid | 12 | 58 ms | One air attack per jump. |
| Flying knee | `flying_knee` | Muay Thai: any hit or kick while in the air | Any hit or kick key while in the air | Mid | 14 | 55 ms | Short reach, hard hit. |
| Tornado kick | `tornado_kick` | Taekwondo: any kick while in the air | The same as a flying kick | Mid | 14 | 112 ms | A full turn that flies further forward than any other kick, but slow to come out. |
| Slide | `slide_attack` | Left stick down and forward | `S`+`A`/`D`, toward the opponent | Low | 10 | 65 ms | Knocks down and causes a limp. Ducks under high attacks. |

## Surprise strikes

Sometimes a standing strike comes out as a flashier one from the same style. There is no button for these. They are a little slower and hit harder.

| Move | Code name | Style | Replaces | Chance | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | ---: | :--- | ---: | ---: | :--- |
| Spinning elbow | `spinning_elbow` | Muay Thai | Jab, cross, chopping elbow | 12% | Mid | 12 | 82 ms | Only when the opponent is within `64` pixels. |
| Double round kick | `double_round_kick` | Taekwondo | Quick kick | 8% | Mid | 2 × 8 | 80 ms | One kick with each leg. |
| Spinning backhand | `spinning_backhand` | None yet | None | 0% | Mid | 11 | 96 ms | Kept for mixed martial arts. |

- Computer opponents get them as often as the player does.
- Change the chances in each style's `surprises` in `src/data/styles.ts`.

## Grapples

Grapples work up close and beat blocking. They miss an opponent who is jumping, dodging, knocked down, in the middle of an auto combo or already striking.

| Move | Code name | Touch | Keyboard | Damage | Effect |
| :--- | :--- | :--- | :--- | ---: | :--- |
| Headbutt | `headbutt` | Street Fighting: tap the right stick's center once | `G` | 10 | Knocks back. |
| Shove away | `shove` | Taekwondo: tap once | `G` | 4 | Pushes them back into kicking range. |
| Knee | `knee` | Street Fighting and Taekwondo: tap twice | `G` twice | 14 | Knocks back further. |
| Clinch knee | `clinch_knee` | Muay Thai: any kick while holding the clinch | `K` while holding | 8 | Keeps hold. Repeat it until they break free. |
| Clinch elbow | `clinch_elbow` | Muay Thai: any hit while holding the clinch | `J` while holding | 6 | Keeps hold. Quicker than the knee. |
| Flip | `flip` | Street Fighting and Taekwondo: tap three times | `G` three times | 20 | Throws them over, then they lie stunned for up to `2` seconds. |
| Clinch dump | `clinch_dump` | Muay Thai: tap again while holding the clinch | `G` twice | 14 | Turns them off their feet, then they lie stunned for up to `1.7` seconds. |
| Roll throw | `roll_throw` | Tap, press again and hold, then roll back with either stick | Tap `G`, hold `G`, then `S`+`A`/`D` away from the opponent | 18 | Throws them behind you, then they lie stunned for up to `2` seconds. |
| Ground and pound | `ground_pound` | Hold the center, then roll down and forward with either stick, next to an opponent lying stunned | Hold `G`, then `S`+`A`/`D` toward the opponent | 4 × 6 | Four punches from on top. |

Computer opponents use the tap grapples from their style. They don't start roll throws or ground and pound yet.

## Defense

| Move | Touch | Keyboard | What it does |
| :--- | :--- | :--- | :--- |
| Block | Hold the right stick down | Hold `L` | Stops 90% of the damage at the right height. |
| Perfect block | Block within `150` ms before the hit | The same, with `L` | No damage, and the attacker staggers. Computer opponents can't do this. |
| Auto-guard | Automatic | Automatic | Each point of Intuition adds a 4.5% chance to block while standing or walking. Stops 70% of the damage. |
| Dodge | None | Tap `L` | A quick step that attacks pass through. |
| Roll | Left stick down and back | `S`+`A`/`D`, away from the opponent | Rolls away. Attacks pass through for most of it. |
| Backflip | Left stick up and back | `Space` while moving away | Flips away. Attacks pass through at the start. An air attack can follow. |
| Crouch | Left stick down | `S` or `Ctrl` | Ducks under high attacks. |

### Catching a kick

| Move | Code name | Chance | Damage | Effect |
| :--- | :--- | ---: | ---: | :--- |
| Catch throw | `catch_throw` | 5% of blocked kicks, or 15% for Muay Thai | 10 | Grabs the kicker's foot and throws them back the way they came, onto the ground. |

- It is automatic while holding a block, and the blocker takes no damage.
- It works on front, lower, high, higher, side, roundhouse, axe, back, hook, quick and quick high kicks, high and rib shin kicks, and teeps. Low kicks, stomps, slides, double round kicks and air attacks can't be caught, and auto-guard never catches.
- Computer opponents can catch the player's kicks too.
- Change the chance in each style's `kickCatchChance` in `src/data/styles.ts`.

## Auto combos

Holding the right stick up, or pressing `I`, plays a whole combo from the fighter's style. It costs `100` Combat Points or a stored Special Charge.

| Style | Moves | Damage |
| :--- | :--- | ---: |
| Street Fighting | Jab, cross, hook, haymaker | 6 + 9 + 10 + 14 |
| Muay Thai | Jab, cross, slicing elbow, low shin kick | 6 + 9 + 10 + 12 |
| Taekwondo | Quick kick, quick high kick, cut kick, tornado kick | 6 + 7 + 5 + 15 |

- The fighter steps in first, for `110` ms. That is the opponent's warning.
- Each hit that lands leads straight to the next. The last one knocks the opponent down.
- If a hit is blocked or misses, the combo stops and leaves the fighter open for a moment. They can be grabbed then too.
- Once the first hit has landed, a hit from someone else hurts less and can't cut the combo short.
- Auto combos earn no Combat Points.

One strike only appears here:

| Move | Code name | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | ---: | ---: | :--- |
| Haymaker | `haymaker` | High | 14 | 130 ms | Swung over the top from behind the back. |

## Where the moves live in the code

- Which style has which moves, surprise strikes, auto combos and the plans for computer opponents: `src/data/styles.ts`
- Strikes: `src/sim/attackSpecs.ts`
- How auto combos play: `src/sim/Fighter.ts`
- Grapples and the catch throw: `GRAPPLE_MOVES` in `src/data/gameDesign.ts`, and `src/sim/GrappleSystem.ts`
- How each move is drawn: `src/entities/StickFighter.ts`

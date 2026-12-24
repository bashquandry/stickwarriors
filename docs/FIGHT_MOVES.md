# Fight moves

Every move a fighter can do now. When you add or change a move, update this page too: `npm test` fails if a strike or grapple is missing here or shows the wrong damage.

The numbers are for a fighter with no Skill points, and an opponent who isn't blocking. The fighter starts with `200` health.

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
- A **limp** slows walking and weakens kicks for `4.2` seconds. A **numb arm** weakens punches for `3.6` seconds.

## Punches

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Jab | `jab` | Hit side, straight | `J` | Mid | 6 | 52 ms | Fastest straight punch. Chains into a cross. |
| Cross | `cross` | Straight again, right after a jab | `J` after a jab | Mid | 9 | 72 ms | Reaches further than the jab. |
| Hook | `hook` | Hit side, above the elbow | `U` | High | 10 | 74 ms | Misses a crouching opponent. |
| Elbow | `elbow` | Hit side, just above straight | `Y` | Mid | 8 | 45 ms | The fastest strike, with short reach. Chains early. |
| Uppercut | `uppercut` | Hit side, top | `W`+`J` | High | 12 | 78 ms | Launches the opponent and numbs their arm. |
| Body shot | `body_shot` | Hit side, below straight | `S`+`J` | Mid | 8 | 64 ms | Ducks under high attacks. Chains early. |
| Low hit | `low_punch` | Hit side, bottom, or straight while crouching | `Ctrl`+`J` | Low | 7 | 56 ms | Ducks under high attacks. Chains early. |

## Kicks

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Front kick | `front_kick` | Kick side, straight | `K` | Mid | 10 | 82 ms | Pushes the opponent well back. |
| High kick | `high_kick` | Kick side, top | `W`+`K` | High | 12 | 88 ms | Numbs the arm. |
| Higher kick | `higher_kick` | Kick side, between high and straight | `O` | High | 14 | 102 ms | Reaches jumping opponents. Numbs the arm. |
| Lower kick | `lower_kick` | Kick side, below straight | None | Mid | 9 | 70 ms | Hits the ribs. Chains early. |
| Leg kick | `leg_kick` | Kick side, near the bottom | `M` | Low | 8 | 64 ms | Causes a limp. Chains early. |
| Sweep | `low_sweep` | Straight, lower or leg kick while crouching | `S`+`K` or `Ctrl`+`K` | Low | 10 | 88 ms | Knocks down and causes a limp. Ducks under high attacks. |
| Stomp | `stomp` | Kick side, bottom | `N` | Low | 9 | 54 ms | Short reach, but fills the stun meter quickly. Chains early. |

## Air and sliding attacks

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Air punch | `air_punch` | Any hit while in the air | `J`, `U` or `Y` while in the air | Mid | 9 | 50 ms | One air attack per jump. |
| Flying kick | `air_kick` | Any kick while in the air | `K`, `O`, `M` or `N` while in the air | Mid | 12 | 58 ms | One air attack per jump. |
| Slide | `slide_attack` | Left stick down and forward | `S`+`A`/`D`, toward the opponent | Low | 10 | 65 ms | Knocks down and causes a limp. Ducks under high attacks. |

## Surprise strikes

Sometimes a standing punch or kick comes out as a flashier one. There is no button for these. They are a little slower and hit harder.

| Move | Code name | Replaces | Chance | Height | Damage | Startup | Compared with the usual move |
| :--- | :--- | :--- | ---: | :--- | ---: | ---: | :--- |
| Side kick | `side_kick` | Front kick, lower kick | 10% | Mid | 13 | 92 ms | Pushes back further. |
| Roundhouse kick | `roundhouse_kick` | High kick, higher kick | 10% | High | 15 | 106 ms | Pushes back further, and still numbs the arm. |
| Spinning backhand | `spinning_backhand` | Jab, cross, hook, elbow | 10% | Mid | 11 | 96 ms | Used with some space between the fighters. |
| Spinning elbow | `spinning_elbow` | Jab, cross, hook, elbow | 10% | Mid | 12 | 82 ms | Used when the opponent is within `64` pixels. |

- Uppercuts, body shots, low hits, leg kicks, sweeps, stomps, slides and air attacks never change.
- Computer opponents get them as often as the player does.
- Change the chances in `MOVE_VARIETY` in `src/data/gameDesign.ts`.

## Grapples

Grapples work up close and beat blocking. They miss an opponent who is jumping, dodging, knocked down, using a Special or already striking.

| Move | Code name | Touch | Keyboard | Damage | Effect |
| :--- | :--- | :--- | :--- | ---: | :--- |
| Headbutt | `headbutt` | Tap the right stick's center once | `G` | 10 | Knocks back. |
| Knee | `knee` | Tap twice | `G` twice | 14 | Knocks back further. |
| Flip | `flip` | Tap three times | `G` three times | 20 | Throws them over, then they lie stunned for up to `2` seconds. |
| Roll throw | `roll_throw` | Tap, press again and hold, then roll back with either stick | Tap `G`, hold `G`, then `S`+`A`/`D` away from the opponent | 18 | Throws them behind you, then they lie stunned for up to `2` seconds. |
| Ground and pound | `ground_pound` | Hold the center, then roll down and forward with either stick, next to an opponent lying stunned | Hold `G`, then `S`+`A`/`D` toward the opponent | 4 × 6 | Four punches from on top. |

Computer opponents don't start grapples yet.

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
| Catch throw | `catch_throw` | 5% of blocked kicks | 10 | Grabs the kicker's foot and throws them back the way they came, onto the ground. |

- It is automatic while holding a block, and the blocker takes no damage.
- It works on front, lower, high, higher, side and roundhouse kicks. Low kicks, stomps, slides and flying kicks can't be caught, and auto-guard never catches.
- Computer opponents can catch the player's kicks too.
- Change the chance in `KICK_CATCH` in `src/data/gameDesign.ts`.

## Special moves

| Move | Code name | Touch | Keyboard | Damage | Needs |
| :--- | :--- | :--- | :--- | ---: | :--- |
| Haymaker Rush | `special_rush` | Hold the right stick up | `I` | 9 + 9 + 14 | `100` Combat Points or a stored Special. Hits don't interrupt it. |
| Cyber shot | `cyber_shot` | Gun button | `F` | 18 | The Cyber path and a loaded Cyber Gun. Reaches much further than a strike, but passes over a crouching opponent. |

## Where the moves live in the code

- Strikes: `src/sim/attackSpecs.ts`
- Surprise strikes: `src/sim/moveVariety.ts`
- Grapples and the catch throw: `GRAPPLE_MOVES` in `src/data/gameDesign.ts`, and `src/sim/GrappleSystem.ts`
- How each move is drawn: `src/entities/StickFighter.ts`

# Fight moves

Every move a fighter can do now. When you add or change a move, update this page too: `npm test` fails if a strike or grapple is missing here or shows the wrong damage.

In the levels, a fighter starts with some of their style's moves and learns the rest. A press for a move they don't know yet plays the nearest one they do. The order is in `STYLE_CAREERS` in `src/data/career.ts`, and everything here is for a fighter who knows it all.

The numbers are for a fighter with no power added, and an opponent who isn't blocking. The fighter starts with `200` health.

## Fighting styles

Each fighter has one of six styles. The controls are the same in all of them, and the style decides which move comes out. A spot on the right stick always attacks at the same height, whatever the style. The one exception is taekwondo's raised leg, described below.

| Press | Street Fighting | Muay Thai | Taekwondo | Karate | Capoeira | Kung Fu |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Straight punch, then again | Jab, then cross | Jab, then cross | **Two-handed push** | **Lunge punch** | **Diving headbutt** | **Bow stance punch** |
| Hook spot | Hook | **Slicing elbow** | **Arm pull** | **Knife hand** | **Open-hand slap** | **Tiger claw** |
| Elbow spot | Elbow | **Chopping elbow** | **Quick push** | **Spinning backhand** | Elbow | **Crane beak** |
| Uppercut spot | Uppercut | **Rising elbow** | **Turning push** | **Double punch** | **Ear clap** | **Cannon fist** |
| Body shot spot | Body shot | **Long knee** | **Body punch** | **Reverse punch** | **Cartwheel** | **Double tiger palms** |
| Low hit | Low hit | Low hit | **Cut kick** | Low hit | **Low spin** | **Stamping fist** |
| High kick | High kick | **High shin kick** | **Spinning hook kick** | **Roundhouse kick** | **Crescent kick** | **Long-arm hammer** |
| Higher kick | High kick | **High shin kick** | **Axe kick** | **Roundhouse kick** | **Compass kick** | **Long-arm hammer** |
| Straight kick | Front kick, called a push kick | **Teep** | **Quick kick** | **Snap kick** | **Handstand kick** | Push kick |
| Lower kick | Lower kick, called a rib kick | **Rib shin kick** | **Back kick** | **Side kick** | Push kick | **Tiger tail kick** |
| Leg kick spot | Leg kick | **Low shin kick**, with a longer limp | **Cut kick** | **Foot sweep** | **Low spin** | **No-shadow kick** |
| Stomp spot | Stomp | **Low shin kick** | **Cut kick** | **Foot sweep** | **Scissor takedown** | Stomp |
| Hit, then kick, both high | **Spinning hook kick** | **Wheel kick** | **Spinning axe kick** | **Spinning hook kick** | **Wheel kick** | **Wheel kick** |
| Hit, then kick, both middle | **Donkey kick** | **Back kick** | **Jumping back kick** | **Back kick** | **Donkey kick** | **Back kick** |
| Hit, then kick, both low | **Spinning sweep** | **Spinning low kick** | **Spinning low kick** | **Spinning sweep** | **Spinning sweep** | **Iron broom** |
| Dodge | Slip | Slip | Step | Slip | Slip | Step |
| Surprise strikes | None | Spinning elbow | Double round kick | None | None | None |

Sweeps while crouching, slides and all defense except the dodge are shared.

| | Street Fighting | Muay Thai | Taekwondo | Karate | Capoeira | Kung Fu |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Walking speed | 100% | 88% | 108% | 98% | 104% | 98% |
| Punch and elbow damage | 100% | 110% | 100% | 100% | 100% | 100% |
| Kick and knee strike damage | 100% | 115% | 95% | 100% | 80% | 100% |
| Stun from punches and elbows | 125% | 100% | 80% | 100% | 100% | 110% |
| Limp from leg hits | 4.2 s | 6.5 s | 4.2 s | 4.2 s | 4.2 s | 4.2 s |
| Blocked kicks caught | 5% | 15% | 5% | 8% | 2% | 5% |

The damage in the tables below is before these percentages. Everything above is set in `src/data/styles.ts`, and the numbers are first guesses.

### Combination kicks

Press a hit on the left of the right stick, then straight away a kick at the same height on the right. A bigger kick comes out in place of the usual one.

- High is the uppercut or hook, then either of the top two kicks. Middle is the elbow or straight punch, then the straight or lower kick. Low is the body shot or low hit, then the leg kick, stomp or sweep.
- A kick at any other height is the usual one, so a jab can still lead into a leg kick.
- The hit doesn't have to land. The kick has to be pressed during it, or within `270` ms of its end.
- In the keyboard controls it is `J` then `K`, both with `W`, both with `S`, or both with neither.
- Each style's three are set as `comboKicks` in `src/data/styles.ts`. Boxing has none.

### In the air

Jump and press. The right stick has three choices on each side, and one air attack comes out per jump.

| Press in the air | Street Fighting | Muay Thai | Taekwondo | Karate | Capoeira | Kung Fu |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Hit side, high | Hammer fist | **Flying elbow** | Hammer fist | Hammer fist | Hammer fist | Hammer fist |
| Hit side, middle | Flying punch | Flying punch | Flying punch | Flying punch | Flying punch | Flying punch |
| Hit side, low | Diving punch | Diving punch | Diving punch | Diving punch | Diving punch | Diving punch |
| Kick side, high | Flying spin kick | Flying spin kick | **Tornado kick** | Flying spin kick | **Flip kick** | **Butterfly kick** |
| Kick side, middle | Flying kick | **Flying knee** | Flying kick | Flying kick | Flying kick | Flying kick |
| Kick side, low | Heel drop | Heel drop | Heel drop | Heel drop | Heel drop | Heel drop |

- Jump and attack can be pressed together. The attack waits until the fighter is off the ground.
- An air attack steers toward an opponent who is close, and can hit until the fighter lands.
- With a keyboard, hold `W` for high or `S` for low.

### Holding an opponent

Tap or hold the right stick's center up close to grab. The fighter then keeps hold, and the right stick has three choices on each side.

| Press while holding | Street Fighting | Muay Thai | Taekwondo | Karate | Capoeira | Kung Fu |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Hit side, high | Headbutt | Elbow | **Spin around** | Palm strike | Headbutt | Palm strike |
| Hit side, middle | Gut punch | Elbow spike | **Shove away** | Gut punch | **Shove away** | Elbow spike |
| Hit side, low | **Suplex** | **Dump** | **Pull and trip** | **Hip throw** | **Leg throw** | **Wrist throw** |
| Kick side, high | **Big knee** | Knee to the face | **Chin kick** | **Big knee** | **Chin kick** | **Big knee** |
| Kick side, middle | Knee | Knee | Knee | Knee | Knee | Knee |
| Kick side, low | **Trip** | **Trip** | **Roll throw** | **Trip** | **Trip** | **Trip** |
| Grab next to an opponent lying stunned | Ground and pound | Ground and pound | Ground and pound | **Punch down** | Ground and pound | **Punch down** |
| Longest hold | 1.3 s | 1.7 s | 1.2 s | 1.2 s | 1.1 s | 1.5 s |

- Next to an opponent lying stunned, each grab picks at random from the move above, a [head smash and a stomp](#grapples).
- The moves in bold end the hold. After the others, the fighter keeps hold and can pick again.
- The arc over both heads shows how much grip is left. Each press by the held fighter takes `0.13` seconds off.
- When the grip runs out, the two are pushed apart. The fighter who was holding is open for `0.22` seconds.
- Every style has its own flip on the low hit. When an opponent goes over the fighter's head, as in the suplex and roll throw, the fighter lands on their own back too.
- Throws and trips wait until the hold is `0.26` seconds old, so the held fighter sees them coming.

### Karate's lunge

A lunge punch runs at the opponent from far away, hits once, and slides straight back out of reach. If it misses, the fighter is left open.

A karate fighter's perfect block leaves the opponent stunned on the ground, open to a ground move.

### Capoeira's momentum

A capoeira fighter never stands still, and its spinning moves lead into each other: the low spin, handstand kick, crescent kick, compass kick, cartwheel and flip kick.

- Each spin that follows a **different** one comes out sooner and hits 15% harder, up to three times. Rings around the feet show how many.
- Repeating the same spin starts over. So does getting hit, getting grabbed, blocking, or waiting longer than `0.65` seconds.
- The low spin and compass kick duck under high attacks.
- The cartwheel goes straight past the opponent and comes out behind them. Attacks go through the fighter for the first `0.17` seconds.

### Kung fu's flow

The style is Hung Gar, a southern Chinese style known for deep stances and its tiger and crane moves. The hands never stop circling, and every strike runs into the next.

- Each kung fu strike that follows a **different** one comes out sooner and hits 15% harder, up to three times. It works like capoeira's momentum, but the punches count too. Rings around the feet show how many.
- Pressing the same spot again plays a second move that carries on from the first:

| First | Again |
| :--- | :--- |
| Bow stance punch | Double tiger palms |
| Crane beak | Crane wing |
| Tiger claw or long-arm hammer | Windmill fist |
| Cannon fist | Long-arm hammer |
| No-shadow kick | Iron broom |

- The stance sinks as the moves flow. From the third move in a row the fighter is rooted, and small cracks beside the feet show it. A rooted fighter is pushed back half as far, and hits under `8` damage still hurt but can't stop its strikes. Heavier hits, shoves, pulls and knockdowns can.
- Getting hit out of a strike, getting grabbed, or waiting longer than `0.65` seconds ends the flow. Blocking doesn't.
- Its arms are hard as iron. Punching its block numbs the arm that threw the punch.
- There are no high kicks from the ground. The top of the kick side swings the long-arm hammer instead.

### Muay Thai's shin kicks

These swing the whole leg through the target. A block still lets 30% of the damage through, instead of 10%.

### Taekwondo's raised leg

After a cut kick, quick kick or quick high kick, the front foot stays up for `380` ms.

- Pressing the same spot again plays the next height: low, middle, high, then low again.
- Pressing another kick spot plays that kick, so a quick kick can lead straight into a spinning one.
- The foot comes down after `4` quick kicks in a row.

### Off balance

Taekwondo's arm pull drags the opponent forward. Its turning push, and spinning them around from a hold, turn them half around. Until they recover, about half a second later, they can't act and the next hit does 25% more damage.

## How strikes work

- **Touch**: the right stick has punches on its left half (the hit side) and kicks on its right half.
- **Startup** is the time between the press and the first moment the move can hit.
- **Height** decides what stops the move:

| Height | Standing block | Crouching block | Crouching, without blocking |
| :--- | :--- | :--- | :--- |
| High | Stops it | Ducks under it | Ducks under it |
| Mid | Stops it | Stops it | Gets hit |
| Low | Stops it | Stops it | Gets hit |

A block stops every strike until the guard wears out. See [How long a block lasts](#how-long-a-block-lasts).

- A press made during another move is remembered and plays next. Moves marked "chains early" let a different move follow sooner.
- Strikes fill the opponent's stun meter. A full meter leaves them dizzy for `1.1` seconds. A fighter who knows no throw yet pulls a dizzy opponent to the ground by grabbing them.
- A **limp** slows walking and weakens kicks for `4.2` seconds, or longer from a Muay Thai fighter. A **numb arm** weakens punches for `3.6` seconds.

## Punches

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Jab | `jab` | Hit side, straight | `J` | Mid | 6 | 52 ms | Fastest straight punch. Chains into a cross. |
| Cross | `cross` | Straight again, right after a jab | `J` after a jab | Mid | 9 | 72 ms | Reaches further than the jab. |
| Hook | `hook` | Hit side, above the elbow | `U` | High | 10 | 74 ms | Misses a crouching opponent. |
| Elbow | `elbow` | Hit side, just above straight | `Y` | Mid | 12 | 45 ms | Hits as hard as the uppercut, and very fast, with short reach. Chains early. |
| Uppercut | `uppercut` | Hit side, top | `W`+`J` | High | 12 | 78 ms | Launches the opponent and numbs their arm. |
| Rising elbow | `rising_elbow` | Muay Thai: hit side, top | `W`+`J` | High | 12 | 62 ms | Quicker than an uppercut, with shorter reach. Fills the stun meter quickly. |
| Slicing elbow | `slicing_elbow` | Muay Thai: hit side, above the elbow | `U` | High | 10 | 56 ms | Cuts across the face. Short reach. |
| Chopping elbow | `chopping_elbow` | Muay Thai: hit side, just above straight | `Y` | Mid | 14 | 104 ms | Slow, but fills the stun meter quickly. |
| Body shot | `body_shot` | Hit side, below straight | `S`+`J` | Mid | 8 | 64 ms | Ducks under high attacks. Chains early. |
| Lunge punch | `lunge_punch` | Karate: hit side, straight | `J` | Mid | 8 | 84 ms | Runs in from far away, then slides back out. |
| Reverse punch | `reverse_punch` | Karate: hit side, below straight | `S`+`J` | Mid | 14 | 92 ms | A heavy punch to the body. |
| Knife hand | `knife_hand` | Karate: hit side, above the elbow | `U` | High | 10 | 62 ms | A chop to the neck that fills the stun meter quickly. Chains early. |
| Double punch | `double_punch` | Karate: hit side, top | `W`+`J` | High | 14 | 104 ms | Both fists at once, to the head and body. |
| Spinning backhand | `spinning_backhand` | Karate: hit side, just above straight | `Y` | Mid | 11 | 96 ms | A full turn into the back of the fist. |
| Open-hand slap | `open_slap` | Capoeira: hit side, above the elbow | `U` | High | 8 | 56 ms | A quick swing from the hip. Chains early. |
| Ear clap | `ear_clap` | Capoeira: hit side, top | `W`+`J` | High | 11 | 88 ms | Both palms on the ears. Fills the stun meter quickly. |
| Diving headbutt | `diving_headbutt` | Capoeira: hit side, straight | `J` | Mid | 11 | 84 ms | Drives in a long way and knocks them back. |
| Bow stance punch | `bow_punch` | Kung Fu: hit side, straight | `J` | Mid | 8 | 86 ms | A long step into a deep stance. Pushes well back. Chains early. |
| Cannon fist | `cannon_fist` | Kung Fu: hit side, top | `W`+`J` | High | 10 | 98 ms | Swings up from the floor and launches them. |
| Tiger claw | `tiger_claw` | Kung Fu: hit side, above the elbow | `U` | High | 7 | 74 ms | Rakes the face and dazes them, so they recover more slowly. Chains early. |
| Crane beak | `crane_beak` | Kung Fu: hit side, just above straight | `Y` | Mid | 5 | 50 ms | The style's quick strike. Chains early. |
| Double tiger palms | `tiger_palms` | Kung Fu: hit side, below straight | `S`+`J` | Mid | 10 | 94 ms | Throws them far back, even through a block. |
| Stamping fist | `low_hammer` | Kung Fu: hit side, bottom | `Ctrl`+`J` | Low | 7 | 80 ms | Drops onto the leg. Ducks under high attacks. Chains early. |
| Long-arm hammer | `long_hammer` | Kung Fu: kick side, top, or between high and straight | `W`+`K` or `O` | High | 10 | 110 ms | The arm wheels over the top. Hurts through a block. Chains early. |
| Crane wing | `crane_wing` | Kung Fu: crane beak again | `Y`, `Y` | Mid | 7 | 68 ms | A full turn that opens one arm out like a wing. Chains early. |
| Windmill fist | `windmill_fist` | Kung Fu: tiger claw or long-arm hammer again | `U`, `U` | High | 9 | 82 ms | The other arm carries on the circle. Chains early. |
| Low hit | `low_punch` | Hit side, bottom, or straight while crouching | `Ctrl`+`J` | Low | 7 | 56 ms | Ducks under high attacks. Chains early. |

## Boxing

Boxing is a mode, not a style in the picker. Both fighters wear gloves, and the only attacks are punches. The left half of the stick is the quick lead hand, and the right half is the power hand.

| Press | Punch |
| :--- | :--- |
| Hit side, top to bottom | Uppercut, lead hook, jab, body jab, liver shot |
| Straight again, right after a jab | Cross |
| Kick side, top to bottom | Overhand, hook, cross, body shot, liver shot |
| Auto combo | Jab, cross, liver shot, lead hook, uppercut |

- Jumping, rolling and sliding all become a **slip**, as does pulling the left stick back while blocking: a short lean that punches go through. It uses the same stamina as a dodge, and leaves the fighter close enough to counter.
- Grabs do nothing.
- A block stops every punch, including the liver shot, until the guard wears out.
- A perfect block doesn't take anyone down here. It pulls the puncher off balance, open to a counter for about half a second (`boxingOpenMs`).
- Punches lift the opponent half as high as in the other modes.

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Lead hook | `lead_hook` | Hit side, above the elbow | `U` | High | 8 | 62 ms | Quicker and lighter than the hook. Chains early. |
| Overhand | `overhand` | Kick side, top | `W`+`K` | High | 14 | 118 ms | Loops over the top. Slow, and fills the stun meter quickly. |
| Body jab | `body_jab` | Hit side, below straight | `S`+`J` | Mid | 6 | 58 ms | Ducks under high attacks. Chains early. |
| Liver shot | `liver_shot` | The bottom of either side | `Ctrl`+`J` or `Ctrl`+`K` | Low | 9 | 84 ms | Ducks under high attacks. |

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
| High shin kick | `shin_high` | Muay Thai: kick side, top, or between high and straight | `W`+`K` or `O` | High | 17 | 124 ms | One of the two strongest strikes. Numbs the arm. Hurts through a block. |
| Rib shin kick | `shin_body` | Muay Thai: kick side, below straight | None | Mid | 14 | 108 ms | Hurts through a block. |
| Low shin kick | `shin_low` | Muay Thai: kick side, near the bottom | `M` or `N` | Low | 10 | 92 ms | Causes a long limp. Hurts through a block. |
| Quick kick | `quick_kick` | Taekwondo: kick side, straight | `K` | Mid | 7 | 50 ms | The front foot stays up afterwards. Chains early. |
| Quick high kick | `quick_high_kick` | Taekwondo: the same spot again after a quick kick | `K` after a quick kick | High | 8 | 56 ms | The front foot stays up afterwards. Chains early. |
| High kick | `high_kick` | Kick side, top | `W`+`K` | High | 12 | 88 ms | Numbs the arm. |
| Spinning hook kick | `hook_kick` | Taekwondo: kick side, top. Street Fighting and Karate: hit, then kick, both high | `W`+`K` | High | 16 | 122 ms | Fills the stun meter quickly. |
| Back kick | `back_kick` | Taekwondo: kick side, below straight. Muay Thai, Karate and Kung Fu: hit, then kick, both middle | None | Mid | 15 | 104 ms | Pushes them far back. |
| Roundhouse kick | `roundhouse_kick` | Karate: kick side, top, or between high and straight | `W`+`K` or `O` | High | 15 | 106 ms | Pushes the opponent well back and numbs the arm. |
| Axe kick | `axe_kick` | Taekwondo: kick side, between high and straight | `O` | High | 15 | 124 ms | The heel drops from above, so it reaches jumping opponents. Slow, but fills the stun meter quickly. |
| Higher kick | `higher_kick` | Kick side, between high and straight | `O` | High | 14 | 102 ms | Reaches jumping opponents. Numbs the arm. |
| Lower kick | `lower_kick` | Kick side, below straight | None | Mid | 9 | 70 ms | Hits the ribs. Chains early. |
| Snap kick | `snap_kick` | Karate: kick side, straight | `K` | Mid | 9 | 58 ms | Quick, and back on the ground fast. Chains early. |
| Side kick | `side_kick` | Karate: kick side, below straight | None | Mid | 13 | 92 ms | Long, and pushes well back. |
| Cut kick | `cut_kick` | Taekwondo: kick side, near the bottom, or hit side, bottom | `M`, `N` or `Ctrl`+`J` | Low | 6 | 50 ms | Stops someone stepping in. The front foot stays up afterwards. Chains early. |
| Foot sweep | `foot_sweep` | Karate: kick side, near the bottom | `M` or `N` | Low | 7 | 98 ms | Knocks them down, stunned for up to `1` second. Grab next to them to finish them on the ground. |
| Handstand kick | `handstand_kick` | Capoeira: kick side, straight | `K` | Mid | 10 | 78 ms | Upside down on one hand. Chains early. |
| Crescent kick | `crescent_kick` | Capoeira: kick side, top | `W`+`K` | High | 12 | 96 ms | A full turn on one foot. Chains early. |
| Compass kick | `compass_kick` | Capoeira: kick side, between high and straight | `O` | High | 14 | 132 ms | Hands on the floor while the heel wheels over the top. Ducks under high attacks. |
| Cartwheel | `cartwheel` | Capoeira: hit side, below straight | `S`+`J` | Mid | 10 | 90 ms | Goes through attacks and out the other side. |
| Low spin | `low_spin` | Capoeira: kick side, near the bottom, or hit side, bottom | `M` or `Ctrl`+`J` | Low | 7 | 70 ms | Causes a limp. Ducks under high attacks. Chains early. |
| Scissor takedown | `scissor_takedown` | Capoeira: kick side, bottom | `N` | Low | 11 | 126 ms | Knocks them down, stunned for up to `1` second. Slow to get up from. |
| No-shadow kick | `shadow_kick` | Kung Fu: kick side, near the bottom | `M` | Low | 6 | 58 ms | The hands flash high to hide it. Causes a limp. Chains early. |
| Tiger tail kick | `tiger_tail` | Kung Fu: kick side, below straight | None | Mid | 12 | 106 ms | Both hands on the floor, heel out behind. Very long reach. |
| Iron broom | `iron_broom` | Kung Fu: no-shadow kick again, or hit, then kick, both low | `M`, `M` | Low | 7 | 90 ms | Drops down and sweeps the leg all the way round. Knocks them down. Ducks under high attacks. |
| Donkey kick | `donkey_kick` | Street Fighting and Capoeira: hit, then kick, both middle | `J`, `K` | Mid | 16 | 118 ms | Hands on the floor, both heels out behind. Pushes back further than any other kick. Slow to recover. |
| Jumping back kick | `jump_back_kick` | Taekwondo: hit, then kick, both middle | `J`, `K` | Mid | 16 | 112 ms | Hops in with a turn. Long reach. |
| Wheel kick | `wheel_kick` | Muay Thai, Capoeira and Kung Fu: hit, then kick, both high | `W`+`J`, `W`+`K` | High | 15 | 116 ms | The straight leg wheels over the top. Fills the stun meter quickly. |
| Spinning axe kick | `spin_axe_kick` | Taekwondo: hit, then kick, both high | `W`+`J`, `W`+`K` | High | 17 | 128 ms | Turns, then the heel drops from above. Fills the stun meter quickly. |
| Spinning sweep | `spin_sweep` | Street Fighting, Karate and Capoeira: hit, then kick, both low | `S`+`J`, `S`+`K` | Low | 10 | 98 ms | Knocks them down. Ducks under high attacks. |
| Spinning low kick | `spin_low_kick` | Muay Thai and Taekwondo: hit, then kick, both low | `S`+`J`, `S`+`K` | Low | 12 | 102 ms | A full turn into the thigh. Causes a limp. |
| Leg kick | `leg_kick` | Kick side, near the bottom | `M` | Low | 8 | 64 ms | Causes a limp. Chains early. |
| Sweep | `low_sweep` | Straight, lower or leg kick while crouching | `S`+`K` or `Ctrl`+`K` | Low | 10 | 88 ms | Knocks down and causes a limp. Ducks under high attacks. |
| Stomp | `stomp` | Kick side, bottom | `N` | Low | 9 | 54 ms | Short reach, but fills the stun meter quickly. Chains early. |

## Air and sliding attacks

| Move | Code name | Touch | Keyboard | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- |
| Hammer fist | `hammer_fist` | Hit side, high, in the air | `W`+`J` in the air | Mid | 13 | 150 ms | Both fists come down on the head. |
| Flying elbow | `flying_elbow` | Muay Thai: hit side, high, in the air | `W`+`J` in the air | Mid | 15 | 140 ms | The elbow comes down on the head. Short reach. |
| Flying punch | `air_punch` | Hit side, middle, in the air | `J` in the air | Mid | 9 | 50 ms | The quickest air attack. |
| Diving punch | `dive_punch` | Hit side, low, in the air | `S`+`J` in the air | Low | 10 | 85 ms | Dives at the legs. Causes a limp. |
| Flying spin kick | `flying_spin_kick` | Kick side, high, in the air | `W`+`K` in the air | Mid | 14 | 115 ms | A full turn with a long reach. |
| Flip kick | `flip_kick` | Capoeira: kick side, high, in the air | `W`+`K` in the air | Mid | 15 | 95 ms | A backflip that kicks on the way over. |
| Butterfly kick | `butterfly_kick` | Kung Fu: kick side, high, in the air | `W`+`K` in the air | Mid | 13 | 100 ms | Flies flat while both legs wheel over. |
| Tornado kick | `tornado_kick` | Taekwondo: kick side, high, in the air | `W`+`K` in the air | Mid | 14 | 112 ms | A full turn that flies a long way forward. |
| Flying kick | `air_kick` | Kick side, middle, in the air | `K` in the air | Mid | 12 | 58 ms | Straight out, with a long reach. |
| Flying knee | `flying_knee` | Muay Thai: kick side, middle, in the air | `K` in the air | Mid | 14 | 55 ms | Short reach, hard hit. |
| Heel drop | `heel_drop` | Kick side, low, in the air | `S`+`K` in the air | Mid | 16 | 165 ms | Goes up, then the heel comes down on them. The slowest and strongest air attack. |
| Slide | `slide_attack` | Left stick down and forward | `S`+`A`/`D`, toward the opponent | Low | 10 | 65 ms | Knocks down and causes a limp. Ducks under high attacks. |

## Surprise strikes

Sometimes a standing strike comes out as a flashier one from the same style. There is no button for these. They are a little slower and hit harder.

| Move | Code name | Style | Replaces | Chance | Height | Damage | Startup | Notes |
| :--- | :--- | :--- | :--- | ---: | :--- | ---: | ---: | :--- |
| Spinning elbow | `spinning_elbow` | Muay Thai | Jab, cross, chopping elbow | 12% | Mid | 12 | 82 ms | Only when the opponent is within `64` pixels. |
| Double round kick | `double_round_kick` | Taekwondo | Quick kick | 8% | Mid | 2 × 8 | 80 ms | One kick with each leg. |

- Computer opponents get them as often as the player does.
- Change the chances in each style's `surprises` in `src/data/styles.ts`.

## Grapples

A grab works up close and beats blocking. It misses an opponent who is jumping, dodging, knocked down, in the middle of an auto combo or already striking. [Holding an opponent](#holding-an-opponent) shows which style has which move.

Tap or hold the right stick's center to grab, or press `G`. While holding, use the hit side or kick side, or `J` or `K`, with `W` for high and `S` for low.

| Move | Code name | Press while holding | Damage | Effect |
| :--- | :--- | :--- | ---: | :--- |
| Headbutt | `headbutt` | Hit side, high | 9 | Keeps hold. |
| Palm strike | `palm_strike` | Hit side, high | 8 | Keeps hold. |
| Elbow | `clinch_elbow` | Hit side, high | 6 | Keeps hold. Quick. |
| Spin around | `spin_pull` | Hit side, high | 4 | Turns them around, off balance. |
| Gut punch | `gut_punch` | Hit side, middle | 6 | Keeps hold. Quick. |
| Elbow spike | `elbow_spike` | Hit side, middle | 9 | Keeps hold. The elbow drops from above. |
| Shove away | `shove` | Hit side, middle | 4 | Pushes them back into kicking range. |
| Suplex | `suplex` | Hit side, low | 20 | Hugs the waist and arches over backward. Both land on their backs, and the opponent lies stunned for up to `2` seconds. |
| Pull and trip | `pull_trip` | Hit side, low | 20 | Yanks them over an outstretched leg, onto their face. They lie stunned for up to `2` seconds. |
| Hip throw | `hip_throw` | Hit side, low | 20 | Turns around and rolls them across the hip. They lie stunned for up to `2` seconds. |
| Leg throw | `leg_throw` | Hit side, low | 18 | Drops onto the hands, hooks the neck with both legs and drags them over. They lie stunned for up to `2` seconds. |
| Wrist throw | `wrist_throw` | Hit side, low | 14 | Twists the wrist until they flip over it. They lie stunned for up to `1.7` seconds. |
| Dump | `clinch_dump` | Hit side, low | 14 | Turns them off their feet, then they lie stunned for up to `1.7` seconds. |
| Big knee | `knee` | Kick side, high | 14 | Knocks them well back. |
| Knee to the face | `face_knee` | Kick side, high | 11 | Keeps hold. Slower than the other knee. |
| Chin kick | `chin_kick` | Kick side, high | 13 | Knocks them back. |
| Knee | `clinch_knee` | Kick side, middle | 8 | Keeps hold. |
| Trip | `trip` | Kick side, low | 10 | Puts them down, stunned for up to `1.3` seconds. |
| Roll throw | `roll_throw` | Kick side, low | 18 | Throws them behind you, then they lie stunned for up to `2` seconds. |

These come from a grab next to an opponent who is lying stunned. Each grab picks one of three at random: the head smash, the stomp, or the style's own move.

| Move | Code name | Style | Damage | Effect |
| :--- | :--- | :--- | ---: | :--- |
| Ground and pound | `ground_pound` | Every style except Karate and Kung Fu | 4 × 5 | Four punches from on top. |
| Punch down | `down_punch` | Karate and Kung Fu | 17 | One big punch. |
| Head smash | `head_smash` | Every style | 3 × 7 | Lifts their head and slams it into the ground three times. |
| Stomp on them | `ground_stomp` | Every style | 18 | Walks up and stomps on their chest, from either side. |

Computer opponents use all of these, and break out of holds.

## Defense

| Move | Touch | Keyboard | What it does |
| :--- | :--- | :--- | :--- |
| Block | Hold the right stick down | Hold `L` | Stops 90% of the damage from any strike, until the guard weakens. Grabs still get through. |
| Perfect block | Block as the attack is being thrown | The same, with `L` | No damage. Grabs the leg or arm and takes the attacker to the ground, or only off balance in Boxing. Computer opponents can't do this. |
| Auto-guard | Automatic | Automatic | Each point of Intuition adds a 4.5% chance to block while standing or walking. Stops 70% of the damage. |
| Dodge | Hold the right stick down to block, then push the left stick back | Hold `L`, then press back. Or tap `L` | A quick step that attacks pass through. |
| Slip | The same, in Street Fighting, Muay Thai, Karate, Capoeira and Boxing | The same | Takes the place of the dodge. A short lean that attacks pass through, which stays close enough to hit back. |
| Roll | Left stick down and back | `S`+`A`/`D`, away from the opponent | Rolls away. Attacks pass through for most of it. |
| Backflip | Left stick up and back | `Space` while moving away | Flips away. Attacks pass through at the start. An air attack can follow. |
| Crouch | Left stick down | `S` or `Ctrl` | Ducks under high attacks. |

### How long a block lasts

Each fighter has a guard of `100`. Every blocked hit takes off `6` plus the hit's damage, so it holds against about eight jabs or five heavy kicks in a row. The arc in front of the block shows how much is left.

- Below `50`, the arc turns red and more damage gets through, rising from 10% to 30%.
- At zero the guard breaks. The fighter is wide open for `0.7` seconds, then can block again with a guard of `40`.
- After `0.9` seconds without blocking a hit, it comes back at `26` per second, or `10` while still holding the block. Endurance speeds this up.
- A perfect block doesn't wear it down, and neither does auto-guard.
- The numbers are first guesses, set in `GUARD` in `src/data/gameDesign.ts`.

### How a block looks

The guard changes shape to meet what is coming. It only affects the drawing, and is set in `src/data/guards.ts`.

| Against | Standing block |
| :--- | :--- |
| High punches | Both forearms up in front of the face |
| High kicks | A forearm beside the head, leaning away |
| Body punches and elbows | Elbows tucked in over the ribs |
| Body kicks | The front knee comes up to meet the elbow |
| Knees | Both palms push down, hips pulled back |
| Attacks from above | Arms crossed overhead |
| Low punches | The front arm sweeps down |
| Low kicks | The front shin lifts to check the kick |
| Sweeps, slides and stomps | The front foot lifts out of the way |

A crouching block meets low attacks with the front forearm, and attacks from above with crossed arms.

### Perfect blocks and takedowns

A block that is already up when the attack starts is just a block. Pressing block as the attack is being thrown turns it into a takedown:

| Move | Code name | Against | Damage | Effect |
| :--- | :--- | :--- | ---: | :--- |
| Catch throw | `catch_throw` | Kicks and knees | 10 | Grabs the leg and flips them over backward. |
| Pull down | `arm_drag` | Punches, elbows and pushes | 10 | Grabs the arm and pulls them down over it. |

- The press counts from the start of the swing, or from `150` ms before the hit if that is longer. For attacks that travel a long way it counts for at most `400` ms before the hit.
- It works on every strike, including sweeps, air attacks and the first hit of an auto combo.
- Pressing block again within `0.4` seconds gives an ordinary block, so tapping it over and over doesn't work.
- Computer opponents can't time a block. Instead they sometimes catch a kick by luck: 5% of blocked kicks, 2% for capoeira, 8% for karate, or 15% for Muay Thai. That works on most high and body kicks, and is set by each style's `kickCatchChance` in `src/data/styles.ts`.
- The timing is set in `PERFECT_BLOCK` in `src/data/gameDesign.ts`.

## Auto combos

Holding the right stick up, or pressing `I`, plays a whole combo from the fighter's style. It costs `100` Combat Points or a stored Special Charge.

| Style | Moves | Damage |
| :--- | :--- | ---: |
| Street Fighting | Jab, cross, hook, haymaker | 6 + 9 + 10 + 14 |
| Muay Thai | Jab, cross, slicing elbow, low shin kick | 6 + 9 + 10 + 12 |
| Taekwondo | Quick kick, quick high kick, cut kick, tornado kick | 7 + 8 + 6 + 16 |
| Karate | Lunge punch, knife hand, snap kick, reverse punch | 8 + 10 + 9 + 12 |
| Capoeira | Handstand kick, low spin, crescent kick, compass kick | 8 + 6 + 10 + 13 |
| Kung Fu | Crane beak, crane wing, tiger claw, double tiger palms | 5 + 7 + 7 + 15 |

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
- What each choice does in a hold and in the air: `grapples` and `strikes` in `src/data/styles.ts`
- Grapples and the catch throw: `HOLD` and `GRAPPLE_MOVES` in `src/data/gameDesign.ts`, and `src/sim/GrappleSystem.ts`
- Where each throw lands and how high it goes: `src/sim/throwPaths.ts`
- How each move is drawn: `src/entities/StickFighter.ts`

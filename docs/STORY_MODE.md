# Story mode (coming soon)

**This is an older plan.** The levels, points, Skill and style choices were since decided differently and built (see [Levels](GAME_DESIGN.md#12-levels-points-power-and-ranks)). The story, stages, rival and MMA aren't built. What the game does today is in [Game design](GAME_DESIGN.md).

Story mode is a journey: you start out fighting in the schoolyard, rise to world champion, lose it all, and fight your way back.

## Game modes

- **Story**: the default mode, described here.
- **1v1 against friends**: a separate online mode, for later. A basic version already exists (see [Online 1v1](GAME_DESIGN.md#113-online-1v1)).
- **Horde**: stays as it is.

## Levels and stages

- The story is split into levels, and each level has three stages.
- Level 1 is the street fighter level. Its stages are the **schoolyard** (today's background), an **urban street**, and an **underground cage match**.
- Winning a certain number of fights moves you to the next stage, and clearing the third stage moves you to the next level.
- Every other level has a fourth stage, against [the rival](#the-rival).

## Opponents

- Opponents get stronger as the levels go up. Their strength does **not** depend on yours.
- An opponent can be far more skilled than you in a fighting style and beat you badly, so how you balance your points matters.
- Some fights are ambushes, where several enemies attack at once. This is an occasional event, not Horde.
- A 1v1 against another player can have ambushes too: one or two computer fighters join in to make it a little unfair.

## Combat Points and Skill

- Combat Points become much harder to earn. Today it is easy to max everything out.
- You choose where they go: Speed, Strength, Endurance, Intuition, or a new fifth stat, **Skill**.
- Skill belongs to one fighting style, so each style has its own. It takes much longer to fill than the other stats.
- Raising a style's Skill unlocks more of its moves.

## Unlocking fighting styles

1. You start with Street Fighting only, at low Skill.
2. At 50% Skill in Street Fighting, you can unlock a second style of your choice. It starts at low Skill.
3. At 50% in that style you can unlock a third, and so on. Each new style needs 50% in the one before it.

You can switch between unlocked styles, and go back to an earlier one to finish maxing it out. Unlocking styles is separate from moving through levels, so you could know several before leaving level 1.

This changes today's game, where all six styles are open from the start.

## MMA

- MMA opens once you have unlocked three styles. None of them has to be maxed out, and the third doesn't need to reach 50%.
- It mixes moves from your styles. The more moves you have unlocked, the more it has to work with.
- MMA has no Skill of its own to fill. Its level comes from your Skill in each style.
- **Later idea**: a builder where you make your own MMA style from all the moves you have learned.

## The story

1. **The rise**: from the schoolyard to underground fights, then professional fights, up through the ranks to world champion.
2. **The fall**: something happens at the top, and you drop back down the ranks. Opponents are lower ranked, but many fights are unfair, with two or three against you at once.
3. **Redemption**: you climb back to the professional level and beat the rival in the final.

### The rival

One named character keeps coming back. You meet him in the fourth stage of every other level, and each of those fights opens with a short conversation.

- **First meeting**: he is known as a high-level fighter, and gives you a friendly challenge. He wins easily.
- **Until the champion level**: he wins every time.
- **Champion level**: you can beat him for the first time, if you have built your fighter well.
  - If he wins, you fight three matches to earn another try.
  - If you win, a cutscene shows him causing your fall.
- **The final**: you beat him, which completes the redemption.

## Still to decide

The suggestions are starting points from Claude. Stefan has not agreed to them.

| Question | Suggestion |
| :--- | :--- |
| How many levels are there, and where do they take place after level 1? | Seven, laid out below |
| What is the rival's name? | Ace |
| What does he do to cause the fall? | He frames you for cheating. You are banned and lose the belt, and he takes the title |
| What affects your fighter during the fall? Stefan described it as "something that's kind of buffing you" | If that means a handicap: an injury that lowers Strength and Endurance until you win them back. If it means a boost: anger that kicks in when outnumbered |
| Can you go back to earlier levels? | Yes, for practice, with few points and no progress |
| What sets off an ambush? | The place: streets and underground, never official fights. The last fight of a street stage always has one |
| In a player 1v1, who do the extra fighters attack? | Both players |
| How many wins does each stage need? | None yet. Ten was an early example, and felt too fixed |
| Do you get anything for losing to the rival when you can't win? | Bonus Combat Points for lasting longer or hurting him more |
| What happens if you lose the final? | You can retry until you win |
| Do your stats count against friends online? | Bring your styles and moves, but even out Strength and Endurance |

### Suggested levels

| Level | Where | Fourth stage |
| :--- | :--- | :--- |
| 1 | Schoolyard, streets, underground cage (decided) | The rival's friendly challenge |
| 2 | Local gyms | |
| 3 | Regional professional fights | He beats you again, and is less friendly |
| 4 | National contender | |
| 5 | Champion | The first time you can beat him |
| 6 | The fall, back to the streets | |
| 7 | Redemption | The final |

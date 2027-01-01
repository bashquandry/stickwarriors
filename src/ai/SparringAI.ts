import { GRAPPLE_MOVES } from '../data/gameDesign';
import type { AimSpot, InputState, RightStickSector } from '../types';
import { STYLES, type AiOption, type AiPlan, type GroundSlot } from '../data/styles';
import type { Fighter } from '../sim/Fighter';
import { ATTACK_SPECS } from '../sim/attackSpecs';
import { neutralInput } from '../sim/input';

export type SparringMode = 'ai_brawler' | 'active_guard' | 'dummy';

type FootsiePhase = 'engage' | 'skirmish' | 'retreat' | 'breather';

/** How much longer a fighter with no skill would wait between attacks. (GUESSED) */
const LOW_SKILL_COOLDOWN = 1.2;
/** Below this skill, it only throws single strikes. */
const CHAIN_SKILL = 0.5;
/** How often it presses in a hold, held and holding. (GUESSED) */
const STRUGGLES_PER_SEC = 4;
const HOLD_PRESSES_PER_SEC = 5;
/** How often it goes for an opponent lying stunned at its feet. (GUESSED) */
const FOLLOW_DOWN_PER_SEC = 1.2;

/** Where to press for each choice in a hold or in the air. */
const HOLD_SPOTS: readonly (readonly [AimSpot, RightStickSector])[] = [
  ['hit_high', 'hook'],
  ['hit_mid', 'straight_punch'],
  ['hit_low', 'body_shot'],
  ['kick_high', 'high_kick'],
  ['kick_mid', 'straight_kick'],
  ['kick_low', 'leg_kick'],
];

/** A difference in height this big puts most moves out of reach. */
const CLIMB_PX = 26;
/** How far away a jump can start and still land beside them. */
const CLIMB_REACH_PX = 215;
const CLIMB_PAUSE_MS = 900;

export class SparringAI {
  private mode: SparringMode;

  private phase: FootsiePhase = 'engage';
  private phaseTimerMs = 1500;
  private desiredSpacing = 92;

  private attackCooldownMs = 450;
  private specialDecisionTimerMs = 380;
  private comboFollowupMs = 0;
  /** Strikes still to come after the one just thrown. */
  private followUps: readonly GroundSlot[] = [];
  private plan: AiPlan = STYLES.street.ai;

  private guardHoldMs = 0;
  private guardCrouch = false;

  private opponentWasAttacking = false;
  private pendingReactionDelayMs = -1;
  private pendingReactionType: 'none' | 'block' | 'dodge' = 'none';

  private weaveClockSec = 0;

  private lastSelfX = Number.NaN;
  private lastAdvanceDir = 0;
  private blockedAdvanceMs = 0;
  private obstacleJumpCooldownMs = 0;

  private readonly random: () => number;
  private readonly skill: number;
  private isWaiting = false;

  /**
   * @param skill How well it fights. 1 is the Arena rival. Lower attacks, defends, chains and
   * uses Specials less often.
   */
  constructor(
    mode: SparringMode = 'ai_brawler',
    random: () => number = Math.random,
    skill = 1,
  ) {
    this.mode = mode;
    this.random = random;
    this.skill = skill;
  }

  /** While waiting for its turn, it keeps its distance and only defends itself. */
  public setWaiting(isWaiting: boolean): void {
    if (this.isWaiting && !isWaiting) {
      this.phase = 'engage';
      this.phaseTimerMs = 1500;
      this.desiredSpacing = 82;
    }
    this.isWaiting = isWaiting;
  }

  public setMode(mode: SparringMode): void {
    this.mode = mode;
    this.resetTimers();
  }

  public getMode(): SparringMode {
    return this.mode;
  }

  public computeInput(dtSec: number, self: Fighter, opponent: Fighter): InputState {
    const input = neutralInput();

    if (
      this.mode === 'dummy' ||
      self.action === 'ko' ||
      self.action === 'victory' ||
      opponent.action === 'ko'
    ) {
      this.lastSelfX = self.x;
      this.lastAdvanceDir = 0;
      this.blockedAdvanceMs = 0;
      return input;
    }

    const dt = Math.max(0, Math.min(dtSec, 0.06));
    const dtMs = dt * 1000;

    if (this.mode === 'active_guard') {
      return this.computeActiveGuardInput(input, self, opponent);
    }

    if (this.isWaiting) {
      this.phase = 'breather';
      this.phaseTimerMs = 1000;
      this.followUps = [];
    }
    this.plan = self.styleSpec.ai;
    const cooldownBefore = this.attackCooldownMs;
    const result = this.computeBrawlerInput(input, dt, dtMs, self, opponent);
    if (this.attackCooldownMs > cooldownBefore) {
      this.attackCooldownMs *= 1 + (1 - this.skill) * LOW_SKILL_COOLDOWN;
    }
    this.lastSelfX = self.x;
    this.lastAdvanceDir = result.moveX;
    return result;
  }

  private computeActiveGuardInput(
    input: InputState,
    self: Fighter,
    opponent: Fighter,
  ): InputState {
    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const dirToOpponent = dx >= 0 ? 1 : -1;

    // Holds a block whenever the opponent comes close, so the player can practice grabbing it or wearing it down
    if (
      dist <= 155 ||
      ((opponent.action === 'attack' || opponent.action === 'special') && dist <= 210)
    ) {
      input.blockHeld = true;
      input.crouchHeld = false;
      input.moveX = 0;
      return input;
    }

    // Walk back into comfortable medium sparring distance if pushed far away
    if (dist > 250) {
      input.moveX = dirToOpponent * 0.72;
    }

    return input;
  }

  private computeBrawlerInput(
    input: InputState,
    dt: number,
    dtMs: number,
    self: Fighter,
    opponent: Fighter,
  ): InputState {
    this.weaveClockSec += dt;
    this.phaseTimerMs -= dtMs;
    this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dtMs);
    this.specialDecisionTimerMs = Math.max(0, this.specialDecisionTimerMs - dtMs);
    this.obstacleJumpCooldownMs = Math.max(0, this.obstacleJumpCooldownMs - dtMs);

    if (this.guardHoldMs > 0) {
      this.guardHoldMs = Math.max(0, this.guardHoldMs - dtMs);
    }

    if (self.action === 'grapple' || self.action === 'grabbed') {
      this.pressInGrapple(input, dt, self);
      return input;
    }

    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const dirToOpponent: 1 | -1 = dx >= 0 ? 1 : -1;

    // Detect if horizontal movement was blocked by a solid stage obstacle while advancing
    if (
      self.isGrounded &&
      (self.action === 'walk' || self.action === 'idle') &&
      this.lastAdvanceDir * dirToOpponent > 0.35 &&
      dist > 72 &&
      !Number.isNaN(this.lastSelfX)
    ) {
      const movedX = Math.abs(self.x - this.lastSelfX);
      if (movedX < Math.max(0.9, 55 * dt)) {
        this.blockedAdvanceMs += dtMs;
      } else {
        this.blockedAdvanceMs = Math.max(0, this.blockedAdvanceMs - dtMs * 2);
      }
    } else {
      this.blockedAdvanceMs = Math.max(0, this.blockedAdvanceMs - dtMs * 2);
    }

    // 1. Cycle footsies phases (engage -> skirmish -> retreat -> breather) to exercise 1v1 spacing & auto-zoom camera
    if (this.phaseTimerMs <= 0) {
      this.advanceFootsiePhase(dist);
    }

    // 2. Roll reactive defense (~35% chance) once per opponent attack onset with human-like ~85ms reaction delay
    const opponentAttackingNow =
      opponent.action === 'attack' || opponent.action === 'special';
    if (opponentAttackingNow && !this.opponentWasAttacking) {
      if (dist < 175 && this.random() < 0.35 * this.skill) {
        this.pendingReactionDelayMs = 65 + this.random() * 55;
        this.pendingReactionType =
          self.stamina >= 36 && this.random() < 0.36 ? 'dodge' : 'block';
      } else {
        this.pendingReactionDelayMs = -1;
        this.pendingReactionType = 'none';
      }
    }
    this.opponentWasAttacking = opponentAttackingNow;

    if (this.pendingReactionDelayMs >= 0) {
      this.pendingReactionDelayMs -= dtMs;
      if (this.pendingReactionDelayMs <= 0) {
        this.pendingReactionDelayMs = -1;
        if (this.pendingReactionType === 'dodge' && self.isGrounded && self.stamina >= 25) {
          input.moveX = -dirToOpponent;
          input.dodgeJustPressed = true;
          this.pendingReactionType = 'none';
          this.attackCooldownMs = Math.max(this.attackCooldownMs, 260);
          return input;
        }
        if (this.pendingReactionType === 'block') {
          this.guardHoldMs = 310 + this.random() * 170;
          this.guardCrouch = opponent.action === 'crouch' || this.random() < 0.28;
          this.pendingReactionType = 'none';
        }
      }
    }

    // Active reactive guard hold
    if (this.guardHoldMs > 0 && self.isGrounded) {
      input.blockHeld = true;
      input.crouchHeld = this.guardCrouch;
      input.aimY = this.guardCrouch ? 1 : 0;
      return input;
    }

    if (
      opponent.isFloored &&
      !this.isWaiting &&
      self.isGrounded &&
      dist <= 110 &&
      this.random() < dt * FOLLOW_DOWN_PER_SEC * this.skill
    ) {
      input.grabJustPressed = true;
      return input;
    }

    // 3. The rest of a string, such as a cross after a jab
    if (this.followUps.length > 0) {
      this.comboFollowupMs -= dtMs;
      if (this.comboFollowupMs <= 0) {
        const [strike, ...rest] = this.followUps;
        this.followUps = [];
        if (dist <= this.plan.midRangePx && self.isGrounded) {
          input.rightStickAttack = strike;
          this.planFollowUps(rest, strike, self);
          this.attackCooldownMs = 560 + this.random() * 340;
          return input;
        }
      }
    }

    // 4. Flying kick or knee when jumping toward opponent
    if (!self.isGrounded) {
      // Jumping over something isn't a turn to attack
      if (this.isWaiting) {
        return input;
      }
      input.moveX = dirToOpponent * 0.85;
      if (dist <= 118 && self.vy > -240 && this.attackCooldownMs <= 120) {
        input.rightStickAttack = HOLD_SPOTS[Math.floor(this.random() * HOLD_SPOTS.length)][1];
        this.attackCooldownMs = 620;
      }
      return input;
    }

    // Vault over blocking crate/obstacle if horizontal advance is stalled!
    if (this.blockedAdvanceMs >= 130 && this.obstacleJumpCooldownMs <= 0) {
      this.blockedAdvanceMs = 0;
      this.obstacleJumpCooldownMs = 620;
      input.moveX = dirToOpponent;
      input.jumpJustPressed = true;
      return input;
    }

    // Follow someone up onto a car or a bench, or down off it
    const climbPx = self.y - opponent.y;
    if (!this.isWaiting && opponent.isGrounded && Math.abs(climbPx) > CLIMB_PX) {
      input.moveX = dist > 20 ? dirToOpponent : self.facing;
      if (climbPx > 0 && dist < CLIMB_REACH_PX && this.obstacleJumpCooldownMs <= 0) {
        this.obstacleJumpCooldownMs = CLIMB_PAUSE_MS;
        input.jumpJustPressed = true;
      }
      if (climbPx < 0 || dist > this.plan.closeRangePx || input.jumpJustPressed) {
        return input;
      }
    }

    // 5. Footsies horizontal movement & occasional spacing dashes/jumps
    switch (this.phase) {
      case 'engage': {
        if (dist > this.desiredSpacing + 14) {
          input.moveX = dirToOpponent;
          // Occasional leap-in from mid-far distance for dynamic vertical camera & dropkicks
          if (dist > 185 && dist < 290 && this.attackCooldownMs <= 0 && this.random() < dt * 1.4) {
            input.jumpJustPressed = true;
            return input;
          }
        } else if (dist < this.desiredSpacing - 18) {
          input.moveX = -dirToOpponent * 0.65;
        }
        break;
      }

      case 'skirmish': {
        const weave = Math.sin(this.weaveClockSec * 4.4);
        const target = this.desiredSpacing + weave * 26;
        if (dist > target + 12) {
          input.moveX = dirToOpponent * 0.88;
        } else if (dist < target - 12) {
          input.moveX = -dirToOpponent * 0.82;
        }
        break;
      }

      case 'retreat': {
        if (dist < this.desiredSpacing) {
          input.moveX = -dirToOpponent;
          // Crisp backstep weave if right in opponent's face with plenty of stamina
          if (dist < 115 && self.stamina >= 55 && this.random() < dt * 2.2) {
            input.dodgeJustPressed = true;
            return input;
          }
        } else {
          // Hold wide spacing briefly, then re-engage
          input.moveX = Math.sin(this.weaveClockSec * 3.1) * 0.35;
        }
        break;
      }

      case 'breather': {
        // Readable mid-range opening so combat feels fair and rhythmic
        if (dist > 235) {
          input.moveX = dirToOpponent * 0.55;
        } else if (dist < 135) {
          input.moveX = -dirToOpponent * 0.55;
        }
        return input;
      }
    }

    // 6. Auto combo decision tick (~18% chance when ready & within 65..175px)
    if (
      this.attackCooldownMs <= 0 &&
      this.specialDecisionTimerMs <= 0 &&
      self.action !== 'attack' &&
      self.action !== 'special' &&
      this.phase !== 'retreat' &&
      self.canUseSpecial() &&
      dist <= 125
    ) {
      this.specialDecisionTimerMs = 420 + this.random() * 220;
      if (this.random() < 0.18 * this.skill) {
        input.specialJustPressed = true;
        this.attackCooldownMs = 760 + this.random() * 320;
        return input;
      }
    }

    // 7. Strikes and grapples from the style's plan
    if (
      this.attackCooldownMs <= 0 &&
      self.action !== 'attack' &&
      self.action !== 'special' &&
      this.phase !== 'retreat'
    ) {
      const opponentAirborne = !opponent.isGrounded && opponent.y < self.y - 45;
      const isOpponentBlocking = opponent.action === 'block';

      if (opponentAirborne && dist <= 96 && this.random() < 0.5) {
        input.rightStickAttack = this.plan.antiAir;
        this.attackCooldownMs = 680 + this.random() * 280;
        return input;
      }

      const { close, closeRangePx, mid, midRangePx, midChance } = this.plan;
      if (dist <= closeRangePx) {
        if (isOpponentBlocking && !self.styleSpec.fistsOnly && this.random() < 0.52) {
          // Only a grab gets past a block
          input.grabJustPressed = true;
          this.attackCooldownMs = 680 + this.random() * 320;
        } else {
          this.useOption(input, this.pick(close), self);
        }
        return input;
      }
      if (dist <= midRangePx && this.random() < midChance) {
        this.useOption(input, this.pick(mid), self);
        return input;
      }
    }

    return input;
  }

  /** Works a hold it has, or struggles out of a grapple it's caught in. */
  private pressInGrapple(input: InputState, dt: number, self: Fighter): void {
    if (self.action === 'grabbed') {
      input.punchJustPressed = this.random() < dt * STRUGGLES_PER_SEC * this.skill;
      return;
    }
    if (self.holdGrip === null || this.random() >= dt * HOLD_PRESSES_PER_SEC) {
      return;
    }
    // Hits while the grip is good, then ends with something before it runs out
    const wantsFinish = self.holdGrip < 0.7 && this.random() < 0.5;
    const wanted = HOLD_SPOTS.filter(
      ([spot]) => wantsFinish !== (GRAPPLE_MOVES[self.grappleFor(spot)].keepsHold === true),
    );
    // A beginner may have nothing to end a hold with
    const spots = wanted.length > 0 ? wanted : HOLD_SPOTS;
    input.rightStickAttack = spots[Math.floor(this.random() * spots.length)][1];
  }

  private pick(options: readonly AiOption[]): AiOption {
    const total = options.reduce((sum, { weight }) => sum + weight, 0);
    let left = this.random() * total;
    return options.find(({ weight }) => (left -= weight) < 0) ?? options[options.length - 1];
  }

  private useOption(input: InputState, option: AiOption, self: Fighter): void {
    this.attackCooldownMs = option.cooldownMs + this.random() * 320;
    if ('grab' in option) {
      input.grabJustPressed = true;
      return;
    }
    input.rightStickAttack = option.strike;
    input.crouchHeld = option.crouch ?? false;
    if (option.then && this.skill >= CHAIN_SKILL && this.random() < 0.62) {
      this.planFollowUps(option.then, option.strike, self);
    }
  }

  private planFollowUps(
    strikes: readonly GroundSlot[],
    current: GroundSlot,
    self: Fighter,
  ): void {
    this.followUps = strikes;
    const { startupMs, activeMs } = ATTACK_SPECS[self.strikeFor(current)];
    this.comboFollowupMs = startupMs + activeMs;
  }

  private advanceFootsiePhase(currentDist: number): void {
    const roll = this.random();

    if (this.phase === 'retreat' || this.phase === 'breather' || currentDist > 290) {
      this.phase = 'engage';
      this.desiredSpacing = this.plan.spacingPx + 74 + this.random() * 28;
      this.phaseTimerMs = 1350 + this.random() * 900;
      return;
    }

    if (this.phase === 'engage') {
      if (roll < 0.45) {
        this.phase = 'skirmish';
        this.desiredSpacing = this.plan.spacingPx + 92 + this.random() * 34;
        this.phaseTimerMs = 1100 + this.random() * 750;
      } else if (roll < 0.78) {
        // Back out wide to naturally showcase 1v1 auto-zoom camera breathing!
        this.phase = 'retreat';
        this.desiredSpacing = 275 + this.random() * 115;
        this.phaseTimerMs = 950 + this.random() * 550;
      } else {
        this.phase = 'breather';
        this.desiredSpacing = 175;
        this.phaseTimerMs = 620 + this.random() * 380;
      }
      return;
    }

    // From 'skirmish'
    if (roll < 0.52) {
      this.phase = 'retreat';
      this.desiredSpacing = 265 + this.random() * 120;
      this.phaseTimerMs = 900 + this.random() * 550;
    } else if (roll < 0.78) {
      this.phase = 'engage';
      this.desiredSpacing = this.plan.spacingPx + 72 + this.random() * 26;
      this.phaseTimerMs = 1200 + this.random() * 750;
    } else {
      this.phase = 'breather';
      this.desiredSpacing = 170;
      this.phaseTimerMs = 600 + this.random() * 360;
    }
  }

  private resetTimers(): void {
    this.phase = 'engage';
    this.phaseTimerMs = 1200;
    this.desiredSpacing = 90;
    this.attackCooldownMs = 350;
    this.specialDecisionTimerMs = 380;
    this.comboFollowupMs = 0;
    this.followUps = [];
    this.guardHoldMs = 0;
    this.guardCrouch = false;
    this.opponentWasAttacking = false;
    this.pendingReactionDelayMs = -1;
    this.pendingReactionType = 'none';
    this.lastSelfX = Number.NaN;
    this.lastAdvanceDir = 0;
    this.blockedAdvanceMs = 0;
    this.obstacleJumpCooldownMs = 0;
  }
}

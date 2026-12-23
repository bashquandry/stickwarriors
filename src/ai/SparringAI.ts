import type { InputState } from '../types';
import type { StickFighter } from '../entities/StickFighter';

export type SparringMode = 'ai_brawler' | 'active_guard' | 'dummy';

type FootsiePhase = 'engage' | 'skirmish' | 'retreat' | 'breather';

function createNeutralInput(): InputState {
  return {
    moveX: 0,
    aimY: 0,
    jumpJustPressed: false,
    crouchHeld: false,
    punchJustPressed: false,
    kickJustPressed: false,
    dodgeJustPressed: false,
    specialJustPressed: false,
    blockHeld: false,
  };
}

export class SparringAI {
  private mode: SparringMode;

  private phase: FootsiePhase = 'engage';
  private phaseTimerMs = 1500;
  private desiredSpacing = 92;

  private attackCooldownMs = 450;
  private specialDecisionTimerMs = 380;
  private comboFollowupMs = 0;
  private shouldFollowupCross = false;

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

  constructor(mode: SparringMode = 'ai_brawler') {
    this.mode = mode;
  }

  public setMode(mode: SparringMode): void {
    this.mode = mode;
    this.resetTimers();
  }

  public getMode(): SparringMode {
    return this.mode;
  }

  public getModeLabel(): string {
    switch (this.mode) {
      case 'ai_brawler':
        return 'AI: Street Brawler';
      case 'active_guard':
        return 'AI: Active Guard';
      case 'dummy':
        return 'AI: Practice Dummy';
    }
  }

  public computeInput(dtSec: number, self: StickFighter, opponent: StickFighter): InputState {
    const input = createNeutralInput();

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

    const result = this.computeBrawlerInput(input, dt, dtMs, self, opponent);
    this.lastSelfX = self.x;
    this.lastAdvanceDir = result.moveX;
    return result;
  }

  private computeActiveGuardInput(
    input: InputState,
    self: StickFighter,
    opponent: StickFighter,
  ): InputState {
    const dx = opponent.x - self.x;
    const dist = Math.abs(dx);
    const dirToOpponent = dx >= 0 ? 1 : -1;

    // Hold standing block whenever opponent approaches or attacks so player can test high/mid guard & low sweep guard-break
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
    self: StickFighter,
    opponent: StickFighter,
  ): InputState {
    this.weaveClockSec += dt;
    this.phaseTimerMs -= dtMs;
    this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dtMs);
    this.specialDecisionTimerMs = Math.max(0, this.specialDecisionTimerMs - dtMs);
    this.obstacleJumpCooldownMs = Math.max(0, this.obstacleJumpCooldownMs - dtMs);

    if (this.guardHoldMs > 0) {
      this.guardHoldMs = Math.max(0, this.guardHoldMs - dtMs);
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
      if (dist < 175 && Math.random() < 0.35) {
        this.pendingReactionDelayMs = 65 + Math.random() * 55;
        this.pendingReactionType =
          self.stamina >= 36 && Math.random() < 0.36 ? 'dodge' : 'block';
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
          this.guardHoldMs = 310 + Math.random() * 170;
          this.guardCrouch = opponent.action === 'crouch' || Math.random() < 0.28;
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

    // 3. Follow-up Jab -> Cross 1-2 street boxing chain
    if (this.shouldFollowupCross) {
      this.comboFollowupMs -= dtMs;
      if (this.comboFollowupMs <= 0) {
        this.shouldFollowupCross = false;
        if (dist <= 108 && self.isGrounded) {
          input.punchJustPressed = true;
          this.attackCooldownMs = 560 + Math.random() * 340;
          return input;
        }
      }
    }

    // 4. Airborne Flying Dropkick when jumping toward opponent
    if (!self.isGrounded) {
      input.moveX = dirToOpponent * 0.85;
      if (dist <= 118 && self.vy > -240 && this.attackCooldownMs <= 120) {
        input.kickJustPressed = true;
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

    // 5. Footsies horizontal movement & occasional spacing dashes/jumps
    switch (this.phase) {
      case 'engage': {
        if (dist > this.desiredSpacing + 14) {
          input.moveX = dirToOpponent;
          // Occasional leap-in from mid-far distance for dynamic vertical camera & dropkicks
          if (dist > 185 && dist < 290 && this.attackCooldownMs <= 0 && Math.random() < dt * 0.9) {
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
          if (dist < 115 && self.stamina >= 55 && Math.random() < dt * 2.2) {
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

    // 6. Special Move Decision Tick (~18% chance when ready & within 65..175px)
    if (
      this.attackCooldownMs <= 0 &&
      this.specialDecisionTimerMs <= 0 &&
      self.action !== 'attack' &&
      self.action !== 'special' &&
      this.phase !== 'retreat' &&
      self.canUseSpecial() &&
      dist >= 65 &&
      dist <= 175
    ) {
      this.specialDecisionTimerMs = 420 + Math.random() * 220;
      if (Math.random() < 0.18) {
        input.specialJustPressed = true;
        this.attackCooldownMs = 760 + Math.random() * 320;
        return input;
      }
    }

    // 7. Street-Fighting Offense Selection
    if (
      this.attackCooldownMs <= 0 &&
      self.action !== 'attack' &&
      self.action !== 'special' &&
      this.phase !== 'retreat'
    ) {
      const opponentAirborne = !opponent.isGrounded && opponent.y < self.y - 45;
      const opponentStandingGuard = opponent.action === 'block';

      // Anti-air Street Uppercut against close jump-ins
      if (opponentAirborne && dist <= 96 && Math.random() < 0.5) {
        input.aimY = -1;
        input.punchJustPressed = true;
        this.attackCooldownMs = 680 + Math.random() * 280;
        return input;
      }

      // Close-quarters brawler mixup (Jab->Cross, Low Sweep, Uppercut, High Roundhouse)
      if (dist <= 86) {
        const roll = Math.random();
        if (opponentStandingGuard && roll < 0.52) {
          // Punish standing guard with a Low Leg Sweep!
          input.crouchHeld = true;
          input.aimY = 1;
          input.kickJustPressed = true;
          this.attackCooldownMs = 680 + Math.random() * 320;
        } else if (roll < 0.44) {
          // Snappy Jab (often followed by Cross)
          input.punchJustPressed = true;
          if (Math.random() < 0.62) {
            this.shouldFollowupCross = true;
            this.comboFollowupMs = 135;
          }
          this.attackCooldownMs = 520 + Math.random() * 320;
        } else if (roll < 0.66) {
          // Low Leg Sweep
          input.crouchHeld = true;
          input.aimY = 1;
          input.kickJustPressed = true;
          this.attackCooldownMs = 680 + Math.random() * 320;
        } else if (roll < 0.84) {
          // Street Uppercut (whiffs if player crouches!)
          input.aimY = -1;
          input.punchJustPressed = true;
          this.attackCooldownMs = 740 + Math.random() * 320;
        } else {
          // High Roundhouse Kick (whiffs if player crouches!)
          input.aimY = -1;
          input.kickJustPressed = true;
          this.attackCooldownMs = 740 + Math.random() * 340;
        }
        return input;
      }

      // Mid-range footsies pokes (Snap Front Kick, High Roundhouse, sliding Low Sweep)
      if (dist <= 120 && Math.random() < 0.75) {
        const roll = Math.random();
        if (roll < 0.58) {
          input.kickJustPressed = true;
          this.attackCooldownMs = 580 + Math.random() * 340;
        } else if (roll < 0.84) {
          input.aimY = -1;
          input.kickJustPressed = true;
          this.attackCooldownMs = 700 + Math.random() * 340;
        } else {
          input.crouchHeld = true;
          input.aimY = 1;
          input.kickJustPressed = true;
          this.attackCooldownMs = 680 + Math.random() * 320;
        }
        return input;
      }
    }

    return input;
  }

  private advanceFootsiePhase(currentDist: number): void {
    const roll = Math.random();

    if (this.phase === 'retreat' || this.phase === 'breather' || currentDist > 290) {
      this.phase = 'engage';
      this.desiredSpacing = 74 + Math.random() * 28;
      this.phaseTimerMs = 1350 + Math.random() * 900;
      return;
    }

    if (this.phase === 'engage') {
      if (roll < 0.45) {
        this.phase = 'skirmish';
        this.desiredSpacing = 92 + Math.random() * 34;
        this.phaseTimerMs = 1100 + Math.random() * 750;
      } else if (roll < 0.78) {
        // Back out wide to naturally showcase 1v1 auto-zoom camera breathing!
        this.phase = 'retreat';
        this.desiredSpacing = 275 + Math.random() * 115;
        this.phaseTimerMs = 950 + Math.random() * 550;
      } else {
        this.phase = 'breather';
        this.desiredSpacing = 175;
        this.phaseTimerMs = 620 + Math.random() * 380;
      }
      return;
    }

    // From 'skirmish'
    if (roll < 0.52) {
      this.phase = 'retreat';
      this.desiredSpacing = 265 + Math.random() * 120;
      this.phaseTimerMs = 900 + Math.random() * 550;
    } else if (roll < 0.78) {
      this.phase = 'engage';
      this.desiredSpacing = 72 + Math.random() * 26;
      this.phaseTimerMs = 1200 + Math.random() * 750;
    } else {
      this.phase = 'breather';
      this.desiredSpacing = 170;
      this.phaseTimerMs = 600 + Math.random() * 360;
    }
  }

  private resetTimers(): void {
    this.phase = 'engage';
    this.phaseTimerMs = 1200;
    this.desiredSpacing = 90;
    this.attackCooldownMs = 350;
    this.specialDecisionTimerMs = 380;
    this.comboFollowupMs = 0;
    this.shouldFollowupCross = false;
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

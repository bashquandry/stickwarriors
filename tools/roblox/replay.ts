import { SparringAI } from '../../src/ai/SparringAI';
import { STYLE_IDS, STYLES, describeMoves, type StrikeSlot } from '../../src/data/styles';
import { ArenaMatch } from '../../src/sim/ArenaMatch';
import type { Fighter } from '../../src/sim/Fighter';
import { FightSim } from '../../src/sim/FightSim';
import { FixedStepper } from '../../src/sim/FixedStepper';
import { HordeMatch } from '../../src/sim/HordeMatch';
import { InputLatch, neutralInput } from '../../src/sim/input';
import { seededRandom } from '../../src/sim/random';
import type { FightingStyle, InputState, RightStickSector, StageConfig } from '../../src/types';

/*
 * Scripted fights that touch every rule. The test runs them here and, translated, in Luau, and
 * compares every number. This file is translated too, so both sides follow the same script.
 */

/** Receives one line of the record: what it is about, then its numbers. */
export type Log = (label: string, numbers: number[]) => void;

const STAGE: StageConfig = { worldLeft: -900, worldRight: 900, groundY: 420 };

const SECTORS: readonly RightStickSector[] = [
  'uppercut', 'hook', 'elbow', 'straight_punch', 'body_shot', 'low_punch', 'high_kick',
  'higher_kick', 'straight_kick', 'lower_kick', 'leg_kick', 'low_sweep', 'stomp',
];

function logFighter(log: Log, f: Fighter): void {
  const attack = f.currentAttack;
  log(`${f.id} ${f.action} ${attack === null ? '-' : attack.kind} ${f.stumble ?? '-'} ${f.grapplePose.move ?? '-'}`, [
    f.x, f.y, f.vx, f.vy, f.facing, f.hp, f.stamina, f.combatPoints, f.storedSpecials, f.stunMeter,
    f.comboCount, f.momentum, f.xp, f.walkPhase, f.stateTimerMs, f.hobbles.limpMs, f.hobbles.armHurtMs,
    f.dodgeInvulnMs, f.speedBoostMs, f.holdGrip ?? -1, attack === null ? -999 : attack.elapsedMs,
  ]);
}

function logStep(log: Log, sim: FightSim): void {
  for (const fighter of sim.fighters) {
    logFighter(log, fighter);
  }
  for (const event of sim.takeEvents()) {
    switch (event.type) {
      case 'strike':
        log(`strike ${event.attack.kind} ${event.result.blocked ? 'blocked' : 'landed'} ${event.result.perfectBlock ? 'perfect' : '-'} ${event.result.stoodFirm ? 'firm' : '-'} ${event.result.numbedAttacker ? 'numbed' : '-'}`, [event.x, event.y, event.result.damageDealt]);
        break;
      case 'grapple':
        log(`grapple ${event.move}`, [event.x, event.y, event.result.damageDealt]);
        break;
      case 'kick_caught':
        log('kick_caught', [event.x, event.y]);
        break;
      case 'hold':
        log(`hold ${event.change}`, [event.attacker.x]);
        break;
      case 'crate':
        log('crate', [event.hit.x, event.hit.y, sim.obstacles.crateHp]);
        break;
      case 'pickup':
        log(`pickup ${event.pickup.kind}`, [event.pickup.bobY]);
        break;
    }
  }
}

/** Mashes every control there is, leaning toward the opponent. */
function mash(random: () => number, held: InputState, self: Fighter, other: Fighter): InputState {
  const input = neutralInput();
  if (random() < 0.06) {
    const toward = other.x > self.x ? 1 : -1;
    held.moveX = random() < 0.7 ? toward : random() < 0.5 ? -toward : 0;
    held.aimY = Math.floor(random() * 3) - 1;
    held.blockHeld = random() < 0.25;
    held.crouchHeld = random() < 0.12;
  }
  input.moveX = held.moveX;
  input.aimY = held.aimY;
  input.blockHeld = held.blockHeld;
  input.crouchHeld = held.crouchHeld;
  input.jumpJustPressed = random() < 0.02;
  input.punchJustPressed = random() < 0.03;
  input.kickJustPressed = random() < 0.03;
  input.dodgeJustPressed = random() < 0.008;
  input.specialJustPressed = random() < 0.02;
  input.downDiagonalJustPressed = random() < 0.01;
  input.grabJustPressed = random() < 0.03;
  if (random() < 0.08) {
    input.rightStickAttack = SECTORS[Math.floor(random() * SECTORS.length)];
  }
  return input;
}

function mashedFight(log: Log, seed: number, styleA: FightingStyle, styleB: FightingStyle, seconds: number): void {
  log(`mashed ${styleA} ${styleB}`, [seed]);
  const random = seededRandom(seed);
  const sim = new FightSim(STAGE, { random });
  const stats = { speed: seed % 4, strength: seed % 3, endurance: seed % 5, intuition: seed % 6 };
  const a = sim.addFighter({ id: 'a', name: 'A', team: 1, startX: -120, facing: 1, style: styleA, stats, canPerfectBlock: true });
  const b = sim.addFighter({ id: 'b', name: 'B', team: 2, startX: 120, facing: -1, style: styleB, canPerfectBlock: true });
  const heldA = neutralInput();
  const heldB = neutralInput();
  for (let i = 0; i < seconds * 60; i++) {
    const inputs = new Map<string, InputState>();
    inputs.set('a', mash(random, heldA, a, b));
    inputs.set('b', mash(random, heldB, b, a));
    sim.step(inputs);
    logStep(log, sim);
    // Keeps both fighters going, with points to spend
    for (const fighter of [a, b]) {
      if (fighter.hp < 40) {
        fighter.hp = fighter.maxHp;
        fighter.addCombatPoints(150);
      }
    }
  }
}

/** Every press in one style, against someone who stands there, blocks, or lies stunned. */
function everyMove(log: Log, style: FightingStyle): void {
  log(`every move ${style}`, [STYLES[style].gripMs]);
  const slots: StrikeSlot[] = [];
  for (const sector of SECTORS) {
    slots.push(sector);
  }
  for (const slot of slots) {
    for (let way = 0; way < 6; way++) {
      const sim = new FightSim(STAGE, { random: way === 4 ? () => 0.01 : seededRandom(way + 1) });
      const a = sim.addFighter({ id: 'a', name: 'A', team: 1, startX: -30, facing: 1, style });
      const b = sim.addFighter({ id: 'b', name: 'B', team: 2, startX: 30, facing: -1 });
      a.addCombatPoints(300);
      log(`press ${slot}`, [way]);
      for (let i = 0; i < 170; i++) {
        const input = neutralInput();
        const other = neutralInput();
        // 0: on the ground, twice. 1: in the air. 2: while holding. 3: after a throw. 4: guarded, by someone
        // lucky enough to catch every kick they can. 5: auto combo.
        if ((way === 0 || way === 4) && (i === 5 || i === 30 || i === 55)) {
          input.rightStickAttack = slot as RightStickSector;
        }
        if (way === 1) {
          input.jumpJustPressed = i === 5;
          input.moveX = 0.3;
          input.rightStickAttack = i === 14 ? (slot as RightStickSector) : null;
        }
        if (way === 2 || way === 3) {
          input.grabJustPressed = i === 5 || (way === 3 && i > 60 && i % 8 === 0);
          input.rightStickAttack = i === 24 ? (slot as RightStickSector) : null;
        }
        if (way === 5) {
          input.specialJustPressed = i === 5;
        }
        other.blockHeld = way === 4;
        const inputs = new Map<string, InputState>();
        inputs.set('a', input);
        inputs.set('b', other);
        sim.step(inputs);
        logStep(log, sim);
      }
      logFighter(log, b);
    }
  }
}

function arenaMatch(log: Log, seed: number, styleA: FightingStyle, styleB: FightingStyle): void {
  log(`arena ${styleA} ${styleB}`, [seed]);
  const random = seededRandom(seed);
  const sim = new FightSim(STAGE, { random });
  const a = sim.addFighter({ id: 'a', name: 'A', team: 1, startX: -200, facing: 1, style: styleA });
  const b = sim.addFighter({ id: 'b', name: 'B', team: 2, startX: 200, facing: -1, style: styleB });
  const match = new ArenaMatch(sim, [{ fighter: a, x: -200, facing: 1 }, { fighter: b, x: 200, facing: -1 }]);
  const aiA = new SparringAI('ai_brawler', random);
  const aiB = new SparringAI('ai_brawler', random);
  for (let i = 0; i < 60 * 150; i++) {
    const inputs = new Map<string, InputState>();
    if (match.acceptsInput) {
      inputs.set('a', aiA.computeInput(1 / 60, a, b));
      inputs.set('b', aiB.computeInput(1 / 60, b, a));
    }
    match.step(inputs);
    logStep(log, sim);
    log(`round ${match.phase}`, [match.roundNumber, match.countdown ?? -1, match.roundsWon(1), match.roundsWon(2), match.lastWinner ?? -1]);
    if (match.phase === 'between_rounds') {
      if (match.hasWonMatch(1) || match.hasWonMatch(2)) {
        return;
      }
      match.startNextRound();
    }
  }
}

function hordeRun(log: Log, seed: number, style: FightingStyle): void {
  log(`horde ${style}`, [seed]);
  const random = seededRandom(seed);
  const sim = new FightSim(STAGE, { random });
  const stats = { speed: 5, strength: 8, endurance: 8, intuition: 4 };
  const player = sim.addFighter({ id: 'player', name: 'P', team: 1, startX: 0, facing: 1, style, stats });
  const match = new HordeMatch(sim, player, random);
  const ai = new SparringAI('ai_brawler', random);
  for (let i = 0; i < 60 * 240; i++) {
    const enemy = sim.nearestOpponent(player);
    match.step(enemy === null ? neutralInput() : ai.computeInput(1 / 60, player, enemy));
    logStep(log, sim);
    for (const event of match.takeEvents()) {
      log(`horde ${event.type} ${event.enemy.rank} ${event.enemy.fighter.style}`, [event.enemy.fighter.maxHp]);
    }
    log(`wave ${match.phase}`, [match.wave, match.enemiesLeft, match.knockouts, match.wavesCleared]);
    if (match.phase === 'break') {
      match.startNextWave();
    }
    if (match.phase === 'over') {
      return;
    }
  }
}

function smallParts(log: Log): void {
  const random = seededRandom(-12345);
  const stepper = new FixedStepper();
  const latch = new InputLatch();
  for (let i = 0; i < 400; i++) {
    const steps = stepper.advance(random() * 0.05);
    if (random() < 0.3) {
      stepper.postpone(steps);
    }
    log('stepper', [steps, stepper.blend]);
    const input = neutralInput();
    input.moveX = random();
    input.punchJustPressed = random() < 0.4;
    input.rightStickAttack = random() < 0.4 ? 'hook' : null;
    latch.push(input);
    if (random() < 0.6) {
      const taken = latch.take();
      log(`latch ${taken.rightStickAttack ?? '-'} ${taken.punchJustPressed ? 'punch' : '-'}`, [taken.moveX]);
    }
  }
  for (const style of STYLE_IDS) {
    for (const line of describeMoves(style)) {
      log(`${style}: ${line.label}: ${line.moves}`, []);
    }
  }
}

export function replay(log: Log): void {
  smallParts(log);
  let seed = 1;
  for (const style of STYLE_IDS) {
    everyMove(log, style);
    for (const other of STYLE_IDS) {
      mashedFight(log, seed, style, other, 60);
      seed += 1;
    }
    arenaMatch(log, seed, style, 'street');
    hordeRun(log, seed + 100, style);
  }
}

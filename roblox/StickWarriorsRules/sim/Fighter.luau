--!nonstrict
-- Made from src/sim/Fighter.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local GameDesignModule = require("../data/GameDesign")
local MAX_COMBAT_POINTS = GameDesignModule.MAX_COMBAT_POINTS
local SPECIAL_COST = GameDesignModule.SPECIAL_COST
local BLOCK_DAMAGE_TAKEN = GameDesignModule.BLOCK_DAMAGE_TAKEN
local HURT_LIMB_DAMAGE = GameDesignModule.HURT_LIMB_DAMAGE
local OFF_BALANCE_DAMAGE = GameDesignModule.OFF_BALANCE_DAMAGE
local PERFECT_BLOCK = GameDesignModule.PERFECT_BLOCK
local BASE_MAX_HP = GameDesignModule.BASE_MAX_HP
local GRAPPLE_MOVES = GameDesignModule.GRAPPLE_MOVES
local STAT_EFFECTS = GameDesignModule.STAT_EFFECTS
local emptyStats = GameDesignModule.emptyStats
local StylesModule = require("../data/Styles")
local STYLES = StylesModule.STYLES
local InputModule = require("./Input")
local aimSpotOf = InputModule.aimSpotOf
local AttackSpecsModule = require("./AttackSpecs")
local ATTACK_SPECS = AttackSpecsModule.ATTACK_SPECS
local MathModule = require("./Math")
local clamp = MathModule.clamp
local moveToward = MathModule.moveToward
local MoveVarietyModule = require("./MoveVariety")
local varyAttack = MoveVarietyModule.varyAttack

local hasAttackIntent

-- How long a remembered attack press stays valid once the fighter is free to move.
local INPUT_BUFFER_MS = 250

local COMBO_RESET_MS = 1900
local WALK_SPEED = 340
local AIR_ACCEL = 1950
local MAX_AIR_SPEED = 365
-- An attack pressed right after jumping waits this long, so it comes out above the ground.
local AIR_ATTACK_WAIT_MS = 110
-- Air attacks steer toward opponents no further away than this.
local AIR_STEER_RANGE_PX = 330
-- A jump pressed this soon after a strike turns it into an air attack.
local JUMP_CANCEL_MS = 100
-- How long a jump pressed while busy is remembered.
local JUMP_BUFFER_MS = 170
local JUMP_VY = -660
local JUMP_FORWARD_VX = 365
local GRAVITY = 1750
local GROUND_FRICTION = 2400
local HITSTUN_AIR_DRAG = 260

local DODGE_SPEED = 480
local DODGE_DURATION_MS = 245
local DODGE_IFRAMES_MS = 220
local DODGE_STAMINA_COST = 20

local BACKFLIP_VY = -600
local BACKFLIP_VX = 355
local BACKFLIP_DURATION_MS = 460
local BACKFLIP_IFRAMES_MS = 270
local BACKFLIP_CANCEL_AFTER_MS = 160

local ROLL_SPEED = 455
local ROLL_DURATION_MS = 290
local ROLL_IFRAMES_MS = 245
local ROLL_STAMINA_COST = 14

-- A strike this soon after the last one counts as straight after it.
local FOLLOW_UP_WINDOW_MS = 270

-- How long the front leg stays up after a quick kick, waiting for the next one.
local RAISED_LEG_MS = 380
-- Kicks in a row before the foot has to come down.
local MAX_RAISED_KICKS = 4
-- A rooted fighter hits this much harder and is pushed back this much less.
local ROOTED_DAMAGE = 1.15
local ROOTED_KNOCKBACK = 0.5
-- Hits weaker than this can't interrupt a rooted fighter's strike.
local ROOTED_BREAK_DAMAGE = 8
local MAX_MOMENTUM = 3
-- How long after a spin a different one still builds on it.
local MOMENTUM_WINDOW_MS = 650
-- Each step of momentum skips this much of the startup and adds this share of damage.
local MOMENTUM_HEAD_START_MS = 12
local MOMENTUM_DAMAGE = 0.15
-- A kick from a raised leg starts this far into its windup.
local RAISED_LEG_HEAD_START_MS = 16

-- Speed of the step back that makes room after pulling someone in.
local PULL_STEP_BACK_SPEED = 240
-- An auto combo's flying kick leaves the ground this fast.
local COMBO_HOP_VY = -230

-- The step in before an auto combo's first strike, which also gives the opponent a warning.
local COMBO_LEAD_IN_MS = 110
local COMBO_STEP_IN_SPEED = 430
-- Fast enough to stay with an opponent who is being knocked back.
local COMBO_CHASE_SPEED = 620
-- Extra time spent open after an auto combo is blocked or misses.
local COMBO_FAIL_MS = 240
-- What every hit but the last does to the opponent, so the next one can still reach.
local COMBO_HIT = { knockbackX = 60, hitstunMs = 460, stunDamage = 6 }
local COMBO_FINISHER = { knockbackX = 520, knockbackY = -270, hitstunMs = 700, stunDamage = 0 }
-- Push from the early hits of a move that lands several.
local EARLY_HIT_KNOCKBACK_X = 70

local STUNNED_DURATION_MS = 1100
-- Last part of a knockdown, when the fighter is climbing back up.
local GET_UP_MS = 180
local STUN_DECAY_PER_SEC = 18

local LIMP_DURATION_MS = 4200
local ARM_HURT_DURATION_MS = 3600
local SLOW_REACT_DURATION_MS = 3600

local STANDING_HEIGHT = 136
local CROUCH_HEIGHT = 76
local HURTBOX_HALF_WIDTH = 22
local CROUCH_HURTBOX_HALF_WIDTH = 24

-- One fighter's rules: movement, attacks, defense, damage and status effects.
-- Nothing here draws. StickFighter reads this state to draw it.
local Fighter = {}
Fighter.__index = Fighter

function Fighter.new(stageConfig, options, random)
	local self = setmetatable({}, Fighter)
	if random == nil then
		random = math.random
	end
	self.speedBoostMs = 0
	self.currentTimeMs = 0
	self.opponentX = 0
	self.walkPhase = 0
	self.isCrouching = false
	self.wasCrouching = false
	self.isBlocking = false
	self.airAttackUsed = false
	self.airAttackWaitMs = 0
	-- A jump pressed while busy, with the direction it was pressed in.
	self.bufferedJump = nil
	-- The press that started the current strike, for turning it into an air attack.
	self.attackPress = nil
	self.stateTimerMs = 0
	self.dodgeDir = 1
	self.dodgeInvulnMs = 0
	self.ghostSampleTimerMs = 0
	self.currentAttack = nil
	self.followUpFrom = nil
	self.followUpMs = 0
	-- Quick kicks since the front foot last touched the ground, and the spot last pressed for one.
	self.raisedKicks = 0
	self.raisedPress = nil
	-- Different spins in a row so far, up to MAX_MOMENTUM, for styles that build on them.
	self.momentum = 0
	self.lastSpin = nil
	self.momentumMs = 0
	-- How long this fighter has stood its ground, for styles with a rooted stance.
	self.plantedMs = 0
	self.crouchRiseTimerMs = 0
	self.stumbleKind = nil
	self.hitFlashMs = 0
	self.blockFlashMs = 0
	self.blockStunMs = 0
	self.pendingGrab = false
	self.pendingHoldPress = nil
	self.pendingStruggles = 0
	-- How much of this fighter's grip on someone is left, from 1 to 0, or nil when not holding.
	self.holdGrip = nil
	-- Style of the fighter holding this one, which decides how. Null outside a hold.
	self.heldBy = nil
	self.grabImmuneMs = 0
	self.hasFloorStun = false
	self.grapplePose = {
		move = nil,
		windup = 0,
		recovery = 0,
		elapsedMs = 0,
	}
	self.perfectBlockMs = 0
	self.perfectBlockRetryMs = 0
	self.bufferedInput = nil
	self.bufferedInputMs = 0
	self.staminaRegenDelayMs = 0
	self.comboResetTimerMs = 0
	-- Told about dodge, roll and rush trails, which are only for show.
	self.afterimages = nil
	self.random = random
	self.stageConfig = stageConfig

	self.id = options.id
	self.name = options.name
	self.team = options.team
	self.canPerfectBlock = options.canPerfectBlock or false

	self.x = options.startX
	self.y = stageConfig.groundY
	self.prevX = self.x
	self.prevY = self.y
	self.vx = 0
	self.vy = 0
	self.facing = options.facing

	self.baseMaxHp = options.maxHp or BASE_MAX_HP
	self.combatPoints = 0
	self.storedSpecials = 0
	self.style = options.style or "street"
	self.stats = (if options.stats then table.clone(options.stats) else emptyStats())
	self.supportY = nil
	self.hobbles = { limpMs = 0, armHurtMs = 0, slowReactMs = 0 }
	self.stunMeter = 0

	self.maxHp = self.baseMaxHp + self.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt
	self.hp = self.maxHp
	self.maxStamina = 100
	self.stamina = self.maxStamina

	self.comboCount = 0
	self.xp = 0
	self.skillLevel = 1

	self.action = "idle"
	self.isGrounded = true
	return self
end

function Fighter:styleSpec()
	return STYLES[self.style]
end

-- The auto combo being played, or nil. `isRolling` once a hit has landed and more may follow.
function Fighter:autoCombo()
	local combo = (self.currentAttack or Lists.NONE).combo
	if not combo then
		return nil
	end
	return {
		isRolling = not combo.stopped and (combo.move > 0 or combo.landed),
		isFinisher = combo.move == #self:styleSpec().autoCombo.moves - 1,
	}
end

-- Set while a push or pull has this fighter off balance.
function Fighter:stumble()
	return if self.action == "hitstun" then self.stumbleKind else nil
end

-- True between quick kicks, while the front leg waits in the air for the next one.
function Fighter:isLegRaised()
	return (self.isGrounded
		and (self.action == "idle" or self.action == "walk")
		and self:raisedKick() ~= nil)
end

-- The quick kick the raised leg last threw, while another can still follow it.
function Fighter:raisedKick()
	local last = (self.currentAttack or Lists.NONE).kind or self.followUpFrom
	local canFollow = last ~= nil and self:isRaisedLegKick(last) and self.raisedKicks < MAX_RAISED_KICKS
	return if canFollow then last else nil
end

-- True while a move carries this fighter past others instead of into them.
function Fighter:isPassingBy()
	if self.action ~= "attack" or self.currentAttack == nil then
		return false
	end
	local source1 = ATTACK_SPECS[self.currentAttack.kind]
	local passSpeed, startupMs, activeMs = source1.passSpeed, source1.startupMs, source1.activeMs
	return passSpeed ~= nil and self.currentAttack.elapsedMs < startupMs + activeMs
end

-- Counts a spin that follows a different one. Any other strike leaves the momentum to run out.
function Fighter:buildMomentum(kind)
	if not (table.find(self:styleSpec().spins or Lists.NONE, kind) ~= nil) then
		return
	end
	local flows = self.lastSpin ~= nil and self.lastSpin ~= kind
	self.momentum = (if flows then math.min(MAX_MOMENTUM, self.momentum + 1) else 0)
	self.lastSpin = kind
	self.momentumMs = MOMENTUM_WINDOW_MS
end

-- Sunk into a stance that is hard to move or interrupt.
function Fighter:isRooted()
	local rootsAfterMs = self:styleSpec().rootsAfterMs
	return rootsAfterMs ~= nil and self.plantedMs >= rootsAfterMs
end

-- Standing still, blocking or crouching sinks the stance, and strikes and holds keep it.
function Fighter:updateRoot(dtMs)
	local action = self.action
	if action == "idle" or action == "block" or action == "crouch" then
		self.plantedMs += dtMs
	elseif not self.isGrounded or (action ~= "attack" and action ~= "special" and action ~= "grapple") then
		self.plantedMs = 0
	end
end

-- Hurts the arm this fighter just punched with.
function Fighter:numbArm()
	self:applyHobble("arm_hurt")
end

function Fighter:loseMomentum()
	self.momentum = 0
	self.lastSpin = nil
	self.momentumMs = 0
end

function Fighter:momentumFor(kind)
	return if table.find(self:styleSpec().spins or Lists.NONE, kind) ~= nil then self.momentum else 0
end

function Fighter:isRaisedLegKick(kind)
	return (table.find(self:styleSpec().raisedLeg or Lists.NONE, kind) ~= nil) == true
end

function Fighter:addCombatPoints(delta)
	self.combatPoints = clamp(Lists.round(self.combatPoints + delta), 0, MAX_COMBAT_POINTS)
end

function Fighter:applySkillStats(stats)
	self.stats = {
		speed = stats.speed,
		strength = stats.strength,
		endurance = stats.endurance,
		intuition = stats.intuition,
	}
	local prevMaxHp = math.max(1, self.maxHp)
	local nextMaxHp = self.baseMaxHp + self.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt
	local hpRatio = clamp(self.hp / prevMaxHp, 0, 1)
	self.maxHp = nextMaxHp
	self.hp = (if self.hp <= 0 then 0 else clamp(Lists.round(hpRatio * nextMaxHp), 1, nextMaxHp))
end

-- Remembers the latest attack press so it plays as soon as the current move allows it.
-- Also called by the scene during hitstop, when update() is paused.
function Fighter:rememberAttackInput(input)
	if not hasAttackIntent(input) then
		return
	end
	self.bufferedInput = table.clone(input)
	self.bufferedInputMs = INPUT_BUFFER_MS
end

-- True while lying stunned on the ground, before starting to get up.
function Fighter:isFloored()
	return (self.action == "knockdown"
		and self.hasFloorStun
		and self.isGrounded
		and self.stateTimerMs > GET_UP_MS)
end

function Fighter:canUseSpecial()
	return self.combatPoints >= SPECIAL_COST or self.storedSpecials > 0
end

function Fighter:applySpeedBoost(durationMs)
	self.speedBoostMs = math.max(self.speedBoostMs, math.max(0, durationMs))
end

function Fighter:getSpeedBoostMs()
	return self.speedBoostMs
end

function Fighter:getActiveHobbleLabels()
	local labels = {}
	if self.hobbles.limpMs > 0 then
		table.insert(labels, "LIMP")
	end
	if self.hobbles.armHurtMs > 0 then
		table.insert(labels, "ARM NUMB")
	end
	if self.hobbles.slowReactMs > 0 then
		table.insert(labels, "SLOW")
	end
	if self.action == "stunned" or self:isFloored() then
		table.insert(labels, "STUN")
	end
	return labels
end

function Fighter:clearRoundTransientState()
	self.hobbles.limpMs = 0
	self.hobbles.armHurtMs = 0
	self.hobbles.slowReactMs = 0
	self.stunMeter = 0
	self.speedBoostMs = 0
	self.supportY = nil
end

function Fighter:update(dtSec, timeMs, input, opponentX)
	local dt = math.max(0, math.min(dtSec, 0.06))
	local dtMs = dt * 1000
	self.currentTimeMs = timeMs
	self.opponentX = opponentX

	self:tickTimers(dtMs)

	-- Dynamic 2D platform edge walk-off check
	local floorY = self:getEffectiveFloorY()
	if self.isGrounded and self.y < floorY - 2 then
		self.isGrounded = false
		self.isCrouching = false
		self.isBlocking = false
		if
			self.action == "idle"
				or self.action == "walk"
				or self.action == "crouch"
				or self.action == "block"
		then
			self.action = "fall"
		end
	end

	local wantsCrouch = self.isGrounded and (input.crouchHeld or (input.aimY > 0.5 and math.abs(input.moveX) < 0.22))
	if self.wasCrouching and not wantsCrouch then
		self.crouchRiseTimerMs = 185
	end
	self.wasCrouching = wantsCrouch

	-- The grapple system moves and times both fighters until it lets go
	if self.action == "grapple" or self.action == "grabbed" then
		-- Presses made while a hit paused the fight count too
		self:readGrapplePresses(self.bufferedInput)
		self:readGrapplePresses(input)
		self:clearBufferedInput()
		return
	end

	if
		self.action == "ko"
			or self.action == "victory"
			or self.action == "stunned"
			or self.action == "hitstun"
			or self.action == "knockdown"
	then
		self:clearBufferedInput()
	else
		input = self:resolveBufferedJump(self:resolveBufferedInput(input), dtMs)
	end

	if self.action == "ko" then
		self:updateKoPhysics(dt)
		return
	end

	if self.action == "victory" then
		self:updateVictoryPhysics(dt, opponentX)
		return
	end

	if self.action == "stunned" then
		self:updateDizzyStunState(dt, dtMs)
		return
	end

	if self.action == "hitstun" or self.action == "knockdown" then
		self:updateStunState(dt, dtMs)
		return
	end

	if self.action == "dodge" then
		self:updateDodgeState(dt, dtMs)
		return
	end

	if self.action == "roll" then
		self:updateRollState(dt, dtMs)
		return
	end

	if self.action == "backflip" then
		self:updateBackflipState(dt, dtMs, input)
		return
	end

	if self.action == "special" then
		self:updateSpecialState(dt, dtMs)
		return
	end

	if self.action == "attack" then
		self:updateAttackState(dt, dtMs, input)
		return
	end

	if self.blockStunMs > 0 then
		self.action = "block"
		self.isBlocking = true
		self:applyGroundFriction(dt, GROUND_FRICTION * 1.15)
		self:integratePhysics(dt)
		return
	end

	-- Auto-face opponent whenever grounded and in neutral/movement/crouch/block states
	if self.isGrounded and math.abs(opponentX - self.x) > 3 then
		self.facing = (if opponentX >= self.x then 1 else -1)
	end

	self.pendingGrab = self.pendingGrab or (input.grabJustPressed == true)

	-- 1. Auto combo
	if self.isGrounded and input.specialJustPressed and self:canUseSpecial() then
		self:startAutoCombo()
		self:integratePhysics(dt)
		return
	end

	-- 2. Left-Stick Down-Diagonal Acrobatics (Down-Back Roll & Down-Forward Low Slide)
	if self.isGrounded and input.downDiagonalJustPressed then
		local relMove = input.moveX * self.facing
		if relMove < -0.32 then
			self:startRoll()
			self:integratePhysics(dt)
			return
		end
		if relMove > 0.32 then
			self:startAttack("slide_attack")
			self:integratePhysics(dt)
			return
		end
	end

	-- 3. Evasive dodge / weave
	if self.isGrounded and input.dodgeJustPressed and self.stamina >= DODGE_STAMINA_COST then
		self:startDodge(input)
		self:integratePhysics(dt)
		return
	end

	-- 4. Full Right-Stick 13-Sector & Keyboard Street-Fighting Attacks
	local wantsJump = self.isGrounded and input.jumpJustPressed
	local triggeredAttack = self:selectTriggeredAttack(input)
	if triggeredAttack ~= nil and wantsJump then
		-- Pressed together, they mean an air attack
		self:rememberAttackInput(input)
	elseif triggeredAttack ~= nil then
		self:startAttack(triggeredAttack.kind, triggeredAttack.pressed)
		local copy2 = table.clone(input)
		copy2.jumpJustPressed = false
		self.attackPress = copy2
		self:integratePhysics(dt)
		return
	end

	-- 5. Directional Jump Launch (Jump Forward, Backflip, or Neutral Jump)
	if wantsJump then
		local relMove = input.moveX * self.facing
		if relMove < -0.32 then
			self:startBackflip()
			self:integratePhysics(dt)
			return
		end

		self:startJump(input.moveX)
		self:integratePhysics(dt)
		return
	end

	-- 6. Tight cross-arm block (standing or crouching)
	if self.isGrounded and input.blockHeld and self.stamina >= 4 then
		if self.action ~= "block" then
			self.perfectBlockMs = (if self.canPerfectBlock and self.perfectBlockRetryMs <= 0 then PERFECT_BLOCK.windowMs else 0)
			self.perfectBlockRetryMs = PERFECT_BLOCK.retryMs
		end
		self.isBlocking = true
		self:loseMomentum()
		self.isCrouching = input.crouchHeld or input.aimY > 0.5
		self.action = "block"
		self:applyGroundFriction(dt, GROUND_FRICTION)
		self:regenerateStamina(dt, 11)
		self:integratePhysics(dt)
		return
	end

	self.isBlocking = false

	-- 7. Grounded crouch / walk / idle vs airborne drift
	if self.isGrounded then
		local moveMag = math.abs(input.moveX)
		local isWalking = moveMag > 0.14 and not input.crouchHeld
		local shouldCrouch = input.crouchHeld or (not isWalking and input.aimY > 0.5)

		if shouldCrouch then
			self.isCrouching = true
			self.action = "crouch"
			self:applyGroundFriction(dt, GROUND_FRICTION * 1.15)
		elseif isWalking then
			self.isCrouching = false
			self.action = "walk"
			local clampedMove = clamp(input.moveX, -1, 1)
			local walkSpeed = self:getEffectiveWalkSpeed()
			self.vx = clampedMove * walkSpeed
			local cadenceRate = if self.hobbles.limpMs > 0 then 8.1 else 10.2
			self.walkPhase += dt * math.abs(clampedMove) * cadenceRate
		else
			self.isCrouching = false
			self.action = "idle"
			self:applyGroundFriction(dt, GROUND_FRICTION)
		end
		self:regenerateStamina(dt, 28)
	else
		self.isCrouching = false
		if math.abs(input.moveX) > 0.1 then
			local airSpeedScale = 1 + self.stats.speed * STAT_EFFECTS.speed.moveMultPerPt * 0.6
			local targetVx = clamp(input.moveX, -1, 1) * MAX_AIR_SPEED * airSpeedScale
			self.vx = moveToward(self.vx, targetVx, AIR_ACCEL * dt)
		end
		self.action = (if self.vy < 0 then "jump" else "fall")
		self:regenerateStamina(dt, 20)
	end

	self:integratePhysics(dt)
end

function Fighter:getActiveAttackBox()
	if
		(self.action ~= "attack" and self.action ~= "special")
			or self.currentAttack == nil
	then
		return nil
	end

	local kind = self.currentAttack.kind
	local spec = ATTACK_SPECS[kind]
	local elapsed = self.currentAttack.elapsedMs
	if elapsed < spec.startupMs or elapsed >= spec.startupMs + spec.activeMs then
		return nil
	end

	local source3 = self.currentAttack
	local combo, hitIndex = source3.combo, source3.hitIndex
	local isLastHit = hitIndex >= ((spec.laterHitsAtMs and #spec.laterHitsAtMs) or 0)
	local isFinisher = combo ~= nil and isLastHit and (self:autoCombo() or Lists.NONE).isFinisher == true
	local isPunch = spec.limb == "arm"
	local source4 = self:styleSpec()
	local autoCombo, punchStun, limpMs = source4.autoCombo, source4.punchStun, source4.limpMs

	local box = {
		x = if self.facing == 1 then self.x + spec.startOffset else self.x - spec.reach,
		y = self.y - spec.boxTopOffset,
		width = spec.reach - spec.startOffset,
		height = spec.boxHeight,
		damage = self:computeOutgoingDamage(kind, if isFinisher
			then autoCombo.finisherDamage
			else spec.damage * (1 + self:momentumFor(kind) * MOMENTUM_DAMAGE)),
		knockbackX = (if isLastHit then spec.knockbackX else EARLY_HIT_KNOCKBACK_X) * self.facing,
		knockbackY = if isLastHit then spec.knockbackY else 0,
		hitstunMs = spec.hitstunMs,
		aimZone = spec.aimZone,
		kind = kind,
		stunDamage = Lists.round(spec.stunDamage * (if isPunch then punchStun else 1)),
		knocksDown = spec.knocksDown,
		stumble = spec.stumble,
		floorStunMs = spec.floorStunMs,
		pushesGuard = spec.pushesGuard,
		guardDamage = spec.guardDamage,
		hobble = spec.hobble,
		hobbleMs = if spec.hobble == "limp" then limpMs else nil,
	}
	if isFinisher then
		local copy5 = table.clone(box)
		for key, value in COMBO_FINISHER do
			copy5[key] = value
		end
		copy5.knockbackX = COMBO_FINISHER.knockbackX * self.facing
		copy5.knocksDown = true
		copy5.combo = "finisher"
		return copy5
	end
	if combo then
		local copy6 = table.clone(box)
		for key, value in COMBO_HIT do
			copy6[key] = value
		end
		copy6.knockbackX = COMBO_HIT.knockbackX * self.facing
		copy6.knockbackY = 0
		copy6.combo = "hit"
		return copy6
	end
	return box
end

function Fighter:hasConnectedCurrentAttack()
	return self.currentAttack ~= nil and self.currentAttack.connected
end

function Fighter:markAttackConnected()
	if self.currentAttack ~= nil then
		self.currentAttack.connected = true
	end
	self.comboCount += 1
	self.comboResetTimerMs = COMBO_RESET_MS
	self:gainXp(14 + math.min(self.comboCount, 6) * 3)
end

-- Tells the attacker how a strike went, for auto combos and pulls that depend on it.
function Fighter:noteStrikeResult(wasClean)
	local combo = (self.currentAttack or Lists.NONE).combo
	if combo then
		combo.landed = combo.landed or (wasClean)
		combo.stopped = combo.stopped or (not wasClean)
	end
	local spec = self.currentAttack and ATTACK_SPECS[self.currentAttack.kind]
	if wasClean and (spec or Lists.NONE).stumble == "pulled" then
		self.vx = -self.facing * PULL_STEP_BACK_SPEED
	end
	if (spec or Lists.NONE).slideBackSpeed ~= nil and not combo then
		self.vx = -self.facing * spec.slideBackSpeed
	end
end

function Fighter:getHurtBox()
	if self.action == "ko" or self.dodgeInvulnMs > 0 then
		return nil
	end
	if self.action == "knockdown" and self.isGrounded then
		return nil
	end

	local lowProfile = self.isCrouching
		or self.action == "crouch"
		or self.action == "roll"
		or (self.action == "attack"
		and self.currentAttack ~= nil
		and ATTACK_SPECS[self.currentAttack.kind].lowProfile)

	if lowProfile then
		return {
			x = self.x - CROUCH_HURTBOX_HALF_WIDTH,
			y = self.y - CROUCH_HEIGHT,
			width = CROUCH_HURTBOX_HALF_WIDTH * 2,
			height = CROUCH_HEIGHT,
		}
	end

	return {
		x = self.x - HURTBOX_HALF_WIDTH,
		y = self.y - STANDING_HEIGHT,
		width = HURTBOX_HALF_WIDTH * 2,
		height = STANDING_HEIGHT,
	}
end

function Fighter:receiveHit(attack, attackerX)
	if self.action == "ko" or self.dodgeInvulnMs > 0 then
		return {
			landed = false,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = nil,
			damageDealt = 0,
		}
	end
	if self.action == "knockdown" and self.isGrounded then
		return {
			landed = false,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = nil,
			damageDealt = 0,
		}
	end

	local awayDir = if self.x == attackerX then (if self.facing == 1 then -1 else 1) elseif self.x > attackerX then 1 else -1

	local resistMult = math.max(0.25, 1 - self.stats.endurance * STAT_EFFECTS.endurance.damageResistPerPt)

	-- Once an auto combo is rolling, someone else's hit can't cut it short
	local hasSuperArmor = self.action == "special" and (self:autoCombo() or Lists.NONE).isRolling == true

	if not hasSuperArmor and not attack.pinned and math.abs(attackerX - self.x) > 2 then
		self.facing = (if attackerX > self.x then 1 else -1)
	end

	-- 1. Manual guard check
	local canGuard = self:canGuardAttack(attack.aimZone)
	if canGuard and self.action == "block" and self.perfectBlockMs > 0 then
		self.blockFlashMs = 220
		self:gainXp(15)
		return {
			landed = false,
			blocked = true,
			autoBlocked = false,
			perfectBlock = true,
			stunned = false,
			hobbleApplied = nil,
			damageDealt = 0,
		}
	end
	if canGuard then
		local chipDamage = math.max(1, Lists.round(attack.damage * resistMult * (attack.guardDamage or BLOCK_DAMAGE_TAKEN.manual)))
		self.hp = math.max(0, self.hp - chipDamage)
		self.stamina = math.max(0, self.stamina - 12)
		self.staminaRegenDelayMs = 450
		self.vx = awayDir * math.max(120, math.abs(attack.knockbackX) * (if attack.pushesGuard then 1 elseif self:isRooted() then 0.45 * ROOTED_KNOCKBACK else 0.45))
		self.blockFlashMs = 150
		self.blockStunMs = 130
		self:gainXp(8)

		if self.hp <= 0 then
			self.hp = 0
			self:enterKo(awayDir, math.abs(attack.knockbackX))
		else
			self.action = "block"
			self.isBlocking = true
		end

		return {
			landed = false,
			blocked = true,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = nil,
			damageDealt = chipDamage,
		}
	end

	-- 2. Intuition Auto-Defend when grounded in 'idle' or 'walk'
	local autoBlockChance = self.stats.intuition * STAT_EFFECTS.intuition.autoBlockChancePerPt
	if
		self.isGrounded
			and (self.action == "idle" or self.action == "walk")
			and autoBlockChance > 0
			and self.random() < autoBlockChance
	then
		local mitigatedDamage = math.max(1, Lists.round(attack.damage * resistMult * BLOCK_DAMAGE_TAKEN.auto))
		self.hp = math.max(0, self.hp - mitigatedDamage)
		self.isCrouching = attack.aimZone == "low"
		self.vx = awayDir * math.max(95, math.abs(attack.knockbackX) * 0.35)
		self.blockFlashMs = 175
		self.blockStunMs = 140
		self:gainXp(10)

		if self.hp <= 0 then
			self.hp = 0
			self:enterKo(awayDir, math.abs(attack.knockbackX))
		else
			self.action = "block"
			self.isBlocking = true
		end

		return {
			landed = false,
			blocked = true,
			autoBlocked = true,
			stunned = false,
			hobbleApplied = nil,
			damageDealt = mitigatedDamage,
		}
	end

	-- 3. Super-armor absorb during an auto combo (ignores hitstun, 50% reduced damage)
	if hasSuperArmor then
		local armoredDamage = math.max(1, Lists.round(attack.damage * resistMult * 0.5))
		self.hp = math.max(0, self.hp - armoredDamage)
		self.hitFlashMs = 130

		local hobbleApplied = nil :: any
		if self.hp > 0 and attack.hobble ~= nil then
			hobbleApplied = self:applyHobble(attack.hobble, attack.hobbleMs)
		end

		if self.hp <= 0 then
			self.hp = 0
			self:enterKo(awayDir, math.abs(attack.knockbackX))
		else
			self.stunMeter = math.min(95, self.stunMeter + (attack.stunDamage or 20) * 0.5)
		end

		return {
			landed = true,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = hobbleApplied,
			damageDealt = armoredDamage,
		}
	end

	-- 4. Clean unblocked hit
	local wasOffBalance = self:stumble() ~= nil
	local damageDealt = math.max(1, Lists.round(attack.damage * resistMult * (if wasOffBalance then OFF_BALANCE_DAMAGE else 1)))
	local stunDamage = attack.stunDamage or 20
	-- A good shove uproots anyone
	local isRooted = self:isRooted() and not attack.pushesGuard
	local standsFirm = isRooted
		and self.action == "attack"
		and attack.damage < ROOTED_BREAK_DAMAGE
		and not attack.knocksDown
		and not attack.stumble
		and not attack.combo
		and damageDealt < self.hp
		and self.stunMeter + stunDamage < 100
	if standsFirm then
		self.hp -= damageDealt
		self.stunMeter += stunDamage
		self.hitFlashMs = 130
		return {
			landed = true,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = if attack.hobble == nil then nil else self:applyHobble(attack.hobble, attack.hobbleMs),
			damageDealt = damageDealt,
			stoodFirm = true,
		}
	end
	local knockback = math.abs(attack.knockbackX) * (if isRooted then ROOTED_KNOCKBACK else 1)
	self.stumbleKind = nil
	self.followUpFrom = nil
	self:loseMomentum()
	self.hp = math.max(0, self.hp - damageDealt)
	self.comboCount = 0
	self.comboResetTimerMs = 0
	self.currentAttack = nil
	self.isBlocking = false
	self.blockStunMs = 0
	self.hitFlashMs = 155

	local hobbleApplied = nil :: any
	if attack.hobble ~= nil then
		hobbleApplied = self:applyHobble(attack.hobble, attack.hobbleMs)
	end

	if self.hp <= 0 then
		self.hp = 0
		self:enterKo(awayDir, math.abs(attack.knockbackX))
		return {
			landed = true,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = hobbleApplied,
			damageDealt = damageDealt,
			wasOffBalance = wasOffBalance,
		}
	end

	if attack.pinned then
		return {
			landed = true,
			blocked = false,
			autoBlocked = false,
			stunned = false,
			hobbleApplied = hobbleApplied,
			damageDealt = damageDealt,
			wasOffBalance = wasOffBalance,
		}
	end

	-- Accumulate Stun Meter & check for dizzy stun threshold
	self.stunMeter = math.min(100, self.stunMeter + stunDamage)
	local stunned = false

	if self.stunMeter >= 100 then
		self.stunMeter = 0
		stunned = true
		self.action = "stunned"
		self.isCrouching = false
		self.stateTimerMs = STUNNED_DURATION_MS
		self.vx = awayDir * math.min(220, math.abs(attack.knockbackX) * 0.65)
		if not self.isGrounded and attack.knockbackY < 0 then
			self.vy = math.max(attack.knockbackY * 0.5, -220)
		end
		return {
			landed = true,
			blocked = false,
			autoBlocked = false,
			stunned = stunned,
			hobbleApplied = hobbleApplied,
			damageDealt = damageDealt,
			wasOffBalance = wasOffBalance,
		}
	end

	self.vx = awayDir * knockback
	if attack.knockbackY < 0 then
		self.vy = attack.knockbackY
		self.isGrounded = false
	end

	if attack.knocksDown then
		self.action = "knockdown"
		self.isCrouching = false
		self.hasFloorStun = attack.floorStunMs ~= nil
		self.stateTimerMs = math.max(480, attack.floorStunMs or attack.hitstunMs)
		self.vy = math.min(self.vy, if attack.knockbackY < 0 then attack.knockbackY else -220)
		self.isGrounded = false
	else
		self.action = "hitstun"
		self.isCrouching = false
		self.stateTimerMs = math.max(160, attack.hitstunMs)
		if attack.stumble and self.isGrounded then
			self.stumbleKind = attack.stumble
			if attack.stumble == "pulled" then
				self.vx = -self.vx
			else
				self.facing = (if self.facing == 1 then -1 else 1)
			end
		end
	end

	return {
		landed = true,
		blocked = false,
		autoBlocked = false,
		stunned = false,
		hobbleApplied = hobbleApplied,
		damageDealt = damageDealt,
		wasOffBalance = wasOffBalance,
	}
end

-- Returns whether a grab was pressed since the last call.
function Fighter:takeGrabPress()
	local pressed = self.pendingGrab
	self.pendingGrab = false
	return pressed
end

function Fighter:readGrapplePresses(input)
	if input == nil then
		return
	end
	self.pendingGrab = self.pendingGrab or (input.grabJustPressed == true)
	self.pendingHoldPress = aimSpotOf(input) or self.pendingHoldPress
	if hasAttackIntent(input) or input.jumpJustPressed or input.dodgeJustPressed then
		self.pendingStruggles += 1
	end
end

-- Returns the latest choice made while holding an opponent, once.
function Fighter:takeHoldPress()
	local pressed = self.pendingHoldPress
	self.pendingHoldPress = nil
	return pressed
end

-- Returns how many presses a held fighter has made to break free since the last call.
function Fighter:takeStruggles()
	local struggles = self.pendingStruggles
	self.pendingStruggles = 0
	return struggles
end

-- Answers a perfect block with the style's counter, if it has one.
function Fighter:counterAttack()
	local counter = self:styleSpec().counter
	if counter and self.action == "block" and self.isGrounded then
		self.blockStunMs = 0
		self:startAttack(counter)
	end
end

-- Comes out of a broken hold, sliding back and open for a moment.
function Fighter:breakAway(dir, speed, openMs)
	self.vx = dir * speed
	if openMs > 0 then
		self.action = "hitstun"
		self.stateTimerMs = openMs
		self.stumbleKind = nil
	end
end

function Fighter:preventGrabs(durationMs)
	self.grabImmuneMs = durationMs
end

function Fighter:canStartGrapple()
	return (self.isGrounded
		and self.blockStunMs <= 0
		and (self.action == "idle"
		or self.action == "walk"
		or self.action == "crouch"
		or self.action == "block"))
end

-- Grabs beat blocking, but not a dodge, a jump, or a strike that's already on its way.
function Fighter:canBeGrabbed()
	if not self.isGrounded or self.hp <= 0 or self.dodgeInvulnMs > 0 or self.grabImmuneMs > 0 then
		return false
	end
	if self.action == "special" then
		return ((self.currentAttack or Lists.NONE).combo or Lists.NONE).stopped == true
	end
	if self.action == "attack" and self.currentAttack ~= nil then
		local spec = ATTACK_SPECS[self.currentAttack.kind]
		return self.currentAttack.elapsedMs > spec.startupMs + spec.activeMs
	end
	return (self.action == "idle"
		or self.action == "walk"
		or self.action == "crouch"
		or self.action == "block"
		or self.action == "hitstun"
		or self.action == "stunned")
end

-- True when this fighter is blocking at the right height to grab an incoming kick.
function Fighter:canCatchKick(kind)
	return (ATTACK_SPECS[kind].catchable == true
		and self.isGrounded
		and self.action == "block"
		and self:canGuardAttack(ATTACK_SPECS[kind].aimZone))
end

function Fighter:enterGrapple(role, facing)
	self.action = role
	self:loseMomentum()
	self.facing = facing
	self.vx = 0
	self.vy = 0
	self.currentAttack = nil
	self.isBlocking = false
	self.isCrouching = false
	self.blockStunMs = 0
	self.pendingGrab = false
	self.pendingHoldPress = nil
	self.pendingStruggles = 0
	self.heldBy = nil
	self.bufferedJump = nil
	self:clearBufferedInput()
	self:setGrapplePose(nil, 0, 0)
end

function Fighter:setGrapplePose(move, windup, recovery, elapsedMs)
	if elapsedMs == nil then
		elapsedMs = 0
	end
	self.grapplePose = { move = move, windup = windup, recovery = recovery, elapsedMs = elapsedMs }
end

function Fighter:leaveGrapple()
	if self.action == "grapple" or self.action == "grabbed" then
		self.action = "idle"
	end
end

-- Counts a landed grapple move toward the combo and returns its damage.
function Fighter:landGrappleMove(move)
	local spec = GRAPPLE_MOVES[move]
	self.comboCount += 1
	self.comboResetTimerMs = COMBO_RESET_MS
	self:gainXp(18)
	local isLimbHurt = (spec.limb == "arm" and self.hobbles.armHurtMs > 0)
		or (spec.limb == "leg" and self.hobbles.limpMs > 0)
	local strengthMult = 1 + self.stats.strength * STAT_EFFECTS.strength.damageMultPerPt
	return math.max(1, Lists.round(spec.damage * strengthMult * (if isLimbHurt then HURT_LIMB_DAMAGE else 1)))
end

-- Knocked off balance after a strike meets a perfect block.
function Fighter:stagger(durationMs, awayDir)
	if (self.action ~= "attack" and self.action ~= "special") or not self.isGrounded then
		return
	end
	self.action = "hitstun"
	self.currentAttack = nil
	self.isCrouching = false
	self.stateTimerMs = durationMs
	self.vx = awayDir * 90
	self:clearBufferedInput()
end

function Fighter:reset(x, facing)
	self:clearRoundTransientState()

	self.x = x
	self.y = self.stageConfig.groundY
	self.prevX = self.x
	self.prevY = self.y
	self.vx = 0
	self.vy = 0
	self.facing = facing

	self.maxHp = self.baseMaxHp + self.stats.endurance * STAT_EFFECTS.endurance.maxHpPerPt
	self.hp = self.maxHp
	self.stamina = self.maxStamina
	self.comboCount = 0
	self.comboResetTimerMs = 0

	self.action = "idle"
	self.isGrounded = true
	self.isCrouching = false
	self.wasCrouching = false
	self.isBlocking = false
	self.airAttackUsed = false

	self.stateTimerMs = 0
	self.dodgeInvulnMs = 0
	self.ghostSampleTimerMs = 0
	if self.afterimages then
		self.afterimages:clear()
	end

	self.currentAttack = nil
	self.followUpFrom = nil
	self.followUpMs = 0
	self.raisedKicks = 0
	self.plantedMs = 0
	self:loseMomentum()
	self.raisedPress = nil
	self.stumbleKind = nil
	self.crouchRiseTimerMs = 0
	self.hitFlashMs = 0
	self.blockFlashMs = 0
	self.blockStunMs = 0
	self.perfectBlockMs = 0
	self.perfectBlockRetryMs = 0
	self.grabImmuneMs = 0
	self.pendingGrab = false
	self.bufferedJump = nil
	self.airAttackWaitMs = 0
	self.hasFloorStun = false
	self:clearBufferedInput()
	self.staminaRegenDelayMs = 0
end

function Fighter:setVictory()
	if self.action == "ko" then
		return
	end
	self.action = "victory"
	self.currentAttack = nil
	self.isBlocking = false
	self.isCrouching = false
	self.dodgeInvulnMs = 0
	self.vx = 0
end

function Fighter:getEffectiveFloorY()
	return if self.supportY ~= nil
		then math.min(self.stageConfig.groundY, self.supportY)
		else self.stageConfig.groundY
end

function Fighter:getEffectiveWalkSpeed()
	local speedStatMult = 1 + self.stats.speed * STAT_EFFECTS.speed.moveMultPerPt
	local boostMult = if self.speedBoostMs > 0 then 1.35 else 1
	local limpMult = if self.hobbles.limpMs > 0 then 0.72 else 1
	return WALK_SPEED * self:styleSpec().walkSpeed * speedStatMult * boostMult * limpMult
end

function Fighter:getEffectiveDodgeSpeed()
	local speedStatMult = 1 + self.stats.speed * STAT_EFFECTS.speed.moveMultPerPt
	return DODGE_SPEED * speedStatMult
end

function Fighter:getEffectiveJumpVy()
	local limpMult = if self.hobbles.limpMs > 0 then 0.86 else 1
	return JUMP_VY * limpMult
end

function Fighter:getEffectiveRecoveryMs(spec)
	local speedFactor = math.max(0.35, 1 - self.stats.speed * STAT_EFFECTS.speed.recoveryReductionPerPt)
	local slowFactor = if self.hobbles.slowReactMs > 0 then 1.28 else 1
	return spec.recoveryMs * speedFactor * slowFactor
end

function Fighter:computeOutgoingDamage(kind, baseDamage)
	local isPunch = ATTACK_SPECS[kind].limb == "arm"
	local source7 = self:styleSpec()
	local punchDamage, kickDamage = source7.punchDamage, source7.kickDamage
	local styleMult = if isPunch then punchDamage else kickDamage
	local strengthMult = 1 + self.stats.strength * STAT_EFFECTS.strength.damageMultPerPt
	local isLimbHurt = if isPunch then self.hobbles.armHurtMs > 0 else self.hobbles.limpMs > 0
	local limbMult = if isLimbHurt then HURT_LIMB_DAMAGE else 1
	local rootMult = if self:isRooted() then ROOTED_DAMAGE else 1
	return math.max(1, Lists.round(baseDamage * styleMult * strengthMult * limbMult * rootMult))
end

function Fighter:applyHobble(kind, limpMs)
	if limpMs == nil then
		limpMs = LIMP_DURATION_MS
	end
	if kind == "limp" then
		self.hobbles.limpMs = math.max(self.hobbles.limpMs, limpMs)
		return "limp"
	elseif kind == "arm_hurt" then
		self.hobbles.armHurtMs = ARM_HURT_DURATION_MS
		return "arm_hurt"
	elseif kind == "slow_react" then
		self.hobbles.slowReactMs = SLOW_REACT_DURATION_MS
		return "slow_react"
	end
end

function Fighter:tickTimers(dtMs)
	self.airAttackWaitMs = math.max(0, self.airAttackWaitMs - dtMs)
	self.grabImmuneMs = math.max(0, self.grabImmuneMs - dtMs)
	self.perfectBlockMs = math.max(0, self.perfectBlockMs - dtMs)
	self.perfectBlockRetryMs = math.max(0, self.perfectBlockRetryMs - dtMs)
	if self.hitFlashMs > 0 then
		self.hitFlashMs = math.max(0, self.hitFlashMs - dtMs)
	end
	if self.blockFlashMs > 0 then
		self.blockFlashMs = math.max(0, self.blockFlashMs - dtMs)
	end
	if self.bufferedInput ~= nil and not self:isCommittedToMove() then
		self.bufferedInputMs -= dtMs
		if self.bufferedInputMs <= 0 then
			self:clearBufferedInput()
		end
	end
	if self.blockStunMs > 0 then
		self.blockStunMs = math.max(0, self.blockStunMs - dtMs)
	end
	if self.staminaRegenDelayMs > 0 then
		self.staminaRegenDelayMs = math.max(0, self.staminaRegenDelayMs - dtMs)
	end
	if self.followUpMs > 0 then
		self.followUpMs = math.max(0, self.followUpMs - dtMs)
		if self.followUpMs <= 0 then
			self.followUpFrom = nil
		end
	end
	self:updateRoot(dtMs)
	if self.momentumMs > 0 and self.action ~= "attack" then
		self.momentumMs -= dtMs
		if self.momentumMs <= 0 then
			self:loseMomentum()
		end
	end
	if self.crouchRiseTimerMs > 0 then
		self.crouchRiseTimerMs = math.max(0, self.crouchRiseTimerMs - dtMs)
	end
	if self.dodgeInvulnMs > 0 then
		self.dodgeInvulnMs = math.max(0, self.dodgeInvulnMs - dtMs)
	end
	if self.speedBoostMs > 0 then
		self.speedBoostMs = math.max(0, self.speedBoostMs - dtMs)
	end

	if self.hobbles.limpMs > 0 then
		self.hobbles.limpMs = math.max(0, self.hobbles.limpMs - dtMs)
	end
	if self.hobbles.armHurtMs > 0 then
		self.hobbles.armHurtMs = math.max(0, self.hobbles.armHurtMs - dtMs)
	end
	if self.hobbles.slowReactMs > 0 then
		self.hobbles.slowReactMs = math.max(0, self.hobbles.slowReactMs - dtMs)
	end

	if self.stunMeter > 0 and self.action ~= "stunned" then
		self.stunMeter = math.max(0, self.stunMeter - STUN_DECAY_PER_SEC * (dtMs / 1000))
	end

	if self.comboCount > 0 then
		self.comboResetTimerMs -= dtMs
		if self.comboResetTimerMs <= 0 then
			self.comboCount = 0
			self.comboResetTimerMs = 0
		end
	end

	if self.afterimages then
		self.afterimages:age(dtMs)
	end
end

function Fighter:gainXp(amount)
	self.xp += amount
	while self.xp >= 100 do
		self.xp -= 100
		self.skillLevel += 1
	end
end

function Fighter:regenerateStamina(dt, ratePerSec)
	if self.staminaRegenDelayMs > 0 or self.stamina >= self.maxStamina then
		return
	end
	local enduranceMult = 1 + self.stats.endurance * STAT_EFFECTS.endurance.staminaRegenMultPerPt
	self.stamina = math.min(self.maxStamina, self.stamina + ratePerSec * enduranceMult * dt)
end

function Fighter:canGuardAttack(aimZone)
	if (self.action ~= "block" and not self.isBlocking) or self.stamina < 4 then
		return false
	end
	if self.isCrouching then
		return aimZone == "low" or aimZone == "mid"
	end
	return aimZone == "high" or aimZone == "mid"
end

function Fighter:enterKo(awayDir, knockbackMag)
	self.action = "ko"
	self.currentAttack = nil
	self.isBlocking = false
	self.isCrouching = false
	self.dodgeInvulnMs = 0
	self.vx = awayDir * math.max(220, knockbackMag * 0.85)
	if self.isGrounded or self.vy >= -80 then
		self.vy = -290
		self.isGrounded = false
	end
end

function Fighter:clearBufferedInput()
	self.bufferedInput = nil
	self.bufferedInputMs = 0
end

-- True while the fighter is committed to a move and cannot start a new one yet.
function Fighter:isCommittedToMove()
	return (self.action == "attack"
		or self.action == "special"
		or self.action == "dodge"
		or self.action == "roll"
		or self.action == "backflip"
		or self.blockStunMs > 0)
end

-- Remembers a jump pressed while busy or just before landing, so it isn't lost.
function Fighter:resolveBufferedJump(input, dtMs)
	if input.jumpJustPressed then
		self.bufferedJump = { moveX = input.moveX, msLeft = JUMP_BUFFER_MS }
	elseif self.bufferedJump ~= nil then
		self.bufferedJump.msLeft -= dtMs
		if self.bufferedJump.msLeft <= 0 then
			self.bufferedJump = nil
		end
	end
	if self.bufferedJump == nil or not self.isGrounded or self:isCommittedToMove() then
		return input
	end
	local moveX = self.bufferedJump.moveX
	self.bufferedJump = nil
	local copy8 = table.clone(input)
	copy8.moveX = moveX
	copy8.jumpJustPressed = true
	return copy8
end

-- Stores attack presses the fighter can't act on yet, and hands the stored press back
-- on the first frame they can. A newer press always replaces an older one.
function Fighter:resolveBufferedInput(input)
	self:rememberAttackInput(input)
	local buffered = self.bufferedInput
	if buffered == nil or self:isCommittedToMove() then
		return input
	end

	local canStart = self.isGrounded
		or (not self.airAttackUsed and self.airAttackWaitMs <= 0 and not buffered.specialJustPressed)
	if not canStart then
		return input
	end

	self:clearBufferedInput()
	if hasAttackIntent(input) then
		local copy9 = table.clone(input)
		copy9.grabJustPressed = buffered.grabJustPressed
		return copy9
	end
	local copy10 = table.clone(input)
	copy10.aimY = buffered.aimY
	copy10.crouchHeld = buffered.crouchHeld
	copy10.punchJustPressed = buffered.punchJustPressed
	copy10.kickJustPressed = buffered.kickJustPressed
	copy10.specialJustPressed = buffered.specialJustPressed
	copy10.rightStickAttack = buffered.rightStickAttack
	copy10.grabJustPressed = buffered.grabJustPressed
	return copy10
end

-- The strike a press leads to in this fighter's style, or nil if it can't start one.
-- `pressed` is what the same press gives on its own.
function Fighter:selectTriggeredAttack(input, crouching)
	if crouching == nil then
		crouching = self.isCrouching or input.crouchHeld
	end
	local slot = self:selectStrikeSlot(input, crouching)
	if slot == nil then
		return nil
	end
	local source11 = self:styleSpec()
	local strikes, followUps, raisedLeg = source11.strikes, source11.followUps, source11.raisedLeg
	local pressed = strikes[slot]
	local raisedKick = self:raisedKick()
	if raisedLeg and raisedKick ~= nil and pressed == self.raisedPress then
		local next = (((table.find(raisedLeg, raisedKick) or 0) - 1) + 1) % #raisedLeg
		return { kind = raisedLeg[next + 1], pressed = pressed }
	end
	return { kind = (self.followUpFrom == pressed and followUps[pressed]) or pressed, pressed = pressed }
end

function Fighter:selectStrikeSlot(input, crouching)
	local sector = input.rightStickAttack

	if not self.isGrounded then
		local spot = if self.airAttackUsed or self.airAttackWaitMs > 0 then nil else aimSpotOf(input)
		return spot and `air_{spot}`
	end

	if sector ~= nil then
		if crouching and sector == "straight_punch" then
			return "low_punch"
		end
		if
			crouching
				and (sector == "straight_kick" or sector == "lower_kick" or sector == "leg_kick")
		then
			return "low_sweep"
		end
		return sector
	end

	if input.punchJustPressed then
		if input.aimY < -0.4 or (self.crouchRiseTimerMs > 0 and not input.crouchHeld) then
			return "uppercut"
		end
		return if crouching or input.aimY > 0.4 then "low_punch" else "straight_punch"
	end

	if input.kickJustPressed then
		if crouching or input.aimY > 0.4 then
			return "low_sweep"
		end
		return if input.aimY < -0.4 then "high_kick" else "straight_kick"
	end

	return nil
end

function Fighter:startAttack(chosenKind, pressed)
	if pressed == nil then
		pressed = chosenKind
	end
	local distance = math.abs(self.opponentX - self.x)
	local kind = varyAttack(chosenKind, self:styleSpec().surprises, distance, self.random)
	local spec = ATTACK_SPECS[kind]
	local fromRaisedLeg = self:raisedKick() ~= nil
	self.raisedKicks = (if self:isRaisedLegKick(kind) then (if fromRaisedLeg then self.raisedKicks else 0) + 1 else 0)
	self.raisedPress = pressed
	self:buildMomentum(kind)
	self.action = "attack"
	self.isBlocking = false
	self.isCrouching = spec.lowProfile
	self.attackPress = nil
	self.currentAttack = {
		kind = kind,
		elapsedMs = if fromRaisedLeg
			then RAISED_LEG_HEAD_START_MS
			else self:momentumFor(kind) * MOMENTUM_HEAD_START_MS,
		connected = false,
		hitIndex = 0,
		fromRaisedLeg = fromRaisedLeg,
	}
	self.followUpFrom = nil

	if chosenKind == self:styleSpec().strikes.uppercut then
		self.crouchRiseTimerMs = 0
	end

	if self.stamina > 0 then
		self.stamina = math.max(0, self.stamina - spec.staminaCost)
		self.staminaRegenDelayMs = math.max(self.staminaRegenDelayMs, 260)
	end

	if spec.air then
		self.airAttackUsed = true
		-- Turns to an opponent this fighter has jumped over
		if distance > 8 and distance <= AIR_STEER_RANGE_PX then
			self.facing = (if self.opponentX > self.x then 1 else -1)
		end
		self.vy = spec.air.rise
	else
		self.vx = self.facing * spec.lungeVx
		if spec.evadeMs ~= nil then
			self.dodgeInvulnMs = spec.evadeMs
			self.ghostSampleTimerMs = 60
		end
		if kind == "slide_attack" then
			if self.afterimages then
				self.afterimages:add(-self.facing * 20, 0, 35)
			end
			self.ghostSampleTimerMs = 60
		end
	end
end

-- Carries an air attack to the opponent, and keeps it ready to hit until the fighter lands.
function Fighter:steerAirAttack(attack, spec, dtMs)
	local air = spec.air
	if not air or self.isGrounded then
		return
	end
	local justReady = attack.elapsedMs >= spec.startupMs and attack.elapsedMs - dtMs < spec.startupMs
	if justReady and air.dive ~= nil then
		self.vy = air.dive
	end
	attack.elapsedMs = math.min(attack.elapsedMs, spec.startupMs + spec.activeMs * 0.6)
	if attack.connected then
		return
	end
	local ahead = (self.opponentX - self.x) * self.facing
	self.vx = (if ahead > 0 and ahead <= AIR_STEER_RANGE_PX
		then self.facing * clamp((ahead - spec.reach * 0.6) * 12, 0, air.speed)
		else self.facing * math.max(self.vx * self.facing, air.speed * 0.6))
end

function Fighter:startAutoCombo()
	if self.combatPoints >= SPECIAL_COST then
		self.combatPoints = clamp(self.combatPoints - SPECIAL_COST, 0, MAX_COMBAT_POINTS)
	elseif self.storedSpecials > 0 then
		self.storedSpecials -= 1
	end
	self.action = "special"
	self.isBlocking = false
	self.isCrouching = false
	self.followUpFrom = nil
	if self.afterimages then
		self.afterimages:add(-self.facing * 22, 0, 30)
	end
	self.ghostSampleTimerMs = 55
	self:startComboMove(0, COMBO_LEAD_IN_MS)
end

-- Starts one of the combo's moves, after stepping in for `leadInMs`.
function Fighter:startComboMove(move, leadInMs)
	if leadInMs == nil then
		leadInMs = 0
	end
	local kind = self:styleSpec().autoCombo.moves[move + 1]
	if ATTACK_SPECS[kind].air then
		self.vy = COMBO_HOP_VY
		self.isGrounded = false
	end
	self.currentAttack = {
		kind = kind,
		elapsedMs = -leadInMs,
		connected = false,
		hitIndex = 0,
		combo = { move = move, landed = false, stopped = false },
	}
end

-- Plays an auto combo. Each move that lands leads straight into the next. If one is blocked or
-- misses, the combo ends there and leaves the fighter open.
function Fighter:updateSpecialState(dt, dtMs)
	local attack = self.currentAttack
	local combo = (attack or Lists.NONE).combo
	if not attack or not combo then
		self.action = (if self.isGrounded then "idle" else "fall")
		self:integratePhysics(dt)
		return
	end

	attack.elapsedMs += dtMs
	self:countLaterHits(attack)
	local spec = ATTACK_SPECS[attack.kind]
	local activeEndMs = spec.startupMs + spec.activeMs
	if attack.elapsedMs >= activeEndMs then
		combo.stopped = combo.stopped or (not combo.landed)
		if not combo.stopped and combo.move + 1 < #self:styleSpec().autoCombo.moves then
			self:startComboMove(combo.move + 1)
		end
	end

	if attack.elapsedMs < activeEndMs and not combo.stopped then
		self:chaseOpponent(spec, if combo.move == 0 then COMBO_STEP_IN_SPEED else COMBO_CHASE_SPEED)
		self.ghostSampleTimerMs -= dtMs
		if self.ghostSampleTimerMs <= 0 then
			self.ghostSampleTimerMs = 62
			if self.afterimages then
				self.afterimages:add(0, 0, 0, 3)
			end
		end
	elseif self.isGrounded then
		self:applyGroundFriction(dt, GROUND_FRICTION * 1.25)
	end
	self:integratePhysics(dt)

	local openMs = if combo.stopped then COMBO_FAIL_MS else 0
	if
		self.currentAttack == attack
			and attack.elapsedMs >= activeEndMs + self:getEffectiveRecoveryMs(spec) + openMs
	then
		self.currentAttack = nil
		self.action = (if self.isGrounded then "idle" elseif self.vy < 0 then "jump" else "fall")
	end
end

-- Moves in until the strike is well within reach, but never faster than `maxSpeed`.
function Fighter:chaseOpponent(spec, maxSpeed)
	local ahead = (self.opponentX - self.x) * self.facing
	local gap = ahead - spec.reach * 0.72
	-- Closing the gap over a few steps keeps this from overshooting
	self.vx = self.facing * clamp(gap * 20, 0, maxSpeed)
end

-- Lets a move that lands several hits strike again each time the next one comes around.
function Fighter:countLaterHits(attack)
	local nextHitMs = (ATTACK_SPECS[attack.kind].laterHitsAtMs or Lists.NONE)[attack.hitIndex + 1]
	if nextHitMs ~= nil and attack.elapsedMs >= nextHitMs then
		attack.hitIndex += 1
		attack.connected = false
	end
end

function Fighter:startJump(moveX)
	local relMove = moveX * self.facing
	self.vy = self:getEffectiveJumpVy()
	self.isGrounded = false
	self.airAttackUsed = false
	self.airAttackWaitMs = AIR_ATTACK_WAIT_MS
	self.isCrouching = false
	self.isBlocking = false
	if relMove > 0.32 then
		self.vx = self.facing * JUMP_FORWARD_VX
	elseif math.abs(moveX) > 0.12 then
		self.vx = clamp(moveX, -1, 1) * self:getEffectiveWalkSpeed() * 0.96
	end
	self.action = "jump"
end

function Fighter:startBackflip()
	if self.afterimages then
		self.afterimages:clear()
	end
	if self.afterimages then
		self.afterimages:add(self.facing * 16, 4, 40)
	end
	self.action = "backflip"
	self.vy = BACKFLIP_VY
	self.vx = -self.facing * BACKFLIP_VX
	self.isGrounded = false
	self.airAttackUsed = false
	self.isBlocking = false
	self.isCrouching = false
	self.currentAttack = nil
	self.dodgeInvulnMs = BACKFLIP_IFRAMES_MS
	self.stateTimerMs = BACKFLIP_DURATION_MS
	self.ghostSampleTimerMs = 70
end

function Fighter:updateBackflipState(dt, dtMs, input)
	self.stateTimerMs -= dtMs
	self.ghostSampleTimerMs -= dtMs

	local elapsedMs = BACKFLIP_DURATION_MS - math.max(0, self.stateTimerMs)
	if elapsedMs >= BACKFLIP_CANCEL_AFTER_MS and not self.isGrounded then
		local midairAttack = self:selectTriggeredAttack(self.bufferedInput or input)
		if midairAttack ~= nil then
			self:clearBufferedInput()
			self.stateTimerMs = 0
			self.dodgeInvulnMs = 0
			self:startAttack(midairAttack.kind, midairAttack.pressed)
			self:integratePhysics(dt)
			return
		end
	end

	if self.ghostSampleTimerMs <= 0 and self.stateTimerMs > 70 then
		self.ghostSampleTimerMs = 75
		if self.afterimages then
			self.afterimages:add(0, 0, 0, 2)
		end
	end

	self:regenerateStamina(dt, 18)
	self:integratePhysics(dt)

	if not self.isGrounded and self.stateTimerMs <= 0 then
		self.stateTimerMs = 0
		self.action = (if self.vy < 0 then "jump" else "fall")
	end
end

function Fighter:startRoll()
	if self.afterimages then
		self.afterimages:clear()
	end
	if self.afterimages then
		self.afterimages:add(self.facing * 20, 0, 40)
	end
	local lowStamina = self.stamina < ROLL_STAMINA_COST
	self.stamina = math.max(0, self.stamina - ROLL_STAMINA_COST)
	self.staminaRegenDelayMs = 340

	local speedMult = (if lowStamina then 0.85 else 1) * (1 + self.stats.speed * STAT_EFFECTS.speed.moveMultPerPt)
	self.action = "roll"
	self.isBlocking = false
	self.isCrouching = true
	self.currentAttack = nil
	self.dodgeDir = (if self.facing == 1 then -1 else 1)
	self.stateTimerMs = ROLL_DURATION_MS
	self.dodgeInvulnMs = ROLL_IFRAMES_MS
	self.vx = -self.facing * ROLL_SPEED * speedMult
	self.ghostSampleTimerMs = 65
end

function Fighter:updateRollState(dt, dtMs)
	self.stateTimerMs -= dtMs
	self.ghostSampleTimerMs -= dtMs

	if self.ghostSampleTimerMs <= 0 and self.stateTimerMs > 45 then
		self.ghostSampleTimerMs = 65
		if self.afterimages then
			self.afterimages:add(0, 0, 0, 2)
		end
	end

	local baseRollSpeed = ROLL_SPEED * (1 + self.stats.speed * STAT_EFFECTS.speed.moveMultPerPt)
	local progress = 1 - math.max(0, self.stateTimerMs) / ROLL_DURATION_MS
	if progress >= 0.74 then
		local ease = 1 - (progress - 0.74) / 0.26
		local maxSpd = baseRollSpeed * math.max(0.24, ease)
		if math.abs(self.vx) > maxSpd then
			self.vx = math.sign(self.vx) * maxSpd
		end
	end

	self:integratePhysics(dt)

	if self.stateTimerMs <= 0 then
		self.stateTimerMs = 0
		self.isCrouching = false
		self.vx *= 0.25
		self.action = (if self.isGrounded then "idle" else "fall")
	end
end

function Fighter:startDodge(input)
	local dir = if math.abs(input.moveX) > 0.16
		then if input.moveX > 0
		then 1
		else -1
		elseif self.facing == 1
		then -1
		else 1

	local dodgeSpeed = self:getEffectiveDodgeSpeed()
	self.stamina = math.max(0, self.stamina - DODGE_STAMINA_COST)
	self.staminaRegenDelayMs = 380
	self.action = "dodge"
	self.isBlocking = false
	self.isCrouching = false
	self.currentAttack = nil
	self.dodgeDir = dir
	self.stateTimerMs = DODGE_DURATION_MS
	self.dodgeInvulnMs = DODGE_IFRAMES_MS
	self.vx = dir * dodgeSpeed

	-- Two trails appear at once, so even a short dodge reads as fast
	if self.afterimages then
		self.afterimages:clear()
	end
	if self.afterimages then
		self.afterimages:add(-dir * 38, 0, 75)
	end
	if self.afterimages then
		self.afterimages:add(-dir * 18, 0, 25)
	end
	self.ghostSampleTimerMs = 55
end

function Fighter:updateDodgeState(dt, dtMs)
	self.stateTimerMs -= dtMs
	self.ghostSampleTimerMs -= dtMs

	if self.ghostSampleTimerMs <= 0 and self.stateTimerMs > 40 then
		self.ghostSampleTimerMs = 60
		if self.afterimages then
			self.afterimages:add(0, 0, 0, 2)
		end
	end

	local dodgeSpeed = self:getEffectiveDodgeSpeed()
	local progress = 1 - math.max(0, self.stateTimerMs) / DODGE_DURATION_MS
	if progress < 0.72 then
		self.vx = self.dodgeDir * dodgeSpeed
	else
		local ease = 1 - (progress - 0.72) / 0.28
		self.vx = self.dodgeDir * dodgeSpeed * math.max(0.2, ease)
	end

	self:integratePhysics(dt)

	if self.stateTimerMs <= 0 then
		self.stateTimerMs = 0
		self.vx *= 0.25
		self.action = (if self.isGrounded then "idle" else "fall")
	end
end

-- True when jump was pressed at nearly the same time as a standing strike, meaning an air attack.
function Fighter:canCancelIntoJump(attack, input)
	return (input.jumpJustPressed
		and self.isGrounded
		and self.attackPress ~= nil
		and not attack.connected
		and attack.elapsedMs <= math.min(JUMP_CANCEL_MS, ATTACK_SPECS[attack.kind].startupMs))
end

function Fighter:updateAttackState(dt, dtMs, input)
	if self.currentAttack == nil then
		self.action = (if self.isGrounded then "idle" else "fall")
		self:integratePhysics(dt)
		return
	end

	self.currentAttack.elapsedMs += dtMs
	self:countLaterHits(self.currentAttack)
	local currentKind = self.currentAttack.kind
	local spec = ATTACK_SPECS[currentKind]
	if self:canCancelIntoJump(self.currentAttack, input) then
		local press = self.attackPress
		self.currentAttack = nil
		self:startJump(input.moveX)
		if press then
			self:rememberAttackInput(press)
		end
		self:integratePhysics(dt)
		return
	end
	self:steerAirAttack(self.currentAttack, spec, dtMs)
	local recoveryMs = self:getEffectiveRecoveryMs(spec)
	local totalMs = spec.startupMs + spec.activeMs + recoveryMs
	local cancelWindowStartMs = spec.startupMs + spec.activeMs + 20

	-- Allow dodge or down-diagonal roll/slide canceling during recovery
	if self.isGrounded and self.currentAttack.elapsedMs >= cancelWindowStartMs then
		if input.downDiagonalJustPressed then
			local relMove = input.moveX * self.facing
			if relMove < -0.32 then
				self:startRoll()
				self:integratePhysics(dt)
				return
			end
			if relMove > 0.32 and currentKind ~= "slide_attack" then
				self:startAttack("slide_attack")
				self:integratePhysics(dt)
				return
			end
		end

		if input.dodgeJustPressed and self.stamina >= DODGE_STAMINA_COST then
			self:startDodge(input)
			self:integratePhysics(dt)
			return
		end

		-- Light strikes chain early into a different remembered strike. Heavier strikes, and
		-- repeats of the same strike, play the remembered press once this one finishes.
		if self.bufferedInput ~= nil and spec.chainsEarly then
			local next = self:selectTriggeredAttack(self.bufferedInput, self.bufferedInput.crouchHeld)
			local nextKind = if (next or Lists.NONE).kind == currentKind
				then (self:styleSpec().followUps[currentKind] or currentKind)
				else (next or Lists.NONE).kind
			-- After the last kick in a row the foot has to come down first
			local mustLand = nextKind ~= nil
				and self:isRaisedLegKick(currentKind)
				and self:isRaisedLegKick(nextKind)
				and self:raisedKick() == nil
			if next and nextKind ~= nil and nextKind ~= currentKind and not mustLand then
				self:clearBufferedInput()
				self:startAttack(nextKind, next.pressed)
				self:integratePhysics(dt)
				return
			end
		end
	end

	if currentKind == "slide_attack" and self.currentAttack.elapsedMs < spec.startupMs + spec.activeMs then
		self.ghostSampleTimerMs -= dtMs
		if self.ghostSampleTimerMs <= 0 then
			self.ghostSampleTimerMs = 70
			if self.afterimages then
				self.afterimages:add(0, 0, 0, 2)
			end
		end
	end

	if self:isPassingBy() and self.isGrounded then
		self.vx = self.facing * (spec.passSpeed or 0)
		self.ghostSampleTimerMs -= dtMs
		if self.ghostSampleTimerMs <= 0 then
			self.ghostSampleTimerMs = 70
			if self.afterimages then
				self.afterimages:add(0, 0, 0, 2)
			end
		end
		self:integratePhysics(dt)
		return
	end
	if spec.passSpeed ~= nil and (self.opponentX - self.x) * self.facing < -2 then
		-- Plants the feet and turns to the opponent it has just gone past
		self.facing = (if self.facing == 1 then -1 else 1)
		self.vx = 0
	end

	local isChasing = spec.chaseSpeed ~= nil
		and not self.currentAttack.connected
		and self.currentAttack.elapsedMs < spec.startupMs + spec.activeMs
	if isChasing and spec.chaseSpeed ~= nil and self.isGrounded then
		self:chaseOpponent(spec, spec.chaseSpeed)
	elseif self.isGrounded then
		local inActiveWindow = self.currentAttack.elapsedMs < spec.startupMs + spec.activeMs
		local friction = if inActiveWindow
			then if currentKind == "slide_attack"
			then GROUND_FRICTION * 0.24
			else GROUND_FRICTION * 0.42
			else GROUND_FRICTION * 1.1
		self:applyGroundFriction(dt, friction)
	end

	self:integratePhysics(dt)

	if self.currentAttack ~= nil and self.currentAttack.elapsedMs >= totalMs then
		local finishedKind = self.currentAttack.kind
		self.currentAttack = nil
		self.isCrouching = false
		self.followUpFrom = finishedKind
		self.followUpMs = (if self:isRaisedLegKick(finishedKind) then RAISED_LEG_MS else FOLLOW_UP_WINDOW_MS)
		self.action = (if self.isGrounded then "idle" elseif self.vy < 0 then "jump" else "fall")
	end
end

function Fighter:updateStunState(dt, dtMs)
	self.stateTimerMs -= dtMs
	if self.isGrounded then
		self:applyGroundFriction(dt, GROUND_FRICTION * 0.85)
	else
		self:applyGroundFriction(dt, HITSTUN_AIR_DRAG)
	end

	self:integratePhysics(dt)

	if self.stateTimerMs <= 0 then
		self.stateTimerMs = 0
		if self.isGrounded then
			self.action = "idle"
		elseif self.action == "hitstun" then
			self.action = (if self.vy < 0 then "jump" else "fall")
		end
	end
end

function Fighter:updateDizzyStunState(dt, dtMs)
	self.stateTimerMs -= dtMs
	if self.isGrounded then
		self:applyGroundFriction(dt, GROUND_FRICTION * 0.95)
	else
		self:applyGroundFriction(dt, HITSTUN_AIR_DRAG)
	end

	self:integratePhysics(dt)

	if self.stateTimerMs <= 0 then
		self.stateTimerMs = 0
		self.action = (if self.isGrounded then "idle" elseif self.vy < 0 then "jump" else "fall")
	end
end

function Fighter:updateKoPhysics(dt)
	if self.isGrounded then
		self:applyGroundFriction(dt, GROUND_FRICTION * 0.75)
	else
		self:applyGroundFriction(dt, HITSTUN_AIR_DRAG * 0.6)
	end
	self:integratePhysics(dt)
end

function Fighter:updateVictoryPhysics(dt, opponentX)
	if self.isGrounded and math.abs(opponentX - self.x) > 4 then
		self.facing = (if opponentX >= self.x then 1 else -1)
	end
	if self.isGrounded then
		self:applyGroundFriction(dt, GROUND_FRICTION)
	end
	self:integratePhysics(dt)
end

function Fighter:applyGroundFriction(dt, decel)
	self.vx = moveToward(self.vx, 0, decel * dt)
end

function Fighter:integratePhysics(dt)
	local floorY = self:getEffectiveFloorY()
	if self.isGrounded and self.y < floorY - 2 then
		self.isGrounded = false
		self.isCrouching = false
		self.isBlocking = false
		if
			self.action == "idle"
				or self.action == "walk"
				or self.action == "crouch"
				or self.action == "block"
		then
			self.action = "fall"
		end
	end

	if not self.isGrounded then
		self.vy += GRAVITY * dt
	end

	self.x += self.vx * dt
	self.y += self.vy * dt

	if self.y >= floorY and (self.vy >= 0 or floorY >= self.stageConfig.groundY) then
		self.y = floorY
		if self.action == "ko" and self.vy > 230 then
			self.vy = -self.vy * 0.24
		else
			local wasAirborne = not self.isGrounded
			self.vy = 0
			self.isGrounded = true
			self.airAttackUsed = false

			if
				wasAirborne
					and self.action == "attack"
					and self.currentAttack ~= nil
					and ATTACK_SPECS[self.currentAttack.kind].air
			then
				self.currentAttack = nil
				self.action = "idle"
				self.vx *= 0.4
			elseif
				wasAirborne
					and (self.action == "jump" or self.action == "fall" or self.action == "backflip")
			then
				self.stateTimerMs = 0
				self.action = "idle"
				if math.abs(self.vx) > WALK_SPEED then
					self.vx *= 0.4
				end
			end
		end
	end

	local minX = self.stageConfig.worldLeft + 42
	local maxX = self.stageConfig.worldRight - 42
	if self.x < minX then
		self.x = minX
		if self.vx < 0 then
			self.vx = 0
		end
	elseif self.x > maxX then
		self.x = maxX
		if self.vx > 0 then
			self.vx = 0
		end
	end
end

function hasAttackIntent(input)
	return (input.punchJustPressed
		or input.kickJustPressed
		or input.specialJustPressed
		or input.grabJustPressed == true
		or (input.rightStickAttack) ~= nil)
end

return {
	BACKFLIP_DURATION_MS = BACKFLIP_DURATION_MS,
	ROLL_DURATION_MS = ROLL_DURATION_MS,
	MAX_RAISED_KICKS = MAX_RAISED_KICKS,
	COMBO_LEAD_IN_MS = COMBO_LEAD_IN_MS,
	GET_UP_MS = GET_UP_MS,
	Fighter = Fighter,
}

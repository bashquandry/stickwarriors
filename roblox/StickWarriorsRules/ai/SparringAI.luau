--!nonstrict
-- Made from src/ai/SparringAI.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local GameDesignModule = require("../data/GameDesign")
local GRAPPLE_MOVES = GameDesignModule.GRAPPLE_MOVES
local StylesModule = require("../data/Styles")
local STYLES = StylesModule.STYLES
local AttackSpecsModule = require("../sim/AttackSpecs")
local ATTACK_SPECS = AttackSpecsModule.ATTACK_SPECS
local InputModule = require("../sim/Input")
local neutralInput = InputModule.neutralInput

-- How much longer a fighter with no skill would wait between attacks. (GUESSED)
local LOW_SKILL_COOLDOWN = 1.2
-- Below this skill, it only throws single strikes.
local CHAIN_SKILL = 0.5
-- How often it presses in a hold, held and holding. (GUESSED)
local STRUGGLES_PER_SEC = 4
local HOLD_PRESSES_PER_SEC = 5
-- How often it goes for an opponent lying stunned at its feet. (GUESSED)
local FOLLOW_DOWN_PER_SEC = 1.2

-- Where to press for each choice in a hold or in the air.
local HOLD_SPOTS = {
	{ "hit_high", "hook" },
	{ "hit_mid", "straight_punch" },
	{ "hit_low", "body_shot" },
	{ "kick_high", "high_kick" },
	{ "kick_mid", "straight_kick" },
	{ "kick_low", "leg_kick" },
}

local SparringAI = {}
SparringAI.__index = SparringAI

-- @param skill How well it fights. 1 is the Arena rival. Lower attacks, defends, chains and
-- uses Specials less often.
function SparringAI.new(mode, random, skill)
	local self = setmetatable({}, SparringAI)
	if mode == nil then
		mode = "ai_brawler"
	end
	if random == nil then
		random = math.random
	end
	if skill == nil then
		skill = 1
	end
	self.phase = "engage"
	self.phaseTimerMs = 1500
	self.desiredSpacing = 92
	self.attackCooldownMs = 450
	self.specialDecisionTimerMs = 380
	self.comboFollowupMs = 0
	-- Strikes still to come after the one just thrown.
	self.followUps = {}
	self.plan = STYLES.street.ai
	self.guardHoldMs = 0
	self.guardCrouch = false
	self.opponentWasAttacking = false
	self.pendingReactionDelayMs = -1
	self.pendingReactionType = "none"
	self.weaveClockSec = 0
	self.lastSelfX = (0 / 0)
	self.lastAdvanceDir = 0
	self.blockedAdvanceMs = 0
	self.obstacleJumpCooldownMs = 0
	self.isWaiting = false
	self.mode = mode
	self.random = random
	self.skill = skill
	return self
end

-- While waiting for its turn, it keeps its distance and only defends itself.
function SparringAI:setWaiting(isWaiting)
	if self.isWaiting and not isWaiting then
		self.phase = "engage"
		self.phaseTimerMs = 1500
		self.desiredSpacing = 82
	end
	self.isWaiting = isWaiting
end

function SparringAI:setMode(mode)
	self.mode = mode
	self:resetTimers()
end

function SparringAI:getMode()
	return self.mode
end

function SparringAI:computeInput(dtSec, me, opponent)
	local input = neutralInput()

	if
		self.mode == "dummy"
			or me.action == "ko"
			or me.action == "victory"
			or opponent.action == "ko"
	then
		self.lastSelfX = me.x
		self.lastAdvanceDir = 0
		self.blockedAdvanceMs = 0
		return input
	end

	local dt = math.max(0, math.min(dtSec, 0.06))
	local dtMs = dt * 1000

	if self.mode == "active_guard" then
		return self:computeActiveGuardInput(input, me, opponent)
	end

	if self.isWaiting then
		self.phase = "breather"
		self.phaseTimerMs = 1000
		self.followUps = {}
	end
	self.plan = me:styleSpec().ai
	local cooldownBefore = self.attackCooldownMs
	local result = self:computeBrawlerInput(input, dt, dtMs, me, opponent)
	if self.attackCooldownMs > cooldownBefore then
		self.attackCooldownMs *= 1 + (1 - self.skill) * LOW_SKILL_COOLDOWN
	end
	self.lastSelfX = me.x
	self.lastAdvanceDir = result.moveX
	return result
end

function SparringAI:computeActiveGuardInput(input, me, opponent)
	local dx = opponent.x - me.x
	local dist = math.abs(dx)
	local dirToOpponent = if dx >= 0 then 1 else -1

	-- Hold standing block whenever opponent approaches or attacks so player can test high/mid guard & low sweep guard-break
	if
		dist <= 155
			or ((opponent.action == "attack" or opponent.action == "special") and dist <= 210)
	then
		input.blockHeld = true
		input.crouchHeld = false
		input.moveX = 0
		return input
	end

	-- Walk back into comfortable medium sparring distance if pushed far away
	if dist > 250 then
		input.moveX = dirToOpponent * 0.72
	end

	return input
end

function SparringAI:computeBrawlerInput(input, dt, dtMs, me, opponent)
	self.weaveClockSec += dt
	self.phaseTimerMs -= dtMs
	self.attackCooldownMs = math.max(0, self.attackCooldownMs - dtMs)
	self.specialDecisionTimerMs = math.max(0, self.specialDecisionTimerMs - dtMs)
	self.obstacleJumpCooldownMs = math.max(0, self.obstacleJumpCooldownMs - dtMs)

	if self.guardHoldMs > 0 then
		self.guardHoldMs = math.max(0, self.guardHoldMs - dtMs)
	end

	if me.action == "grapple" or me.action == "grabbed" then
		self:pressInGrapple(input, dt, me)
		return input
	end

	local dx = opponent.x - me.x
	local dist = math.abs(dx)
	local dirToOpponent = if dx >= 0 then 1 else -1

	-- Detect if horizontal movement was blocked by a solid stage obstacle while advancing
	if
		me.isGrounded
			and (me.action == "walk" or me.action == "idle")
			and self.lastAdvanceDir * dirToOpponent > 0.35
			and dist > 72
			and not (self.lastSelfX ~= self.lastSelfX)
	then
		local movedX = math.abs(me.x - self.lastSelfX)
		if movedX < math.max(0.9, 55 * dt) then
			self.blockedAdvanceMs += dtMs
		else
			self.blockedAdvanceMs = math.max(0, self.blockedAdvanceMs - dtMs * 2)
		end
	else
		self.blockedAdvanceMs = math.max(0, self.blockedAdvanceMs - dtMs * 2)
	end

	-- 1. Cycle footsies phases (engage -> skirmish -> retreat -> breather) to exercise 1v1 spacing & auto-zoom camera
	if self.phaseTimerMs <= 0 then
		self:advanceFootsiePhase(dist)
	end

	-- 2. Roll reactive defense (~35% chance) once per opponent attack onset with human-like ~85ms reaction delay
	local opponentAttackingNow = opponent.action == "attack" or opponent.action == "special"
	if opponentAttackingNow and not self.opponentWasAttacking then
		if dist < 175 and self.random() < 0.35 * self.skill then
			self.pendingReactionDelayMs = 65 + self.random() * 55
			self.pendingReactionType = (if me.stamina >= 36 and self.random() < 0.36 then "dodge" else "block")
		else
			self.pendingReactionDelayMs = -1
			self.pendingReactionType = "none"
		end
	end
	self.opponentWasAttacking = opponentAttackingNow

	if self.pendingReactionDelayMs >= 0 then
		self.pendingReactionDelayMs -= dtMs
		if self.pendingReactionDelayMs <= 0 then
			self.pendingReactionDelayMs = -1
			if self.pendingReactionType == "dodge" and me.isGrounded and me.stamina >= 25 then
				input.moveX = -dirToOpponent
				input.dodgeJustPressed = true
				self.pendingReactionType = "none"
				self.attackCooldownMs = math.max(self.attackCooldownMs, 260)
				return input
			end
			if self.pendingReactionType == "block" then
				self.guardHoldMs = 310 + self.random() * 170
				self.guardCrouch = opponent.action == "crouch" or self.random() < 0.28
				self.pendingReactionType = "none"
			end
		end
	end

	-- Active reactive guard hold
	if self.guardHoldMs > 0 and me.isGrounded then
		input.blockHeld = true
		input.crouchHeld = self.guardCrouch
		input.aimY = (if self.guardCrouch then 1 else 0)
		return input
	end

	if
		opponent:isFloored()
			and not self.isWaiting
			and me.isGrounded
			and dist <= 110
			and self.random() < dt * FOLLOW_DOWN_PER_SEC * self.skill
	then
		input.grabJustPressed = true
		return input
	end

	-- 3. The rest of a string, such as a cross after a jab
	if #self.followUps > 0 then
		self.comboFollowupMs -= dtMs
		if self.comboFollowupMs <= 0 then
			local source1 = self.followUps
			local strike = source1[1]
			local rest = table.move(source1, 2, #source1, 1, {})
			self.followUps = {}
			if dist <= self.plan.midRangePx and me.isGrounded then
				input.rightStickAttack = strike
				self:planFollowUps(rest, strike, me)
				self.attackCooldownMs = 560 + self.random() * 340
				return input
			end
		end
	end

	-- 4. Flying kick or knee when jumping toward opponent
	if not me.isGrounded then
		-- Jumping over something isn't a turn to attack
		if self.isWaiting then
			return input
		end
		input.moveX = dirToOpponent * 0.85
		if dist <= 118 and me.vy > -240 and self.attackCooldownMs <= 120 then
			input.rightStickAttack = HOLD_SPOTS[math.floor(self.random() * #HOLD_SPOTS) + 1][2]
			self.attackCooldownMs = 620
		end
		return input
	end

	-- Vault over blocking crate/obstacle if horizontal advance is stalled!
	if self.blockedAdvanceMs >= 130 and self.obstacleJumpCooldownMs <= 0 then
		self.blockedAdvanceMs = 0
		self.obstacleJumpCooldownMs = 620
		input.moveX = dirToOpponent
		input.jumpJustPressed = true
		return input
	end

	-- 5. Footsies horizontal movement & occasional spacing dashes/jumps
	if self.phase == "engage" then
		if dist > self.desiredSpacing + 14 then
			input.moveX = dirToOpponent
			-- Occasional leap-in from mid-far distance for dynamic vertical camera & dropkicks
			if dist > 185 and dist < 290 and self.attackCooldownMs <= 0 and self.random() < dt * 1.4 then
				input.jumpJustPressed = true
				return input
			end
		elseif dist < self.desiredSpacing - 18 then
			input.moveX = -dirToOpponent * 0.65
		end
	elseif self.phase == "skirmish" then
		local weave = math.sin(self.weaveClockSec * 4.4)
		local target = self.desiredSpacing + weave * 26
		if dist > target + 12 then
			input.moveX = dirToOpponent * 0.88
		elseif dist < target - 12 then
			input.moveX = -dirToOpponent * 0.82
		end
	elseif self.phase == "retreat" then
		if dist < self.desiredSpacing then
			input.moveX = -dirToOpponent
			-- Crisp backstep weave if right in opponent's face with plenty of stamina
			if dist < 115 and me.stamina >= 55 and self.random() < dt * 2.2 then
				input.dodgeJustPressed = true
				return input
			end
		else
			-- Hold wide spacing briefly, then re-engage
			input.moveX = math.sin(self.weaveClockSec * 3.1) * 0.35
		end
	elseif self.phase == "breather" then
		-- Readable mid-range opening so combat feels fair and rhythmic
		if dist > 235 then
			input.moveX = dirToOpponent * 0.55
		elseif dist < 135 then
			input.moveX = -dirToOpponent * 0.55
		end
		return input
	end

	-- 6. Auto combo decision tick (~18% chance when ready & within 65..175px)
	if
		self.attackCooldownMs <= 0
			and self.specialDecisionTimerMs <= 0
			and me.action ~= "attack"
			and me.action ~= "special"
			and self.phase ~= "retreat"
			and me:canUseSpecial()
			and dist <= 125
	then
		self.specialDecisionTimerMs = 420 + self.random() * 220
		if self.random() < 0.18 * self.skill then
			input.specialJustPressed = true
			self.attackCooldownMs = 760 + self.random() * 320
			return input
		end
	end

	-- 7. Strikes and grapples from the style's plan
	if
		self.attackCooldownMs <= 0
			and me.action ~= "attack"
			and me.action ~= "special"
			and self.phase ~= "retreat"
	then
		local opponentAirborne = not opponent.isGrounded and opponent.y < me.y - 45
		local opponentStandingGuard = opponent.action == "block"

		if opponentAirborne and dist <= 96 and self.random() < 0.5 then
			input.rightStickAttack = self.plan.antiAir
			self.attackCooldownMs = 680 + self.random() * 280
			return input
		end

		local source2 = self.plan
		local close, closeRangePx, mid, midRangePx, midChance = source2.close, source2.closeRangePx, source2.mid, source2.midRangePx, source2.midChance
		if dist <= closeRangePx then
			if opponentStandingGuard and self.random() < 0.52 then
				-- A low sweep gets under a standing guard
				input.crouchHeld = true
				input.rightStickAttack = "low_sweep"
				self.attackCooldownMs = 680 + self.random() * 320
			else
				self:useOption(input, self:pick(close), me)
			end
			return input
		end
		if dist <= midRangePx and self.random() < midChance then
			self:useOption(input, self:pick(mid), me)
			return input
		end
	end

	return input
end

-- Works a hold it has, or struggles out of a grapple it's caught in.
function SparringAI:pressInGrapple(input, dt, me)
	if me.action == "grabbed" then
		input.punchJustPressed = self.random() < dt * STRUGGLES_PER_SEC * self.skill
		return
	end
	if me.holdGrip == nil or self.random() >= dt * HOLD_PRESSES_PER_SEC then
		return
	end
	-- Hits while the grip is good, then ends with something before it runs out
	local wantsFinish = me.holdGrip < 0.7 and self.random() < 0.5
	local grapples = me:styleSpec().grapples
	local spots = Lists.filter(HOLD_SPOTS, function(item)
		local spot = item[1]
		return wantsFinish ~= (GRAPPLE_MOVES[grapples[spot]].keepsHold == true)
	end)
	input.rightStickAttack = spots[math.floor(self.random() * #spots) + 1][2]
end

function SparringAI:pick(options)
	local total = Lists.reduce(options, function(sum, item2)
		local weight = item2.weight
		return sum + weight
	end, 0)
	local left = self.random() * total
	return Lists.find(options, function(item)
		local weight = item.weight
		left -= weight
		return left < 0
	end) or options[#options - 1 + 1]
end

function SparringAI:useOption(input, option, me)
	self.attackCooldownMs = option.cooldownMs + self.random() * 320
	if option.grab ~= nil then
		input.grabJustPressed = true
		return
	end
	input.rightStickAttack = option.strike
	input.crouchHeld = option.crouch or false
	if option["then"] and self.skill >= CHAIN_SKILL and self.random() < 0.62 then
		self:planFollowUps(option["then"], option.strike, me)
	end
end

function SparringAI:planFollowUps(strikes, current, me)
	self.followUps = strikes
	local source3 = ATTACK_SPECS[me:styleSpec().strikes[current]]
	local startupMs, activeMs = source3.startupMs, source3.activeMs
	self.comboFollowupMs = startupMs + activeMs
end

function SparringAI:advanceFootsiePhase(currentDist)
	local roll = self.random()

	if self.phase == "retreat" or self.phase == "breather" or currentDist > 290 then
		self.phase = "engage"
		self.desiredSpacing = self.plan.spacingPx + 74 + self.random() * 28
		self.phaseTimerMs = 1350 + self.random() * 900
		return
	end

	if self.phase == "engage" then
		if roll < 0.45 then
			self.phase = "skirmish"
			self.desiredSpacing = self.plan.spacingPx + 92 + self.random() * 34
			self.phaseTimerMs = 1100 + self.random() * 750
		elseif roll < 0.78 then
			-- Back out wide to naturally showcase 1v1 auto-zoom camera breathing!
			self.phase = "retreat"
			self.desiredSpacing = 275 + self.random() * 115
			self.phaseTimerMs = 950 + self.random() * 550
		else
			self.phase = "breather"
			self.desiredSpacing = 175
			self.phaseTimerMs = 620 + self.random() * 380
		end
		return
	end

	-- From 'skirmish'
	if roll < 0.52 then
		self.phase = "retreat"
		self.desiredSpacing = 265 + self.random() * 120
		self.phaseTimerMs = 900 + self.random() * 550
	elseif roll < 0.78 then
		self.phase = "engage"
		self.desiredSpacing = self.plan.spacingPx + 72 + self.random() * 26
		self.phaseTimerMs = 1200 + self.random() * 750
	else
		self.phase = "breather"
		self.desiredSpacing = 170
		self.phaseTimerMs = 600 + self.random() * 360
	end
end

function SparringAI:resetTimers()
	self.phase = "engage"
	self.phaseTimerMs = 1200
	self.desiredSpacing = 90
	self.attackCooldownMs = 350
	self.specialDecisionTimerMs = 380
	self.comboFollowupMs = 0
	self.followUps = {}
	self.guardHoldMs = 0
	self.guardCrouch = false
	self.opponentWasAttacking = false
	self.pendingReactionDelayMs = -1
	self.pendingReactionType = "none"
	self.lastSelfX = (0 / 0)
	self.lastAdvanceDir = 0
	self.blockedAdvanceMs = 0
	self.obstacleJumpCooldownMs = 0
end

return {
	SparringAI = SparringAI,
}

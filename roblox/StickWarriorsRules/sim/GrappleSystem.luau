--!nonstrict
-- Made from src/sim/GrappleSystem.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local GameDesignModule = require("../data/GameDesign")
local GRAPPLE = GameDesignModule.GRAPPLE
local GRAPPLE_MOVES = GameDesignModule.GRAPPLE_MOVES
local HOLD = GameDesignModule.HOLD
local KICK_CATCH = GameDesignModule.KICK_CATCH
local MathModule = require("./Math")
local expDecay = MathModule.expDecay
local sin = MathModule.sin

-- Where the attacker stands for each ground move, measured toward the fallen opponent's head.
local GROUND_SEAT_PX = { ground_pound = 8, down_punch = -16 }
local POUND_STEP_OFF_PX = 50

-- Runs close-range grapples. A grab holds the opponent, and then each of six choices is a different
-- move from the attacker's style. Some go back to the hold afterwards and others end it. The grip
-- runs out by itself, and sooner if the held fighter keeps pressing.
-- Next to an opponent stunned on the ground, a grab hits them there instead. A block can also catch
-- a kick. Separate pairs can grapple at the same time.
local GrappleSystem = {}
GrappleSystem.__index = GrappleSystem

function GrappleSystem.new(hooks)
	local self = setmetatable({}, GrappleSystem)
	self.active = {}
	self.waiting = {}
	self.hooks = hooks
	return self
end

function GrappleSystem:isInvolved(fighter)
	return Lists.some(self.active, function(item)
		local attacker, victim = item.attacker, item.victim
		return attacker == fighter or victim == fighter
	end)
end

-- The closest opponent this fighter could grab now.
function GrappleSystem:findVictim(attacker, fighters)
	if not attacker:canStartGrapple() or self:isInvolved(attacker) then
		return nil
	end
	local inReach = Lists.filter(fighters, function(other)
		return other.team ~= attacker.team
			and other:canBeGrabbed()
			and not self:isInvolved(other)
			and math.abs(attacker.x - other.x) <= GRAPPLE.rangePx
			and math.abs(attacker.y - other.y) <= 8
	end)
	local function distance(other) return math.abs(attacker.x - other.x) end
	return Lists.reduce(inReach, function(best, other)
		return (if best == nil or distance(other) < distance(best) then other else best)
	end)
end

-- The closest stunned opponent on the ground that this fighter could get on top of now.
function GrappleSystem:findPoundTarget(attacker, fighters)
	if not attacker:canStartGrapple() or self:isInvolved(attacker) then
		return nil
	end
	local function distance(other) return math.abs(attacker.x - other.x) end
	local inReach = Lists.filter(fighters, function(other)
		local seatX = self:groundSeatX(attacker, other)
		return (other.team ~= attacker.team
			and other.hp > 0
			and other:isFloored()
			and not self:isInvolved(other)
			and distance(other) <= GRAPPLE.poundRangePx
			and math.abs(attacker.y - other.y) <= 8
			and math.abs(self.hooks.clampX(attacker.x, seatX, attacker.y) - seatX) < 1)
	end)
	return Lists.reduce(inReach, function(best, other)
		return (if best == nil or distance(other) < distance(best) then other else best)
	end)
end

-- Grabs the foot of a kick that `catcher` is blocking, and throws the kicker back.
function GrappleSystem:tryCatchKick(catcher, kicker)
	local isReachable = kicker.isGrounded
		and math.abs(catcher.y - kicker.y) <= 8
		and not self:isInvolved(catcher)
		and not self:isInvolved(kicker)
	if isReachable then
		self:startMove(self:grab(catcher, kicker), "catch_throw")
		-- The pause that follows the catch should already show the foot being held
		catcher:setGrapplePose("catch_throw", 0, 0)
		kicker:setGrapplePose("catch_throw", 0, 0)
	end
	return isReachable
end

function GrappleSystem:update(dtMs, fighters)
	for _, fighter in fighters do
		self:collectGrabs(dtMs, fighter, fighters)
	end
	for _, grapple in table.clone(self.active) do
		self:advance(grapple, dtMs)
	end
end

function GrappleSystem:cancelAll()
	for _, grapple in table.clone(self.active) do
		self:cancel(grapple)
	end
	table.clear(self.waiting)
end

-- Lets go of a fighter who is leaving the fight.
function GrappleSystem:release(fighter)
	for _, grapple in table.clone(self.active) do
		if grapple.attacker == fighter or grapple.victim == fighter then
			self:cancel(grapple)
		end
	end
	self.waiting[fighter] = nil
end

function GrappleSystem:cancel(grapple)
	if not grapple.struck then
		grapple.victim.y = grapple.floorY
	end
	grapple.attacker:leaveGrapple()
	grapple.victim:leaveGrapple()
	self:end_(grapple)
end

function GrappleSystem:end_(grapple)
	grapple.attacker.holdGrip = nil
	self.active = Lists.filter(self.active, function(other) return other ~= grapple end)
end

function GrappleSystem:collectGrabs(dtMs, attacker, fighters)
	local pressed = attacker:takeGrabPress()
	if self:isInvolved(attacker) then
		local own = Lists.find(self.active, function(grapple) return grapple.attacker == attacker end)
		if pressed and ((own or Lists.NONE).hold or Lists.NONE).isOver then
			self.waiting[attacker] = GRAPPLE.followDownMs
		end
		return
	end

	-- A press made just before stepping into range still counts for a moment
	local ms = if pressed then GRAPPLE.earlyTapMs else (self.waiting[attacker] or 0) - dtMs
	self.waiting[attacker] = nil
	if ms <= 0 then
		return
	end
	local downed = self:findPoundTarget(attacker, fighters)
	local victim = if downed then nil else self:findVictim(attacker, fighters)
	if downed then
		self:startGroundMove(attacker, downed)
	elseif victim then
		self:grab(attacker, victim).hold = {
			heldMs = 0,
			gripMs = attacker:styleSpec().gripMs,
			next = nil,
			isOver = false,
		}
		attacker.holdGrip = 1
		victim.heldBy = attacker.style
		self.hooks.onHold(attacker, victim, "start")
	else
		self.waiting[attacker] = ms
	end
end

function GrappleSystem:grab(attacker, victim)
	local dir = if victim.x >= attacker.x then 1 else -1
	return self:begin(attacker, victim, dir, if dir == 1 then -1 else 1)
end

function GrappleSystem:begin(attacker, victim, dir, victimFacing)
	self.waiting[attacker] = nil
	self.waiting[victim] = nil
	attacker:enterGrapple("grapple", dir)
	victim:enterGrapple("grabbed", victimFacing)
	local grapple = {
		attacker = attacker,
		victim = victim,
		dir = dir,
		move = nil,
		moveMs = 0,
		struck = false,
		earlyHits = 0,
		throwFromX = victim.x,
		throwToX = victim.x,
		attackerFromX = attacker.x,
		attackerToX = attacker.x,
		floorY = victim.y,
		hold = nil,
	}
	table.insert(self.active, grapple)
	return grapple
end

function GrappleSystem:startMove(grapple, move)
	grapple.move = move
	if grapple.hold and not GRAPPLE_MOVES[move].keepsHold then
		grapple.hold.isOver = true
		grapple.attacker.holdGrip = nil
	end
	-- The hold may have moved them since the grab
	grapple.throwFromX = grapple.victim.x
	if move == "flip" then
		self:aimThrow(grapple, GRAPPLE.throwDistancePx)
	elseif move == "clinch_dump" then
		local attacker, victim, dir = grapple.attacker, grapple.victim, grapple.dir
		grapple.throwToX = self.hooks.clampX(victim.x, attacker.x + dir * GRAPPLE.dumpDistancePx, victim.y)
	elseif move == "catch_throw" then
		local attacker, victim, dir = grapple.attacker, grapple.victim, grapple.dir
		grapple.throwToX = self.hooks.clampX(victim.x, attacker.x + dir * KICK_CATCH.throwDistancePx, victim.y)
	elseif move == "roll_throw" then
		local attacker, dir = grapple.attacker, grapple.dir
		self:aimThrow(grapple, GRAPPLE.rollThrowDistancePx)
		grapple.attackerFromX = attacker.x
		grapple.attackerToX = self.hooks.clampX(attacker.x, attacker.x - dir * GRAPPLE.rollBackPx, attacker.y)
	end
end

function GrappleSystem:groundSeatX(attacker, victim)
	return victim.x - victim.facing * GROUND_SEAT_PX[attacker:styleSpec().groundMove]
end

function GrappleSystem:startGroundMove(attacker, victim)
	-- A fallen fighter's head points away from where they face, and the attacker faces the head
	local grapple = self:begin(attacker, victim, if victim.facing == 1 then -1 else 1, victim.facing)
	grapple.attackerToX = self:groundSeatX(attacker, victim)
	self:startMove(grapple, attacker:styleSpec().groundMove)
end

function GrappleSystem:advance(grapple, dtMs)
	local attacker, victim = grapple.attacker, grapple.victim
	if attacker.action ~= "grapple" or (not grapple.struck and victim.action ~= "grabbed") then
		self:cancel(grapple)
		return
	end

	if grapple.hold and not grapple.hold.isOver then
		self:advanceHold(grapple, grapple.hold, dtMs)
		return
	end
	if grapple.move == nil then
		return
	end

	local move = grapple.move
	local spec = GRAPPLE_MOVES[move]
	grapple.moveMs += dtMs
	local windup = math.min(1, grapple.moveMs / spec.strikeAtMs)
	local recovery = math.min(1, math.max(0, grapple.moveMs - spec.strikeAtMs) / (spec.durationMs - spec.strikeAtMs))
	attacker:setGrapplePose(move, windup, recovery, grapple.moveMs)
	self:moveAttacker(grapple, windup, recovery)

	if not grapple.struck then
		victim:setGrapplePose(move, windup, 0, grapple.moveMs)
		if move == "flip" or move == "roll_throw" then
			-- Up and over in an arc, ending lower than standing because the body lands flat
			local height = if move == "flip" then GRAPPLE.throwHeightPx else GRAPPLE.rollThrowHeightPx
			victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * windup
			victim.y = grapple.floorY - sin(math.pi * windup) * height + 40 * windup * windup * windup
		end
		if move == "trip" then
			-- The legs go out from under them, and they drop almost on the spot
			local fall = math.max(0, windup - 0.45) / 0.55
			victim.y = grapple.floorY - sin(math.pi * fall) * 12 + 40 * fall * fall * fall
		end
		if move == "clinch_dump" then
			-- Yanked off their feet and turned over, low to the ground
			local flight = math.max(0, windup - 0.35) / 0.65
			victim.x = grapple.throwFromX + (grapple.throwToX - grapple.throwFromX) * flight
			victim.y = grapple.floorY - sin(math.pi * flight) * GRAPPLE.dumpHeightPx + 40 * flight * flight * flight
		end
		if move == "catch_throw" then
			self:moveCaughtKicker(grapple, windup)
		end
		local nextEarlyHitMs = (spec.earlyStrikesAtMs or Lists.NONE)[grapple.earlyHits + 1]
		if nextEarlyHitMs ~= nil and grapple.moveMs >= nextEarlyHitMs then
			grapple.earlyHits += 1
			self.hooks.onStrike(attacker, victim, move, false)
			return
		end
		if windup >= 1 then
			grapple.struck = true
			victim.y = grapple.floorY
			victim:preventGrabs(GRAPPLE.regrabDelayMs)
			self.hooks.onStrike(attacker, victim, move, true)
		end
	end

	if grapple.moveMs >= spec.durationMs then
		attacker:leaveGrapple()
		self:end_(grapple)
	end
end

-- Runs the hold until a move ends it. The grip runs out faster the more the held fighter presses.
function GrappleSystem:advanceHold(grapple, hold, dtMs)
	local attacker, victim, dir = grapple.attacker, grapple.victim, grapple.dir
	self:pullIntoHold(grapple, dtMs)
	hold.heldMs += dtMs
	hold.gripMs -= dtMs + victim:takeStruggles() * HOLD.strugglePressMs
	hold.next = attacker:takeHoldPress() or hold.next
	attacker.holdGrip = math.max(0, hold.gripMs / attacker:styleSpec().gripMs)

	if grapple.move ~= nil then
		self:advanceHeldStrike(grapple, grapple.move, dtMs)
		return
	end
	if hold.gripMs <= 0 then
		self:cancel(grapple)
		attacker:breakAway(if dir == 1 then -1 else 1, HOLD.breakPushSpeed, HOLD.breakStaggerMs)
		victim:breakAway(dir, HOLD.breakPushSpeed, 0)
		victim:preventGrabs(GRAPPLE.regrabDelayMs)
		self.hooks.onHold(attacker, victim, "broken")
		return
	end
	if hold.next == nil then
		return
	end
	local move = attacker:styleSpec().grapples[hold.next]
	if GRAPPLE_MOVES[move].isThrow and hold.heldMs < HOLD.throwAfterMs then
		return
	end
	hold.next = nil
	self:startMove(grapple, move)
end

function GrappleSystem:advanceHeldStrike(grapple, move, dtMs)
	local attacker, victim = grapple.attacker, grapple.victim
	local source1 = GRAPPLE_MOVES[move]
	local strikeAtMs, durationMs = source1.strikeAtMs, source1.durationMs
	local wasBeforeHit = grapple.moveMs < strikeAtMs
	grapple.moveMs += dtMs
	local windup = math.min(1, grapple.moveMs / strikeAtMs)
	local recovery = math.min(1, math.max(0, grapple.moveMs - strikeAtMs) / (durationMs - strikeAtMs))
	attacker:setGrapplePose(move, windup, recovery, grapple.moveMs)
	victim:setGrapplePose(move, windup, recovery, grapple.moveMs)
	if wasBeforeHit and windup >= 1 then
		self.hooks.onStrike(attacker, victim, move, false)
	elseif recovery >= 1 then
		grapple.move = nil
		grapple.moveMs = 0
		attacker:setGrapplePose(nil, 0, 0)
		victim:setGrapplePose(nil, 0, 0)
	end
end

-- Holds a kicker at leg's length, then sends them flying back the way they came.
function GrappleSystem:moveCaughtKicker(grapple, windup)
	local attacker, victim, dir, throwFromX, throwToX, floorY = grapple.attacker, grapple.victim, grapple.dir, grapple.throwFromX, grapple.throwToX, grapple.floorY
	local holdX = self.hooks.clampX(throwFromX, attacker.x + dir * KICK_CATCH.holdGapPx, floorY)
	local hold = math.min(1, windup / KICK_CATCH.holdShare)
	local flight = math.max(0, windup - KICK_CATCH.holdShare) / (1 - KICK_CATCH.holdShare)
	local heldX = throwFromX + (holdX - throwFromX) * hold
	victim.x = heldX + (throwToX - heldX) * flight
	-- Like the other throws, this ends lower than standing because the body lands flat
	victim.y = floorY - sin(math.pi * flight) * KICK_CATCH.throwHeightPx + 40 * flight * flight * flight
end

-- Eases both fighters to arm's length, moving the attacker if the victim is against a wall.
function GrappleSystem:pullIntoHold(grapple, dtMs)
	local attacker, victim, dir = grapple.attacker, grapple.victim, grapple.dir
	local ease = 1 - expDecay(dtMs / 35)
	local wantedX = victim.x + (attacker.x + dir * HOLD.gapPx - victim.x) * ease
	victim.x = self.hooks.clampX(victim.x, wantedX, victim.y)
	local shortfall = wantedX - victim.x
	if math.abs(shortfall) > 0.5 then
		attacker.x = self.hooks.clampX(attacker.x, attacker.x - shortfall, attacker.y)
	end
end

-- Slides the attacker back under a roll throw, or onto a pinned opponent and off again.
function GrappleSystem:moveAttacker(grapple, windup, recovery)
	local attacker, victim, attackerFromX, attackerToX = grapple.attacker, grapple.victim, grapple.attackerFromX, grapple.attackerToX
	if grapple.move == "roll_throw" then
		attacker.x = attackerFromX + (attackerToX - attackerFromX) * windup
	elseif grapple.move == "ground_pound" or grapple.move == "down_punch" then
		local mount = math.min(1, grapple.moveMs / GRAPPLE.poundMountMs)
		local side = if attackerFromX >= victim.x then 1 else -1
		local wantedX = if recovery > 0
			then attackerToX + (victim.x + side * POUND_STEP_OFF_PX - attackerToX) * recovery
			else attackerFromX + (attackerToX - attackerFromX) * mount
		attacker.x = self.hooks.clampX(attacker.x, wantedX, attacker.y)
	end
end

-- Throws behind the attacker, or back in front when there's no room behind.
function GrappleSystem:aimThrow(grapple, distancePx)
	local attacker, victim, dir = grapple.attacker, grapple.victim, grapple.dir
	local behind = self.hooks.clampX(attacker.x, attacker.x - dir * distancePx, attacker.y)
	local hasRoom = math.abs(behind - attacker.x) >= distancePx * 0.7
	grapple.throwFromX = victim.x
	grapple.throwToX = (if hasRoom
		then behind
		else self.hooks.clampX(victim.x, attacker.x + dir * distancePx, victim.y))
end

return {
	GrappleSystem = GrappleSystem,
}

--!nonstrict
-- Made from src/sim/FightSim.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local GameDesignModule = require("../data/GameDesign")
local GRAPPLE_MOVES = GameDesignModule.GRAPPLE_MOVES
local PERFECT_BLOCK = GameDesignModule.PERFECT_BLOCK
local CombatPointsModule = require("../progression/CombatPoints")
local penaltyForDamage = CombatPointsModule.penaltyForDamage
local pointsForHit = CombatPointsModule.pointsForHit
local pointsForSuccessfulBlock = CombatPointsModule.pointsForSuccessfulBlock
local AttackSpecsModule = require("./AttackSpecs")
local ATTACK_SPECS = AttackSpecsModule.ATTACK_SPECS
local FighterModule = require("./Fighter")
local Fighter = FighterModule.Fighter
local FixedStepperModule = require("./FixedStepper")
local STEPS_PER_SEC = FixedStepperModule.STEPS_PER_SEC
local STEP_SEC = FixedStepperModule.STEP_SEC
local GrappleSystemModule = require("./GrappleSystem")
local GrappleSystem = GrappleSystemModule.GrappleSystem
local InputModule = require("./Input")
local neutralInput = InputModule.neutralInput
local MathModule = require("./Math")
local clamp = MathModule.clamp
local ObstaclesModule = require("./Obstacles")
local Obstacles = ObstaclesModule.Obstacles
local PickupsModule = require("./Pickups")
local Pickups = PickupsModule.Pickups

local grappleHitPoint

-- The furthest apart fighters can get, so a camera can always show all of them.
local MAX_SEPARATION = 1040

local STAGE_INNER_MARGIN = 50
local FIGHTER_COLLISION_HALF_WIDTH = 18
local MIN_BODY_GAP = 38
local SPEED_BOOST_MS = 6500

-- The rules of a fight between any number of fighters. It knows nothing about drawing, screens
-- or real time: each call to step() moves the fight on by STEP_SEC. The same inputs and the same
-- source of chance always give the same fight.
local FightSim = {}
FightSim.__index = FightSim

function FightSim.new(stage, options)
	local self = setmetatable({}, FightSim)
	if options == nil then
		options = {}
	end
	self.fighters = {}
	self.pickups = Pickups.new()
	self.events = {}
	self.stepCount = 0
	self.hitstopSec = 0
	self.stage = stage
	self.random = options.random or math.random
	self.maxSeparation = options.maxSeparation or MAX_SEPARATION
	self.obstacles = Obstacles.new(stage)
	self.grapples = GrappleSystem.new({
		clampX = function(fromX, toX, feetY)
			return clamp(self.obstacles:clampHorizontal(fromX, toX, feetY, FIGHTER_COLLISION_HALF_WIDTH), stage.worldLeft + 24, stage.worldRight - 24)
		end,
		onStrike = function(attacker, victim, move, isLastHit) self:landGrapple(attacker, victim, move, isLastHit) end,
		onHold = function(attacker, victim, change)
			table.insert(self.events, { type = "hold", attacker = attacker, victim = victim, change = change })
		end,
	})
	return self
end

-- Time since the fight began. It keeps running through hitstop.
function FightSim:timeMs()
	return (self.stepCount * 1000) / STEPS_PER_SEC
end

-- True during the short pause that gives a hit its weight.
function FightSim:isFrozen()
	return self.hitstopSec > 0
end

function FightSim:addFighter(options)
	if Lists.some(self.fighters, function(fighter) return fighter.id == options.id end) then
		error(`Fighter "{options.id}" is already in the fight`)
	end
	local fighter = Fighter.new(self.stage, options, self.random)
	table.insert(self.fighters, fighter)
	return fighter
end

function FightSim:removeFighter(fighter)
	local index = (table.find(self.fighters, fighter) or 0) - 1
	if index >= 0 then
		self.grapples:release(fighter)
		table.remove(self.fighters, index + 1)
	end
end

-- Returns what happened since the last call.
function FightSim:takeEvents()
	local events = self.events
	self.events = {}
	return events
end

function FightSim:freeze(seconds)
	self.hitstopSec = math.max(self.hitstopSec, seconds)
end

-- Clears the stage for a new round. Fighters are placed separately, with Fighter.reset().
function FightSim:resetStage()
	self.grapples:cancelAll()
	self.hitstopSec = 0
	self.events = {}
	self.obstacles:reset()
	self.pickups:clear()
end

function FightSim:cancelGrapples()
	self.grapples:cancelAll()
end

-- The closest opponent still standing, or the closest one at all when none are.
--
-- @param isInPlace Leaves out opponents whose position doesn't pass.
function FightSim:nearestOpponent(me, isInPlace)
	local best = nil :: any
	for _, other in self.fighters do
		if other.team == me.team or (isInPlace and not isInPlace(other.x)) then
			continue
		end
		if best == nil then
			best = other
			continue
		end
		local isStanding = other.hp > 0
		local isBestStanding = best.hp > 0
		if
			if isStanding == isBestStanding
				then math.abs(other.x - me.x) < math.abs(best.x - me.x)
				else isStanding
		then
			best = other
		end
	end
	return best
end

-- Who a fighter turns to. An auto combo stays with whoever is in front, even in a crowd.
function FightSim:targetOf(me)
	return ((me:autoCombo() and self:nearestOpponent(me, function(x) return (x - me.x) * me.facing > 0 end))
		or self:nearestOpponent(me))
end

-- True when this fighter could grab someone now, or get on top of someone stunned.
function FightSim:canGrab(fighter)
	return (self.grapples:findVictim(fighter, self.fighters) ~= nil
		or self.grapples:findPoundTarget(fighter, self.fighters) ~= nil)
end

-- Advances the fight by one step.
--
-- @param inputs Controls by fighter id. A fighter with no entry stands still.
-- @param isLive False between rounds: fighters keep moving but ignore input and can't be hurt.
function FightSim:step(inputs, isLive)
	if isLive == nil then
		isLive = true
	end
	self.stepCount += 1
	for _, fighter in self.fighters do
		fighter.prevX = fighter.x
		fighter.prevY = fighter.y
	end
	self.pickups:step(STEP_SEC, self:timeMs())

	if self:isFrozen() then
		if isLive then
			for _, fighter in self.fighters do
				local input = inputs[fighter.id]
				if input then
					fighter:rememberAttackInput(input)
				end
			end
		end
		self.hitstopSec = math.max(0, self.hitstopSec - STEP_SEC)
		return
	end

	local function inputOf(fighter) return (if isLive then inputs[fighter.id] else nil) or neutralInput() end
	-- When two fighters grab each other, or reach for one item, on the same step, only one can
	-- have it. Taking turns at going first keeps that fair, whoever joined the fight first.
	local turnOrder = if self.stepCount % 2 == 0 then self.fighters else Lists.reversed(self.fighters)
	-- Everyone reacts to where opponents were before the step, so moving first is no advantage
	local opponentXs = Lists.map(self.fighters, function(fighter) return (self:targetOf(fighter) or Lists.NONE).x end)
	for i, fighter in self.fighters do
		i -= 1 -- counted from 0
		self:moveFighter(fighter, inputOf(fighter), opponentXs[i + 1])
	end
	self:separateBodies()
	self:limitSpread()

	if not isLive then
		return
	end
	self.grapples:update(STEP_SEC * 1000, turnOrder)
	for _, fighter in turnOrder do
		self:strikeCrate(fighter)
	end
	for _, fighter in turnOrder do
		self:collectPickup(fighter)
	end
	self:landStrikes()
end

function FightSim:moveFighter(fighter, input, nearestX)
	local prevX = fighter.x
	local prevY = fighter.y
	local function findSupport()
		return self.obstacles:getSupportY(fighter.x, FIGHTER_COLLISION_HALF_WIDTH, prevY, fighter.y)
	end

	fighter.supportY = findSupport()
	-- With nobody to face, fighters look where they are going
	local opponentX = nearestX or fighter.x + input.moveX * 100
	fighter:update(STEP_SEC, self:timeMs(), input, opponentX)
	fighter.x = self.obstacles:clampHorizontal(prevX, fighter.x, fighter.y, FIGHTER_COLLISION_HALF_WIDTH)

	fighter.supportY = findSupport()
	if
		fighter.supportY ~= nil
			and prevY <= fighter.supportY + 14
			and fighter.y >= fighter.supportY
			and fighter.vy >= 0
	then
		fighter.y = fighter.supportY
		fighter.vy = 0
		fighter.isGrounded = true
	end
end

-- Gently pushes overlapping fighters apart so bodies don't stack on one spot, while still
-- letting dodges, rolls, backflips and cartwheels pass through.
function FightSim:separateBodies()
	local function isSolid(fighter)
		return fighter.action ~= "dodge"
			and fighter.action ~= "roll"
			and fighter.action ~= "backflip"
			and fighter.action ~= "ko"
			and not fighter:isPassingBy()
			and not self.grapples:isInvolved(fighter)
	end

	local startXs = Lists.map(self.fighters, function(fighter) return fighter.x end)
	for i = 0, #self.fighters - 1 do
		for j = i + 1, #self.fighters - 1 do
			local a = self.fighters[i + 1]
			local b = self.fighters[j + 1]
			local dx = b.x - a.x
			local absDx = math.abs(dx)
			if
				absDx >= MIN_BODY_GAP
					or math.abs(a.y - b.y) >= 115
					or not isSolid(a)
					or not isSolid(b)
			then
				continue
			end
			local dir = if absDx > 0.01 then (if dx > 0 then 1 else -1) else a.facing
			local overlap = MIN_BODY_GAP - absDx
			local push = math.min(overlap * 0.5, 420 * STEP_SEC + overlap * 0.3)
			a.x -= dir * push
			b.x += dir * push
		end
	end
	for i, fighter in self.fighters do
		i -= 1 -- counted from 0
		fighter.x = self.obstacles:clampHorizontal(startXs[i + 1], fighter.x, fighter.y, FIGHTER_COLLISION_HALF_WIDTH)
	end
end

-- Keeps fighters on the stage, and no further apart than the camera can show.
function FightSim:limitSpread()
	local minX = self.stage.worldLeft + STAGE_INNER_MARGIN
	local maxX = self.stage.worldRight - STAGE_INNER_MARGIN
	for _, fighter in self.fighters do
		fighter.x = clamp(fighter.x, minX, maxX)
	end

	-- Pulling in the outermost pair can leave someone else outermost, so repeat for each fighter
	for pass = 1, #self.fighters - 1 do
		local left = Lists.reduce(self.fighters, function(best, f) return (if f.x < best.x then f else best) end)
		local right = Lists.reduce(self.fighters, function(best, f) return (if f.x > best.x then f else best) end)
		local excess = right.x - left.x - self.maxSeparation
		if excess <= 0 then
			return
		end
		-- Whoever is moving away gives up the most ground
		local leftOutward = math.max(0, -left.vx)
		local rightOutward = math.max(0, right.vx)
		local totalOutward = leftOutward + rightOutward
		local leftShare = if totalOutward > 0.001 then leftOutward / totalOutward else 0.5
		left.x += excess * leftShare
		right.x -= excess * (1 - leftShare)
	end
end

function FightSim:strikeCrate(attacker)
	local attack = attacker:getActiveAttackBox()
	local hit = attack and self.obstacles:hitTest(attack, self:timeMs())
	if not hit then
		return
	end
	if hit.drop then
		self.pickups:spawn(hit.drop)
	end
	table.insert(self.events, { type = "crate", attacker = attacker, hit = hit })
end

function FightSim:collectPickup(fighter)
	local hurt = fighter:getHurtBox()
	local pickup = hurt and self.pickups:collect(hurt)
	if not pickup then
		return
	end
	self:useItem(fighter, pickup.kind)
	table.insert(self.events, { type = "pickup", fighter = fighter, pickup = pickup })
end

function FightSim:useItem(fighter, kind)
	if kind == "special_charge" then
		fighter.storedSpecials += 1
	elseif kind == "speed_boost" then
		fighter:applySpeedBoost(SPEED_BOOST_MS)
	end
end

function FightSim:landGrapple(attacker, victim, move, isLastHit)
	local spec = GRAPPLE_MOVES[move]
	local source1 = grappleHitPoint(attacker, victim, move)
	local x, y = source1.x, source1.y
	local result = victim:receiveHit({
		x = x,
		y = y,
		width = 1,
		height = 1,
		kind = move,
		aimZone = "mid",
		damage = attacker:landGrappleMove(move),
		knockbackX = spec.knockbackX,
		knockbackY = spec.knockbackY,
		hitstunMs = spec.hitstunMs,
		stunDamage = spec.stunDamage,
		floorStunMs = spec.floorStunMs,
		stumble = spec.stumble,
		knocksDown = spec.knocksDown,
		pinned = not isLastHit,
	}, if move == "ground_pound" or move == "down_punch" then victim.x + victim.facing * 10 else attacker.x)
	attacker:addCombatPoints(spec.combatPoints)
	victim:addCombatPoints(-penaltyForDamage(result.damageDealt))
	self:freeze(if spec.isThrow then 0.09 elseif isLastHit then 0.055 else 0.03)
	table.insert(self.events, { type = "grapple", attacker = attacker, victim = victim, move = move, isLastHit = isLastHit, result = result, x = x, y = y })
end

-- Lands every strike that reaches someone on this step. All of them are found before any lands,
-- so when two fighters hit each other at the same instant, both strikes count.
function FightSim:landStrikes()
	local strikes = Lists.filter(Lists.mapSome(self.fighters, function(fighter) return self:findStrike(fighter) end), function(strike) return not self:tryCatchKick(strike) end)

	-- Each stage finishes for everyone before the next, so no fighter's turn comes first
	for _, item in strikes do
		local attacker = item.attacker
		attacker:markAttackConnected()
	end
	local combos = Lists.map(strikes, function(item)
		local attacker = item.attacker
		return attacker.comboCount
	end)
	local landed = Lists.filter(Lists.map(strikes, function(strike, i)
		local copy2 = table.clone(strike)
		copy2.combo = combos[i + 1]
		copy2.result = strike.defender:receiveHit(strike.attack, strike.attacker.x)
		return copy2
	end), function(item)
		local result = item.result
		return result.landed or result.blocked
	end)

	for _, item in landed do
		local attacker, defender, attack, combo, result = item.attacker, item.defender, item.attack, item.combo, item.result
		if result.perfectBlock then
			defender:addCombatPoints(PERFECT_BLOCK.combatPoints)
			continue
		end
		if not attack.combo then
			attacker:addCombatPoints(pointsForHit(attack.kind, combo, result.blocked))
		end
		if result.blocked then
			defender:addCombatPoints(pointsForSuccessfulBlock())
		end
	end
	for _, item in landed do
		local attacker, defender, attack, result, x, y = item.attacker, item.defender, item.attack, item.result, item.x, item.y
		local heavy = attack.damage >= 10 or ATTACK_SPECS[attack.kind].damage >= 10
		attacker:noteStrikeResult(not result.blocked)
		if result.perfectBlock then
			attacker:stagger(PERFECT_BLOCK.staggerMs, if attacker.x < defender.x then -1 else 1)
			defender:counterAttack()
			self:freeze(0.08)
		elseif result.blocked then
			if not result.autoBlocked and defender:styleSpec().hasIronArms and ATTACK_SPECS[attack.kind].limb == "arm" then
				attacker:numbArm()
				result.numbedAttacker = true
			end
		else
			defender:addCombatPoints(-penaltyForDamage(result.damageDealt))
			self:freeze(if result.stunned then 0.095 elseif attack.combo == "finisher" then 0.14 elseif heavy then 0.052 else 0.022)
		end
		table.insert(self.events, { type = "strike", attacker = attacker, defender = defender, attack = attack, result = result, heavy = heavy, x = x, y = y })
	end
end

-- The closest opponent an active strike reaches. Each strike hits one fighter.
function FightSim:findStrike(attacker)
	local attack = if attacker:hasConnectedCurrentAttack() then nil else attacker:getActiveAttackBox()
	if not attack then
		return nil
	end

	local closest = nil :: any
	local closestDistance = math.huge
	for _, defender in self.fighters do
		local hurt = if defender.team == attacker.team then nil else defender:getHurtBox()
		if not hurt then
			continue
		end
		local left = math.max(attack.x, hurt.x)
		local right = math.min(attack.x + attack.width, hurt.x + hurt.width)
		local top = math.max(attack.y, hurt.y)
		local bottom = math.min(attack.y + attack.height, hurt.y + hurt.height)
		local distance = math.abs(defender.x - attacker.x)
		if left < right and top < bottom and distance < closestDistance then
			closest = { attacker = attacker, defender = defender, attack = attack, x = (left + right) * 0.5, y = (top + bottom) * 0.5 }
			closestDistance = distance
		end
	end
	return closest
end

function FightSim:tryCatchKick(item)
	local attacker, defender, attack, x, y = item.attacker, item.defender, item.attack, item.x, item.y
	local isCaught = defender:canCatchKick(attack.kind)
		and self.random() < defender:styleSpec().kickCatchChance
		and self.grapples:tryCatchKick(defender, attacker)
	if isCaught then
		self:freeze(0.07)
		table.insert(self.events, { type = "kick_caught", catcher = defender, kicker = attacker, x = x, y = y })
	end
	return isCaught
end

function grappleHitPoint(attacker, victim, move)
	if move == "flip" or move == "clinch_dump" or move == "roll_throw" or move == "trip" or move == "catch_throw" then
		return { x = victim.x, y = victim.y - 12 }
	elseif move == "ground_pound" or move == "down_punch" then
		-- The head of someone lying down
		return { x = victim.x - victim.facing * 47, y = victim.y - 28 }
	elseif move == "headbutt" or move == "palm_strike" or move == "face_knee" or move == "elbow_spike" or move == "chin_kick" then
		return { x = (attacker.x + victim.x) * 0.5, y = victim.y - 114 }
	elseif move == "shove" or move == "spin_pull" then
		return { x = (attacker.x + victim.x) * 0.5, y = victim.y - 92 }
	elseif move == "clinch_elbow" then
		return { x = (attacker.x + victim.x) * 0.5 + attacker.facing * 6, y = victim.y - 112 }
	elseif move == "gut_punch" or move == "knee" or move == "clinch_knee" then
		return { x = (attacker.x + victim.x) * 0.5, y = victim.y - 74 }
	end
end

return {
	MAX_SEPARATION = MAX_SEPARATION,
	FightSim = FightSim,
}

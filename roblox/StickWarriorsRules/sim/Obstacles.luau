--!nonstrict
-- Made from src/sim/Obstacles.ts by `npm run roblox`. Change that file instead of this one.

local BENCH_X = -460
local BENCH_WIDTH = 170
local BENCH_HEIGHT = 58

local CRATE_X = 460
local CRATE_WIDTH = 74
local CRATE_HEIGHT = 74
local CRATE_MAX_HP = 30
local CRATE_HIT_COOLDOWN_MS = 180

local CRATE_DROP_CYCLE = { "special_charge", "speed_boost" }

-- Rules for the pass-through bench and the solid crate that breaks and drops an item.
local Obstacles = {}
Obstacles.__index = Obstacles

function Obstacles.new(config)
	local self = setmetatable({}, Obstacles)
	self.crateHp = CRATE_MAX_HP
	self.lastCrateHitMs = -1000
	self.dropCycleIndex = 0
	self.groundY = config.groundY
	return self
end

-- Returns top surface Y of the bench or alive crate when a fighter horizontally overlaps
-- [obsLeft - halfWidth * 0.6, obsRight + halfWidth * 0.6] and lands onto or stands on topY.
-- Returns nil when no platform supports the fighter so walking off an edge drops naturally.
function Obstacles:getSupportY(x, halfWidth, prevFeetY, feetY)
	local margin = halfWidth * 0.6
	local bestTopY = nil :: any

	-- 1. Pass-through schoolyard bench platform
	local benchLeft = BENCH_X - BENCH_WIDTH * 0.5
	local benchRight = BENCH_X + BENCH_WIDTH * 0.5
	local benchTopY = self.groundY - BENCH_HEIGHT

	if
		x >= benchLeft - margin
			and x <= benchRight + margin
			and prevFeetY <= benchTopY + 14
			and feetY >= benchTopY - 4
	then
		bestTopY = benchTopY
	end

	-- 2. Solid reinforced crate top surface (only while crate is alive)
	if self.crateHp > 0 then
		local crateLeft = CRATE_X - CRATE_WIDTH * 0.5
		local crateRight = CRATE_X + CRATE_WIDTH * 0.5
		local crateTopY = self.groundY - CRATE_HEIGHT

		if
			x >= crateLeft - margin
				and x <= crateRight + margin
				and prevFeetY <= crateTopY + 14
				and feetY >= crateTopY - 4
		then
			bestTopY = (if bestTopY == nil then crateTopY else math.min(bestTopY, crateTopY))
		end
	end

	return bestTopY
end

-- Prevents horizontal movement through the alive crate when feetY > crateTopY + 8.
-- Never blocks the pass-through schoolyard bench!
function Obstacles:clampHorizontal(prevX, nextX, feetY, halfWidth)
	if self.crateHp <= 0 then
		return nextX
	end

	local crateTopY = self.groundY - CRATE_HEIGHT
	if feetY <= crateTopY + 8 then
		return nextX
	end

	local crateLeft = CRATE_X - CRATE_WIDTH * 0.5
	local crateRight = CRATE_X + CRATE_WIDTH * 0.5
	local minBlockedX = crateLeft - halfWidth
	local maxBlockedX = crateRight + halfWidth

	if prevX < CRATE_X then
		return if nextX > minBlockedX then minBlockedX else nextX
	end
	return if nextX < maxBlockedX then maxBlockedX else nextX
end

-- Applies a strike to the crate, with a cooldown so one swing can't hit it on every step.
function Obstacles:hitTest(box, timeMs)
	if self.crateHp <= 0 then
		return nil
	end

	local crateLeft = CRATE_X - CRATE_WIDTH * 0.5
	local crateRight = CRATE_X + CRATE_WIDTH * 0.5
	local crateTopY = self.groundY - CRATE_HEIGHT
	local overlapLeft = math.max(box.x, crateLeft)
	local overlapRight = math.min(box.x + box.width, crateRight)
	local overlapTop = math.max(box.y, crateTopY)
	local overlapBottom = math.min(box.y + box.height, self.groundY)
	if overlapLeft >= overlapRight or overlapTop >= overlapBottom then
		return nil
	end
	if self.lastCrateHitMs >= 0 and timeMs - self.lastCrateHitMs < CRATE_HIT_COOLDOWN_MS then
		return nil
	end

	self.lastCrateHitMs = timeMs
	self.crateHp = math.max(0, self.crateHp - math.max(1, box.damage))

	local drop = nil :: any
	if self.crateHp <= 0 then
		local kind = CRATE_DROP_CYCLE[self.dropCycleIndex + 1]
		self.dropCycleIndex = (self.dropCycleIndex + 1) % #CRATE_DROP_CYCLE
		drop = { x = CRATE_X, y = self.groundY - 36, kind = kind }
	end
	return {
		x = (overlapLeft + overlapRight) * 0.5,
		y = (overlapTop + overlapBottom) * 0.5,
		pushDir = if box.knockbackX >= 0 then 1 else -1,
		drop = drop,
	}
end

-- Repairs the crate. The order of drops carries on from where it was.
function Obstacles:reset()
	self.crateHp = CRATE_MAX_HP
	self.lastCrateHitMs = -1000
end

return {
	BENCH_X = BENCH_X,
	BENCH_WIDTH = BENCH_WIDTH,
	BENCH_HEIGHT = BENCH_HEIGHT,
	CRATE_X = CRATE_X,
	CRATE_WIDTH = CRATE_WIDTH,
	CRATE_HEIGHT = CRATE_HEIGHT,
	CRATE_MAX_HP = CRATE_MAX_HP,
	Obstacles = Obstacles,
}

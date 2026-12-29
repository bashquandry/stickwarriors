--!nonstrict
-- Made from src/sim/FixedStepper.ts by `npm run roblox`. Change that file instead of this one.

local STEPS_PER_SEC = 60
local STEP_SEC = 1 / STEPS_PER_SEC

-- A long stall, such as a hidden tab, slows the fight down instead of skipping ahead.
local MAX_FRAME_SEC = 0.05
-- Frames this close to one step count as exactly one, so 60 Hz screens never stutter.
local SNAP_SEC = STEP_SEC * 0.05
-- How many steps a fight can fall behind and still catch up afterwards.
local MAX_POSTPONED = 6
-- Falling behind this many times gives up a step for good, which leaves more slack.
local POSTPONES_PER_LOST_STEP = 30

-- Turns uneven screen frames into equal simulation steps. The simulation runs until it reaches
-- the time on screen or passes it by less than one step, so a press is never held back a frame.
local FixedStepper = {}
FixedStepper.__index = FixedStepper

function FixedStepper.new()
	local self = setmetatable({}, FixedStepper)
	-- How far the simulation is ahead of the screen.
	self.aheadSec = 0
	self.postponed = 0
	self.postponeCount = 0
	return self
end

-- Returns how many steps to run for a screen frame.
function FixedStepper:advance(frameSec)
	local sec = math.min(math.max(0, frameSec), MAX_FRAME_SEC)
	if math.abs(sec - STEP_SEC) < SNAP_SEC then
		sec = STEP_SEC
	end
	self.aheadSec -= sec
	local steps = math.max(0, math.ceil(-self.aheadSec / STEP_SEC - 1e-6))
	self.aheadSec = math.max(0, self.aheadSec + steps * STEP_SEC)
	local due = steps + self.postponed
	self.postponed = 0
	return due
end

-- Puts back steps that were due but couldn't run yet, such as when another player's controls
-- are late. They become due again on the next frame. If it keeps happening, this device's clock
-- is ahead of the other's, so it slowly lets steps go until there is time to spare.
function FixedStepper:postpone(steps)
	self.postponed = math.min(MAX_POSTPONED, steps)
	self.postponeCount += 1
	if self.postponeCount >= POSTPONES_PER_LOST_STEP then
		self.postponeCount = 0
		self.postponed -= 1
	end
end

-- Where the screen is between the previous step (0) and the latest one (1).
function FixedStepper:blend()
	return 1 - self.aheadSec / STEP_SEC
end

return {
	STEPS_PER_SEC = STEPS_PER_SEC,
	STEP_SEC = STEP_SEC,
	FixedStepper = FixedStepper,
}

--!nonstrict
-- Made from src/sim/ArenaMatch.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local FixedStepperModule = require("./FixedStepper")
local STEP_SEC = FixedStepperModule.STEP_SEC

local INTRO_SEC = 0.6
local COUNTDOWN_SEC = 3
local KO_SEC = 2.0
local KO_FREEZE_SEC = 0.085
local ROUNDS_TO_WIN = 2
local FINAL_ROUND = 3

-- Arena rounds: a fight until one team is left, a countdown between rounds, and best of three.
local ArenaMatch = {}
ArenaMatch.__index = ArenaMatch

-- @param opening How a match starts: a short 'intro', or a full 'countdown' like later rounds.
function ArenaMatch.new(sim, positions, opening)
	local self = setmetatable({}, ArenaMatch)
	if opening == nil then
		opening = "intro"
	end
	self.phase = "intro"
	self.roundNumber = 1
	-- The team that won the latest round, or nil after a draw.
	self.lastWinner = nil
	self.wins = {}
	self.phaseTimerSec = 0
	self.sim = sim
	self.positions = positions
	self.opening = opening
	self:startRound(opening)
	return self
end

function ArenaMatch:roundsWon(team)
	return self.wins[team] or 0
end

function ArenaMatch:hasWonMatch(team)
	return self:roundsWon(team) >= ROUNDS_TO_WIN
end

-- Whether the next step will act on input. AI players only need to think when it will.
function ArenaMatch:acceptsInput()
	return (not self.sim:isFrozen()
		and (self.phase == "fight" or (self:isStarting() and self.phaseTimerSec <= STEP_SEC)))
end

-- The number to show while counting down to a round, or nil at any other time.
function ArenaMatch:countdown()
	return if self.phase == "countdown" then math.ceil(self.phaseTimerSec) else nil
end

function ArenaMatch:isStarting()
	return self.phase == "intro" or self.phase == "countdown"
end

function ArenaMatch:step(inputs)
	if not self.sim:isFrozen() then
		self:advanceTimer()
	end
	local isLive = self.phase == "fight"
	self.sim:step(inputs, isLive)
	if isLive then
		self:checkForKo()
	end
end

-- Counts down to the next round, or to a new match if someone has won this one.
function ArenaMatch:startNextRound()
	if Lists.some(Lists.keys(self.wins), function(team) return self:hasWonMatch(team) end) then
		table.clear(self.wins)
		self.roundNumber = 1
	else
		self.roundNumber = math.min(FINAL_ROUND, self.roundNumber + 1)
	end
	self:startRound("countdown")
end

function ArenaMatch:restart()
	table.clear(self.wins)
	self.roundNumber = 1
	self:startRound(self.opening)
end

function ArenaMatch:startRound(phase)
	self.sim:resetStage()
	for _, item in self.positions do
		local fighter, x, facing = item.fighter, item.x, item.facing
		fighter:reset(x, facing)
	end
	self.phase = phase
	self.phaseTimerSec = (if phase == "intro" then INTRO_SEC else COUNTDOWN_SEC)
end

function ArenaMatch:advanceTimer()
	if not self:isStarting() and self.phase ~= "ko" then
		return
	end
	self.phaseTimerSec -= STEP_SEC
	if self.phaseTimerSec <= 0 then
		self.phase = (if self.phase == "ko" then "between_rounds" else "fight")
	end
end

function ArenaMatch:checkForKo()
	local standing = Lists.filter(self.sim.fighters, function(fighter) return fighter.hp > 0 end)
	local teams = Lists.unique(Lists.map(standing, function(fighter) return fighter.team end))
	if #teams > 1 then
		return
	end
	self.lastWinner = (standing[1] or Lists.NONE).team
	if self.lastWinner ~= nil then
		self.wins[self.lastWinner] = self:roundsWon(self.lastWinner) + 1
	end
	self.sim:cancelGrapples()
	for _, fighter in standing do
		fighter:setVictory()
	end
	self.sim:freeze(KO_FREEZE_SEC)
	self.phase = "ko"
	self.phaseTimerSec = KO_SEC
end

return {
	ArenaMatch = ArenaMatch,
}

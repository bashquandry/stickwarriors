--!nonstrict
-- Made from src/sim/HordeMatch.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local SparringAIModule = require("../ai/SparringAI")
local SparringAI = SparringAIModule.SparringAI
local GameDesignModule = require("../data/GameDesign")
local BASE_MAX_HP = GameDesignModule.BASE_MAX_HP
local ENEMY_RANKS = GameDesignModule.ENEMY_RANKS
local HordeWavesModule = require("../data/HordeWaves")
local crowdLimits = HordeWavesModule.crowdLimits
local enemyStats = HordeWavesModule.enemyStats
local HORDE = HordeWavesModule.HORDE
local hordeWave = HordeWavesModule.hordeWave
local rankSkill = HordeWavesModule.rankSkill
local StylesModule = require("../data/Styles")
local STYLE_IDS = StylesModule.STYLE_IDS
local FixedStepperModule = require("./FixedStepper")
local STEP_SEC = FixedStepperModule.STEP_SEC

-- How long a knocked-out enemy stays on the page.
local DOWN_SEC = 1.3

local INTRO_SEC = 1.2
local CLEARED_SEC = 1.8
local KO_SEC = 1.8
local KO_FREEZE_SEC = 0.085
local ENEMY_KO_FREEZE_SEC = 0.05
local ENEMY_TEAM = 2
local STAGE_MARGIN = 60

-- Horde: endless waves of enemies until the player falls.
local HordeMatch = {}
HordeMatch.__index = HordeMatch

function HordeMatch.new(sim, player, random)
	local self = setmetatable({}, HordeMatch)
	if random == nil then
		random = math.random
	end
	self.phase = "intro"
	self.wave = 1
	-- Enemies knocked out since the run began.
	self.knockouts = 0
	self.enemies = {}
	self.waiting = {}
	self.events = {}
	self.phaseTimerSec = 0
	self.spawnTimerSec = 0
	self.turnTimerSec = 0
	self.spawnCount = 0
	self.sim = sim
	self.player = player
	self.random = random
	self:restart()
	return self
end

-- Enemies left in this wave, including those still to arrive.
function HordeMatch:enemiesLeft()
	return #self.waiting + #self:standing()
end

function HordeMatch:isPlayerActive()
	return self.phase ~= "ko" and self.phase ~= "over"
end

function HordeMatch:wavesCleared()
	return if self.phase == "cleared" or self.phase == "break" then self.wave else self.wave - 1
end

function HordeMatch:standing()
	return Lists.filter(self.enemies, function(enemy) return enemy.downSec == nil end)
end

-- Returns what happened since the last call.
function HordeMatch:takeEvents()
	local events = self.events
	self.events = {}
	return events
end

function HordeMatch:restart()
	for _, enemy in table.clone(self.enemies) do
		self:remove(enemy)
	end
	self.sim:resetStage()
	self.player:reset(0, 1)
	self.knockouts = 0
	self:startWave(1)
end

function HordeMatch:startNextWave()
	self:startWave(self.wave + 1)
end

function HordeMatch:step(playerInput)
	local wasFrozen = self.sim:isFrozen()
	if not wasFrozen then
		self:advanceTimers()
	end

	local inputs = {}
	if self:isPlayerActive() then
		inputs[self.player.id] = playerInput
		if not wasFrozen then
			self:shareTurns()
			for _, item in self:standing() do
				local fighter, ai = item.fighter, item.ai
				inputs[fighter.id] = ai:computeInput(STEP_SEC, fighter, self.player)
			end
		end
	end
	self.sim:step(inputs, self:isPlayerActive())
	self:checkForKnockouts()
end

function HordeMatch:startWave(wave)
	self.wave = wave
	self.waiting = hordeWave(wave)
	self.spawnTimerSec = 0
	self.turnTimerSec = 0
	self:setPhase("intro", INTRO_SEC)
end

function HordeMatch:setPhase(phase, seconds)
	if seconds == nil then
		seconds = 0
	end
	self.phase = phase
	self.phaseTimerSec = seconds
end

function HordeMatch:advanceTimers()
	for _, enemy in table.clone(self.enemies) do
		if enemy.downSec ~= nil then
			enemy.downSec += STEP_SEC
			if enemy.downSec >= DOWN_SEC then
				self:remove(enemy)
			end
		end
	end

	self.phaseTimerSec -= STEP_SEC
	if self.phase == "intro" then
		if self.phaseTimerSec <= 0 then
			self:setPhase("fight")
		end
	elseif self.phase == "fight" then
		self.spawnTimerSec -= STEP_SEC
		if
			self.spawnTimerSec <= 0
				and #self.waiting > 0
				and #self:standing() < crowdLimits(self.wave).onPage
		then
			self:spawn(table.remove(self.waiting, 1))
			self.spawnTimerSec = HORDE.spawnGapSec
		end
	elseif self.phase == "cleared" then
		if self.phaseTimerSec <= 0 then
			if self.wave % HORDE.wavesPerBreak == 0 then
				self.sim.obstacles:reset()
				self:setPhase("break")
			else
				self:startNextWave()
			end
		end
	elseif self.phase == "ko" then
		if self.phaseTimerSec <= 0 then
			self:setPhase("over")
		end
	end
end

-- Brings an enemy in from alternating sides, or from the other side when there's no room.
function HordeMatch:spawn(rank)
	self.spawnCount += 1
	local minX = self.sim.stage.worldLeft + STAGE_MARGIN
	local maxX = self.sim.stage.worldRight - STAGE_MARGIN
	local side = if self.spawnCount % 2 == 1 then 1 else -1
	local x = self.player.x + side * HORDE.spawnDistancePx
	if x < minX or x > maxX then
		side = -side
	end

	local spec = ENEMY_RANKS[rank]
	local fighter = self.sim:addFighter({
		id = `horde-{self.spawnCount}`,
		name = string.upper(spec.label),
		team = ENEMY_TEAM,
		startX = self.player.x + side * HORDE.spawnDistancePx,
		facing = if side > 0 then -1 else 1,
		maxHp = Lists.round(BASE_MAX_HP * spec.hpMultiplier * HORDE.enemyHpScale),
		style = self:pickStyle(),
		stats = enemyStats(rank, self.wave, self.player.stats),
	})
	local ai = SparringAI.new("ai_brawler", self.random, rankSkill(rank))
	ai:setWaiting(true)
	local enemy = { fighter = fighter, rank = rank, ai = ai, downSec = nil }
	table.insert(self.enemies, enemy)
	table.insert(self.events, { type = "arrived", enemy = enemy })
	self.turnTimerSec = 0
end

function HordeMatch:pickStyle()
	return STYLE_IDS[math.floor(self.random() * #STYLE_IDS) + 1]
end

function HordeMatch:remove(enemy)
	table.remove(self.enemies, table.find(self.enemies, enemy))
	self.sim:removeFighter(enemy.fighter)
	table.insert(self.events, { type = "left", enemy = enemy })
end

-- Lets only the closest few enemies attack at a time. The rest circle until their turn.
function HordeMatch:shareTurns()
	self.turnTimerSec -= STEP_SEC
	if self.turnTimerSec > 0 then
		return
	end
	self.turnTimerSec = HORDE.attackTurnSec
	local function distance(item)
		local fighter = item.fighter
		return math.abs(fighter.x - self.player.x)
	end
	local source1 = crowdLimits(self.wave)
	local attacking = source1.attacking
	for i, item1 in Lists.sort(self:standing(), function(a, b) return distance(a) - distance(b) end) do
		i -= 1 -- counted from 0
		local ai = item1.ai
		ai:setWaiting(i >= attacking)
	end
end

function HordeMatch:checkForKnockouts()
	if not self:isPlayerActive() then
		return
	end
	for _, enemy in self:standing() do
		if enemy.fighter.hp <= 0 then
			enemy.downSec = 0
			self.knockouts += 1
			self.turnTimerSec = 0
			self.sim:freeze(ENEMY_KO_FREEZE_SEC)
			table.insert(self.events, { type = "knocked_out", enemy = enemy })
		end
	end

	if self.player.hp <= 0 then
		self.sim:cancelGrapples()
		for _, item in self:standing() do
			local fighter = item.fighter
			fighter:setVictory()
		end
		self.sim:freeze(KO_FREEZE_SEC)
		self:setPhase("ko", KO_SEC)
	elseif self.phase == "fight" and self:enemiesLeft() == 0 then
		local heal = if self.wave % HORDE.wavesPerBreak == 0 then HORDE.healAtBreak else HORDE.healAfterWave
		local source2 = self.player
		local hp, maxHp = source2.hp, source2.maxHp
		self.player.hp = math.min(maxHp, Lists.round(hp + maxHp * heal))
		self:setPhase("cleared", CLEARED_SEC)
	end
end

return {
	DOWN_SEC = DOWN_SEC,
	HordeMatch = HordeMatch,
}

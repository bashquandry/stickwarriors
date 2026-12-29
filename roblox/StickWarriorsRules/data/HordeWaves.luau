--!nonstrict
-- Made from src/data/hordeWaves.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local GameDesignModule = require("./GameDesign")
local ENEMY_RANKS = GameDesignModule.ENEMY_RANKS
local MAX_STAT = GameDesignModule.MAX_STAT

-- Horde balance.
--
-- GUESSED: every number in this file is a first guess. They were only checked by letting the
-- sparring AI play as the player (see HordeMatch.test.ts), so expect to change them after real
-- play. The multipliers for each rank come from ENEMY_RANKS and are not guesses.
local HORDE = {
	-- Applied on top of each rank's health, so a crowd doesn't take as long as that many duels.
	enemyHpScale = 0.45,
	firstWaveSize = 2,
	-- Each wave adds one enemy until it reaches this many.
	maxWaveSize = 10,
	-- An Elite leads every wave whose number divides by this.
	eliteEveryWaves = 5,
	-- Enemies gain a point in every Skill each time this many waves pass, scaled by rank.
	wavesPerSkillPoint = 4,
	-- Skill Points are handed out, and the crate is replaced, each time this many waves pass.
	wavesPerBreak = 3,
	-- Share of full health the player gets back after a wave, and after a wave with a break.
	healAfterWave = 0.3,
	healAtBreak = 0.6,
	-- How far from the player enemies arrive.
	spawnDistancePx = 460,
	spawnGapSec = 0.7,
	-- How long an attacker keeps its turn before the closest enemies are picked again.
	attackTurnSec = 1.8,
}

-- How many enemies can be on the page at once, and how many of those can attack. (GUESSED)
local function crowdLimits(wave)
	if wave <= 2 then
		return { onPage = 2, attacking = 1 }
	end
	if wave <= 7 then
		return { onPage = 3, attacking = 2 }
	end
	return { onPage = 4, attacking = if wave <= 11 then 2 else 3 }
end

-- The enemies in a wave, in the order they arrive: weakest first, an Elite last. (GUESSED)
local function hordeWave(wave)
	local size = math.min(HORDE.maxWaveSize, HORDE.firstWaveSize + wave - 1)
	local elites = if wave % HORDE.eliteEveryWaves == 0 then (ENEMY_RANKS.elite.maxPerRound or 1) else 0
	local warriors = math.min(size - elites, math.max(0, math.floor((wave - 2) / 2)))
	local minions = math.min(size - elites - warriors, math.floor(wave / 2))
	local grunts = size - elites - warriors - minions
	return Lists.concat(table.create(grunts, "grunt"), table.create(minions, "minion"), table.create(warriors, "warrior"), table.create(elites, "elite"))
end

-- How well a rank fights, where 1 is the Arena rival.
local function rankSkill(rank)
	local source1 = ENEMY_RANKS[rank]
	local skillScale, skillMatchBonus = source1.skillScale, source1.skillMatchBonus
	return skillScale + skillMatchBonus
end

-- A rank's share of the player's own Skills, plus what every enemy has gained by this wave.
local function enemyStats(rank, wave, player)
	local gained = math.floor((wave - 1) / HORDE.wavesPerSkillPoint)
	local function scale(points)
		return math.min(MAX_STAT, Lists.round((points + gained) * rankSkill(rank)))
	end
	return {
		speed = scale(player.speed),
		strength = scale(player.strength),
		endurance = scale(player.endurance),
		intuition = scale(player.intuition),
	}
end

return {
	HORDE = HORDE,
	crowdLimits = crowdLimits,
	hordeWave = hordeWave,
	rankSkill = rankSkill,
	enemyStats = enemyStats,
}

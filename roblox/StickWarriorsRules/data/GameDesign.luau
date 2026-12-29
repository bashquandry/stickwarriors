--!nonstrict
-- Made from src/data/gameDesign.ts by `npm run roblox`. Change that file instead of this one.

local MAX_STAT = 10
local SPECIAL_COST = 100
local MAX_COMBAT_POINTS = 300
local POINTS_PER_SKILL_POINT = 25

local STAT_EFFECTS = {
	speed = {
		moveMultPerPt = 0.04,
		recoveryReductionPerPt = 0.03,
	},
	strength = {
		damageMultPerPt = 0.06,
	},
	endurance = {
		maxHpPerPt = 12,
		damageResistPerPt = 0.03,
		staminaRegenMultPerPt = 0.05,
	},
	intuition = {
		autoBlockChancePerPt = 0.045,
	},
}

-- Share of a hit's damage that still gets through a block.
-- Manual blocking must always beat Intuition's automatic block.
local BLOCK_DAMAGE_TAKEN = {
	manual = 0.1,
	auto = 0.3,
}

-- A perfect block is a manual block raised just before the hit lands.
-- It takes no damage and staggers the attacker long enough for a counterattack.
-- Extra damage taken by a fighter who has been pulled or turned off balance.
local OFF_BALANCE_DAMAGE = 1.25

local PERFECT_BLOCK = {
	windowMs = 150,
	-- Minimum time between block presses that can be perfect, so tapping block isn't rewarded.
	retryMs = 400,
	staggerMs = 420,
	combatPoints = 8,
}

-- Catching a kick while blocking, and throwing the kicker back. Each style has its own chance.
local KICK_CATCH = {
	-- Distance the kicker is held at before the throw.
	holdGapPx = 80,
	-- Share of the time before landing spent holding the foot. The rest is the throw.
	holdShare = 0.42,
	throwDistancePx = 190,
	throwHeightPx = 44,
}

-- Attack power left while the matching limb is hurt: a limp for kicks, a numb arm for punches.
local HURT_LIMB_DAMAGE = 0.7

-- Starting health for every fighter, before Endurance.
local BASE_MAX_HP = 200

local GRAPPLE = {
	-- How close two fighters must be, center to center.
	rangePx = 84,
	-- A tap this soon before getting into range still grabs.
	earlyTapMs = 160,
	-- After a grapple lands, how long that fighter can't be grabbed again.
	regrabDelayMs = 1100,
	throwDistancePx = 84,
	throwHeightPx = 92,
	-- How far in front a clinch dump lands, and how high it goes.
	dumpDistancePx = 104,
	dumpHeightPx = 30,
	-- A tap during a throw still follows them down, for this long.
	followDownMs = 450,
	rollThrowDistancePx = 142,
	rollThrowHeightPx = 80,
	-- How far the thrower rolls back during a roll throw.
	rollBackPx = 46,
	-- How close a stunned opponent on the ground must be for a ground and pound.
	poundRangePx = 116,
	poundMountMs = 220,
}

-- The hold that every grapple starts with. High and middle attacks mostly keep it, and low ones end
-- it. How long a grip lasts depends on the style.
local HOLD = {
	gapPx = 62,
	-- How much sooner each of the held fighter's presses breaks the grip.
	strugglePressMs = 130,
	-- Shortest hold before a throw or trip, so the opponent sees it coming.
	throwAfterMs = 260,
	breakPushSpeed = 300,
	-- How long the fighter who lost the grip is open.
	breakStaggerMs = 220,
}

local GRAPPLE_MOVES = {
	headbutt = {
		tier = 1,
		damage = 9,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 170,
		durationMs = 380,
		limb = nil,
		combatPoints = 5,
		keepsHold = true,
		callout = "BONK!",
	},
	gut_punch = {
		tier = 1,
		damage = 6,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 95,
		durationMs = 240,
		limb = "arm",
		combatPoints = 3,
		keepsHold = true,
		callout = "OOF!",
	},
	palm_strike = {
		tier = 1,
		damage = 8,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 130,
		durationMs = 310,
		limb = "arm",
		combatPoints = 4,
		keepsHold = true,
		callout = "PALM!",
	},
	elbow_spike = {
		tier = 1,
		damage = 9,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 185,
		durationMs = 390,
		limb = "arm",
		combatPoints = 5,
		keepsHold = true,
		callout = "SPIKE!",
	},
	face_knee = {
		tier = 1,
		damage = 11,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 230,
		durationMs = 460,
		limb = "leg",
		combatPoints = 6,
		keepsHold = true,
		callout = "CRUNCH!",
	},
	knee = {
		tier = 1,
		damage = 14,
		stunDamage = 20,
		knockbackX = 720,
		knockbackY = 0,
		hitstunMs = 380,
		strikeAtMs = 170,
		durationMs = 430,
		limb = "leg",
		combatPoints = 10,
		callout = "OOF!",
	},
	flip = {
		tier = 3,
		damage = 20,
		stunDamage = 0,
		knockbackX = 110,
		knockbackY = -170,
		hitstunMs = 760,
		floorStunMs = 2000,
		strikeAtMs = 460,
		durationMs = 680,
		limb = "arm",
		combatPoints = 13,
		knocksDown = true,
		isThrow = true,
		callout = "SLAM!",
	},
	clinch_knee = {
		tier = 1,
		damage = 8,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 150,
		durationMs = 330,
		limb = "leg",
		combatPoints = 4,
		keepsHold = true,
		callout = "KNEE!",
	},
	clinch_elbow = {
		tier = 1,
		damage = 6,
		stunDamage = 0,
		knockbackX = 0,
		knockbackY = 0,
		hitstunMs = 0,
		strikeAtMs = 95,
		durationMs = 240,
		limb = "arm",
		combatPoints = 3,
		keepsHold = true,
		callout = "ELBOW!",
	},
	clinch_dump = {
		tier = 3,
		damage = 14,
		stunDamage = 0,
		knockbackX = 90,
		knockbackY = -140,
		hitstunMs = 760,
		floorStunMs = 1700,
		strikeAtMs = 470,
		durationMs = 680,
		limb = "arm",
		combatPoints = 13,
		knocksDown = true,
		isThrow = true,
		callout = "DUMPED!",
	},
	shove = {
		tier = 1,
		damage = 4,
		stunDamage = 8,
		knockbackX = 980,
		knockbackY = 0,
		hitstunMs = 360,
		strikeAtMs = 110,
		durationMs = 280,
		limb = nil,
		combatPoints = 4,
		callout = "BACK OFF!",
	},
	chin_kick = {
		tier = 2,
		damage = 13,
		stunDamage = 34,
		knockbackX = 420,
		knockbackY = -230,
		hitstunMs = 460,
		strikeAtMs = 210,
		durationMs = 470,
		limb = "leg",
		combatPoints = 9,
		callout = "CHIN KICK!",
	},
	spin_pull = {
		tier = 1,
		damage = 4,
		stunDamage = 8,
		knockbackX = 120,
		knockbackY = 0,
		hitstunMs = 620,
		strikeAtMs = 190,
		durationMs = 330,
		limb = "arm",
		combatPoints = 5,
		stumble = "turned",
		callout = "SPUN AROUND!",
	},
	trip = {
		tier = 2,
		damage = 10,
		stunDamage = 0,
		knockbackX = 40,
		knockbackY = -110,
		hitstunMs = 700,
		floorStunMs = 1300,
		strikeAtMs = 330,
		durationMs = 540,
		limb = "leg",
		combatPoints = 9,
		knocksDown = true,
		isThrow = true,
		callout = "TRIPPED!",
	},
	roll_throw = {
		tier = 2,
		damage = 18,
		stunDamage = 0,
		knockbackX = 60,
		knockbackY = -150,
		hitstunMs = 760,
		floorStunMs = 2000,
		strikeAtMs = 500,
		durationMs = 720,
		limb = "leg",
		combatPoints = 12,
		knocksDown = true,
		isThrow = true,
		callout = "ROLL THROW!",
	},
	ground_pound = {
		tier = 2,
		damage = 5,
		stunDamage = 0,
		knockbackX = 40,
		knockbackY = -80,
		hitstunMs = 700,
		earlyStrikesAtMs = { 330, 490, 650 },
		strikeAtMs = 890,
		durationMs = 1230,
		limb = "arm",
		combatPoints = 4,
		knocksDown = true,
		callout = "POW!",
	},
	down_punch = {
		tier = 2,
		damage = 17,
		stunDamage = 0,
		knockbackX = 40,
		knockbackY = -80,
		hitstunMs = 700,
		strikeAtMs = 520,
		durationMs = 820,
		limb = "arm",
		combatPoints = 12,
		knocksDown = true,
		callout = "FINISHED!",
	},
	catch_throw = {
		tier = 1,
		damage = 10,
		stunDamage = 0,
		knockbackX = 120,
		knockbackY = -120,
		hitstunMs = 700,
		strikeAtMs = 560,
		durationMs = 760,
		limb = "arm",
		combatPoints = 10,
		knocksDown = true,
		isThrow = true,
		callout = "THROWN!",
	},
}

local ENEMY_RANKS = {
	grunt = {
		id = "grunt",
		label = "Grunt",
		hpMultiplier = 0.65,
		skillScale = 0.35,
		skillMatchBonus = 0,
		maxPerRound = nil,
		summary = "Low-durability street fodder with basic swings and minimal guard discipline.",
	},
	minion = {
		id = "minion",
		label = "Minion",
		hpMultiplier = 0.85,
		skillScale = 0.6,
		skillMatchBonus = 0,
		maxPerRound = nil,
		summary = "Pack skirmishers capable of light chains and reactive mid-guarding.",
	},
	warrior = {
		id = "warrior",
		label = "Warrior",
		hpMultiplier = 1.0,
		skillScale = 0.9,
		skillMatchBonus = 0,
		maxPerRound = nil,
		summary = "Trained combatants matching standard arena fighter baselines.",
	},
	elite = {
		id = "elite",
		label = "Elite",
		hpMultiplier = 1.25,
		skillScale = 1.0,
		skillMatchBonus = 0.10,
		maxPerRound = 1,
		summary = "Apex enforcer matching player skill investment +10% bonus; max 1 per round.",
	},
}

local GAME_MODES = {
	arena = {
		id = "arena",
		title = "Arena Mode",
		subtitle = "1v1 Sparring & Build Lab",
		playableInTestLevel = true,
		summary = "Playable 1v1 duel sandbox featuring persistent 4-stat skill progression, auto combos, and destructible stage structures.",
	},
	horde = {
		id = "horde",
		title = "Horde Mode",
		subtitle = "Wave Survival & Build Breaks",
		playableInTestLevel = true,
		summary = "Endless waves of Grunts, Minions, Warriors and Elites, with a break every few waves to spend earned Skill Points.",
	},
	online = {
		id = "online",
		title = "Online 1v1",
		subtitle = "Best of Three Against a Friend",
		playableInTestLevel = true,
		summary = "Two players join the same match with a short code. Both fight without Skills or stored Specials.",
	},
}

local AVATAR_SWATCHES = {
	{
		id = "blue_pen",
		label = "Blue Pen",
		inkColor = 0x172554,
		accentColor = 0x2563eb,
		cssColor = "#2563eb",
	},
	{
		id = "red_pen",
		label = "Red Pen",
		inkColor = 0x7f1d1d,
		accentColor = 0xdc2626,
		cssColor = "#dc2626",
	},
	{
		id = "graphite",
		label = "Graphite",
		inkColor = 0x27272a,
		accentColor = 0x52525b,
		cssColor = "#52525b",
	},
	{
		id = "emerald_marker",
		label = "Emerald Marker",
		inkColor = 0x064e3b,
		accentColor = 0x059669,
		cssColor = "#059669",
	},
	{
		id = "black_ink",
		label = "Black Ink",
		inkColor = 0x111827,
		accentColor = 0x374151,
		cssColor = "#111827",
	},
}

local function defaultAppearance()
	return {
		inkColor = 0x172554,
		accentColor = 0x2563eb,
		headSolid = false,
		headAccessory = "headband",
		hasArmor = false,
	}
end

local function emptyStats()
	return {
		speed = 0,
		strength = 0,
		endurance = 0,
		intuition = 0,
	}
end

return {
	MAX_STAT = MAX_STAT,
	SPECIAL_COST = SPECIAL_COST,
	MAX_COMBAT_POINTS = MAX_COMBAT_POINTS,
	POINTS_PER_SKILL_POINT = POINTS_PER_SKILL_POINT,
	STAT_EFFECTS = STAT_EFFECTS,
	BLOCK_DAMAGE_TAKEN = BLOCK_DAMAGE_TAKEN,
	OFF_BALANCE_DAMAGE = OFF_BALANCE_DAMAGE,
	PERFECT_BLOCK = PERFECT_BLOCK,
	KICK_CATCH = KICK_CATCH,
	HURT_LIMB_DAMAGE = HURT_LIMB_DAMAGE,
	BASE_MAX_HP = BASE_MAX_HP,
	GRAPPLE = GRAPPLE,
	HOLD = HOLD,
	GRAPPLE_MOVES = GRAPPLE_MOVES,
	ENEMY_RANKS = ENEMY_RANKS,
	GAME_MODES = GAME_MODES,
	AVATAR_SWATCHES = AVATAR_SWATCHES,
	defaultAppearance = defaultAppearance,
	emptyStats = emptyStats,
}

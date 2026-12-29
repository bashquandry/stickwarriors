--!nonstrict
-- Made from src/data/styles.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")

-- Plain strikes any style falls back on. A replacement must attack at the same height.
local BASIC_STRIKES = {
	uppercut = "uppercut",
	hook = "hook",
	elbow = "elbow",
	straight_punch = "jab",
	body_shot = "body_shot",
	low_punch = "low_punch",
	high_kick = "high_kick",
	higher_kick = "higher_kick",
	straight_kick = "front_kick",
	lower_kick = "lower_kick",
	leg_kick = "leg_kick",
	low_sweep = "low_sweep",
	stomp = "stomp",
	air_hit_high = "hammer_fist",
	air_hit_mid = "air_punch",
	air_hit_low = "dive_punch",
	air_kick_high = "flying_spin_kick",
	air_kick_mid = "air_kick",
	air_kick_low = "heel_drop",
}

-- What each strike is called in the menu.
local STRIKE_NAMES = {
	jab = "Jab",
	cross = "Cross",
	hook = "Hook",
	elbow = "Elbow",
	uppercut = "Uppercut",
	body_shot = "Body shot",
	low_punch = "Low hit",
	air_punch = "Flying punch",
	spinning_backhand = "Spinning backhand",
	spinning_elbow = "Spinning elbow",
	front_kick = "Push kick",
	high_kick = "High kick",
	higher_kick = "Higher kick",
	lower_kick = "Rib kick",
	leg_kick = "Leg kick",
	low_sweep = "Sweep",
	stomp = "Stomp",
	side_kick = "Side kick",
	roundhouse_kick = "Roundhouse",
	air_kick = "Flying kick",
	slide_attack = "Slide",
	haymaker = "Haymaker",
	rising_elbow = "Rising elbow",
	teep = "Teep",
	flying_knee = "Flying knee",
	double_round_kick = "Double round kick",
	axe_kick = "Axe kick",
	cut_kick = "Cut kick",
	tornado_kick = "Tornado kick",
	back_kick = "Back kick",
	hook_kick = "Spinning hook kick",
	two_hand_push = "Two-handed push",
	quick_push = "Quick push",
	shoulder_push = "Turning push",
	arm_pull = "Arm pull",
	body_punch = "Body punch",
	quick_kick = "Quick kick",
	quick_high_kick = "Quick high kick",
	slicing_elbow = "Slicing elbow",
	chopping_elbow = "Chopping elbow",
	long_knee = "Long knee",
	shin_high = "High shin kick",
	shin_body = "Rib shin kick",
	shin_low = "Low shin kick",
	flying_spin_kick = "Flying spin kick",
	heel_drop = "Heel drop",
	hammer_fist = "Hammer fist",
	dive_punch = "Diving punch",
	flying_elbow = "Flying elbow",
	lunge_punch = "Lunge punch",
	reverse_punch = "Reverse punch",
	knife_hand = "Knife hand",
	double_punch = "Double punch",
	snap_kick = "Snap kick",
	foot_sweep = "Foot sweep",
	open_slap = "Open-hand slap",
	ear_clap = "Ear clap",
	diving_headbutt = "Diving headbutt",
	cartwheel = "Cartwheel",
	crescent_kick = "Crescent kick",
	compass_kick = "Compass kick",
	handstand_kick = "Handstand kick",
	low_spin = "Low spin",
	scissor_takedown = "Scissor takedown",
	flip_kick = "Flip kick",
	bow_punch = "Bow stance punch",
	cannon_fist = "Cannon fist",
	tiger_claw = "Tiger claw",
	crane_beak = "Crane beak",
	tiger_palms = "Double tiger palms",
	low_hammer = "Stamping fist",
	long_hammer = "Long-arm hammer",
	shadow_kick = "No-shadow kick",
	tiger_tail = "Tiger tail kick",
}

local GRAPPLE_NAMES = {
	headbutt = "Headbutt",
	gut_punch = "Gut punch",
	palm_strike = "Palm strike",
	clinch_elbow = "Elbow",
	elbow_spike = "Elbow spike",
	clinch_knee = "Knee",
	face_knee = "Knee to the face",
	knee = "Big knee",
	chin_kick = "Chin kick",
	shove = "Shove away",
	spin_pull = "Spin around",
	trip = "Trip",
	flip = "Flip",
	clinch_dump = "Dump",
	roll_throw = "Roll throw",
	ground_pound = "Ground and pound",
	down_punch = "Punch down",
	catch_throw = "Catch and throw",
}

-- The order of the picker. The first one is where new players start.
local STYLE_IDS = { "street", "muay_thai", "taekwondo", "karate", "capoeira", "kung_fu" }

-- What makes each style its own. The numbers here, and the plans for computer opponents, are
-- first guesses to be tuned by playing.
local copy1 = table.clone(BASIC_STRIKES)
copy1.higher_kick = "high_kick"
local copy2 = table.clone(BASIC_STRIKES)
copy2.uppercut = "rising_elbow"
copy2.hook = "slicing_elbow"
copy2.elbow = "chopping_elbow"
copy2.body_shot = "long_knee"
copy2.high_kick = "shin_high"
copy2.higher_kick = "shin_high"
copy2.straight_kick = "teep"
copy2.lower_kick = "shin_body"
copy2.leg_kick = "shin_low"
copy2.stomp = "shin_low"
copy2.air_hit_high = "flying_elbow"
copy2.air_kick_mid = "flying_knee"
local copy3 = table.clone(BASIC_STRIKES)
copy3.uppercut = "shoulder_push"
copy3.hook = "arm_pull"
copy3.elbow = "quick_push"
copy3.straight_punch = "two_hand_push"
copy3.body_shot = "body_punch"
copy3.low_punch = "cut_kick"
copy3.high_kick = "hook_kick"
copy3.higher_kick = "axe_kick"
copy3.straight_kick = "quick_kick"
copy3.lower_kick = "back_kick"
copy3.leg_kick = "cut_kick"
copy3.stomp = "cut_kick"
copy3.air_kick_high = "tornado_kick"
local copy4 = table.clone(BASIC_STRIKES)
copy4.uppercut = "double_punch"
copy4.hook = "knife_hand"
copy4.elbow = "spinning_backhand"
copy4.straight_punch = "lunge_punch"
copy4.body_shot = "reverse_punch"
copy4.high_kick = "roundhouse_kick"
copy4.higher_kick = "roundhouse_kick"
copy4.straight_kick = "snap_kick"
copy4.lower_kick = "side_kick"
copy4.leg_kick = "foot_sweep"
copy4.stomp = "foot_sweep"
local copy5 = table.clone(BASIC_STRIKES)
copy5.uppercut = "ear_clap"
copy5.hook = "open_slap"
copy5.straight_punch = "diving_headbutt"
copy5.body_shot = "cartwheel"
copy5.low_punch = "low_spin"
copy5.high_kick = "crescent_kick"
copy5.higher_kick = "compass_kick"
copy5.straight_kick = "handstand_kick"
copy5.lower_kick = "front_kick"
copy5.leg_kick = "low_spin"
copy5.stomp = "scissor_takedown"
copy5.air_kick_high = "flip_kick"
local copy6 = table.clone(BASIC_STRIKES)
copy6.uppercut = "cannon_fist"
copy6.hook = "tiger_claw"
copy6.elbow = "crane_beak"
copy6.straight_punch = "bow_punch"
copy6.body_shot = "tiger_palms"
copy6.low_punch = "low_hammer"
copy6.high_kick = "long_hammer"
copy6.higher_kick = "long_hammer"
copy6.straight_kick = "front_kick"
copy6.lower_kick = "tiger_tail"
copy6.leg_kick = "shadow_kick"
copy6.stomp = "stomp"
local STYLES = {
	street = {
		id = "street",
		label = "Street Fighting",
		summary = "Rough punches up close that leave opponents dizzy. Hooks, uppercuts, stomps and headbutts.",
		walkSpeed = 1,
		punchDamage = 1,
		kickDamage = 1,
		punchStun = 1.25,
		limpMs = 4200,
		kickCatchChance = 0.05,
		strikes = copy1,
		followUps = { jab = "cross" },
		surprises = {},
		grapples = {
			hit_high = "headbutt",
			hit_mid = "gut_punch",
			hit_low = "flip",
			kick_high = "knee",
			kick_mid = "clinch_knee",
			kick_low = "trip",
		},
		gripMs = 1300,
		groundMove = "ground_pound",
		autoCombo = {
			name = "Haymaker Combo",
			moves = { "jab", "cross", "hook", "haymaker" },
			finisherDamage = 14,
			callout = "HAYMAKER!",
		},
		ai = {
			spacingPx = -18,
			closeRangePx = 86,
			midRangePx = 120,
			midChance = 0.03,
			close = {
				{ weight = 34, cooldownMs = 520, strike = "straight_punch", ["then"] = { "straight_punch" } },
				{ weight = 18, cooldownMs = 640, strike = "hook" },
				{ weight = 14, cooldownMs = 740, strike = "uppercut" },
				{ weight = 10, cooldownMs = 560, strike = "body_shot" },
				{ weight = 9, cooldownMs = 600, strike = "stomp" },
				{ weight = 9, cooldownMs = 680, strike = "low_sweep", crouch = true },
				{ weight = 10, cooldownMs = 900, grab = true },
			},
			mid = {
				{ weight = 60, cooldownMs = 580, strike = "straight_kick" },
				{ weight = 20, cooldownMs = 700, strike = "high_kick" },
				{ weight = 20, cooldownMs = 680, strike = "low_sweep", crouch = true },
			},
			antiAir = "uppercut",
		},
	},
	muay_thai = {
		id = "muay_thai",
		label = "Muay Thai",
		summary = "Slow and heavy. Swing shin kicks that hurt through a block, cut in with elbows, then lock on and don’t let go.",
		walkSpeed = 0.88,
		punchDamage = 1.1,
		kickDamage = 1.15,
		punchStun = 1,
		limpMs = 6500,
		kickCatchChance = 0.15,
		strikes = copy2,
		followUps = { jab = "cross" },
		surprises = {
			{ replaces = { "jab", "cross", "chopping_elbow" }, strike = "spinning_elbow", chance = 0.12, withinPx = 64 },
		},
		grapples = {
			hit_high = "clinch_elbow",
			hit_mid = "elbow_spike",
			hit_low = "clinch_dump",
			kick_high = "face_knee",
			kick_mid = "clinch_knee",
			kick_low = "trip",
		},
		gripMs = 1700,
		groundMove = "ground_pound",
		autoCombo = {
			name = "Low Kick Combo",
			moves = { "jab", "cross", "slicing_elbow", "shin_low" },
			finisherDamage = 12,
			callout = "CHOPPED DOWN!",
		},
		ai = {
			spacingPx = -18,
			closeRangePx = 82,
			midRangePx = 124,
			midChance = 0.05,
			close = {
				{ weight = 14, cooldownMs = 450, strike = "straight_punch", ["then"] = { "hook" } },
				{ weight = 14, cooldownMs = 470, strike = "hook", ["then"] = { "uppercut" } },
				{ weight = 9, cooldownMs = 590, strike = "elbow" },
				{ weight = 13, cooldownMs = 570, strike = "body_shot" },
				{ weight = 16, cooldownMs = 550, strike = "leg_kick" },
				{ weight = 10, cooldownMs = 590, strike = "lower_kick" },
				{ weight = 24, cooldownMs = 790, grab = true },
			},
			mid = {
				{ weight = 28, cooldownMs = 590, strike = "straight_kick" },
				{ weight = 22, cooldownMs = 550, strike = "leg_kick" },
				{ weight = 22, cooldownMs = 610, strike = "lower_kick" },
				{ weight = 12, cooldownMs = 710, strike = "high_kick" },
				{ weight = 16, cooldownMs = 570, strike = "body_shot" },
			},
			antiAir = "uppercut",
		},
	},
	taekwondo = {
		id = "taekwondo",
		label = "Taekwondo",
		summary = "Almost all legs. Push or pull opponents off balance, then kick again and again without putting your foot down.",
		walkSpeed = 1.08,
		punchDamage = 1,
		kickDamage = 0.95,
		punchStun = 0.8,
		limpMs = 4200,
		kickCatchChance = 0.05,
		strikes = copy3,
		followUps = {},
		raisedLeg = { "cut_kick", "quick_kick", "quick_high_kick" },
		surprises = { { replaces = { "quick_kick" }, strike = "double_round_kick", chance = 0.08 } },
		grapples = {
			hit_high = "spin_pull",
			hit_mid = "shove",
			hit_low = "flip",
			kick_high = "chin_kick",
			kick_mid = "clinch_knee",
			kick_low = "roll_throw",
		},
		gripMs = 1200,
		groundMove = "ground_pound",
		autoCombo = {
			name = "Tornado Combo",
			moves = { "quick_kick", "quick_high_kick", "cut_kick", "tornado_kick" },
			finisherDamage = 17,
			callout = "TORNADO KICK!",
		},
		ai = {
			spacingPx = 4,
			closeRangePx = 86,
			midRangePx = 130,
			midChance = 0.05,
			close = {
				{ weight = 24, cooldownMs = 640, strike = "straight_punch", ["then"] = { "straight_kick" } },
				{ weight = 24, cooldownMs = 700, strike = "hook", ["then"] = { "lower_kick" } },
				{ weight = 14, cooldownMs = 560, strike = "elbow", ["then"] = { "leg_kick", "leg_kick" } },
				{ weight = 10, cooldownMs = 700, strike = "uppercut", ["then"] = { "high_kick" } },
				{ weight = 8, cooldownMs = 600, strike = "body_shot" },
				{ weight = 14, cooldownMs = 600, strike = "leg_kick", ["then"] = { "leg_kick", "leg_kick" } },
				{ weight = 16, cooldownMs = 860, grab = true },
			},
			mid = {
				{ weight = 40, cooldownMs = 640, strike = "straight_kick", ["then"] = { "straight_kick", "straight_kick" } },
				{ weight = 18, cooldownMs = 640, strike = "leg_kick", ["then"] = { "leg_kick", "lower_kick" } },
				{ weight = 14, cooldownMs = 780, strike = "lower_kick" },
				{ weight = 14, cooldownMs = 820, strike = "high_kick" },
				{ weight = 14, cooldownMs = 820, strike = "higher_kick" },
			},
			antiAir = "higher_kick",
		},
	},
	karate = {
		id = "karate",
		label = "Karate",
		summary = "Stand still, then lunge in from far away, land one clean punch and slide back out. A well-timed block hits back by itself.",
		walkSpeed = 0.98,
		punchDamage = 1,
		kickDamage = 1,
		punchStun = 1,
		limpMs = 4200,
		kickCatchChance = 0.08,
		strikes = copy4,
		followUps = {},
		surprises = {},
		grapples = {
			hit_high = "palm_strike",
			hit_mid = "gut_punch",
			hit_low = "flip",
			kick_high = "knee",
			kick_mid = "clinch_knee",
			kick_low = "trip",
		},
		gripMs = 1200,
		groundMove = "down_punch",
		counter = "reverse_punch",
		autoCombo = {
			name = "One Point Combo",
			moves = { "lunge_punch", "knife_hand", "snap_kick", "reverse_punch" },
			finisherDamage = 12,
			callout = "IPPON!",
		},
		ai = {
			spacingPx = 28,
			closeRangePx = 92,
			midRangePx = 215,
			midChance = 0.045,
			close = {
				{ weight = 18, cooldownMs = 600, strike = "hook", ["then"] = { "body_shot" } },
				{ weight = 17, cooldownMs = 740, strike = "body_shot" },
				{ weight = 12, cooldownMs = 680, strike = "uppercut" },
				{ weight = 10, cooldownMs = 660, strike = "elbow" },
				{ weight = 16, cooldownMs = 640, strike = "straight_kick", ["then"] = { "hook" } },
				{ weight = 14, cooldownMs = 700, strike = "leg_kick" },
				{ weight = 13, cooldownMs = 780, grab = true },
			},
			mid = {
				{ weight = 60, cooldownMs = 740, strike = "straight_punch" },
				{ weight = 14, cooldownMs = 680, strike = "lower_kick" },
				{ weight = 14, cooldownMs = 780, strike = "high_kick" },
			},
			antiAir = "uppercut",
		},
	},
	capoeira = {
		id = "capoeira",
		label = "Capoeira",
		summary = "Never stands still. Flow from one spinning kick into a different one to go faster and hit harder, and cartwheel past attacks.",
		walkSpeed = 1.04,
		punchDamage = 1,
		kickDamage = 0.8,
		punchStun = 1,
		limpMs = 4200,
		kickCatchChance = 0.02,
		strikes = copy5,
		followUps = {},
		spins = { "low_spin", "handstand_kick", "crescent_kick", "compass_kick", "cartwheel", "flip_kick" },
		surprises = {},
		grapples = {
			hit_high = "headbutt",
			hit_mid = "shove",
			hit_low = "roll_throw",
			kick_high = "chin_kick",
			kick_mid = "clinch_knee",
			kick_low = "trip",
		},
		gripMs = 1100,
		groundMove = "ground_pound",
		autoCombo = {
			name = "Whirlwind Combo",
			moves = { "handstand_kick", "low_spin", "crescent_kick", "compass_kick" },
			finisherDamage = 16,
			callout = "WHIRLWIND!",
		},
		ai = {
			spacingPx = 6,
			closeRangePx = 90,
			midRangePx = 130,
			midChance = 0.05,
			close = {
				{ weight = 20, cooldownMs = 1090, strike = "leg_kick", ["then"] = { "straight_kick", "higher_kick" } },
				{ weight = 18, cooldownMs = 1110, strike = "straight_kick", ["then"] = { "high_kick", "leg_kick" } },
				{ weight = 14, cooldownMs = 1150, strike = "body_shot", ["then"] = { "higher_kick" } },
				{ weight = 12, cooldownMs = 1030, strike = "hook" },
				{ weight = 9, cooldownMs = 1130, strike = "uppercut" },
				{ weight = 6, cooldownMs = 1030, strike = "elbow" },
				{ weight = 9, cooldownMs = 1270, strike = "stomp" },
				{ weight = 10, cooldownMs = 1290, grab = true },
			},
			mid = {
				{ weight = 24, cooldownMs = 1130, strike = "straight_punch" },
				{ weight = 22, cooldownMs = 1170, strike = "high_kick", ["then"] = { "leg_kick", "higher_kick" } },
				{ weight = 16, cooldownMs = 1170, strike = "lower_kick" },
				{ weight = 14, cooldownMs = 1230, strike = "body_shot", ["then"] = { "high_kick" } },
			},
			antiAir = "higher_kick",
		},
	},
	kung_fu = {
		id = "kung_fu",
		label = "Kung Fu",
		summary = "Hung Gar. Stand your ground to sink into a rooted stance that light hits can’t break, then land slow, heavy strikes.",
		walkSpeed = 0.86,
		punchDamage = 1,
		kickDamage = 1,
		punchStun = 1.1,
		limpMs = 4200,
		kickCatchChance = 0.05,
		strikes = copy6,
		followUps = {},
		rootsAfterMs = 350,
		hasIronArms = true,
		surprises = {},
		grapples = {
			hit_high = "palm_strike",
			hit_mid = "elbow_spike",
			hit_low = "clinch_dump",
			kick_high = "knee",
			kick_mid = "clinch_knee",
			kick_low = "trip",
		},
		gripMs = 1500,
		groundMove = "down_punch",
		autoCombo = {
			name = "Tiger and Crane Combo",
			moves = { "crane_beak", "shadow_kick", "tiger_claw", "tiger_palms" },
			finisherDamage = 15,
			callout = "TIGER PALMS!",
		},
		ai = {
			spacingPx = -10,
			closeRangePx = 88,
			midRangePx = 128,
			midChance = 0.045,
			close = {
				{ weight = 20, cooldownMs = 640, strike = "elbow", ["then"] = { "hook", "body_shot" } },
				{ weight = 18, cooldownMs = 660, strike = "leg_kick", ["then"] = { "straight_punch" } },
				{ weight = 14, cooldownMs = 700, strike = "hook" },
				{ weight = 13, cooldownMs = 760, strike = "body_shot" },
				{ weight = 11, cooldownMs = 760, strike = "uppercut" },
				{ weight = 9, cooldownMs = 700, strike = "low_punch" },
				{ weight = 10, cooldownMs = 780, grab = true },
			},
			mid = {
				{ weight = 34, cooldownMs = 780, strike = "straight_punch" },
				{ weight = 20, cooldownMs = 780, strike = "lower_kick" },
				{ weight = 16, cooldownMs = 800, strike = "high_kick" },
			},
			antiAir = "uppercut",
		},
	},
}

-- A style's moves in the order they sit on the right stick, for the menu.
local function describeMoves(style)
	local source7 = STYLES[style]
	local strikes, followUps, raisedLeg, surprises, grapples, autoCombo = source7.strikes, source7.followUps, source7.raisedLeg, source7.surprises, source7.grapples, source7.autoCombo
	local function list(slots)
		local names = Lists.map(slots, function(slot)
			local next = followUps[strikes[slot]]
			return STRIKE_NAMES[strikes[slot]] .. (if next then ` (again: {STRIKE_NAMES[next]})` else "")
		end)
		return table.concat(Lists.unique(names), ", ")
	end
	local function held(spots)
		return table.concat(Lists.map(spots, function(spot) return GRAPPLE_NAMES[grapples[spot]] end), ", ")
	end
	local lines = {
		{
			label = "Hits, top to bottom",
			moves = list({ "uppercut", "hook", "elbow", "straight_punch", "body_shot", "low_punch" }),
		},
		{
			label = "Kicks, top to bottom",
			moves = list({ "high_kick", "higher_kick", "straight_kick", "lower_kick", "leg_kick", "stomp" }),
		},
		{ label = "Air hits: high, middle, low", moves = list({ "air_hit_high", "air_hit_mid", "air_hit_low" }) },
		{ label = "Air kicks: high, middle, low", moves = list({ "air_kick_high", "air_kick_mid", "air_kick_low" }) },
		{ label = "Holding, hit side", moves = held({ "hit_high", "hit_mid", "hit_low" }) },
		{ label = "Holding, kick side", moves = held({ "kick_high", "kick_mid", "kick_low" }) },
		{
			label = "Auto combo, hold up",
			moves = table.concat(Lists.map(autoCombo.moves, function(kind) return STRIKE_NAMES[kind] end), ", "),
		},
	}
	if raisedLeg then
		table.insert(lines, 3, {
			label = "Same kick again",
			moves = "Your foot stays up: low, middle, high",
		})
	end
	if #surprises > 0 then
		table.insert(lines, {
			label = "Now and then",
			moves = table.concat(Lists.map(surprises, function(item)
				local strike = item.strike
				return STRIKE_NAMES[strike]
			end), ", "),
		})
	end
	return lines
end

-- Returns a saved or received style, or the starting one if it isn't valid.
local function readStyle(value)
	return Lists.find(STYLE_IDS, function(id) return id == value end) or STYLE_IDS[1]
end

return {
	STRIKE_NAMES = STRIKE_NAMES,
	GRAPPLE_NAMES = GRAPPLE_NAMES,
	STYLE_IDS = STYLE_IDS,
	STYLES = STYLES,
	describeMoves = describeMoves,
	readStyle = readStyle,
}

--!nonstrict
-- Made from src/sim/input.ts by `npm run roblox`. Change that file instead of this one.

local SPOTS = {
	uppercut = "hit_high",
	hook = "hit_high",
	elbow = "hit_mid",
	straight_punch = "hit_mid",
	body_shot = "hit_low",
	low_punch = "hit_low",
	high_kick = "kick_high",
	higher_kick = "kick_high",
	straight_kick = "kick_mid",
	lower_kick = "kick_mid",
	leg_kick = "kick_low",
	low_sweep = "kick_low",
	stomp = "kick_low",
}

-- Which of the six simpler choices a press asks for, in a hold or in the air.
local function aimSpotOf(input)
	if input.rightStickAttack then
		return SPOTS[input.rightStickAttack]
	end
	if not input.punchJustPressed and not input.kickJustPressed then
		return nil
	end
	local side = if input.punchJustPressed then "hit" else "kick"
	return `{side}_{if input.aimY < -0.4 then "high" elseif input.aimY > 0.4 then "low" else "mid"}`
end

local function neutralInput()
	return {
		moveX = 0,
		aimY = 0,
		jumpJustPressed = false,
		crouchHeld = false,
		punchJustPressed = false,
		kickJustPressed = false,
		dodgeJustPressed = false,
		specialJustPressed = false,
		blockHeld = false,
	}
end

local function hasPress(input)
	return (input.jumpJustPressed
		or input.punchJustPressed
		or input.kickJustPressed
		or input.dodgeJustPressed
		or input.specialJustPressed
		or input.rightStickAttack ~= nil
		or input.downDiagonalJustPressed == true
		or input.grabJustPressed == true)
end

-- Carries input from screen frames to simulation steps. A screen frame can fall between two
-- steps, or cover several, and each press must still reach exactly one step.
local InputLatch = {}
InputLatch.__index = InputLatch

function InputLatch.new()
	local self = setmetatable({}, InputLatch)
	self.pending = neutralInput()
	return self
end

-- Adds the input read on one screen frame.
function InputLatch:push(input)
	local waiting = self.pending
	if not hasPress(waiting) then
		self.pending = table.clone(input)
		return
	end
	-- A waiting press keeps the direction it was made with, unless a newer press replaces it
	local aim = if hasPress(input) then input else waiting
	local copy1 = table.clone(input)
	copy1.moveX = aim.moveX
	copy1.aimY = aim.aimY
	copy1.crouchHeld = aim.crouchHeld
	copy1.jumpJustPressed = waiting.jumpJustPressed or input.jumpJustPressed
	copy1.punchJustPressed = waiting.punchJustPressed or input.punchJustPressed
	copy1.kickJustPressed = waiting.kickJustPressed or input.kickJustPressed
	copy1.dodgeJustPressed = waiting.dodgeJustPressed or input.dodgeJustPressed
	copy1.specialJustPressed = waiting.specialJustPressed or input.specialJustPressed
	copy1.downDiagonalJustPressed = waiting.downDiagonalJustPressed or input.downDiagonalJustPressed
	copy1.rightStickAttack = input.rightStickAttack or waiting.rightStickAttack
	copy1.grabJustPressed = waiting.grabJustPressed or input.grabJustPressed
	self.pending = copy1
end

-- Returns the input for one step. Held controls stay held; presses are used up.
function InputLatch:take()
	local input = self.pending
	local copy2 = table.clone(input)
	copy2.jumpJustPressed = false
	copy2.punchJustPressed = false
	copy2.kickJustPressed = false
	copy2.dodgeJustPressed = false
	copy2.specialJustPressed = false
	copy2.downDiagonalJustPressed = false
	copy2.rightStickAttack = nil
	copy2.grabJustPressed = false
	self.pending = copy2
	return input
end

function InputLatch:clear()
	self.pending = neutralInput()
end

return {
	aimSpotOf = aimSpotOf,
	neutralInput = neutralInput,
	InputLatch = InputLatch,
}

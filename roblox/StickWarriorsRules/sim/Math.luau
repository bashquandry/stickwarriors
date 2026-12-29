--!nonstrict
-- Made from src/sim/math.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")

local function clamp(v, min, max)
	return if v < min then min elseif v > max then max else v
end

local function lerp(a, b, t)
	return a + (b - a) * t
end

local function moveToward(current, target, maxDelta)
	if math.abs(target - current) <= maxDelta then
		return target
	end
	return current + math.sign(target - current) * maxDelta
end

local TAU = math.pi * 2

-- Sine from plain arithmetic. Browsers may round Math.sin and Math.exp differently, which would
-- slowly pull two devices running the same fight apart, so fight rules use these instead.
local function sin(x)
	local a = x - TAU * Lists.round(x / TAU)
	if a > math.pi / 2 then
		a = math.pi - a
	elseif a < -math.pi / 2 then
		a = -math.pi - a
	end
	local s = a * a
	return a * (1 - (s / 6) * (1 - (s / 20) * (1 - (s / 42) * (1 - (s / 72) * (1 - s / 110)))))
end

-- Math.exp(-x) for small x >= 0, from plain arithmetic. See sin().
local function expDecay(x)
	return 1 / (1 + x * (1 + (x / 2) * (1 + (x / 3) * (1 + (x / 4) * (1 + (x / 5) * (1 + x / 6))))))
end

return {
	clamp = clamp,
	lerp = lerp,
	moveToward = moveToward,
	sin = sin,
	expDecay = expDecay,
}

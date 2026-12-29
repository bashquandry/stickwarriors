--!strict
-- By hand, because Luau does 32-bit arithmetic differently. It must match src/sim/random.ts.

local band, bxor, bor, rshift = bit32.band, bit32.bxor, bit32.bor, bit32.rshift

-- Multiplies two 32-bit numbers and keeps the lowest 32 bits. A plain product would lose digits.
local function multiply(a: number, b: number): number
	local aHigh, aLow = rshift(a, 16), band(a, 0xffff)
	local bHigh, bLow = rshift(b, 16), band(b, 0xffff)
	return ((aHigh * bLow + aLow * bHigh) % 0x10000 * 0x10000 + aLow * bLow) % 0x100000000
end

-- A repeatable source of chance in [0, 1). The same seed gives the same numbers on every device.
local function seededRandom(seed: number): () -> number
	local state = seed % 0x100000000
	return function()
		state = (state + 0x6d2b79f5) % 0x100000000
		local t = multiply(bxor(state, rshift(state, 15)), bor(1, state))
		t = bxor((t + multiply(bxor(t, rshift(t, 7)), bor(61, t))) % 0x100000000, t)
		return bxor(t, rshift(t, 14)) / 4294967296
	end
end

return {
	seededRandom = seededRandom,
}

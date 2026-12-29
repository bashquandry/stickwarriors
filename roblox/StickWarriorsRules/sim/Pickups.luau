--!nonstrict
-- Made from src/sim/Pickups.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")
local MathModule = require("./Math")
local sin = MathModule.sin

local MAX_ACTIVE_PICKUPS = 12
local PICKUP_HALF_W = 24
local PICKUP_HALF_H = 26

-- Items waiting on the stage. They bob up and down, and can be reached where they appear.
local Pickups = {}
Pickups.__index = Pickups

function Pickups.new()
	local self = setmetatable({}, Pickups)
	self.active = {}
	self.nextId = 1
	return self
end

function Pickups:spawn(spawn)
	if #self.active >= MAX_ACTIVE_PICKUPS then
		table.remove(self.active, 1)
	end
	local current1 = self.nextId
	self.nextId += 1
	local id = current1
	table.insert(self.active, {
		id = id,
		baseX = spawn.x,
		baseY = spawn.y,
		bobY = spawn.y,
		kind = spawn.kind,
		ageSec = 0,
		phase = (id * 1.618) % (math.pi * 2),
	})
end

function Pickups:step(dtSec, timeMs)
	for _, pickup in self.active do
		pickup.ageSec += dtSec
		pickup.bobY = pickup.baseY + sin(timeMs * 0.0046 + pickup.phase) * 5.5
	end
end

-- Removes and returns the first item touching a fighter.
function Pickups:collect(hurt)
	local index = (Lists.findIndex(self.active, function(pickup)
		return hurt.x < pickup.baseX + PICKUP_HALF_W
			and hurt.x + hurt.width > pickup.baseX - PICKUP_HALF_W
			and hurt.y < pickup.bobY + PICKUP_HALF_H
			and hurt.y + hurt.height > pickup.bobY - PICKUP_HALF_H
	end) or 0) - 1
	return if index < 0 then nil else table.remove(self.active, index + 1)
end

function Pickups:clear()
	self.active = {}
end

return {
	Pickups = Pickups,
}

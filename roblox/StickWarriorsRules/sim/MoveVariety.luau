--!nonstrict
-- Made from src/sim/moveVariety.ts by `npm run roblox`. Change that file instead of this one.

local Lists = require("../Lists")

-- Now and then swaps a standing strike for a flashier one from the same style that covers the
-- same height.
--
-- @param opponentDistance How far away the opponent is, center to center.
-- @param random The fight's own source of chance, so fights stay repeatable.
local function varyAttack(kind, surprises, opponentDistance, random)
	local surprise = Lists.find(surprises, function(item)
		local replaces, withinPx = item.replaces, item.withinPx
		if withinPx == nil then
			withinPx = math.huge
		end
		return table.find(replaces, kind) ~= nil and opponentDistance <= withinPx
	end)
	return if surprise and random() < surprise.chance then surprise.strike else kind
end

return {
	varyAttack = varyAttack,
}

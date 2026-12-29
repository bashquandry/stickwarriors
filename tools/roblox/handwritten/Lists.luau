--!strict
-- Small list helpers for the translated fight rules.
-- `find` callbacks and the rest get each item, then its position counted from 0.

local Lists = {}

-- Stands in for something missing, so a field of it reads as nil.
Lists.NONE = table.freeze({}) :: any

function Lists.map(list: { any }, change: (any, number) -> any): { any }
	local result = {}
	for i, item in ipairs(list) do
		result[i] = change(item, i - 1)
	end
	return result
end

-- Like map, but leaves out anything `change` returns nil for.
function Lists.mapSome(list: { any }, change: (any, number) -> any): { any }
	local result = {}
	for i, item in ipairs(list) do
		local changed = change(item, i - 1)
		if changed ~= nil then
			table.insert(result, changed)
		end
	end
	return result
end

function Lists.filter(list: { any }, keep: (any, number) -> any): { any }
	local result = {}
	for i, item in ipairs(list) do
		if keep(item, i - 1) then
			table.insert(result, item)
		end
	end
	return result
end

function Lists.find(list: { any }, matches: (any, number) -> any): any
	for i, item in ipairs(list) do
		if matches(item, i - 1) then
			return item
		end
	end
	return nil
end

-- Returns the position from 1, or nil.
function Lists.findIndex(list: { any }, matches: (any, number) -> any): number?
	for i, item in ipairs(list) do
		if matches(item, i - 1) then
			return i
		end
	end
	return nil
end

function Lists.some(list: { any }, matches: (any, number) -> any): boolean
	return Lists.findIndex(list, matches) ~= nil
end

-- With no starting value, starts from the first item.
function Lists.reduce(list: { any }, combine: (any, any) -> any, start: any): any
	local result = start
	for _, item in ipairs(list) do
		if result == nil then
			result = item
		else
			result = combine(result, item)
		end
	end
	return result
end

function Lists.reversed(list: { any }): { any }
	local result = {}
	for i = #list, 1, -1 do
		table.insert(result, list[i])
	end
	return result
end

-- Sorts in place and returns the list. Unlike table.sort, equal items keep their order.
function Lists.sort(list: { any }, compare: (any, any) -> number): { any }
	for i = 2, #list do
		local item = list[i]
		local at = i
		while at > 1 and compare(list[at - 1], item) > 0 do
			list[at] = list[at - 1]
			at -= 1
		end
		list[at] = item
	end
	return list
end

-- Each different item once, in the order they first appear.
function Lists.unique(list: { any }): { any }
	local seen = {}
	local result = {}
	for _, item in ipairs(list) do
		if not seen[item] then
			seen[item] = true
			table.insert(result, item)
		end
	end
	return result
end

function Lists.concat(...: { any }): { any }
	local result = {}
	for _, list in { ... } do
		table.move(list, 1, #list, #result + 1, result)
	end
	return result
end

function Lists.keys(map: { [any]: any }): { any }
	local result = {}
	for key in map do
		table.insert(result, key)
	end
	return result
end

-- Rounds halves up, as the web game does. math.round would round -2.5 to -3 instead of -2.
function Lists.round(x: number): number
	local floor = math.floor(x)
	return if x - floor >= 0.5 then floor + 1 else floor
end

return Lists

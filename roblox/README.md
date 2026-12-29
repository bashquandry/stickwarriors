# Stick Warriors rules for Roblox

The fight rules and every move, translated to Luau. This is the part of the game that decides what happens in a fight. It draws nothing, reads no buttons and sends nothing over the network, so on its own there is nothing to see in Roblox yet.

- `StickWarriorsRules.rbxmx` holds everything in one file for Roblox Studio.
- `StickWarriorsRules/` holds the same modules as text, to read or to sync with a tool such as Rojo.

## Put it in Roblox Studio

1. Open a place in Studio and drag `StickWarriorsRules.rbxmx` into the window.
2. Move the `StickWarriorsRules` folder into `ReplicatedStorage`.
3. To check that it works, add a `Script` to `ServerScriptService` with the code below and press Play. The Output window lists every hit of a fight between two computer fighters.

```lua
local RunService = game:GetService("RunService")
local Rules = game:GetService("ReplicatedStorage").StickWarriorsRules

local FightSim = require(Rules.sim.FightSim).FightSim
local ArenaMatch = require(Rules.sim.ArenaMatch).ArenaMatch
local FixedStepper = require(Rules.sim.FixedStepper).FixedStepper
local SparringAI = require(Rules.ai.SparringAI).SparringAI

local sim = FightSim.new({ worldLeft = -900, worldRight = 900, groundY = 420 })
local red = sim:addFighter({ id = "red", name = "Red", team = 1, startX = -200, facing = 1, style = "karate" })
local blue = sim:addFighter({ id = "blue", name = "Blue", team = 2, startX = 200, facing = -1, style = "capoeira" })
local match = ArenaMatch.new(sim, {
	{ fighter = red, x = -200, facing = 1 },
	{ fighter = blue, x = 200, facing = -1 },
})
local redAI, blueAI = SparringAI.new(), SparringAI.new()
local stepper = FixedStepper.new()

RunService.Heartbeat:Connect(function(seconds)
	for _ = 1, stepper:advance(seconds) do
		local inputs = {}
		if match:acceptsInput() then
			inputs.red = redAI:computeInput(1 / 60, red, blue)
			inputs.blue = blueAI:computeInput(1 / 60, blue, red)
		end
		match:step(inputs)
		for _, event in sim:takeEvents() do
			if event.type == "strike" then
				print(event.attacker.name, event.attack.kind, "hit", event.defender.name, event.defender.hp)
			end
		end
		if match.phase == "between_rounds" then
			match:startNextRound()
		end
	end
end)
```

## What is in it

| Module | What it does |
| :--- | :--- |
| `sim/AttackSpecs` | Speed, reach, damage and effects of every strike |
| `data/Styles` | The six fighting styles, and which move each press gives |
| `data/GameDesign` | Holds and throws, Skills, blocking and other shared numbers |
| `sim/Fighter`, `sim/FightSim`, `sim/GrappleSystem` | How fighters move, hit, block and grapple |
| `sim/ArenaMatch`, `sim/HordeMatch`, `data/HordeWaves` | Rounds and waves |
| `ai/SparringAI` | Computer opponents |
| `sim/Input` | The controls a fighter understands. Start from `neutralInput()` and set what is pressed |

[FIGHT_MOVES.md](../docs/FIGHT_MOVES.md) explains the moves in words.

To build the rest on top:

- Call `sim:step(inputs)` 60 times a second with each player's controls, by fighter id.
- To draw, read each fighter's `x`, `y`, `facing`, `action`, `currentAttack` and `grapplePose`. Positions are in the web game's pixels, where a fighter is 136 tall, and a smaller `y` is higher up.
- For effects and sound, read `sim:takeEvents()`.
- A field that can be called, such as `match:acceptsInput()` or `sim:timeMs()`, needs its colon and brackets.

## Changing the rules

The Roblox version lives on the `roblox` branch, and `main` holds the web game. The web game stays the original for the rules:

1. Change a rule or move in `src/` on `main`.
2. Merge `main` into `roblox`.
3. On `roblox`, run `npm run roblox`, commit, and bring the new file into Studio.

Don't edit the files in `StickWarriorsRules/`, because that command overwrites them. Don't merge `roblox` into `main`.

`npm test` fails if these files are out of date. If the [Luau program](https://github.com/luau-lang/luau/releases) is installed, or `LUAU` is set to its path, it also plays the same scripted fights in both versions and compares every number.

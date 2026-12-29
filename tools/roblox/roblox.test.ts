import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { ATTACK_SPECS } from '../../src/sim/attackSpecs';
import { GRAPPLE_MOVES } from '../../src/data/gameDesign';
import { sin } from '../../src/sim/math';
import { MODEL_FILE, MODULES_DIR, toModel, translate, writeModules } from './build.ts';
import { replay } from './replay';

/** The Luau command line program, from https://github.com/luau-lang/luau/releases. */
const LUAU = process.env.LUAU ?? 'luau';
const hasLuau = spawnSync(LUAU, ['--help']).error === undefined;

const RUNNER = `
local lines = {}
require("./Replay").replay(function(label, numbers)
	local texts = {}
	for i, number in numbers do
		texts[i] = string.format("%.17g", number)
	end
	table.insert(lines, label .. "|" .. table.concat(texts, " "))
	if #lines == 5000 then
		print(table.concat(lines, "\\n"))
		table.clear(lines)
	end
end)
print(table.concat(lines, "\\n"))
`;

it('the Roblox files are up to date (if not, run `npm run roblox`)', () => {
  const modules = translate();
  for (const [path, text] of modules) {
    expect(readFileSync(join(MODULES_DIR, `${path}.luau`), 'utf8'), path).toBe(text);
  }
  expect(readFileSync(MODEL_FILE, 'utf8')).toBe(toModel(modules));
}, 60_000);

it.skipIf(!hasLuau)('the same fights play out the same in Luau', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stick-luau-'));
  try {
    const modules = translate(['replay']);
    // The AI's footwork uses the built-in sine, whose last digit differs between JavaScript and
    // Luau. Both use the game's own sine here, so that everything else can be compared exactly.
    vi.spyOn(Math, 'sin').mockImplementation(sin);
    const ai = modules.get('ai/SparringAI')!;
    expect(ai).toContain('math.sin(');
    modules.set('ai/SparringAI', ai.replaceAll('math.sin(', 'require("../sim/Math").sin('));
    writeModules(modules, dir);
    writeFileSync(join(dir, 'run.luau'), RUNNER);
    const { stdout, stderr, status } = spawnSync(LUAU, [join(dir, 'run.luau')], { encoding: 'utf8', maxBuffer: 2 ** 30 });
    expect(stderr).toBe('');
    expect(status).toBe(0);
    const lines = stdout.trimEnd().split('\n');

    const labels = new Set<string>();
    let at = 0;
    let numberCount = 0;
    replay((label, numbers) => {
      const [luauLabel, luauNumbers] = (lines[at] ?? '').split('|');
      const theirs = luauNumbers ? luauNumbers.split(' ').map(Number) : [];
      // Compared by hand because expect() is too slow for millions of numbers. 0 and -0 count as equal.
      const isSame = luauLabel === label && theirs.length === numbers.length && theirs.every((n, i) => n === numbers[i]);
      if (!isSame) {
        throw new Error(`Line ${at + 1} differs:\n  web:  ${label}|${numbers.join(' ')}\n  Luau: ${lines[at]}`);
      }
      labels.add(label);
      at += 1;
      numberCount += numbers.length;
    });
    expect(lines.length).toBe(at);
    console.log(`Compared ${at} lines and ${numberCount} numbers`);

    const seen = [...labels].join('\n');
    const unseen = [
      // No style uses the plain higher kick
      ...Object.keys(ATTACK_SPECS).filter((kind) => kind !== 'higher_kick' && !seen.includes(`strike ${kind} `)),
      ...Object.keys(GRAPPLE_MOVES).filter((move) => !labels.has(`grapple ${move}`)),
      ...['kick_caught', 'crate', 'pickup special_charge', 'hold broken', 'round between_rounds', 'wave break', 'wave over']
        .filter((label) => !labels.has(label)),
      ...[' perfect ', ' firm ', ' numbed'].filter((part) => !seen.includes(part)),
    ];
    expect(unseen).toEqual([]);
  } finally {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  }
}, 300_000);

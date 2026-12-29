import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, posix, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import tsApi from '@typescript/typescript6';
import { pascal, toLuau } from './toLuau.ts';

const ROOT = resolve(import.meta.dirname, '../..');
export const MODULES_DIR = join(ROOT, 'roblox/StickWarriorsRules');
export const MODEL_FILE = join(ROOT, 'roblox/StickWarriorsRules.rbxmx');

const RULES = [
  'ai/SparringAI',
  'data/gameDesign',
  'data/hordeWaves',
  'data/styles',
  'progression/CombatPoints',
  'sim/ArenaMatch',
  'sim/attackSpecs',
  'sim/Fighter',
  'sim/FightSim',
  'sim/FixedStepper',
  'sim/GrappleSystem',
  'sim/HordeMatch',
  'sim/input',
  'sim/math',
  'sim/moveVariety',
  'sim/Obstacles',
  'sim/Pickups',
];
const HANDWRITTEN = { 'sim/Random': 'Random.luau', Lists: 'Lists.luau' };

const moduleName = (path: string): string => posix.join(posix.dirname(path), pascal(posix.basename(path)));

/** The path of one module as seen from another, as Luau's require() wants it. */
function pathBetween(from: string, to: string): string {
  const path = posix.relative(posix.dirname(from), to);
  return path.startsWith('.') ? path : `./${path}`;
}

/** Translates the rules, and any `extras` from tools/roblox, to Luau modules by path. */
export function translate(extras: readonly string[] = []): Map<string, string> {
  const files = [
    ...RULES.map((file) => ({ path: `src/${file}.ts`, own: moduleName(file) })),
    ...extras.map((file) => ({ path: `tools/roblox/${file}.ts`, own: pascal(file) })),
  ];
  const names = files.map(({ path }) => join(ROOT, path));
  const program = tsApi.createProgram(names, {
    target: tsApi.ScriptTarget.ES2023,
    module: tsApi.ModuleKind.ESNext,
    moduleResolution: tsApi.ModuleResolutionKind.Bundler,
    lib: ['lib.es2023.d.ts', 'lib.dom.d.ts'],
    strict: true,
    types: [],
    noEmit: true,
  });
  const checker = program.getTypeChecker();
  const modules = new Map<string, string>();
  files.forEach(({ path: file, own }, i) => {
    const source = program.getSourceFile(names[i])!;
    const body = toLuau(source, checker, (specifier) => {
      if (specifier === 'Lists') return pathBetween(own, 'Lists');
      const path = relative(join(ROOT, 'src'), resolve(dirname(names[i]), specifier)).replaceAll('\\', '/');
      return pathBetween(own, moduleName(path));
    });
    modules.set(own, `--!nonstrict\n-- Made from ${file} by \`npm run roblox\`. Change that file instead of this one.\n\n${body.trimStart()}`);
  });
  for (const [name, file] of Object.entries(HANDWRITTEN)) {
    modules.set(name, readFileSync(join(import.meta.dirname, 'handwritten', file), 'utf8'));
  }
  return modules;
}

/** A model file that Roblox Studio can open, holding every module. */
export function toModel(modules: ReadonlyMap<string, string>): string {
  let count = 0;
  const item = (type: string, name: string, extra: string, children = ''): string =>
    `<Item class="${type}" referent="RBX${count++}"><Properties><string name="Name">${name}</string>${extra}</Properties>${children}</Item>\n`;
  const script = (path: string): string =>
    item('ModuleScript', basename(path), `<ProtectedString name="Source"><![CDATA[${modules.get(path)}]]></ProtectedString>`);
  const paths = [...modules.keys()].sort();
  const folders = [...new Set(paths.map((path) => posix.dirname(path)).filter((dir) => dir !== '.'))];
  const children = [
    ...folders.map((dir) => item('Folder', dir, '', paths.filter((path) => posix.dirname(path) === dir).map(script).join(''))),
    ...paths.filter((path) => posix.dirname(path) === '.').map(script),
  ];
  return `<roblox version="4">\n${item('Folder', 'StickWarriorsRules', '', children.join(''))}</roblox>\n`;
}

export function writeModules(modules: ReadonlyMap<string, string>, dir: string): void {
  for (const [path, text] of modules) {
    const file = join(dir, `${path}.luau`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const modules = translate();
  rmSync(MODULES_DIR, { recursive: true, force: true });
  writeModules(modules, MODULES_DIR);
  writeFileSync(MODEL_FILE, toModel(modules));
  console.log(`Wrote ${modules.size} modules to ${relative(ROOT, MODULES_DIR)} and ${relative(ROOT, MODEL_FILE)}`);
}

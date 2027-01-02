import { beforeEach, expect, it, vi } from 'vitest';
import { RECORDED_STYLE_IDS } from '../data/styles';
import { PlayerProfile } from './PlayerProfile';

const KEY = 'stickwarriors.fighting.v1';
let saved: Map<string, string>;

beforeEach(() => {
  saved = new Map();
  const localStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
  vi.stubGlobal('window', { localStorage });
  return () => vi.unstubAllGlobals();
});

it('keeps fights per style, Horde bests and settings between visits', () => {
  const profile = PlayerProfile.load();
  profile.recordFight('karate', true);
  profile.recordFight('karate', false);
  profile.recordFight('capoeira', true);
  profile.recordWave(6);
  profile.recordWave(2);
  profile.recordKnockout();
  profile.setShowSticks(false);

  const loaded = PlayerProfile.load();
  expect(loaded.record.styles.karate).toEqual({ fought: 2, won: 1 });
  expect(loaded.totalFights).toEqual({ fought: 3, won: 2 });
  expect(loaded.record.bestWave).toBe(6);
  expect(loaded.record.knockouts).toBe(1);
  expect(loaded.showSticks).toBe(false);
});

it('starts the zones from nothing for an older save, and keeps a copy of it', () => {
  const old = JSON.stringify({
    stats: { speed: 4 },
    style: 'karate',
    totalXp: 250,
    appearance: { headAccessory: 'cap' },
    record: { styles: { karate: { fought: 5, won: 3 } } },
  });
  saved.set(KEY, old);
  const profile = PlayerProfile.load();
  expect(profile.career.isNew).toBe(true);
  expect(profile.career.powers.speed).toBe(0);
  expect(profile.appearance.headAccessory).toBe('cap');
  expect(profile.totalFights).toEqual({ fought: 5, won: 3 });
  expect(Object.keys(profile.record.styles)).toEqual([...RECORDED_STYLE_IDS]);
  expect(saved.get('stickwarriors.fighting.before-levels')).toBe(old);

  // The copy isn't replaced by later saves
  profile.career.startZone('schoolyard');
  profile.save();
  expect(PlayerProfile.load().career.isNew).toBe(false);
  expect(saved.get('stickwarriors.fighting.before-levels')).toBe(old);
});

it('opens the free modes once every zone is cleared', () => {
  const profile = PlayerProfile.load();
  const open = () => (['career', 'online', 'arena', 'boxing', 'training', 'horde'] as const).map((mode) => profile.isModeOpen(mode));
  expect(open()).toEqual([true, true, false, false, false, false]);
  profile.career.areModesOpen = true;
  expect(open()).toEqual([true, true, true, true, true, true]);
  expect([profile.isStyleOpen('street'), profile.isStyleOpen('karate')]).toEqual([true, false]);
});

it('counts anything invalid in a saved record as zero', () => {
  const record = { styles: { karate: { won: 'lots' }, street: null }, bestWave: -3, knockouts: null };
  saved.set(KEY, JSON.stringify({ record }));
  const { bestWave, knockouts } = PlayerProfile.load().record;
  expect([bestWave, knockouts, PlayerProfile.load().totalFights.won]).toEqual([0, 0, 0]);
});

it('keeps changed controller buttons, and ignores saved ones it does not know', () => {
  PlayerProfile.load().setPadButton('north', 'combo');
  expect(PlayerProfile.load().padLayout).toMatchObject({ north: 'combo', l2: 'jump', r3: 'grab' });

  saved.set(KEY, JSON.stringify({ padLayout: { north: 'fly', l1: 'none' } }));
  const loaded = PlayerProfile.load();
  expect(loaded.padLayout).toMatchObject({ north: 'grab', l1: 'none' });
  loaded.resetPadLayout();
  expect(PlayerProfile.load().padLayout.l1).toBe('dodge');
});

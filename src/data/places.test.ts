import { describe, expect, it } from 'vitest';
import { FIGHTS_PER_LEVEL, LEVELS } from './career';
import { PLACE_PROPS, PROP_KINDS, placeOf, themeOf } from './places';

describe('places', () => {
  it('sets level 1 in the schoolyard, one place per fight', () => {
    expect(themeOf(1)?.name).toBe('Schoolyard');
    const places = Array.from({ length: FIGHTS_PER_LEVEL }, (_, i) => placeOf(1, i + 1));
    expect(places).toEqual(['court', 'bathroom', 'hallway', 'bus_stop', 'classroom']);
  });

  it('sets level 2 on the streets', () => {
    expect(themeOf(2)?.name).toBe('The Streets');
    const places = Array.from({ length: FIGHTS_PER_LEVEL }, (_, i) => placeOf(2, i + 1));
    expect(places).toEqual(['sidewalk', 'empty_lot', 'tunnel', 'construction', 'coffee_shop']);
  });

  it('sets level 3 underground', () => {
    expect(themeOf(3)?.name).toBe('Underground');
    const places = Array.from({ length: FIGHTS_PER_LEVEL }, (_, i) => placeOf(3, i + 1));
    expect(places).toEqual(['warehouse', 'junkyard', 'ring', 'car_meet', 'rooftop']);
  });

  it('gives every themed level a place for each fight', () => {
    for (let level = 1; level <= LEVELS; level++) {
      const theme = themeOf(level);
      if (theme) {
        expect(theme.places).toHaveLength(FIGHTS_PER_LEVEL);
      }
    }
  });

  it('falls back to the court where a level has no theme yet', () => {
    expect(themeOf(LEVELS)).toBeNull();
    expect(placeOf(LEVELS, 1)).toBe('court');
  });

  it('keeps anything solid away from where fighters start', () => {
    for (const props of Object.values(PLACE_PROPS)) {
      for (const prop of props) {
        expect(Math.abs(prop.x) >= 300 || !PROP_KINDS[prop.kind].isSolid).toBe(true);
      }
    }
  });
});

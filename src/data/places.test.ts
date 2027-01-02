import { describe, expect, it } from 'vitest';
import { FIGHTS_PER_ZONE } from './career';
import { PLACE_PROPS, PROP_KINDS, placeOf, ZONES } from './places';

describe('places', () => {
  it('gives every zone a place of its own for each fight', () => {
    const places = ZONES.flatMap(({ places }) => places);
    for (const zone of ZONES) {
      expect(zone.places).toHaveLength(FIGHTS_PER_ZONE);
    }
    expect(new Set(places).size).toBe(places.length);
  });

  it('finds the place of a fight', () => {
    expect([placeOf('schoolyard', 1), placeOf('streets', 2), placeOf('underground', 5)]).toEqual(['court', 'empty_lot', 'rooftop']);
  });

  it('keeps anything solid away from where fighters start', () => {
    for (const props of Object.values(PLACE_PROPS)) {
      for (const prop of props) {
        expect(Math.abs(prop.x) >= 300 || !PROP_KINDS[prop.kind].isSolid).toBe(true);
      }
    }
  });
});

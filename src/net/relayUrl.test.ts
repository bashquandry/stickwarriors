import { describe, expect, it } from 'vitest';
import { RELAY_PATH } from './relayProtocol';
import { relayUrl } from './relayUrl';

describe('relayUrl', () => {
  it('looks beside a web page, with the same security as the page', () => {
    const options = { hosted: undefined, isInstalledApp: false };
    expect(relayUrl('http://192.168.1.5:5173/', options)).toBe(`ws://192.168.1.5:5173${RELAY_PATH}`);
    expect(relayUrl('https://example.com/play', options)).toBe(`wss://example.com${RELAY_PATH}`);
  });

  it('has nowhere to look in an installed app without a hosted relay', () => {
    for (const page of ['https://localhost/', 'capacitor://localhost/']) {
      expect(relayUrl(page, { hosted: undefined, isInstalledApp: true })).toBeNull();
    }
  });

  it('uses the hosted relay everywhere once there is one', () => {
    const hosted = 'wss://relay.example.com/match';
    for (const isInstalledApp of [true, false]) {
      expect(relayUrl('capacitor://localhost/', { hosted, isInstalledApp })).toBe(hosted);
    }
  });
});

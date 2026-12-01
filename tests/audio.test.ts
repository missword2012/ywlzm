import { describe, expect, it } from 'vitest';
import { midiToHz, TRACKS, ZONE_TRANSPOSE } from '../src/audio/tracks';
import { ZONES } from '../src/core/data';
import { freshMeta, normalizeMeta } from '../src/core/save';

describe('music data', () => {
  it('tuning is standard', () => {
    expect(midiToHz(69)).toBe(440);
    expect(midiToHz(81)).toBeCloseTo(880);
  });

  it.each(Object.entries(TRACKS))('%s loops cleanly in audible range', (_id, t) => {
    expect(t.melody.length % 8).toBe(0);
    expect(t.melody.length % t.bass.length).toBe(0);
    for (const n of [...t.melody, ...t.bass]) {
      if (n === null) continue;
      expect(Number.isInteger(n)).toBe(true);
      expect(Math.abs(n)).toBeLessThanOrEqual(24);
    }
    expect(t.tempo).toBeGreaterThan(60);
  });

  it('every zone has a map key', () => {
    expect(ZONE_TRANSPOSE.length).toBe(ZONES.length);
  });
});

describe('sound settings in the save', () => {
  it('default on and survive a round-trip', () => {
    expect(freshMeta().settings).toEqual({ sfx: true, music: true });
    expect(normalizeMeta({ settings: { sfx: false } }).settings).toEqual({ sfx: false, music: true });
    expect(normalizeMeta({ settings: null }).settings).toEqual({ sfx: true, music: true });
  });
});

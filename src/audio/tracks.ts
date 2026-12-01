// Original chiptune loops, as data. Notes are semitones relative to the track root; null = rest.
// Each step is an eighth note. Kept free of Web Audio so tests can check the data.

export type Step = number | null;

export interface Track {
  tempo: number;
  /** MIDI note of the melody root (bass plays two octaves lower). */
  root: number;
  melody: Step[];
  bass: Step[];
  lead: OscillatorType;
}

export type TrackId = 'title' | 'map' | 'battle' | 'boss';

const _ = null;

export const TRACKS: Record<TrackId, Track> = {
  // gentle, bouncy C major
  title: {
    tempo: 108,
    root: 72,
    lead: 'triangle',
    melody: [
      0, _, 4, 7, 9, _, 7, 4, 5, _, 4, 2, 0, _, _, _,
      2, _, 4, 5, 7, _, 9, 7, 4, _, 2, 4, 2, _, _, _,
      0, _, 4, 7, 12, _, 11, 9, 7, _, 9, 7, 4, _, 2, _,
      5, _, 4, 2, 4, _, 2, -1, 0, _, _, _, _, _, _, _,
    ],
    bass: [
      0, _, 7, _, 0, _, 7, _, -3, _, 4, _, -3, _, 4, _,
      -7, _, 0, _, -7, _, 0, _, -5, _, 2, _, -5, _, 2, _,
      0, _, 7, _, 0, _, 7, _, -3, _, 4, _, -3, _, 4, _,
      -7, _, 0, _, -5, _, 2, _, 0, _, 7, _, 0, _, _, _,
    ],
  },
  // walking tune, major pentatonic so it stays cheerful in every key
  map: {
    tempo: 126,
    root: 72,
    lead: 'square',
    melody: [
      0, 2, 4, _, 7, _, 4, 2, 4, _, 9, 7, 4, _, _, _,
      2, 4, 7, _, 9, _, 7, 4, 2, _, 4, 2, 0, _, _, _,
      7, _, 9, 12, 9, 7, 4, _, 9, _, 7, 4, 2, _, 4, _,
      0, 2, 4, 2, 0, _, -3, _, 0, _, _, _, _, _, _, _,
    ],
    bass: [
      0, _, 0, _, 7, _, 7, _, 5, _, 5, _, 7, _, 7, _,
      0, _, 0, _, 7, _, 7, _, 5, _, 7, _, 0, _, _, _,
      5, _, 5, _, 0, _, 0, _, 7, _, 7, _, 2, _, 7, _,
      0, _, 0, _, -3, _, -5, _, 0, _, 7, _, 0, _, _, _,
    ],
  },
  // quick A minor
  battle: {
    tempo: 168,
    root: 69,
    lead: 'square',
    melody: [
      0, _, 3, 7, 12, _, 10, 7, 8, _, 7, 3, 5, _, 3, 2,
      0, _, 3, 7, 10, _, 12, 15, 14, _, 12, 10, 12, _, _, _,
    ],
    bass: [
      -12, -12, 0, -12, -12, -12, 0, -12, -16, -16, -4, -16, -14, -14, -2, -14,
      -12, -12, 0, -12, -12, -12, 0, -12, -9, -9, 3, -9, -5, -5, 7, -5,
    ],
  },
  // heavier, but still cute
  boss: {
    tempo: 150,
    root: 64,
    lead: 'sawtooth',
    melody: [
      0, _, 0, 1, 0, _, 7, _, 6, _, 7, _, 3, _, _, _,
      0, _, 0, 1, 0, _, 10, _, 8, _, 7, 6, 7, _, _, _,
    ],
    bass: [
      -12, -12, -12, -12, -11, -11, -12, -12, -12, -12, -12, -12, -9, -9, -10, -10,
      -12, -12, -12, -12, -11, -11, -12, -12, -16, -16, -16, -16, -17, -17, -12, -12,
    ],
  },
};

/** Map music key shift per zone, so each area sounds a little different. */
export const ZONE_TRANSPOSE = [0, 2, -3, 5, -1, 3];

export const midiToHz = (n: number): number => 440 * 2 ** ((n - 69) / 12);

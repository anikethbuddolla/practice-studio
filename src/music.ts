// Music theory helpers for the Practice Studio:
// tempo markings, time signatures, and scale generation.

export const MIN_BPM = 40;
export const MAX_BPM = 240;

/** Italian tempo markings keyed to a BPM range, fastest first. */
const TEMPO_MARKINGS: { from: number; name: string }[] = [
  { from: 200, name: "Prestissimo" },
  { from: 168, name: "Presto" },
  { from: 140, name: "Vivace" },
  { from: 120, name: "Allegro" },
  { from: 108, name: "Moderato" },
  { from: 76, name: "Andante" },
  { from: 66, name: "Adagio" },
  { from: 60, name: "Larghetto" },
  { from: 40, name: "Largo" },
  { from: 0, name: "Grave" },
];

export function tempoMarking(bpm: number): string {
  return TEMPO_MARKINGS.find((m) => bpm >= m.from)!.name;
}

export function clampBpm(bpm: number): number {
  return Math.max(MIN_BPM, Math.min(MAX_BPM, bpm));
}

export interface TimeSignature {
  beats: number;
  unit: number;
}

export const TIME_SIGNATURES: TimeSignature[] = [
  { beats: 4, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 2, unit: 4 },
  { beats: 6, unit: 8 },
  { beats: 5, unit: 4 },
];

export function timeSigLabel(ts: TimeSignature): string {
  return `${ts.beats}/${ts.unit}`;
}

const NOTES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

/** Roots ordered so the violin-friendly open-string keys come first. */
export const SCALE_ROOTS = ["A", "D", "G", "E", "C", "F", "Bb", "B"];

// Map the display names above to chromatic indices.
const ROOT_INDEX: Record<string, number> = {
  A: 9,
  D: 2,
  G: 7,
  E: 4,
  C: 0,
  F: 5,
  Bb: 10,
  B: 11,
};

export interface ScaleType {
  name: string;
  intervals: number[];
}

export const SCALE_TYPES: ScaleType[] = [
  { name: "Major", intervals: [0, 2, 4, 5, 7, 9, 11] },
  { name: "Natural Minor", intervals: [0, 2, 3, 5, 7, 8, 10] },
  { name: "Harmonic Minor", intervals: [0, 2, 3, 5, 7, 8, 11] },
  { name: "Melodic Minor", intervals: [0, 2, 3, 5, 7, 9, 11] },
  { name: "Major Pentatonic", intervals: [0, 2, 4, 7, 9] },
];

/** Returns the note names of a scale, repeating the root an octave up. */
export function scaleNotes(rootIndex: number, intervals: number[]): string[] {
  const rootName = SCALE_ROOTS[rootIndex] ?? SCALE_ROOTS[0]!;
  const root = ROOT_INDEX[rootName]!;
  const notes = intervals.map((i) => NOTES[(root + i) % 12]!);
  notes.push(NOTES[root]!); // close the octave
  return notes;
}

/** Default octave for the drone reference — low enough to sit under the violin. */
export const DRONE_OCTAVE = 3;

/**
 * Concert-pitch frequency (Hz) of a scale's tonic at the given octave.
 * MIDI: C4 = 60, A4 = 69 = 440 Hz.
 */
export function tonicFrequency(rootIndex: number, octave = DRONE_OCTAVE): number {
  const rootName = SCALE_ROOTS[rootIndex] ?? SCALE_ROOTS[0]!;
  const idx = ROOT_INDEX[rootName]!;
  const midi = 12 * (octave + 1) + idx;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Display label for the drone note, e.g. "A3". */
export function tonicLabel(rootIndex: number, octave = DRONE_OCTAVE): string {
  return `${SCALE_ROOTS[rootIndex] ?? SCALE_ROOTS[0]!}${octave}`;
}

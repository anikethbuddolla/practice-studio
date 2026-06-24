// Studio audio: one OpenTUI audio engine driving two things —
//   1. short percussive metronome clicks (accent + off-beat), and
//   2. a sustained, looping drone for intonation practice.
// Sounds are synthesized to in-memory WAVs. If no audio device is available
// (e.g. a headless shell) the player degrades gracefully (`available: false`).

import { setupAudio, type Audio, type AudioSound, type AudioVoice } from "@opentui/core";

const SAMPLE_RATE = 44100;

function wavHeader(view: DataView, dataSize: number) {
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // audioFormat = PCM
  view.setUint16(22, 1, true); // channels = mono
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
}

function pcm(view: DataView, offset: number, sample: number) {
  const s = Math.max(-1, Math.min(1, sample));
  view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
}

/**
 * A short, percussive click: a tone plus its octave with a fast exponential
 * decay so it reads as a "tick" rather than a beep.
 */
function makeClickWav(freq: number, durationMs = 55, gain = 0.9): Uint8Array {
  const samples = Math.floor((durationMs / 1000) * SAMPLE_RATE);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  wavHeader(view, samples * 2);
  for (let i = 0; i < samples; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.exp(-t * 38);
    const tone =
      Math.sin(2 * Math.PI * freq * t) * 0.8 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.2;
    pcm(view, 44 + i * 2, tone * env * gain);
  }
  return new Uint8Array(buffer);
}

/**
 * A sustained, seamlessly-loopable drone. We generate an integer number of
 * fundamental cycles so the end of the buffer lines up with its start (no
 * click on loop), and add a couple of soft harmonics for a string-like tone.
 */
function makeDroneWav(freq: number, gain = 0.22): Uint8Array {
  // Aim for ~1s, rounded to a whole number of cycles for a clean loop.
  const cycles = Math.max(1, Math.round(freq * 1.0));
  const samples = Math.round((cycles / freq) * SAMPLE_RATE);
  const buffer = new ArrayBuffer(44 + samples * 2);
  const view = new DataView(buffer);
  wavHeader(view, samples * 2);
  for (let i = 0; i < samples; i++) {
    const t = i / SAMPLE_RATE;
    const tone =
      Math.sin(2 * Math.PI * freq * t) * 0.6 +
      Math.sin(2 * Math.PI * freq * 2 * t) * 0.25 +
      Math.sin(2 * Math.PI * freq * 3 * t) * 0.12;
    pcm(view, 44 + i * 2, tone * gain);
  }
  return new Uint8Array(buffer);
}

export interface StudioAudio {
  /** True when the audio engine and the click sounds loaded successfully. */
  available: boolean;
  playDownbeat(): void;
  playOffbeat(): void;
  setClickVolume(v: number): void;
  /** Start (or retune) the looping drone at the given frequency. */
  startDrone(freq: number): void;
  stopDrone(): void;
  dispose(): void;
}

export function createStudioAudio(): StudioAudio {
  let audio: Audio | null = null;
  let down: AudioSound | null = null;
  let off: AudioSound | null = null;
  let clickVolume = 0.9;

  // Drone state: cache one sound per frequency, track the active voice.
  const droneSounds = new Map<number, AudioSound>();
  let droneVoice: AudioVoice | null = null;
  let droneFreq = 0;

  try {
    audio = setupAudio({ autoStart: true });
    // Audio is an EventEmitter; an unhandled "error" would crash the process.
    audio.on("error", () => {});
    down = audio.loadSound(makeClickWav(1760)); // accent (A6)
    off = audio.loadSound(makeClickWav(1175)); // off-beat (D6)
  } catch {
    audio = null;
  }

  const available = audio !== null && down !== null && off !== null;

  const droneSoundFor = (freq: number): AudioSound | null => {
    if (!audio) return null;
    const key = Math.round(freq);
    let sound = droneSounds.get(key) ?? null;
    if (sound === null) {
      sound = audio.loadSound(makeDroneWav(freq));
      if (sound !== null) droneSounds.set(key, sound);
    }
    return sound;
  };

  const stopDrone = () => {
    if (audio && droneVoice !== null) audio.stopVoice(droneVoice);
    droneVoice = null;
    droneFreq = 0;
  };

  return {
    available,
    playDownbeat() {
      if (audio && down !== null) audio.play(down, { volume: clickVolume });
    },
    playOffbeat() {
      if (audio && off !== null) audio.play(off, { volume: clickVolume });
    },
    setClickVolume(v) {
      clickVolume = Math.max(0, Math.min(1, v));
    },
    startDrone(freq) {
      if (!audio) return;
      if (Math.round(freq) === droneFreq && droneVoice !== null) return; // already droning this pitch
      stopDrone();
      const sound = droneSoundFor(freq);
      if (sound === null) return;
      droneVoice = audio.play(sound, { loop: true, volume: 1 });
      droneFreq = Math.round(freq);
    },
    stopDrone,
    dispose() {
      try {
        stopDrone();
        audio?.dispose();
      } catch {
        /* ignore */
      }
    },
  };
}

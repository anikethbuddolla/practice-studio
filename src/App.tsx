import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";

import {
  clampBpm,
  scaleNotes,
  SCALE_ROOTS,
  SCALE_TYPES,
  tempoMarking,
  TIME_SIGNATURES,
  timeSigLabel,
  tonicFrequency,
  tonicLabel,
} from "./music";
import {
  appendSession,
  computeStreak,
  localDate,
  readSessions,
  secondsOn,
  type Session,
} from "./log";
import { nextSeason, seasonForMonth, SEASON_ORDER, THEMES } from "./themes";
import { createStudioAudio, type StudioAudio } from "./audio";

function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

// Tempo trainer: bump the tempo by this many BPM every this many measures.
const TRAINER_STEP = 5;
const TRAINER_BARS = 4;
// Taps further apart than this start a fresh tap-tempo count.
const TAP_RESET_MS = 2000;

export function App() {
  const renderer = useRenderer();

  // --- Tempo & beat -------------------------------------------------------
  const [bpm, setBpm] = useState(100);
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0); // current beat index in the measure
  const [pulse, setPulse] = useState(false); // brief flash on each tick
  const [timeSigIdx, setTimeSigIdx] = useState(0);
  const timeSig = TIME_SIGNATURES[timeSigIdx]!;

  // --- Tempo trainer ------------------------------------------------------
  const [trainerOn, setTrainerOn] = useState(false);
  const [trainerTarget, setTrainerTarget] = useState(() => clampBpm(140));

  // --- Scale reference ----------------------------------------------------
  const [rootIdx, setRootIdx] = useState(0); // A
  const [scaleTypeIdx, setScaleTypeIdx] = useState(0); // Major
  const scaleType = SCALE_TYPES[scaleTypeIdx]!;
  const notes = useMemo(
    () => scaleNotes(rootIdx, scaleType.intervals),
    [rootIdx, scaleType],
  );

  // --- Theme --------------------------------------------------------------
  const [seasonKey, setSeasonKey] = useState(() =>
    seasonForMonth(new Date().getMonth()),
  );
  const theme = THEMES[seasonKey];

  // --- Sound --------------------------------------------------------------
  const [clickOn, setClickOn] = useState(false);
  const [droneOn, setDroneOn] = useState(false);
  const audioRef = useRef<StudioAudio | null>(null);
  const [audioReady, setAudioReady] = useState(false);

  // Bring the audio engine up once, tear it down on exit.
  useEffect(() => {
    const studio = createStudioAudio();
    audioRef.current = studio;
    setAudioReady(studio.available);
    return () => studio.dispose();
  }, []);

  // Drone follows the selected scale root; retunes live when the key changes.
  useEffect(() => {
    const studio = audioRef.current;
    if (!studio?.available) return;
    if (droneOn) studio.startDrone(tonicFrequency(rootIdx));
    else studio.stopDrone();
  }, [droneOn, rootIdx]);

  // Play a click for the current beat; falls back to the terminal bell if the
  // audio engine isn't available. No-op while the click is toggled off.
  const playClick = useCallback(
    (downbeat: boolean) => {
      if (!clickOn) return;
      const studio = audioRef.current;
      if (studio?.available) {
        if (downbeat) studio.playDownbeat();
        else studio.playOffbeat();
      } else {
        process.stdout.write("\x07");
      }
    },
    [clickOn],
  );

  // --- Practice session / log --------------------------------------------
  const [sessions, setSessions] = useState<Session[]>(() => readSessions());
  const [sessionActive, setSessionActive] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const sessionStartRef = useRef<number>(0);

  const streak = useMemo(() => computeStreak(sessions, new Date()), [sessions]);
  const todaySec = useMemo(
    () => secondsOn(sessions, localDate(new Date())),
    [sessions],
  );

  // Refs so the metronome interval always sees current values.
  const beatRef = useRef(0);
  const pulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const measuresRef = useRef(0); // completed measures since the beat started
  const tapTimesRef = useRef<number[]>([]);

  // Mirror trainer state into refs so the interval callback reads live values
  // without restarting the metronome each time a setting changes.
  const trainerOnRef = useRef(trainerOn);
  const trainerTargetRef = useRef(trainerTarget);
  trainerOnRef.current = trainerOn;
  trainerTargetRef.current = trainerTarget;

  const tick = useCallback(() => {
    const next = (beatRef.current + 1) % timeSig.beats;
    beatRef.current = next;
    setBeat(next);
    setPulse(true);
    playClick(next === 0);

    // On each downbeat, advance the measure count and let the trainer ramp.
    if (next === 0) {
      measuresRef.current += 1;
      if (
        trainerOnRef.current &&
        measuresRef.current % TRAINER_BARS === 0 &&
        bpm < trainerTargetRef.current
      ) {
        setBpm((b) =>
          clampBpm(Math.min(trainerTargetRef.current, b + TRAINER_STEP)),
        );
      }
    }

    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    const interval = 60000 / bpm;
    pulseTimer.current = setTimeout(
      () => setPulse(false),
      Math.min(110, interval * 0.45),
    );
  }, [bpm, timeSig.beats, playClick]);

  // Metronome loop: restarts whenever tempo, meter, or running state changes.
  useEffect(() => {
    if (!running) {
      setPulse(false);
      return;
    }
    // Land the downbeat immediately when starting.
    beatRef.current = 0;
    measuresRef.current = 0;
    setBeat(0);
    setPulse(true);
    playClick(true);
    const interval = 60000 / bpm;
    if (pulseTimer.current) clearTimeout(pulseTimer.current);
    pulseTimer.current = setTimeout(
      () => setPulse(false),
      Math.min(110, interval * 0.45),
    );
    const id = setInterval(tick, interval);
    return () => {
      clearInterval(id);
      if (pulseTimer.current) clearTimeout(pulseTimer.current);
    };
    // `tick` already closes over bpm/timeSig/playClick.
  }, [running, bpm, timeSig.beats, tick, playClick]);

  // Session clock: ticks once a second while a session is recording.
  useEffect(() => {
    if (!sessionActive) return;
    const id = setInterval(() => {
      setElapsed((Date.now() - sessionStartRef.current) / 1000);
    }, 1000);
    return () => clearInterval(id);
  }, [sessionActive]);

  const stopSession = useCallback(() => {
    const durationSec = Math.round((Date.now() - sessionStartRef.current) / 1000);
    if (durationSec > 0) {
      const updated = appendSession({
        date: localDate(new Date()),
        startedAt: new Date(sessionStartRef.current).toISOString(),
        durationSec,
        bpm,
      });
      setSessions(updated);
    }
    setSessionActive(false);
    setElapsed(0);
  }, [bpm]);

  const toggleSession = useCallback(() => {
    if (sessionActive) {
      stopSession();
    } else {
      sessionStartRef.current = Date.now();
      setElapsed(0);
      setSessionActive(true);
    }
  }, [sessionActive, stopSession]);

  const quit = useCallback(() => {
    if (sessionActive) stopSession();
    try {
      renderer.destroy();
    } catch {
      /* ignore */
    }
    process.exit(0);
  }, [sessionActive, stopSession, renderer]);

  // Tap tempo: derive BPM from the average gap between recent taps.
  const tapTempo = useCallback(() => {
    const now = Date.now();
    const taps = tapTimesRef.current;
    if (taps.length > 0 && now - taps[taps.length - 1]! > TAP_RESET_MS) {
      taps.length = 0; // stale — start a fresh count
    }
    taps.push(now);
    if (taps.length > 5) taps.shift();
    if (taps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < taps.length; i++) sum += taps[i]! - taps[i - 1]!;
      const avg = sum / (taps.length - 1);
      if (avg > 0) setBpm(clampBpm(Math.round(60000 / avg)));
    }
  }, []);

  useKeyboard((key) => {
    const name = key.name;
    if (key.ctrl && name === "c") {
      quit();
      return;
    }
    // Keys whose `name` varies by terminal — match the sequence directly.
    if (name === "return" || name === "enter" || key.sequence === "\r") {
      tapTempo();
      return;
    }
    if (key.sequence === "[") {
      setTrainerTarget((t) => clampBpm(t - 5));
      return;
    }
    if (key.sequence === "]") {
      setTrainerTarget((t) => clampBpm(t + 5));
      return;
    }
    switch (name) {
      case "up":
        setBpm((b) => clampBpm(b + 1));
        break;
      case "down":
        setBpm((b) => clampBpm(b - 1));
        break;
      case "right":
        setBpm((b) => clampBpm(b + 5));
        break;
      case "left":
        setBpm((b) => clampBpm(b - 5));
        break;
      case "space":
        setRunning((r) => !r);
        break;
      case "s":
        toggleSession();
        break;
      case "t":
        setRunning(false);
        setTimeSigIdx((i) => (i + 1) % TIME_SIGNATURES.length);
        break;
      case "k":
        setRootIdx((i) => (i + 1) % SCALE_ROOTS.length);
        break;
      case "j":
        setScaleTypeIdx((i) => (i + 1) % SCALE_TYPES.length);
        break;
      case "c":
        setSeasonKey((s) => nextSeason(s));
        break;
      case "b":
        setClickOn((x) => !x);
        break;
      case "d":
        setDroneOn((x) => !x);
        break;
      case "g":
        // When enabling, aim for a target above the current tempo by default.
        if (!trainerOn) {
          setTrainerTarget((t) => (t > bpm ? t : clampBpm(bpm + 40)));
        }
        setTrainerOn((on) => !on);
        break;
      case "q":
        quit();
        break;
    }
  });

  // --- Render -------------------------------------------------------------
  const beats = timeSig.beats;

  // Beat "scrubber" (Apple-Music-style progress bar across the measure).
  const BAR = 32;
  const filled = running ? Math.round(((beat + 1) / beats) * BAR) : 0;
  const knob = filled > 0 && filled < BAR;
  const filledStr = "━".repeat(Math.max(0, knob ? filled - 1 : filled));
  const restStr = "─".repeat(Math.max(0, BAR - filled));

  // The "album art" square holds the big BPM and pulses with the beat:
  // the background flashes on each tick (brightest on the downbeat).
  const lit = running && pulse;
  const artBg = lit ? (beat === 0 ? theme.accent : theme.beat) : theme.panel;
  const artNum = lit ? theme.bg : running ? theme.text : theme.dim;

  return (
    <box flexGrow={1} flexDirection="column" backgroundColor={theme.bg}>
      {/* ── Top region: sidebar + main content ───────────────────────── */}
      <box flexDirection="row" flexGrow={1}>
        {/* Sidebar */}
        <box
          width={24}
          flexDirection="column"
          backgroundColor={theme.panel}
          border={["right"]}
          borderColor={theme.border}
          paddingLeft={2}
          paddingRight={1}
          paddingTop={1}
        >
          <text fg={theme.accent} attributes={TextAttributes.BOLD}>
            ♪ Practice Studio
          </text>

          <box marginTop={1}>
            <text fg={theme.dim} attributes={TextAttributes.BOLD}>
              THEMES
            </text>
          </box>
          {SEASON_ORDER.map((key) => {
            const t = THEMES[key];
            const sel = key === seasonKey;
            return (
              <text
                key={key}
                fg={sel ? theme.accent : theme.dim}
                attributes={sel ? TextAttributes.BOLD : TextAttributes.NONE}
              >
                {sel ? "▸ " : "  "}
                {t.glyph} {t.name}
              </text>
            );
          })}

          <box marginTop={1}>
            <text fg={theme.dim} attributes={TextAttributes.BOLD}>
              LIBRARY
            </text>
          </box>
          <text fg={theme.text}>
            <span fg={theme.good}>🔥</span> {streak} day
            {streak === 1 ? "" : "s"} streak
          </text>
          <text fg={theme.text}>
            ⏱ {fmtDuration(todaySec + elapsed)} today
          </text>
          <text fg={theme.text}>♫ {sessions.length} sessions</text>

          <box flexGrow={1} />
          <text fg={theme.dim}>{theme.glyph} {theme.name} theme</text>
        </box>

        {/* Main content */}
        <box
          flexGrow={1}
          flexDirection="column"
          paddingLeft={3}
          paddingRight={3}
          paddingTop={1}
        >
          <text fg={theme.dim} attributes={TextAttributes.BOLD}>
            {running ? "NOW PLAYING" : "READY"}
          </text>

          {/* Hero: the BPM lives in a big pulsing "album art" square, with a
              clean title / subtitle / status stack beside it. */}
          <box flexDirection="row" marginTop={1}>
            <box
              width={28}
              height={9}
              border
              borderStyle="rounded"
              borderColor={running ? theme.accent : theme.border}
              backgroundColor={artBg}
              alignItems="center"
              justifyContent="center"
            >
              <ascii-font font="block" text={`${bpm}`} color={artNum} />
            </box>

            <box
              flexGrow={1}
              marginLeft={3}
              flexDirection="column"
              justifyContent="center"
            >
              <text fg={theme.accent} attributes={TextAttributes.BOLD}>
                {tempoMarking(bpm)}
              </text>
              <text fg={theme.text}>{bpm} BPM</text>
              <text fg={theme.dim}>
                {timeSigLabel(timeSig)} · {SCALE_ROOTS[rootIdx]} {scaleType.name}
              </text>

              {/* Status as a tidy stacked list so it never wraps awkwardly. */}
              <box marginTop={1} flexDirection="column">
                <text
                  fg={running ? theme.accent : theme.dim}
                  attributes={TextAttributes.BOLD}
                >
                  {running ? "▶ playing" : "❚❚ paused"}
                </text>
                <text fg={clickOn ? theme.beat : theme.idle}>
                  {clickOn ? "♪ click on" : "♪ click off"}
                </text>
                <text fg={droneOn ? theme.good : theme.idle}>
                  {droneOn ? `◉ drone ${tonicLabel(rootIdx)}` : "◉ drone off"}
                </text>
                <text fg={trainerOn ? theme.accent : theme.idle}>
                  {trainerOn
                    ? bpm >= trainerTarget
                      ? `◆ trainer ${trainerTarget} ✓`
                      : `◆ trainer → ${trainerTarget}`
                    : "◆ trainer off"}
                </text>
              </box>
            </box>
          </box>

          {/* Beat scrubber — fills across the measure, resets each bar. */}
          <box flexDirection="row" alignItems="center" marginTop={1}>
            <text fg={running ? theme.text : theme.dim}>
              {running ? `${beat + 1}` : "–"}
            </text>
            <box flexGrow={1} marginLeft={2} marginRight={2}>
              <text>
                <span fg={pulse ? theme.accent : theme.beat}>{filledStr}</span>
                <span fg={theme.accent}>{knob ? "●" : ""}</span>
                <span fg={theme.idle}>{restStr}</span>
              </text>
            </box>
            <text fg={theme.dim}>{beats}</text>
          </box>

          <box flexGrow={1} />

          {/* Scale notes, laid out like a track-list row pinned to the bottom. */}
          <box flexDirection="row" gap={2} alignItems="center">
            <text fg={theme.dim}>
              {SCALE_ROOTS[rootIdx]} {scaleType.name}
            </text>
            <box flexGrow={1} />
            {notes.map((n, i) => (
              <text
                key={i}
                fg={
                  i === 0 || i === notes.length - 1 ? theme.accent : theme.beat
                }
                attributes={TextAttributes.BOLD}
              >
                {n}
              </text>
            ))}
          </box>
        </box>
      </box>

      {/* ── Player bar (full width) ──────────────────────────────────── */}
      <box
        flexDirection="row"
        border={["top"]}
        borderColor={theme.border}
        backgroundColor={theme.panel}
        paddingLeft={2}
        paddingRight={2}
        paddingTop={1}
        paddingBottom={1}
        alignItems="center"
      >
        {/* Now-practicing (track + artist analog) */}
        <box flexDirection="column" width={28}>
          <text fg={theme.text} attributes={TextAttributes.BOLD}>
            {tempoMarking(bpm)} · {bpm} BPM
          </text>
          <text fg={theme.dim}>
            {timeSigLabel(timeSig)} · {SCALE_ROOTS[rootIdx]} {scaleType.name}
          </text>
        </box>

        {/* Transport controls */}
        <box flexGrow={1} alignItems="center">
          <text>
            <span fg={theme.dim}>◀◀</span>
            {"    "}
            <span
              fg={running ? theme.accent : theme.text}
              attributes={TextAttributes.BOLD}
            >
              {running ? "❚❚" : "▶"}
            </span>
            {"    "}
            <span fg={sessionActive ? theme.good : theme.dim}>
              {sessionActive ? "●" : "○"}
            </span>
            {"    "}
            <span fg={theme.dim}>▶▶</span>
          </text>
        </box>

        {/* Session clock + click (volume analog) */}
        <box flexDirection="column" width={20} alignItems="flex-end">
          <text fg={theme.text} attributes={TextAttributes.BOLD}>
            ⏱ {fmtDuration(elapsed)}
          </text>
          <text fg={sessionActive ? theme.good : theme.dim}>
            {sessionActive ? "● recording" : "○ idle"}
          </text>
        </box>
      </box>

      {/* Footer help */}
      <box flexDirection="row" justifyContent="center" backgroundColor={theme.bg}>
        <text fg={theme.dim}>
          ↑↓/←→ tempo · ↵ tap · g trainer · [ ] target · space play · s record ·
          t meter · k/j scale · c theme · b/d click/drone · q quit
        </text>
      </box>
    </box>
  );
}

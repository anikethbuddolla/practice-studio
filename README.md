# 🎻 Practice Studio

A terminal metronome and practice logger for violin (or anything you practice).
Set a tempo, watch the beat tick, run a session timer, and build a streak.

```bash
bun install
bun dev
```

## What's in it

- **Big, settable tempo** — a huge BPM readout with the matching Italian
  marking (Largo → Prestissimo).
- **Start/stop beat** — a beat indicator that ticks at the tempo, accenting the
  downbeat. Switch meters between 4/4, 3/4, 2/4, 6/8, 5/4. Optional audible
  click (a synthesized tick, with a higher accent on the downbeat; falls back to
  the terminal bell if no audio device is available).
- **Tap tempo** — tap `↵` in time and the BPM is set from the average gap
  between your taps.
- **Tempo trainer** — auto-accelerates the tempo (+5 BPM every 4 bars) up to a
  target you set, then holds. The way to take a passage from slow to up-to-speed.
- **Session timer + log** — record a practice session; on stop it's appended to
  `practice-log.json` with the date, length, and tempo.
- **Streak** — consecutive practice days, derived from the log (a day's grace
  before it breaks).
- **Scale reference** — cycle through roots and scale types (major, minors,
  pentatonic).
- **Intonation drone** — a sustained tonic you can tune against; it follows the
  selected scale root and retunes live as you change keys.
- **Seasonal themes** — Spring / Summer / Autumn / Winter palettes; defaults to
  the current season, cycle by hand.

## Keys

| Key      | Action                       |
| -------- | ---------------------------- |
| `↑` `↓`  | Tempo ±1 BPM                 |
| `←` `→`  | Tempo ±5 BPM                 |
| `↵`      | Tap tempo                    |
| `g`      | Toggle the tempo trainer (◆)  |
| `[` `]`  | Trainer target ∓ / ± 5 BPM   |
| `space`  | Start / stop the beat        |
| `s`      | Start / stop a practice session (logs on stop) |
| `t`      | Cycle time signature         |
| `k`      | Cycle scale root             |
| `j`      | Cycle scale type             |
| `c`      | Cycle seasonal theme         |
| `b`      | Toggle the audible click (♪)  |
| `d`      | Toggle the intonation drone (◉) |
| `q`      | Quit                         |

## Layout

```
src/
  index.tsx   bootstrap (renderer + root)
  App.tsx     UI, keyboard, metronome + session timers
  music.ts    tempo markings, time signatures, scales
  themes.ts   seasonal color palettes
  audio.ts    synthesized click + looping intonation drone (one audio engine)
  log.ts      session log file, streak + today totals
```

Built with [OpenTUI](https://git.new/create-tui) (React + Bun).
The practice log (`practice-log.json`) stays local and is git-ignored.

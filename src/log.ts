// Practice session log: a flat JSON file in the project root. Each finished
// session is appended; the streak and "today" totals are derived on read.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const LOG_PATH = join(process.cwd(), "practice-log.json");

export interface Session {
  /** Local calendar date, YYYY-MM-DD. */
  date: string;
  /** ISO timestamp when the session started. */
  startedAt: string;
  /** Length of the session in seconds. */
  durationSec: number;
  /** Tempo the metronome was last set to. */
  bpm: number;
}

/** Local (not UTC) calendar date string for a Date. */
export function localDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function readSessions(): Session[] {
  if (!existsSync(LOG_PATH)) return [];
  try {
    const raw = readFileSync(LOG_PATH, "utf8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Session[]) : [];
  } catch {
    // A corrupt log shouldn't crash a practice session.
    return [];
  }
}

export function appendSession(s: Session): Session[] {
  const sessions = readSessions();
  sessions.push(s);
  writeFileSync(LOG_PATH, JSON.stringify(sessions, null, 2) + "\n", "utf8");
  return sessions;
}

/** Seconds practiced on a given local date. */
export function secondsOn(sessions: Session[], date: string): number {
  return sessions
    .filter((s) => s.date === date)
    .reduce((sum, s) => sum + s.durationSec, 0);
}

/**
 * Consecutive-day streak ending today (or yesterday — the streak isn't
 * considered broken until a full day with no practice has passed).
 */
export function computeStreak(sessions: Session[], now: Date): number {
  const days = new Set(sessions.map((s) => s.date));
  if (days.size === 0) return 0;

  const cursor = new Date(now);
  // If nothing logged today yet, start counting from yesterday.
  if (!days.has(localDate(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!days.has(localDate(cursor))) return 0;
  }

  let streak = 0;
  while (days.has(localDate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

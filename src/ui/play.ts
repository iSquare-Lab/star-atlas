// Play speeds: how much sky time passes per real second while the night plays.

const MINUTE = 60_000;

export interface PlaySpeed {
  /** Kept in storage. */
  id: string;
  /** Sky minutes per real second. */
  rate: number;
  label: string;
  /** Read by screen readers. */
  spoken: string;
}

/** The fastest is the speed the App always had: 2 sky minutes per frame at 60 frames a second. */
export const PLAY_SPEEDS: readonly PlaySpeed[] = [
  { id: 'fast', rate: 120, label: '2 h/s', spoken: '2 hours per second' },
  { id: 'medium', rate: 30, label: '30 min/s', spoken: '30 minutes per second' },
  { id: 'slow', rate: 8, label: '8 min/s', spoken: '8 minutes per second' },
];

export const DEFAULT_SPEED = PLAY_SPEEDS[0];

export const speedById = (id: string | null): PlaySpeed => PLAY_SPEEDS.find((s) => s.id === id) ?? DEFAULT_SPEED;

/** A long pause between frames (a hidden tab) counts as at most 100 ms, so the sky never leaps far. */
const MAX_FRAME_MS = 100;

/** Sky time that passes in `elapsedMs` of real time. */
export const skyStep = (speed: PlaySpeed, elapsedMs: number): number =>
  speed.rate * MINUTE * (Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS) / 1000);

/** With reduced motion the sky moves in 15-minute jumps, at the chosen speed but never more than one every 400 ms. */
export const REDUCED_JUMP = 15 * MINUTE;
export const reducedInterval = (speed: PlaySpeed): number => Math.max(400, (REDUCED_JUMP / (speed.rate * MINUTE)) * 1000);

import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEED, PLAY_SPEEDS, REDUCED_JUMP, reducedInterval, skyStep, speedById } from '../src/ui/play';

const MINUTE = 60_000;
/** Sky minutes after one real second of frames at `fps`. */
const minutesAfterOneSecond = (id: string, fps: number) => {
  let sky = 0;
  for (let i = 0; i < fps; i++) sky += skyStep(speedById(id), 1000 / fps);
  return sky / MINUTE;
};

describe('play speeds', () => {
  it('keeps the old speed as the fastest and the default: 2 sky minutes a frame at 60 frames a second', () => {
    expect(DEFAULT_SPEED.id).toBe('fast');
    expect(skyStep(DEFAULT_SPEED, 1000 / 60)).toBeCloseTo(2 * MINUTE, 6);
  });

  it('offers 4 and 15 times slower', () => {
    const [fast, medium, slow] = PLAY_SPEEDS.map((s) => s.rate);
    expect(fast / medium).toBe(4);
    expect(fast / slow).toBe(15);
  });

  it('labels each speed with the sky time that passes per second', () => {
    expect(PLAY_SPEEDS.map((s) => [s.label, minutesAfterOneSecond(s.id, 60)])).toEqual([
      ['2 h/s', 120],
      ['30 min/s', 30],
      ['8 min/s', 8],
    ]);
  });

  it('runs at the same speed whatever the screen refresh rate', () => {
    for (const s of PLAY_SPEEDS) {
      expect(minutesAfterOneSecond(s.id, 144)).toBeCloseTo(minutesAfterOneSecond(s.id, 60), 6);
      expect(minutesAfterOneSecond(s.id, 30)).toBeCloseTo(s.rate, 6);
    }
  });

  it('does not leap after a long pause between frames', () => {
    expect(skyStep(DEFAULT_SPEED, 5000)).toBe(skyStep(DEFAULT_SPEED, 100));
    expect(skyStep(DEFAULT_SPEED, -20)).toBe(0);
  });

  it('falls back to the default for an unknown stored speed', () => {
    expect(speedById(null)).toBe(DEFAULT_SPEED);
    expect(speedById('warp')).toBe(DEFAULT_SPEED);
    expect(speedById('slow').rate).toBe(8);
  });

  it('with reduced motion, jumps 15 minutes at the chosen speed, at most every 400 ms', () => {
    expect(REDUCED_JUMP).toBe(15 * MINUTE);
    expect(reducedInterval(speedById('fast'))).toBe(400);
    expect(reducedInterval(speedById('medium'))).toBe(500);
    expect(reducedInterval(speedById('slow'))).toBe(1875);
  });
});

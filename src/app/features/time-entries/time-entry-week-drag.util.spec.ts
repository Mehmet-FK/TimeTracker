import {
  moveRange,
  resizeRangeBottom,
  resizeRangeTop,
  shiftDays,
  snapToStep,
  WEEK_DRAG_MIN_DURATION_MS,
} from './time-entry-week-drag.util';
import { combineDayAndTime } from './time-entry.util';

const at = (time: string, day = '2026-10-13'): number => combineDayAndTime(day, time);
const MIN = 60 * 1000;

describe('time-entry-week-drag.util', () => {
  // Tuesday 09:00 - 10:30
  const range = { start: at('09:00'), end: at('10:30') };

  describe('snapToStep', () => {
    it('rounds to the nearest 15 minutes', () => {
      expect(snapToStep(at('09:07'))).toBe(at('09:00'));
      expect(snapToStep(at('09:08'))).toBe(at('09:15'));
      expect(snapToStep(at('23:53'))).toBe(at('00:00', '2026-10-14'));
    });

    it('keeps grid times', () => {
      expect(snapToStep(at('14:45'))).toBe(at('14:45'));
    });
  });

  describe('shiftDays', () => {
    it('keeps the local time on another day', () => {
      expect(shiftDays(at('09:00'), 2)).toBe(at('09:00', '2026-10-15'));
      expect(shiftDays(at('09:00'), -1)).toBe(at('09:00', '2026-10-12'));
      expect(shiftDays(at('09:00'), 0)).toBe(at('09:00'));
    });
  });

  describe('resizeRangeTop', () => {
    it('moves only the start, snapped', () => {
      expect(resizeRangeTop(range, at('08:22'))).toEqual({
        start: at('08:15'),
        end: at('10:30'),
      });
      expect(resizeRangeTop(range, at('09:31'))).toEqual({
        start: at('09:30'),
        end: at('10:30'),
      });
    });

    it('keeps the minimum duration', () => {
      expect(resizeRangeTop(range, at('10:30'))).toEqual({
        start: at('10:15'),
        end: at('10:30'),
      });
      expect(resizeRangeTop(range, at('12:00'))).toEqual({
        start: at('10:15'),
        end: at('10:30'),
      });
    });

    it('stays on the grid when the end is not on it', () => {
      const r = resizeRangeTop({ start: at('09:00'), end: at('10:07') }, at('11:00'));
      expect(r.start).toBe(at('09:45'));
      expect(r.end - r.start).toBeGreaterThanOrEqual(WEEK_DRAG_MIN_DURATION_MS);
    });
  });

  describe('resizeRangeBottom', () => {
    it('moves only the end, snapped', () => {
      expect(resizeRangeBottom(range, at('11:52'))).toEqual({
        start: at('09:00'),
        end: at('11:45'),
      });
      expect(resizeRangeBottom(range, at('09:55'))).toEqual({
        start: at('09:00'),
        end: at('10:00'),
      });
    });

    it('keeps the minimum duration', () => {
      expect(resizeRangeBottom(range, at('09:00'))).toEqual({
        start: at('09:00'),
        end: at('09:15'),
      });
      expect(resizeRangeBottom(range, at('06:00'))).toEqual({
        start: at('09:00'),
        end: at('09:15'),
      });
    });

    it('may end at midnight of the next day', () => {
      expect(resizeRangeBottom(range, at('23:58')).end).toBe(at('00:00', '2026-10-14'));
    });

    it('does not change a running entry', () => {
      expect(resizeRangeBottom(range, at('12:00'), true)).toEqual(range);
    });
  });

  describe('moveRange', () => {
    it('moves within the day and keeps the duration', () => {
      expect(moveRange(range, 2 * 60 * MIN)).toEqual({
        start: at('11:00'),
        end: at('12:30'),
      });
      expect(moveRange(range, -45 * MIN)).toEqual({
        start: at('08:15'),
        end: at('09:45'),
      });
    });

    it('snaps the start and keeps the duration', () => {
      const r = moveRange({ start: at('09:03'), end: at('09:50') }, 20 * MIN);
      expect(r).toEqual({ start: at('09:30'), end: at('10:17') });
    });

    it('moves to another day column', () => {
      expect(moveRange(range, 30 * MIN, 2)).toEqual({
        start: at('09:30', '2026-10-15'),
        end: at('11:00', '2026-10-15'),
      });
      expect(moveRange(range, 0, -1)).toEqual({
        start: at('09:00', '2026-10-12'),
        end: at('10:30', '2026-10-12'),
      });
    });

    it('moves only the start of a running entry', () => {
      const running = { start: at('09:00'), end: at('10:30') };
      expect(moveRange(running, -60 * MIN, 0, true)).toEqual({
        start: at('08:00'),
        end: at('10:30'),
      });
      // not closer to the end than the minimum duration
      expect(moveRange(running, 3 * 60 * MIN, 0, true)).toEqual({
        start: at('10:15'),
        end: at('10:30'),
      });
    });
  });
});

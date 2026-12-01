/** Start and end of an entry in ms. */
export interface WeekDragRange {
  start: number;
  end: number;
}

/** Grid step of the week view; dragged times snap to it. */
export const WEEK_DRAG_STEP_MS = 15 * 60 * 1000;
/** No drag makes an entry shorter than this. */
export const WEEK_DRAG_MIN_DURATION_MS = WEEK_DRAG_STEP_MS;

const localDayStart = (t: number): number => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

const toStep = (t: number, round: (n: number) => number): number => {
  const dayStart = localDayStart(t);
  const snappedOffset = round((t - dayStart) / WEEK_DRAG_STEP_MS) * WEEK_DRAG_STEP_MS;
  return dayStart + snappedOffset;
};

/** Nearest grid time (counted from local midnight, so DST days stay on the grid). */
export const snapToStep = (t: number): number => toStep(t, Math.round);

/** The same local time `days` calendar days later (or earlier). */
export const shiftDays = (t: number, days: number): number => {
  if (!days) {
    return t;
  }
  const d = new Date(t);
  d.setDate(d.getDate() + days);
  return d.getTime();
};

/**
 * Dragging the top edge: the start goes to the snapped `newStart`, at most
 * up to the minimum duration before the end.
 */
export const resizeRangeTop = (range: WeekDragRange, newStart: number): WeekDragRange => {
  const latestStart = toStep(range.end - WEEK_DRAG_MIN_DURATION_MS, Math.floor);
  return { start: Math.min(snapToStep(newStart), latestStart), end: range.end };
};

/**
 * Dragging the bottom edge: the end goes to the snapped `newEnd`, at least
 * the minimum duration after the start. A running entry has no end to edit.
 */
export const resizeRangeBottom = (
  range: WeekDragRange,
  newEnd: number,
  isRunning = false,
): WeekDragRange => {
  if (isRunning) {
    return { ...range };
  }
  const earliestEnd = toStep(range.start + WEEK_DRAG_MIN_DURATION_MS, Math.ceil);
  return { start: range.start, end: Math.max(snapToStep(newEnd), earliestEnd) };
};

/**
 * Moving the whole entry by `deltaMs` within the day and `dayDelta` day
 * columns. The start snaps to the grid and the duration stays. A running
 * entry ends now, so only its start moves (keeping the minimum duration).
 */
export const moveRange = (
  range: WeekDragRange,
  deltaMs: number,
  dayDelta = 0,
  isRunning = false,
): WeekDragRange => {
  const start = snapToStep(shiftDays(range.start, dayDelta) + deltaMs);
  if (isRunning) {
    const latestStart = Math.max(range.start, range.end - WEEK_DRAG_MIN_DURATION_MS);
    return { start: Math.min(start, latestStart), end: range.end };
  }
  return { start, end: start + (range.end - range.start) };
};

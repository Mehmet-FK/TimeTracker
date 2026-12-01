import { getIntervalHours, splitDurationByDay } from './time-entry.util';

/** What a row needs to be grouped: its entry's range. */
export interface GroupableRow {
  entry: { start: number; end: number };
}

/** The part of a row that belongs to one group. */
export interface TimeEntryGroupPiece {
  key: string;
  label: string;
  /** Time of the row counted in this group. */
  durationMs: number;
}

export interface TimeEntryGroupContext {
  startOfNextDayDiffMs: number;
}

/**
 * Finds the groups a row belongs to. A row may fall into several groups
 * (e.g. an entry crossing midnight is counted on both days).
 */
export type TimeEntryGroupKeyFn = (
  row: GroupableRow,
  ctx: TimeEntryGroupContext,
) => TimeEntryGroupPiece[];

/** Ways to group the list; more (tag, ticket nr, requested by) can be added here. */
export type TimeEntryGroupBy = 'day';

export const TIME_ENTRY_GROUP_BY: Record<TimeEntryGroupBy, TimeEntryGroupKeyFn> = {
  // logical day ('YYYY-MM-DD'), split at the configured start of the day
  day: (row, ctx) =>
    Object.entries(
      splitDurationByDay(row.entry.start, row.entry.end, ctx.startOfNextDayDiffMs),
    ).map(([day, durationMs]) => ({ key: day, label: day, durationMs })),
};

export interface TimeEntryGroup<T extends GroupableRow> {
  key: string;
  label: string;
  rows: T[];
  /** Exact time of the group's pieces. */
  durationMs: number;
  /** Hours of the group's pieces, each rounded up to 15 minutes (as in the week view). */
  intervalHours: number;
}

export interface GroupTimeEntriesOptions extends TimeEntryGroupContext {
  /** Keeps only groups for which this returns true (e.g. days inside the range). */
  isKeyIncluded?: (key: string) => boolean;
}

/** Groups rows by the given key function; groups are sorted by key ascending. */
export const groupTimeEntries = <T extends GroupableRow>(
  rows: T[],
  groupBy: TimeEntryGroupBy | TimeEntryGroupKeyFn,
  options: GroupTimeEntriesOptions,
): TimeEntryGroup<T>[] => {
  const keyFn = typeof groupBy === 'function' ? groupBy : TIME_ENTRY_GROUP_BY[groupBy];
  const groups = new Map<string, TimeEntryGroup<T>>();
  for (const row of rows) {
    for (const piece of keyFn(row, options)) {
      if (options.isKeyIncluded && !options.isKeyIncluded(piece.key)) {
        continue;
      }
      let group = groups.get(piece.key);
      if (!group) {
        group = {
          key: piece.key,
          label: piece.label,
          rows: [],
          durationMs: 0,
          intervalHours: 0,
        };
        groups.set(piece.key, group);
      }
      if (!group.rows.includes(row)) {
        group.rows.push(row);
      }
      group.durationMs += piece.durationMs;
      group.intervalHours += getIntervalHours(piece.durationMs);
    }
  }
  return [...groups.values()].sort((a, b) =>
    a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
  );
};

/** Sum of the groups' rounded hours. */
export const getGroupsIntervalHours = (groups: { intervalHours: number }[]): number =>
  groups.reduce((sum, g) => sum + g.intervalHours, 0);

import {
  getGroupsIntervalHours,
  GroupableRow,
  groupTimeEntries,
  TimeEntryGroupKeyFn,
} from './time-entry-group.util';
import { layoutWeek } from './time-entry-week.util';
import { combineDayAndTime } from './time-entry.util';

const H = 60 * 60 * 1000;
const MIN = 60 * 1000;
const at = (day: string, time: string): number => combineDayAndTime(day, time);
const row = (
  id: string,
  start: number,
  end: number,
): GroupableRow & { id: string; tag: string } => ({
  id,
  tag: '',
  entry: { start, end },
});
const ctx = { startOfNextDayDiffMs: 0 };

describe('time-entry-group.util', () => {
  it('groups rows by day, sorted ascending', () => {
    const a = row('a', at('2026-10-14', '09:00'), at('2026-10-14', '10:00'));
    const b = row('b', at('2026-10-12', '09:00'), at('2026-10-12', '09:30'));
    const c = row('c', at('2026-10-14', '13:00'), at('2026-10-14', '13:10'));

    const groups = groupTimeEntries([a, b, c], 'day', ctx);

    expect(groups.map((g) => g.key)).toEqual(['2026-10-12', '2026-10-14']);
    expect(groups.map((g) => g.label)).toEqual(['2026-10-12', '2026-10-14']);
    expect(groups[0].rows).toEqual([b]);
    expect(groups[1].rows).toEqual([a, c]);
    expect(groups.map((g) => g.intervalHours)).toEqual([0.5, 1.25]);
  });

  it('counts an entry crossing midnight on both days', () => {
    const a = row('a', at('2026-10-12', '23:00'), at('2026-10-13', '00:20'));

    const groups = groupTimeEntries([a], 'day', ctx);

    expect(groups.map((g) => [g.key, g.rows, g.durationMs, g.intervalHours])).toEqual([
      ['2026-10-12', [a], H, 1],
      ['2026-10-13', [a], 20 * MIN, 0.5],
    ]);
  });

  it('uses the logical day with a configured start of the day', () => {
    const a = row('a', at('2026-10-13', '01:00'), at('2026-10-13', '02:00'));

    const groups = groupTimeEntries([a], 'day', { startOfNextDayDiffMs: 4 * H });

    expect(groups.map((g) => g.key)).toEqual(['2026-10-12']);
  });

  it('rounds each piece up to 15 minutes', () => {
    const tenMin = row('a', at('2026-10-12', '09:00'), at('2026-10-12', '09:10'));
    const sixteenMin = row('b', at('2026-10-13', '09:00'), at('2026-10-13', '09:16'));

    const groups = groupTimeEntries([tenMin, sixteenMin], 'day', ctx);

    expect(groups.map((g) => g.intervalHours)).toEqual([0.25, 0.5]);
    expect(getGroupsIntervalHours(groups)).toBe(0.75);
  });

  it('gives the same day totals as the week view', () => {
    const rows = [
      row('a', at('2026-10-12', '09:00'), at('2026-10-12', '09:07')),
      row('b', at('2026-10-12', '10:00'), at('2026-10-12', '11:01')),
      row('c', at('2026-10-13', '22:50'), at('2026-10-14', '00:40')),
      row('d', at('2026-10-16', '08:00'), at('2026-10-16', '08:44')),
    ];

    const groups = groupTimeEntries(rows, 'day', ctx);
    const week = layoutWeek(
      '2026-10-12',
      rows.map((r) => r.entry),
    ).filter((d) => d.blocks.length);

    expect(groups.map((g) => [g.key, g.intervalHours])).toEqual(
      week.map((d) => [d.day, d.intervalTotal]),
    );
  });

  it('keeps only the included keys', () => {
    const a = row('a', at('2026-10-12', '23:00'), at('2026-10-13', '01:00'));

    const groups = groupTimeEntries([a], 'day', {
      ...ctx,
      isKeyIncluded: (key) => key >= '2026-10-13',
    });

    expect(groups.map((g) => [g.key, g.intervalHours])).toEqual([['2026-10-13', 1]]);
  });

  it('returns no groups for no rows', () => {
    expect(groupTimeEntries([], 'day', ctx)).toEqual([]);
    expect(getGroupsIntervalHours([])).toBe(0);
  });

  it('accepts other group keys, e.g. a tag', () => {
    const byTag: TimeEntryGroupKeyFn = (r) => [
      {
        key: (r as ReturnType<typeof row>).tag,
        label: `#${(r as ReturnType<typeof row>).tag}`,
        durationMs: r.entry.end - r.entry.start,
      },
    ];
    const a = {
      ...row('a', at('2026-10-12', '09:00'), at('2026-10-12', '10:00')),
      tag: 'x',
    };
    const b = {
      ...row('b', at('2026-10-13', '09:00'), at('2026-10-13', '09:05')),
      tag: 'x',
    };
    const c = {
      ...row('c', at('2026-10-12', '11:00'), at('2026-10-12', '11:30')),
      tag: 'a',
    };

    const groups = groupTimeEntries([a, b, c], byTag, ctx);

    expect(groups.map((g) => [g.key, g.label, g.rows, g.intervalHours])).toEqual([
      ['a', '#a', [c], 0.5],
      ['x', '#x', [a, b], 1.25],
    ]);
  });
});

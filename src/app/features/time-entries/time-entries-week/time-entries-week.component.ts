import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { Store } from '@ngrx/store';
import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  ConnectedPosition,
} from '@angular/cdk/overlay';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { TranslatePipe } from '@ngx-translate/core';
import { T } from '../../../t.const';
import { Log } from '../../../core/log';
import { SnackService } from '../../../core/snack/snack.service';
import { MsToStringPipe } from '../../../ui/duration/ms-to-string.pipe';
import { LocaleDatePipe } from '../../../ui/pipes/locale-date.pipe';
import { ShortTimePipe } from '../../../ui/pipes/short-time.pipe';
import { TagComponent } from '../../tag/tag/tag.component';
import { selectAllTagsWithoutMyDay } from '../../tag/store/tag.reducer';
import { selectAllProjects } from '../../project/store/project.selectors';
import { selectTaskEntities } from '../../tasks/store/task.selectors';
import { Task } from '../../tasks/task.model';
import { DEFAULT_PROJECT_COLOR } from '../../work-context/work-context.const';
import { TimeEntryPanelService, TimeEntryPanelTarget } from '../time-entry-panel.service';
import { TimeEntryRecorderService } from '../time-entry-recorder.service';
import { TimeEntryRow, TimeEntryService } from '../time-entry.service';
import { combineDayAndTime } from '../time-entry.util';
import { layoutWeek } from '../time-entry-week.util';
import {
  moveRange,
  resizeRangeBottom,
  resizeRangeTop,
  WeekDragRange,
} from '../time-entry-week-drag.util';

/** A stored or the running entry as shown in the week. */
interface WeekEntry {
  key: string;
  target: TimeEntryPanelTarget;
  title: string;
  start: number;
  end: number;
  color: string;
  note?: string;
  tagIds?: string[];
  /** The stored entry's row; missing for the running entry. */
  row?: TimeEntryRow;
}

export type WeekDragMode = 'move' | 'resize-top' | 'resize-bottom';

/** A pressed entry; it becomes a drag once the pointer moved far enough. */
interface PendingDrag {
  entry: WeekEntry;
  mode: WeekDragMode;
  pointerId: number;
  x: number;
  y: number;
  dayIndex: number;
  offsetMs: number;
  isDragging: boolean;
}

/** A press moving less than this stays a click. */
const DRAG_THRESHOLD_PX = 4;
const HOUR_HEIGHT_PX = 40;
const DEFAULT_SCROLL_HOUR = 8;
const HOVER_GAP = 4;
/** Blocks shorter than an hour show title and duration in one line. */
const SHORT_BLOCK_PERCENT = (1 / 24) * 100;

/**
 * Monday to Sunday calendar of time entries, positioned by their start and
 * end time. Hovering an entry shows its tags and note, clicking opens it in
 * the time entry panel.
 */
@Component({
  selector: 'time-entries-week',
  standalone: true,
  imports: [
    CdkOverlayOrigin,
    CdkConnectedOverlay,
    TranslatePipe,
    MatIcon,
    MatTooltip,
    MsToStringPipe,
    LocaleDatePipe,
    ShortTimePipe,
    TagComponent,
  ],
  templateUrl: './time-entries-week.component.html',
  styleUrls: ['./time-entries-week.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TimeEntriesWeekComponent {
  private readonly _store = inject(Store);
  private readonly _panelService = inject(TimeEntryPanelService);
  private readonly _recorder = inject(TimeEntryRecorderService);
  private readonly _timeEntryService = inject(TimeEntryService);
  private readonly _snackService = inject(SnackService);

  readonly T = T;
  readonly HOUR_HEIGHT_PX = HOUR_HEIGHT_PX;
  readonly SHORT_BLOCK_PERCENT = SHORT_BLOCK_PERCENT;

  /** Monday of the shown week ('YYYY-MM-DD'). */
  readonly weekStart = input.required<string>();
  /** Stored entries overlapping the week. */
  readonly rows = input.required<TimeEntryRow[]>();

  /** A stored entry should be deleted (the parent confirms and deletes). */
  readonly deleteEntry = output<TimeEntryRow>();

  private readonly _projects = this._store.selectSignal(selectAllProjects);
  private readonly _taskEntities = this._store.selectSignal(selectTaskEntities);
  private readonly _allTags = this._store.selectSignal(selectAllTagsWithoutMyDay);

  private readonly _projectColors = computed(
    () =>
      new Map(
        this._projects().map((p) => [p.id, p.theme?.primary || DEFAULT_PROJECT_COLOR]),
      ),
  );

  private readonly _entries = computed<WeekEntry[]>(() => {
    const colorOf = (task: Task | undefined): string =>
      (task && this._projectColors().get(task.projectId)) || DEFAULT_PROJECT_COLOR;
    const entries: WeekEntry[] = this.rows().map((row) => {
      const { task, entry } = row;
      return {
        row,
        key: entry.id,
        target: { taskId: task.id, entryId: entry.id },
        title: task.title,
        start: entry.start,
        end: entry.end,
        color: colorOf(task),
        note: entry.note,
        tagIds: entry.tagIds,
      };
    });
    const session = this._recorder.openSession();
    if (session) {
      const task = this._taskEntities()[session.taskId];
      entries.push({
        key: 'running',
        target: { isRunning: true },
        title: task?.title ?? '',
        start: session.start,
        end: session.lastSeen,
        color: colorOf(task),
        note: session.note,
        tagIds: session.tagIds,
      });
    }
    // the dragged entry shows its new range while dragging and saving
    const drag = this.drag();
    return drag
      ? entries.map((e) =>
          e.key === drag.key ? { ...e, start: drag.start, end: drag.end } : e,
        )
      : entries;
  });

  /** Live range of the entry being dragged (and saved). */
  readonly drag = signal<({ key: string } & WeekDragRange) | null>(null);

  readonly days = computed(() => layoutWeek(this.weekStart(), this._entries()));
  /** The week's 'Duration (h)': the sum of the days' 15-minute-rounded hours. */
  readonly weekIntervalTotal = computed(
    () =>
      Math.round(this.days().reduce((sum, day) => sum + day.intervalTotal, 0) * 100) /
      100,
  );
  readonly hours = computed(() =>
    Array.from({ length: 24 }, (_, h) => combineDayAndTime(this.weekStart(), `${h}:00`)),
  );

  readonly hovered = signal<{ entry: WeekEntry; origin: CdkOverlayOrigin } | null>(null);
  readonly hoveredTags = computed(() => {
    const ids = this.hovered()?.entry.tagIds || [];
    return this._allTags().filter((tag) => ids.includes(tag.id));
  });
  // right of the entry, or left of it when there is no room
  readonly hoverPositions: ConnectedPosition[] = [
    {
      originX: 'end',
      originY: 'top',
      overlayX: 'start',
      overlayY: 'top',
      offsetX: HOVER_GAP,
    },
    {
      originX: 'start',
      originY: 'top',
      overlayX: 'end',
      overlayY: 'top',
      offsetX: -HOVER_GAP,
    },
  ];

  private readonly _scrollEl = viewChild.required<ElementRef<HTMLElement>>('scrollEl');
  private readonly _dayCols = viewChildren<ElementRef<HTMLElement>>('dayCol');
  private _scrolledWeek: string | null = null;
  private _pending: PendingDrag | null = null;
  /** The click following a drag must not open the panel. */
  private _suppressClick = false;
  private readonly _docListeners: [string, (e: Event) => void][] = [
    ['pointermove', (e) => this._onPointerMove(e as PointerEvent)],
    ['pointerup', (e) => this._onPointerUp(e as PointerEvent)],
    ['pointercancel', (e) => this._onPointerCancel(e as PointerEvent)],
    ['keydown', (e) => this._onKeyDown(e as KeyboardEvent)],
  ];

  constructor() {
    // show the week's first entry (or the morning) when a week is opened
    afterRenderEffect(() => {
      const weekStart = this.weekStart();
      if (weekStart === this._scrolledWeek) {
        return;
      }
      this._scrolledWeek = weekStart;
      const firstTops = this.days()
        .flatMap((day) => day.blocks)
        .map((block) => block.top);
      const hour = firstTops.length
        ? Math.floor((Math.min(...firstTops) / 100) * 24)
        : DEFAULT_SCROLL_HOUR;
      this._scrollEl().nativeElement.scrollTop = Math.max(0, hour - 1) * HOUR_HEIGHT_PX;
    });
    inject(DestroyRef).onDestroy(() => this._stopListening());
  }

  /** The entry starts on this day, so its top edge is in this column. */
  startsIn(entry: WeekEntry, dayIndex: number): boolean {
    return entry.start >= this._dayStartOf(dayIndex);
  }

  /** The entry ends on this day, so its bottom edge is in this column. */
  endsIn(entry: WeekEntry, dayIndex: number): boolean {
    return entry.end <= this._dayStartOf(dayIndex + 1);
  }

  /** Press on an entry (mode 'move') or on one of its edges. */
  onPointerDown(
    event: PointerEvent,
    entry: WeekEntry,
    dayIndex: number,
    mode: WeekDragMode,
  ): void {
    // an edge lies inside the entry; the entry must not start a move as well
    event.stopPropagation();
    if (event.button !== 0 || this._pending) {
      return;
    }
    this._suppressClick = false;
    this._pending = {
      entry,
      mode,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      dayIndex,
      offsetMs: this._pointerPos(event.clientX, event.clientY, dayIndex).offsetMs,
      isDragging: false,
    };
    this._docListeners.forEach(([type, fn]) => document.addEventListener(type, fn));
  }

  delete(entry: WeekEntry): void {
    if (entry.row) {
      this.hovered.set(null);
      this.deleteEntry.emit(entry.row);
    }
  }

  open(entry: WeekEntry): void {
    if (this._suppressClick) {
      this._suppressClick = false;
      return;
    }
    this.hovered.set(null);
    this._panelService.open(entry.target);
  }

  private _onPointerMove(event: PointerEvent): void {
    const p = this._pending;
    if (!p || event.pointerId !== p.pointerId) {
      return;
    }
    if (!p.isDragging) {
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < DRAG_THRESHOLD_PX) {
        return;
      }
      p.isDragging = true;
      this.hovered.set(null);
    }
    event.preventDefault();
    this.drag.set({ key: p.entry.key, ...this._rangeFor(p, event) });
  }

  private _onPointerUp(event: PointerEvent): void {
    const p = this._pending;
    if (!p || event.pointerId !== p.pointerId) {
      return;
    }
    this._stopListening();
    if (!p.isDragging) {
      // a short click: the click event opens the panel
      return;
    }
    this._blockNextClick();
    const range = this._rangeFor(p, event);
    this.drag.set({ key: p.entry.key, ...range });
    void this._save(p.entry, range);
  }

  private _onPointerCancel(event: PointerEvent): void {
    if (this._pending && event.pointerId === this._pending.pointerId) {
      this._cancel();
    }
  }

  private _onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this._pending) {
      event.preventDefault();
      event.stopPropagation();
      this._cancel();
    }
  }

  /** Ends a press or drag; the entry returns to its old place, nothing is saved. */
  private _cancel(): void {
    if (this._pending?.isDragging) {
      this._blockNextClick();
    }
    this._stopListening();
    this.drag.set(null);
  }

  private _stopListening(): void {
    this._pending = null;
    this._docListeners.forEach(([type, fn]) => document.removeEventListener(type, fn));
  }

  private _blockNextClick(): void {
    this._suppressClick = true;
    // the click (if any) follows the pointerup before any timer
    setTimeout(() => (this._suppressClick = false));
  }

  private async _save(entry: WeekEntry, range: WeekDragRange): Promise<void> {
    if (range.start === entry.start && range.end === entry.end) {
      this.drag.set(null);
      return;
    }
    if (!entry.row) {
      this._recorder.setOpenSessionStart(range.start);
      this.drag.set(null);
      return;
    }
    try {
      await this._timeEntryService.updateEntry(
        entry.row.task.id,
        entry.row.entry.id,
        range.start,
        range.end,
      );
      this._panelService.entryChangedCount.update((n) => n + 1);
    } catch (e) {
      Log.err('Saving the dragged time entry failed', e);
      this._snackService.open({ type: 'ERROR', msg: T.F.TIME_ENTRIES.ERR_SAVE });
    }
    this.drag.set(null);
  }

  private _rangeFor(p: PendingDrag, event: PointerEvent): WeekDragRange {
    const isRunning = !!p.entry.target.isRunning;
    const range = { start: p.entry.start, end: p.entry.end };
    if (p.mode === 'move') {
      const pos = this._pointerPos(event.clientX, event.clientY);
      return moveRange(
        range,
        pos.offsetMs - p.offsetMs,
        pos.dayIndex - p.dayIndex,
        isRunning,
      );
    }
    // an edge stays in the column it was pressed in
    const { offsetMs } = this._pointerPos(event.clientX, event.clientY, p.dayIndex);
    const time = this._dayStartOf(p.dayIndex) + offsetMs;
    return p.mode === 'resize-top'
      ? resizeRangeTop(range, time)
      : resizeRangeBottom(range, time, isRunning);
  }

  /** Day column under the pointer and the time of day it points at. */
  private _pointerPos(
    clientX: number,
    clientY: number,
    fixedDayIndex?: number,
  ): { dayIndex: number; offsetMs: number } {
    const rects = this._dayCols().map((col) => col.nativeElement.getBoundingClientRect());
    let dayIndex = fixedDayIndex ?? rects.findIndex((rect) => clientX < rect.right);
    if (dayIndex === -1) {
      dayIndex = rects.length - 1;
    }
    const rect = rects[dayIndex];
    const fraction = rect?.height
      ? Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))
      : 0;
    const dayLength = this._dayStartOf(dayIndex + 1) - this._dayStartOf(dayIndex);
    return { dayIndex, offsetMs: fraction * dayLength };
  }

  private _dayStartOf(dayIndex: number): number {
    return combineDayAndTime(this.weekStart(), '00:00', dayIndex);
  }
}

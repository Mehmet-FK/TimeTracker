import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideMockStore } from '@ngrx/store/testing';
import { TranslateModule } from '@ngx-translate/core';
import { TimeEntriesWeekComponent } from './time-entries-week.component';
import { TimeEntryPanelService } from '../time-entry-panel.service';
import {
  OpenTimeEntrySession,
  TimeEntryRecorderService,
} from '../time-entry-recorder.service';
import { selectAllProjects } from '../../project/store/project.selectors';
import { selectTaskEntities } from '../../tasks/store/task.selectors';
import { selectAllTagsWithoutMyDay } from '../../tag/store/tag.reducer';
import { DEFAULT_TASK, Task } from '../../tasks/task.model';
import { TimeEntryRow, TimeEntryService } from '../time-entry.service';
import { SnackService } from '../../../core/snack/snack.service';
import { T } from '../../../t.const';
import { combineDayAndTime } from '../time-entry.util';
import { DateTimeFormatService } from '../../../core/date-time-format/date-time-format.service';

const at = (day: string, time: string): number => combineDayAndTime(day, time);

describe('TimeEntriesWeekComponent', () => {
  let fixture: ComponentFixture<TimeEntriesWeekComponent>;
  let panelService: jasmine.SpyObj<TimeEntryPanelService>;
  let openSession: ReturnType<typeof signal<OpenTimeEntrySession | null>>;
  let timeEntryService: jasmine.SpyObj<TimeEntryService>;
  let snackService: jasmine.SpyObj<SnackService>;
  let setOpenSessionStart: jasmine.Spy;

  const task: Task = {
    ...DEFAULT_TASK,
    id: 't1',
    title: 'Write report',
    projectId: 'p1',
  };
  const rows: TimeEntryRow[] = [
    {
      task,
      entry: {
        id: 'e1',
        start: at('2026-10-13', '09:00'),
        end: at('2026-10-13', '10:30'),
      },
      isArchived: false,
    },
    {
      task,
      entry: {
        id: 'e2',
        start: at('2026-10-13', '13:00'),
        end: at('2026-10-13', '14:00'),
      },
      isArchived: false,
    },
  ];

  const blocks = (): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.block'));

  beforeEach(() => {
    panelService = jasmine.createSpyObj<TimeEntryPanelService>('TimeEntryPanelService', [
      'open',
    ]);
    (panelService as { entryChangedCount: unknown }).entryChangedCount = signal(0);
    openSession = signal<OpenTimeEntrySession | null>(null);
    timeEntryService = jasmine.createSpyObj<TimeEntryService>('TimeEntryService', [
      'updateEntry',
    ]);
    timeEntryService.updateEntry.and.resolveTo();
    snackService = jasmine.createSpyObj<SnackService>('SnackService', ['open']);
    setOpenSessionStart = jasmine.createSpy('setOpenSessionStart');

    TestBed.configureTestingModule({
      imports: [TimeEntriesWeekComponent, TranslateModule.forRoot()],
      providers: [
        provideMockStore({
          selectors: [
            {
              selector: selectAllProjects,
              value: [{ id: 'p1', theme: { primary: '#ff0000' } }],
            },
            { selector: selectTaskEntities, value: { t1: task } },
            { selector: selectAllTagsWithoutMyDay, value: [] },
          ],
        }),
        { provide: TimeEntryPanelService, useValue: panelService },
        {
          provide: TimeEntryRecorderService,
          useValue: { openSession, setOpenSessionStart },
        },
        { provide: TimeEntryService, useValue: timeEntryService },
        { provide: SnackService, useValue: snackService },
        {
          provide: DateTimeFormatService,
          useValue: { currentLocale: () => 'en-gb', formatTime: () => '09:00' },
        },
      ],
    });
    fixture = TestBed.createComponent(TimeEntriesWeekComponent);
    fixture.componentRef.setInput('weekStart', '2026-10-12');
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
  });

  it('shows seven days from Monday with their totals', () => {
    const heads = Array.from(
      fixture.nativeElement.querySelectorAll('.day-head') as NodeListOf<HTMLElement>,
    );

    expect(heads.length).toBe(7);
    expect(heads[0].textContent).toContain('Monday');
    expect(heads[6].textContent).toContain('Sunday');
    expect(heads[1].querySelector('.day-total')?.textContent?.trim()).toBe(
      '2h 30m - 2.5h',
    );
  });

  it('shows day name and date in separate elements', () => {
    const head = fixture.nativeElement.querySelectorAll('.day-head')[1] as HTMLElement;

    expect(head.querySelector('.day-name')?.textContent?.trim()).toBe('Tuesday');
    expect(head.querySelector('.day-date')?.textContent?.trim()).toContain('13');
    expect(head.querySelector('.day-name')).not.toBe(head.querySelector('.day-date'));
  });

  it('shows real and interval total like "2h 1m - 2.25h"', () => {
    const task2 = { ...rows[0].task };
    fixture.componentRef.setInput('rows', [
      {
        task: task2,
        entry: {
          id: 'a',
          start: at('2026-10-14', '09:00'),
          end: at('2026-10-14', '09:10'),
        },
        isArchived: false,
      },
      {
        task: task2,
        entry: {
          id: 'b',
          start: at('2026-10-14', '10:00'),
          end: at('2026-10-14', '10:45'),
        },
        isArchived: false,
      },
      {
        task: task2,
        entry: {
          id: 'c',
          start: at('2026-10-14', '12:00'),
          end: at('2026-10-14', '13:06'),
        },
        isArchived: false,
      },
    ]);
    fixture.detectChanges();

    // 10m + 45m + 66m = 2h 1m; 0.25 + 0.75 + 1.25 = 2.25h
    const head = fixture.nativeElement.querySelectorAll('.day-head')[2] as HTMLElement;
    expect(head.querySelector('.day-total')?.textContent?.trim()).toBe('2h 1m - 2.25h');
  });

  describe('week total in the corner cell', () => {
    const cornerText = (): string | undefined =>
      (fixture.nativeElement.querySelector('.corner') as HTMLElement).textContent?.trim();

    it('equals the sum of the day interval totals', () => {
      fixture.componentRef.setInput('rows', [
        ...rows,
        {
          task,
          entry: {
            id: 'e3',
            start: at('2026-10-15', '09:00'),
            end: at('2026-10-15', '09:10'),
          },
          isArchived: false,
        },
        {
          task,
          entry: {
            id: 'e4',
            start: at('2026-10-18', '12:00'),
            end: at('2026-10-18', '13:06'),
          },
          isArchived: false,
        },
      ]);
      fixture.detectChanges();

      const daySum = fixture.componentInstance
        .days()
        .reduce((sum, d) => sum + d.intervalTotal, 0);
      // 2.5h (Tue) + 0.25h (Thu) + 1.25h (Sun) = 4h
      expect(daySum).toBe(4);
      expect(cornerText()).toBe('4h');
    });

    it('shows 0h for a week without entries', () => {
      fixture.componentRef.setInput('rows', []);
      fixture.detectChanges();

      expect(cornerText()).toBe('0h');
    });

    it('updates when the week changes', () => {
      expect(cornerText()).toBe('2.5h');

      fixture.componentRef.setInput('weekStart', '2026-10-19');
      fixture.detectChanges();

      expect(cornerText()).toBe('0h');
    });
  });

  it('places entries by time with title, duration and project color', () => {
    const [first] = blocks();

    expect(blocks().length).toBe(2);
    expect(first.textContent).toContain('Write report');
    expect(first.textContent).toContain('1h 30m');
    expect(first.style.top).toBe(`${(9 / 24) * 100}%`);
    expect(first.style.getPropertyValue('--block-color')).toBe('#ff0000');
  });

  it('opens the entry panel on click', () => {
    blocks()[0].click();

    expect(panelService.open).toHaveBeenCalledWith({ taskId: 't1', entryId: 'e1' });
  });

  it('reaches the entry details by tap: a tap opens the panel and clears the hover card', () => {
    // touch browsers emulate mouseenter before the click
    blocks()[0].dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(fixture.componentInstance.hovered()).not.toBeNull();

    blocks()[0].click();

    expect(fixture.componentInstance.hovered()).toBeNull();
    expect(panelService.open).toHaveBeenCalledWith({ taskId: 't1', entryId: 'e1' });
  });

  describe('delete', () => {
    const deleteButtons = (): HTMLElement[] =>
      Array.from(fixture.nativeElement.querySelectorAll('.block-delete'));

    it('emits the row of the entry and does not open the panel', () => {
      const emitted: TimeEntryRow[] = [];
      fixture.componentInstance.deleteEntry.subscribe((r) => emitted.push(r));

      deleteButtons()[1].click();

      expect(emitted).toEqual([rows[1]]);
      expect(panelService.open).not.toHaveBeenCalled();
    });

    it('is a sibling of the block button, not nested', () => {
      expect(deleteButtons().length).toBe(2);
      expect(fixture.nativeElement.querySelector('.block .block-delete')).toBeNull();
    });

    it('has no delete button on the running entry', () => {
      openSession.set({
        taskId: 't1',
        start: at('2026-10-14', '08:00'),
        lastSeen: at('2026-10-14', '08:30'),
      });
      fixture.detectChanges();

      expect(blocks().length).toBe(3);
      expect(deleteButtons().length).toBe(2);
    });
  });

  it('shows the running entry up to now and opens it', () => {
    openSession.set({
      taskId: 't1',
      start: at('2026-10-14', '08:00'),
      lastSeen: at('2026-10-14', '08:30'),
    });
    fixture.detectChanges();

    const running = fixture.nativeElement.querySelector('.block.is-running');
    expect(running.textContent).toContain('30m');
    running.click();
    expect(panelService.open).toHaveBeenCalledWith({ isRunning: true });
  });

  describe('drag', () => {
    const col = (i: number): DOMRect =>
      (
        fixture.nativeElement.querySelectorAll('.day-col')[i] as HTMLElement
      ).getBoundingClientRect();
    /** Screen point of day column `day` (0 = Monday) at `hours` past midnight. */
    const point = (day: number, hours: number): [number, number] => {
      const rect = col(day);
      const halfWidth = rect.width / 2;
      const offsetY = (rect.height * hours) / 24;
      return [rect.left + halfWidth, rect.top + offsetY];
    };
    const pointer = (
      target: EventTarget,
      type: string,
      [clientX, clientY]: [number, number],
    ): void => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
          button: 0,
          pointerId: 1,
          isPrimary: true,
        }),
      );
      fixture.detectChanges();
    };
    const flush = async (): Promise<void> => {
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it('moves an entry to another day and saves it on release', async () => {
      // Tuesday 09:00 - 10:30, pressed at 09:30, released Wednesday 11:30
      pointer(blocks()[0], 'pointerdown', point(1, 9.5));
      pointer(document, 'pointermove', point(2, 10.5));
      pointer(document, 'pointermove', point(2, 11.5));
      pointer(document, 'pointerup', point(2, 11.5));
      document
        .elementFromPoint(...point(2, 11.5))
        ?.dispatchEvent(new MouseEvent('click'));
      await flush();

      expect(timeEntryService.updateEntry).toHaveBeenCalledOnceWith(
        't1',
        'e1',
        at('2026-10-14', '11:00'),
        at('2026-10-14', '12:30'),
      );
      expect(panelService.entryChangedCount()).toBe(1);
      expect(panelService.open).not.toHaveBeenCalled();
      expect(fixture.componentInstance.drag()).toBeNull();
    });

    it('shows the new start and end while dragging', () => {
      pointer(blocks()[0], 'pointerdown', point(1, 9.5));
      pointer(document, 'pointermove', point(1, 11.5));

      expect(fixture.componentInstance.drag()).toEqual({
        key: 'e1',
        start: at('2026-10-13', '11:00'),
        end: at('2026-10-13', '12:30'),
      });
      expect(
        fixture.nativeElement.querySelector('.is-dragging .drag-time'),
      ).not.toBeNull();
      expect(parseFloat(blocks()[0].style.top)).toBeCloseTo((11 / 24) * 100, 2);
    });

    it('resizes by the bottom edge with a resize cursor', async () => {
      const edge = blocks()[0].querySelector('.edge-bottom') as HTMLElement;
      expect(getComputedStyle(edge).cursor).toBe('ns-resize');

      pointer(edge, 'pointerdown', point(1, 10.5));
      pointer(document, 'pointermove', point(1, 11.6));
      pointer(document, 'pointerup', point(1, 11.6));
      await flush();

      expect(timeEntryService.updateEntry).toHaveBeenCalledOnceWith(
        't1',
        'e1',
        at('2026-10-13', '09:00'),
        at('2026-10-13', '11:30'),
      );
    });

    it('resizes by the top edge and keeps the minimum duration', async () => {
      const edge = blocks()[0].querySelector('.edge-top') as HTMLElement;

      pointer(edge, 'pointerdown', point(1, 9));
      pointer(document, 'pointermove', point(1, 13));
      pointer(document, 'pointerup', point(1, 13));
      await flush();

      expect(timeEntryService.updateEntry).toHaveBeenCalledOnceWith(
        't1',
        'e1',
        at('2026-10-13', '10:15'),
        at('2026-10-13', '10:30'),
      );
    });

    it('returns the entry to its place and shows an error when saving fails', async () => {
      timeEntryService.updateEntry.and.rejectWith(new Error('nope'));

      pointer(blocks()[0], 'pointerdown', point(1, 9.5));
      pointer(document, 'pointermove', point(1, 12.5));
      pointer(document, 'pointerup', point(1, 12.5));
      await flush();

      expect(snackService.open).toHaveBeenCalledWith({
        type: 'ERROR',
        msg: T.F.TIME_ENTRIES.ERR_SAVE,
      });
      expect(panelService.entryChangedCount()).toBe(0);
      expect(fixture.componentInstance.drag()).toBeNull();
      expect(blocks()[0].style.top).toBe(`${(9 / 24) * 100}%`);
    });

    it('cancels with Esc and saves nothing', async () => {
      pointer(blocks()[0], 'pointerdown', point(1, 9.5));
      pointer(document, 'pointermove', point(1, 12.5));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();

      expect(fixture.componentInstance.drag()).toBeNull();
      expect(blocks()[0].style.top).toBe(`${(9 / 24) * 100}%`);

      pointer(document, 'pointerup', point(1, 12.5));
      blocks()[0].click();
      await flush();

      expect(timeEntryService.updateEntry).not.toHaveBeenCalled();
      expect(panelService.open).not.toHaveBeenCalled();
    });

    it('keeps a short click a click: no drag, the panel opens', async () => {
      const [x, y] = point(1, 9.5);
      pointer(blocks()[0], 'pointerdown', [x, y]);
      pointer(document, 'pointermove', [x + 2, y + 1]);
      pointer(document, 'pointerup', [x + 2, y + 1]);
      blocks()[0].click();
      await flush();

      expect(fixture.componentInstance.drag()).toBeNull();
      expect(timeEntryService.updateEntry).not.toHaveBeenCalled();
      expect(panelService.open).toHaveBeenCalledWith({ taskId: 't1', entryId: 'e1' });
    });

    it('ignores a right-button press', () => {
      blocks()[0].dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, button: 2, pointerId: 1 }),
      );
      pointer(document, 'pointermove', point(1, 12.5));

      expect(fixture.componentInstance.drag()).toBeNull();
    });

    describe('running entry', () => {
      beforeEach(() => {
        openSession.set({
          taskId: 't1',
          start: at('2026-10-14', '08:00'),
          lastSeen: at('2026-10-14', '10:00'),
        });
        fixture.detectChanges();
      });

      const running = (): HTMLElement =>
        fixture.nativeElement.querySelector('.block.is-running');

      it('has a top edge but no bottom edge', () => {
        expect(running().querySelector('.edge-top')).not.toBeNull();
        expect(running().querySelector('.edge-bottom')).toBeNull();
      });

      it('moves only its start', async () => {
        pointer(running(), 'pointerdown', point(2, 8.5));
        pointer(document, 'pointermove', point(2, 7.5));
        pointer(document, 'pointerup', point(2, 7.5));
        await flush();

        expect(setOpenSessionStart).toHaveBeenCalledOnceWith(at('2026-10-14', '07:00'));
        expect(timeEntryService.updateEntry).not.toHaveBeenCalled();
      });
    });
  });
});

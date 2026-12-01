import { Component, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { MatDialog } from '@angular/material/dialog';
import { provideMockStore } from '@ngrx/store/testing';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { TimeEntriesPageComponent } from './time-entries-page.component';
import { DialogExportPreviewComponent } from '../../features/time-entries/dialog-export-preview/dialog-export-preview.component';
import { DialogExportRangeComponent } from '../../features/time-entries/dialog-export-range/dialog-export-range.component';
import { TimeEntriesWeekComponent } from '../../features/time-entries/time-entries-week/time-entries-week.component';
import {
  TimeEntryRow,
  TimeEntryService,
} from '../../features/time-entries/time-entry.service';
import { TimeEntryRecorderService } from '../../features/time-entries/time-entry-recorder.service';
import {
  TimeEntryPanelService,
  TimeEntryPanelTarget,
} from '../../features/time-entries/time-entry-panel.service';
import { TimeEntryMoveComponent } from '../../features/time-entries/time-entry-move/time-entry-move.component';
import { By } from '@angular/platform-browser';
import {
  selectAllTasks,
  selectTaskEntities,
} from '../../features/tasks/store/task.selectors';
import { selectAllTagsWithoutMyDay } from '../../features/tag/store/tag.reducer';
import { DEFAULT_TASK, Task } from '../../features/tasks/task.model';
import { TaskService } from '../../features/tasks/task.service';
import { DateService } from '../../core/date/date.service';
import { SnackService } from '../../core/snack/snack.service';
import { DataInitStateService } from '../../core/data-init/data-init-state.service';
import { LS } from '../../core/persistence/storage-keys.const';
import { T } from '../../t.const';

@Component({
  selector: 'time-entries-week',
  template: '<div class="week-stub"></div>',
  standalone: true,
})
class WeekStubComponent {
  weekStart = input<string>();
  rows = input<TimeEntryRow[]>();
  deleteEntry = output<TimeEntryRow>();
}

describe('TimeEntriesPageComponent', () => {
  let fixture: ComponentFixture<TimeEntriesPageComponent>;
  let component: TimeEntriesPageComponent;
  let timeEntryService: jasmine.SpyObj<TimeEntryService>;
  let snackService: jasmine.SpyObj<SnackService>;
  let panelService: {
    entryChangedCount: ReturnType<typeof signal<number>>;
    target: ReturnType<typeof signal<TimeEntryPanelTarget | null>>;
    close: jasmine.Spy;
    open: jasmine.Spy;
  };

  const task: Task = {
    ...DEFAULT_TASK,
    id: 't1',
    title: 'Write report',
    projectId: '',
  };
  const task2: Task = { ...task, id: 't2', title: 'Review report' };

  // the page loads with plain promises, which zoneless whenStable() does not track
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 3; i++) {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    }
  };

  const createComponent = async (view: 'list' | 'week'): Promise<void> => {
    localStorage.setItem(LS.TIME_ENTRIES_VIEW, view);
    fixture = TestBed.createComponent(TimeEntriesPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
  };

  const form = (): HTMLFormElement | null =>
    fixture.nativeElement.querySelector('form.add-form');

  const submitForm = async (): Promise<void> => {
    form()!.dispatchEvent(new Event('submit'));
    await settle();
  };

  beforeEach(() => {
    timeEntryService = jasmine.createSpyObj<TimeEntryService>('TimeEntryService', [
      'getEntriesBetween',
      'getTrackedTotal',
      'getUsedFieldValues',
      'addEntry',
      'updateEntry',
      'deleteEntry',
      'getExportTable',
      'createXlsxExport',
    ]);
    timeEntryService.updateEntry.and.resolveTo();
    timeEntryService.deleteEntry.and.resolveTo();
    panelService = {
      entryChangedCount: signal(0),
      target: signal<TimeEntryPanelTarget | null>(null),
      close: jasmine.createSpy('close'),
      open: jasmine.createSpy('open'),
    };
    timeEntryService.getExportTable.and.resolveTo({
      sheetName: 'Time entries',
      columns: [{ id: 'date', header: 'Date', width: 12 }],
      rows: [],
    });
    timeEntryService.getTrackedTotal.and.resolveTo(0);
    timeEntryService.getEntriesBetween.and.resolveTo([]);
    timeEntryService.getUsedFieldValues.and.resolveTo({});
    timeEntryService.addEntry.and.resolveTo();
    snackService = jasmine.createSpyObj<SnackService>('SnackService', ['open']);

    TestBed.configureTestingModule({
      imports: [
        TimeEntriesPageComponent,
        NoopAnimationsModule,
        TranslateModule.forRoot(),
      ],
      providers: [
        provideMockStore({
          selectors: [
            { selector: selectAllTasks, value: [task, task2] },
            {
              selector: selectTaskEntities,
              value: { [task.id]: task, [task2.id]: task2 },
            },
            { selector: selectAllTagsWithoutMyDay, value: [] },
          ],
        }),
        { provide: TimeEntryService, useValue: timeEntryService },
        { provide: SnackService, useValue: snackService },
        {
          provide: TimeEntryRecorderService,
          useValue: { openSession: signal(null), setOpenSessionFields: () => {} },
        },
        { provide: TimeEntryPanelService, useValue: panelService },
        { provide: TaskService, useValue: jasmine.createSpyObj('TaskService', ['add']) },
        {
          provide: DateService,
          useValue: {
            todayStr: () => '2026-10-14',
            getStartOfNextDayDiffMs: () => 0,
          },
        },
        {
          provide: DataInitStateService,
          useValue: { isAllDataLoadedInitially$: of(true) },
        },
        { provide: MatDialog, useValue: jasmine.createSpyObj('MatDialog', ['open']) },
      ],
    });
    TestBed.overrideComponent(TimeEntriesPageComponent, {
      remove: { imports: [TimeEntriesWeekComponent] },
      add: { imports: [WeekStubComponent] },
    });
  });

  beforeEach(() => localStorage.removeItem(LS.TIME_ENTRIES_EXPORT_COLUMNS));

  afterEach(() => {
    localStorage.removeItem(LS.TIME_ENTRIES_VIEW);
    localStorage.removeItem(LS.TIME_ENTRIES_EXPORT_COLUMNS);
  });

  it('has no column settings button or panel (columns are chosen in the preview)', async () => {
    await createComponent('list');

    expect(fixture.nativeElement.querySelector('button.export-settings-btn')).toBeNull();
    expect(fixture.nativeElement.querySelector('.export-settings')).toBeNull();
    expect(fixture.nativeElement.querySelector('.export-column')).toBeNull();
  });

  it('shows the add form and the week in the week view', async () => {
    await createComponent('week');

    expect(form()).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="task"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="start"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('input[name="end"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('button[type="submit"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('datalist')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.week-stub')).not.toBeNull();
    expect(timeEntryService.getUsedFieldValues).toHaveBeenCalled();
  });

  it('still shows the add form in the list view', async () => {
    await createComponent('list');

    expect(form()).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.week-stub')).toBeNull();
    expect(fixture.nativeElement.querySelector('datalist')).not.toBeNull();
  });

  it('adds the entry for the selected day and reloads the week', async () => {
    await createComponent('week');
    timeEntryService.getEntriesBetween.calls.reset();
    const newRow = {
      task,
      entry: { id: 'e1', start: 1, end: 2 },
      isArchived: false,
    } as TimeEntryRow;
    timeEntryService.getEntriesBetween.and.resolveTo([newRow]);

    component.onTaskQueryChange('Write report');
    component.selectTask(task);
    component.newStart.set('09:00');
    component.newEnd.set('10:00');
    await submitForm();

    expect(timeEntryService.addEntry).toHaveBeenCalledTimes(1);
    const [taskId, start, end] = timeEntryService.addEntry.calls.mostRecent().args;
    expect(taskId).toBe('t1');
    expect(end - start).toBe(60 * 60 * 1000);
    expect(new Date(start).getHours()).toBe(9);
    expect(new Date(start).getDate()).toBe(14);
    expect(timeEntryService.getEntriesBetween).toHaveBeenCalled();
    expect(component.weekData()?.rows).toEqual([newRow]);
    expect(component.newTaskQuery()).toBe('');
  });

  describe('delete from the week view', () => {
    const row = {
      task,
      entry: { id: 'e1', start: 1, end: 2 },
      isArchived: false,
    } as TimeEntryRow;

    const requestDelete = async (confirmed: boolean): Promise<void> => {
      const dialog = TestBed.inject(MatDialog) as jasmine.SpyObj<MatDialog>;
      dialog.open.and.returnValue({ afterClosed: () => of(confirmed) } as any);
      timeEntryService.getEntriesBetween.and.resolveTo([row]);
      await createComponent('week');
      timeEntryService.getEntriesBetween.calls.reset();
      timeEntryService.getEntriesBetween.and.resolveTo([]);

      fixture.debugElement
        .query(By.directive(WeekStubComponent))
        .componentInstance.deleteEntry.emit(row);
      await settle();
    };

    it('deletes the entry after confirming and reloads the week', async () => {
      await requestDelete(true);

      expect(timeEntryService.deleteEntry).toHaveBeenCalledOnceWith('t1', 'e1');
      expect(timeEntryService.getEntriesBetween).toHaveBeenCalled();
      expect(component.weekData()?.rows).toEqual([]);
    });

    it('deletes nothing when the dialog is cancelled', async () => {
      await requestDelete(false);

      expect(timeEntryService.deleteEntry).not.toHaveBeenCalled();
      expect(timeEntryService.getEntriesBetween).not.toHaveBeenCalled();
    });
  });

  describe('list view with an entry', () => {
    const START = new Date(2026, 9, 14, 9, 0).getTime();
    const END = new Date(2026, 9, 14, 9, 10).getTime();
    const entryRow = (forTask: Task): TimeEntryRow =>
      ({
        task: forTask,
        entry: { id: `e-${forTask.id}`, start: START, end: END },
        isArchived: false,
      }) as TimeEntryRow;

    const taskTitles = (): string[] =>
      Array.from(
        fixture.nativeElement.querySelectorAll('.entry-row:not(.header) .task-title'),
      ).map((el) => (el as HTMLElement).textContent!.trim());

    const moveComponent = (): TimeEntryMoveComponent =>
      fixture.debugElement.query(By.directive(TimeEntryMoveComponent)).componentInstance;

    const showEntryOf = (forTask: Task): void => {
      timeEntryService.getEntriesBetween.and.resolveTo([entryRow(forTask)]);
    };

    beforeEach(() => {
      showEntryOf(task);
    });

    it('has no convert button any more', async () => {
      await createComponent('list');

      expect(fixture.nativeElement.querySelector('.convert-btn')).toBeNull();
      expect(
        Array.from(fixture.nativeElement.querySelectorAll('mat-icon')).some(
          (icon) => (icon as HTMLElement).textContent?.trim() === 'history',
        ),
      ).toBe(false);
    });

    const entryRowEl = (): HTMLElement =>
      fixture.nativeElement.querySelector('.day-groups .entry-row:not(.header)');

    const menuItems = (): HTMLButtonElement[] =>
      Array.from(document.querySelectorAll('.mat-mdc-menu-panel button[mat-menu-item]'));

    const rightClick = async (el: HTMLElement): Promise<MouseEvent> => {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 60,
      });
      el.dispatchEvent(event);
      await settle();
      return event;
    };

    afterEach(() => {
      document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove());
    });

    it('has no move, note or delete buttons in the list rows', async () => {
      await createComponent('list');

      expect(taskTitles()).toEqual(['Write report']);
      const row = entryRowEl();
      expect(row.querySelector('button.move-btn')).toBeNull();
      expect(row.querySelector('button')).toBeNull();
      expect(row.querySelector('.actions-cell')).toBeNull();
    });

    it('opens the move search on a double-click on the task text', async () => {
      await createComponent('list');

      const title = entryRowEl().querySelector('.task-title') as HTMLElement;
      title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      await settle();

      expect(moveComponent().isMoving()).toBe(true);
      expect(entryRowEl().querySelector('input.move-input')).not.toBeNull();
    });

    it('opens a menu with Note and Delete on right-click instead of the browser menu', async () => {
      await createComponent('list');

      const event = await rightClick(entryRowEl());

      expect(event.defaultPrevented).toBe(true);
      expect(menuItems().map((b) => b.textContent!.trim())).toEqual([
        jasmine.stringContaining(T.F.TIME_ENTRIES.NOTE),
        jasmine.stringContaining(T.F.TIME_ENTRIES.DELETE),
      ]);
    });

    it('opens the note of the entry from the row menu', async () => {
      await createComponent('list');
      await rightClick(entryRowEl());

      document.querySelector<HTMLButtonElement>('.row-menu-note')!.click();
      await settle();

      expect(panelService.open).toHaveBeenCalledOnceWith({
        taskId: 't1',
        entryId: 'e-t1',
      });
    });

    it('deletes the entry from the row menu after confirming', async () => {
      const dialog = TestBed.inject(MatDialog) as jasmine.SpyObj<MatDialog>;
      dialog.open.and.returnValue({ afterClosed: () => of(true) } as any);
      await createComponent('list');
      await rightClick(entryRowEl());

      document.querySelector<HTMLButtonElement>('.row-menu-delete')!.click();
      await settle();

      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(timeEntryService.deleteEntry).toHaveBeenCalledOnceWith('t1', 'e-t1');
    });

    it('offers only Note for the running entry', async () => {
      (TestBed.inject(TimeEntryRecorderService) as any).openSession.set({
        taskId: 't1',
        start: START,
        lastSeen: START + 60_000,
      });
      await createComponent('list');

      const runningRow = fixture.nativeElement.querySelector(
        '.entry-row.is-running',
      ) as HTMLElement;
      expect(runningRow.querySelector('button')).toBeNull();
      const event = await rightClick(runningRow);

      expect(event.defaultPrevented).toBe(true);
      expect(menuItems().length).toBe(1);
      menuItems()[0].click();
      expect(panelService.open).toHaveBeenCalledOnceWith({ isRunning: true });
    });

    it('moves the entry from the list and shows it under the new task', async () => {
      await createComponent('list');
      timeEntryService.getEntriesBetween.calls.reset();
      showEntryOf(task2);

      await moveComponent().selectTask('t2');
      await settle();

      expect(timeEntryService.updateEntry).toHaveBeenCalledOnceWith(
        't1',
        'e-t1',
        START,
        END,
        't2',
      );
      expect(timeEntryService.getEntriesBetween).toHaveBeenCalled();
      expect(taskTitles()).toEqual(['Review report']);
    });

    it('closes the note drawer of an entry moved from the list', async () => {
      await createComponent('list');
      panelService.target.set({ taskId: 't1', entryId: 'e-t1' });

      await moveComponent().selectTask('t2');
      await settle();

      expect(panelService.close).toHaveBeenCalled();
    });

    it('reloads the list after the entry was moved from the drawer', async () => {
      await createComponent('list');
      expect(taskTitles()).toEqual(['Write report']);
      showEntryOf(task2);

      // the drawer moved the entry and reports the change
      panelService.entryChangedCount.update((n) => n + 1);
      await settle();

      expect(taskTitles()).toEqual(['Review report']);
    });
  });

  describe('list view date range and day groups', () => {
    const at = (d: number, h: number, m: number): number =>
      new Date(2026, 9, d, h, m).getTime();
    const rowOf = (id: string, start: number, end: number): TimeEntryRow =>
      ({ task, entry: { id, start, end }, isArchived: false }) as TimeEntryRow;
    const text = (selector: string): string[] =>
      Array.from(fixture.nativeElement.querySelectorAll(selector)).map((el) =>
        (el as HTMLElement).textContent!.replace(/\s+/g, ' ').trim(),
      );
    const groupKeys = (): string[] =>
      Array.from(fixture.nativeElement.querySelectorAll('.day-group')).map(
        (el) => (el as HTMLElement).getAttribute('data-group')!,
      );

    beforeEach(() => {
      timeEntryService.getEntriesBetween.and.resolveTo([
        // 10 min -> 0.25 h
        rowOf('a', at(14, 9, 0), at(14, 9, 10)),
        // crosses midnight: 20 min on the 14th, 16 min on the 15th
        rowOf('b', at(14, 23, 40), at(15, 0, 16)),
      ]);
      timeEntryService.getTrackedTotal.and.resolveTo(0);
    });

    it('loads the selected day by default', async () => {
      await createComponent('list');

      expect(component.rangeTo()).toBe('2026-10-14');
      expect(timeEntryService.getEntriesBetween).toHaveBeenCalledWith(
        at(14, 0, 0),
        at(15, 0, 0),
      );
      expect(timeEntryService.getTrackedTotal).toHaveBeenCalledWith(
        '2026-10-14',
        '2026-10-14',
      );
      expect(groupKeys()).toEqual(['2026-10-14']);
      // only the part of the crossing entry inside the range counts
      expect(text('.summary .duration-hours')).toEqual([
        'F.TIME_ENTRIES.DURATION_H: 0.75',
      ]);
    });

    it('shows one open group per day of the range with its rounded hours', async () => {
      await createComponent('list');
      component.setRangeTo('2026-10-16');
      await settle();

      expect(timeEntryService.getEntriesBetween).toHaveBeenCalledWith(
        at(14, 0, 0),
        at(17, 0, 0),
      );
      expect(groupKeys()).toEqual(['2026-10-14', '2026-10-15']);
      expect(text('.day-group .group-duration')).toEqual([
        'F.TIME_ENTRIES.DURATION_H: 0.75',
        'F.TIME_ENTRIES.DURATION_H: 0.5',
      ]);
      expect(text('.summary .duration-hours')).toEqual([
        'F.TIME_ENTRIES.DURATION_H: 1.25',
      ]);
      expect(
        fixture.nativeElement.querySelectorAll('.day-group.mat-expanded').length,
      ).toBe(2);
      expect(text('.day-group .group-label')).toEqual(['2026-10-14', '2026-10-15']);
    });

    it('closes and opens a group by its header', async () => {
      await createComponent('list');
      const header = (): HTMLElement =>
        fixture.nativeElement.querySelector('.day-group mat-expansion-panel-header');

      header().click();
      await settle();
      expect(fixture.nativeElement.querySelector('.day-group.mat-expanded')).toBeNull();

      header().click();
      await settle();
      expect(
        fixture.nativeElement.querySelector('.day-group.mat-expanded'),
      ).not.toBeNull();
    });

    it('rejects a start after the end and an end before the start', async () => {
      await createComponent('list');
      component.setRangeTo('2026-10-16');

      component.setRangeFrom('2026-10-17');
      component.setRangeTo('2026-10-13');

      expect(component.day()).toBe('2026-10-14');
      expect(component.rangeTo()).toBe('2026-10-16');
      expect(snackService.open).toHaveBeenCalledTimes(2);
    });

    it('moves the whole range with the arrows and resets it with today', async () => {
      await createComponent('list');
      component.setRangeTo('2026-10-16');

      component.shiftPeriod(1);
      expect([component.day(), component.rangeTo()]).toEqual([
        '2026-10-15',
        '2026-10-17',
      ]);

      component.goToToday();
      expect([component.day(), component.rangeTo()]).toEqual([
        '2026-10-14',
        '2026-10-14',
      ]);
    });

    it('shows the range inputs only in the list view', async () => {
      await createComponent('list');
      expect(fixture.nativeElement.querySelector('input.range-from')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('input.range-to')).not.toBeNull();

      component.setView('week');
      await settle();
      expect(fixture.nativeElement.querySelector('input.range-from')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('.day-nav input[type="date"]'),
      ).not.toBeNull();
    });
  });

  describe('export', () => {
    type DialogArgs = [unknown, { data: any; maxWidth?: string; maxHeight?: string }];

    /** The range dialog closes with `range` (undefined = cancelled). */
    const exportWithRange = async (
      range: { from: string; to: string } | undefined,
    ): Promise<jasmine.SpyObj<MatDialog>> => {
      const dialog = TestBed.inject(MatDialog) as jasmine.SpyObj<MatDialog>;
      dialog.open.and.callFake(((type: unknown) =>
        type === DialogExportRangeComponent
          ? { afterClosed: () => of(range) }
          : { afterClosed: () => of(undefined) }) as any);
      await createComponent('list');
      fixture.nativeElement.querySelector('button.export-btn').click();
      await settle();
      return dialog;
    };

    it('shows only the export button in the export bar, no date inputs', async () => {
      await createComponent('list');
      const bar: HTMLElement = fixture.nativeElement.querySelector('.export-bar');

      expect(bar.querySelector('input')).toBeNull();
      expect(bar.querySelectorAll('button').length).toBe(1);
      expect(bar.querySelector('button.export-btn')).not.toBeNull();
    });

    it('opens the range dialog with the current month up to today', async () => {
      const dialog = await exportWithRange(undefined);

      const [componentType, config] = dialog.open.calls.first().args as DialogArgs;
      expect(componentType).toBe(DialogExportRangeComponent);
      expect(config.data).toEqual({ from: '2026-10-01', to: '2026-10-14' });
      expect(config.maxWidth).toBe('100vw');
      expect(config.maxHeight).toBe('90vh');
    });

    it('opens the export preview for the confirmed range and downloads nothing', async () => {
      const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click');
      const dialog = await exportWithRange({ from: '2026-10-01', to: '2026-10-31' });

      expect(timeEntryService.getExportTable).toHaveBeenCalledOnceWith(
        '2026-10-01',
        '2026-10-31',
      );
      expect(dialog.open).toHaveBeenCalledTimes(2);
      const [componentType, config] = dialog.open.calls.mostRecent().args as DialogArgs;
      expect(componentType).toBe(DialogExportPreviewComponent);
      // the preview may use nearly the whole screen on phones
      expect(config.maxWidth).toBe('96vw');
      expect(config.data.from).toBe('2026-10-01');
      expect(config.data.to).toBe('2026-10-31');
      expect(timeEntryService.createXlsxExport).not.toHaveBeenCalled();
      expect(clickSpy).not.toHaveBeenCalled();
    });

    it('exports nothing when the range dialog is cancelled', async () => {
      const dialog = await exportWithRange(undefined);

      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(timeEntryService.getExportTable).not.toHaveBeenCalled();
      expect(snackService.open).not.toHaveBeenCalled();
    });

    it('shows an error and opens no preview for an invalid range', async () => {
      const dialog = await exportWithRange({ from: '2026-10-31', to: '2026-10-01' });

      expect(snackService.open).toHaveBeenCalledWith(
        jasmine.objectContaining({
          type: 'ERROR',
          msg: T.F.TIME_ENTRIES.ERR_EXPORT_RANGE,
        }),
      );
      // only the range dialog, no preview
      expect(dialog.open).toHaveBeenCalledTimes(1);
      expect(timeEntryService.getExportTable).not.toHaveBeenCalled();
    });
  });

  it('shows an error and does not add without a task', async () => {
    await createComponent('week');
    component.newStart.set('09:00');
    component.newEnd.set('10:00');
    await submitForm();

    expect(timeEntryService.addEntry).not.toHaveBeenCalled();
    expect(snackService.open).toHaveBeenCalledWith(
      jasmine.objectContaining({ type: 'ERROR', msg: T.F.TIME_ENTRIES.ERR_NO_TASK }),
    );
  });

  it('shows an error and does not add without times', async () => {
    await createComponent('week');
    component.onTaskQueryChange('Write report');
    component.selectTask(task);
    await submitForm();

    expect(timeEntryService.addEntry).not.toHaveBeenCalled();
    expect(snackService.open).toHaveBeenCalledWith(
      jasmine.objectContaining({
        type: 'ERROR',
        msg: T.F.TIME_ENTRIES.ERR_INVALID_RANGE,
      }),
    );
  });
});

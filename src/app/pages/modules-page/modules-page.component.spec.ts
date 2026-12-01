import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal, WritableSignal } from '@angular/core';
import { Store } from '@ngrx/store';
import { of, Subject } from 'rxjs';
import {
  selectAllTasks,
  selectAllTasksInActiveProjects,
} from '../../features/tasks/store/task.selectors';
import { Task } from '../../features/tasks/task.model';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ModulesPageComponent } from './modules-page.component';
import { ModuleHasTasksError, ModuleService } from '../../features/module/module.service';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import {
  DialogEditModuleComponent,
  DialogEditModuleData,
} from '../../features/module/dialog-edit-module/dialog-edit-module.component';
import {
  DialogModuleTasksComponent,
  DialogModuleTasksData,
} from '../../features/module/dialog-module-tasks/dialog-module-tasks.component';
import { SnackService } from '../../core/snack/snack.service';
import { T } from '../../t.const';
import { GENERAL_MODULE, GENERAL_MODULE_ID } from '../../features/module/module.const';
import { Module } from '../../features/module/module.model';

describe('ModulesPageComponent', () => {
  let fixture: ComponentFixture<ModulesPageComponent>;
  let el: HTMLElement;
  let serviceSpy: jasmine.SpyObj<ModuleService>;
  let snackSpy: jasmine.SpyObj<SnackService>;
  let dialogSpy: jasmine.SpyObj<MatDialog>;

  let modules: WritableSignal<Module[]>;
  let tasks: WritableSignal<Partial<Task>[]>;
  let selectorsUsed: unknown[];

  beforeEach(async () => {
    serviceSpy = jasmine.createSpyObj<ModuleService>('ModuleService', [
      'add',
      'update',
      'delete',
    ]);
    modules = signal<Module[]>([
      GENERAL_MODULE,
      { id: 'm1', name: 'One', description: 'Desc one', iconUrl: 'https://x.test/a.png' },
    ]);
    (serviceSpy as any).modules = modules.asReadonly();
    tasks = signal<Partial<Task>[]>([
      { id: 't1', title: 'Task 1', moduleIds: ['m1'] },
      { id: 't2', title: 'Task 2', moduleIds: ['m1', GENERAL_MODULE_ID] },
      { id: 't3', title: 'Task 3' },
    ]);
    selectorsUsed = [];
    const storeStub = {
      selectSignal: (selector: unknown) => {
        selectorsUsed.push(selector);
        return tasks.asReadonly();
      },
      select: () => of([]),
      dispatch: () => undefined,
    };

    snackSpy = jasmine.createSpyObj<SnackService>('SnackService', ['open']);
    dialogSpy = jasmine.createSpyObj<MatDialog>('MatDialog', ['open']);
    dialogSpy.open.and.returnValue({ afterClosed: () => of(true) } as any);

    await TestBed.configureTestingModule({
      imports: [ModulesPageComponent, TranslateModule.forRoot(), NoopAnimationsModule],
      providers: [
        { provide: MatDialog, useValue: dialogSpy },
        { provide: ModuleService, useValue: serviceSpy },
        { provide: Store, useValue: storeStub },
        { provide: SnackService, useValue: snackSpy },
      ],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { F: { MODULE: { TASK_COUNT: '{{count}} tasks' } } });
    translate.use('en');

    fixture = TestBed.createComponent(ModulesPageComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  });

  const cardOf = (id: string): HTMLElement =>
    el.querySelector(`[data-module-id="${id}"]`) as HTMLElement;

  const buttonsOf = (
    id: string,
  ): { edit: HTMLButtonElement | null; del: HTMLButtonElement | null } => ({
    edit: cardOf(id).querySelector('.module-edit-btn'),
    del: cardOf(id).querySelector('.module-delete-btn'),
  });

  it('renders a card grid instead of a list', () => {
    expect(el.querySelector('.module-grid')).toBeTruthy();
    expect(el.querySelector('ul.module-list')).toBeNull();
    expect(el.querySelectorAll('.module-card').length).toBe(2);
    expect(cardOf('m1').querySelector('.module-title')!.textContent).toContain('One');
    expect(cardOf('m1').querySelector('.module-desc')!.textContent).toContain('Desc one');
  });

  it('counts tasks per module, tasks without moduleIds count for GENERAL', () => {
    const cmp = fixture.componentInstance;
    expect(cmp.taskCount('m1')).toBe(2);
    expect(cmp.taskCount(GENERAL_MODULE_ID)).toBe(2);
  });

  it('counts several modules in one grouping, including a module with 0 tasks', () => {
    modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
    tasks.update((t) => [...t, { id: 't4', title: 'Task 4', moduleIds: ['m1'] }]);
    fixture.detectChanges();
    const cmp = fixture.componentInstance;
    expect(cmp.taskCount('m1')).toBe(3);
    expect(cmp.taskCount(GENERAL_MODULE_ID)).toBe(2);
    expect(cmp.taskCount('m2')).toBe(0);
    expect(cmp.taskCount('unknown')).toBe(0);
  });

  it('renders the task count only for modules with tasks', () => {
    modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
    fixture.detectChanges();
    const countText = (id: string): string | undefined =>
      cardOf(id).querySelector('.module-task-count')?.textContent?.trim();
    expect(countText('m1')).toBe('2 tasks');
    expect(countText(GENERAL_MODULE_ID)).toBe('2 tasks');
    expect(cardOf('m2').querySelector('.module-task-count')).toBeNull();
  });

  it('removes the count element when the last task of a module is gone', () => {
    tasks.set([{ id: 't3', title: 'Task 3' }]);
    fixture.detectChanges();
    expect(cardOf('m1').querySelector('.module-task-count')).toBeNull();
    expect(cardOf(GENERAL_MODULE_ID).querySelector('.module-task-count')).toBeTruthy();
  });

  describe('unused badge', () => {
    const badge = (id: string): Element | null =>
      cardOf(id).querySelector('.module-unused-badge');

    it('shows the badge for a module without tasks and not for linked modules', () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      fixture.detectChanges();
      expect(badge('m2')).toBeTruthy();
      expect(badge('m2')!.textContent!.trim()).toBe('F.MODULE.UNUSED_BADGE');
      expect(badge('m1')).toBeNull();
      expect(badge(GENERAL_MODULE_ID)).toBeNull();
    });

    it('shows the badge once the last task is removed', () => {
      expect(badge('m1')).toBeNull();
      tasks.set([{ id: 't3', title: 'Task 3' }]);
      fixture.detectChanges();
      expect(badge('m1')).toBeTruthy();
    });

    it('moves the badge when the last task moves to another module', () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      tasks.set([
        { id: 't1', title: 'Task 1', moduleIds: ['m1'] },
        { id: 't3', title: 'T3' },
      ]);
      fixture.detectChanges();
      expect(badge('m1')).toBeNull();
      expect(badge('m2')).toBeTruthy();

      tasks.set([
        { id: 't1', title: 'Task 1', moduleIds: ['m2'] },
        { id: 't3', title: 'T3' },
      ]);
      fixture.detectChanges();
      expect(badge('m1')).toBeTruthy();
      expect(badge('m2')).toBeNull();
    });
  });

  it('reads tasks from the active-projects selector (excludes archived projects)', () => {
    expect(selectorsUsed).toContain(selectAllTasksInActiveProjects);
    expect(selectorsUsed).not.toContain(selectAllTasks);
  });

  it('hides edit and delete for GENERAL and shows the system badge', () => {
    const general = buttonsOf(GENERAL_MODULE_ID);
    expect(general.edit).toBeNull();
    expect(general.del).toBeNull();
    expect(cardOf(GENERAL_MODULE_ID).querySelector('.module-system-badge')).toBeTruthy();
    const other = buttonsOf('m1');
    expect(other.edit).toBeTruthy();
    expect(other.del).toBeTruthy();
    expect(cardOf('m1').querySelector('.module-system-badge')).toBeNull();
  });

  it('falls back to an icon when the image fails or is missing', () => {
    expect(cardOf(GENERAL_MODULE_ID).querySelector('.module-icon-fallback')).toBeTruthy();
    const img = cardOf('m1').querySelector('img.module-icon') as HTMLImageElement;
    expect(img).toBeTruthy();
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(cardOf('m1').querySelector('img.module-icon')).toBeNull();
    expect(cardOf('m1').querySelector('.module-icon-fallback')).toBeTruthy();
  });

  it('shows the create hint only when GENERAL is the only module', () => {
    expect(el.querySelector('.module-create-hint')).toBeNull();
    modules.set([GENERAL_MODULE]);
    fixture.detectChanges();
    expect(el.querySelector('.module-create-hint')).toBeTruthy();
  });

  it('wraps the content in the centered component-wrapper like time entries', () => {
    expect(el.querySelector('.page-wrapper > section.component-wrapper')).toBeTruthy();
    expect(el.querySelector('.component-wrapper h1.page-title')).toBeTruthy();
    expect(el.querySelector('.component-wrapper .module-grid')).toBeTruthy();
  });

  describe('module tasks dialog', () => {
    type TasksDialogArgs = [unknown, MatDialogConfig<DialogModuleTasksData>];
    let afterClosed$: Subject<void>;

    beforeEach(() => {
      afterClosed$ = new Subject<void>();
      dialogSpy.open.and.returnValue({ afterClosed: () => afterClosed$ } as any);
    });

    it('opens the dialog with the module and its tasks on a card click', () => {
      cardOf('m1').click();
      fixture.detectChanges();

      expect(dialogSpy.open).toHaveBeenCalledTimes(1);
      const [type, config] = dialogSpy.open.calls.mostRecent().args as TasksDialogArgs;
      expect(type).toBe(DialogModuleTasksComponent);
      expect(config.data!.module).toBe(modules()[1]);
      expect(config.data!.tasks.map((t) => t.title)).toEqual(['Task 1', 'Task 2']);
      expect(config.maxWidth).toBe('100vw');
      expect(config.maxHeight).toBe('90vh');
    });

    it('passes an empty task list for a module without tasks', () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      fixture.detectChanges();
      cardOf('m2').click();
      const [, config] = dialogSpy.open.calls.mostRecent().args as TasksDialogArgs;
      expect(config.data!.tasks).toEqual([]);
    });

    it('renders no task list on the page itself', () => {
      cardOf('m1').click();
      fixture.detectChanges();
      expect(el.querySelector('.module-task-item')).toBeNull();
      expect(el.querySelector('.module-tasks')).toBeNull();
    });

    it('highlights the card only while the dialog is open', async () => {
      cardOf('m1').click();
      fixture.detectChanges();
      expect(cardOf('m1').classList).toContain('selected');

      afterClosed$.next();
      afterClosed$.complete();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.componentInstance.selectedModuleId()).toBeNull();
      expect(cardOf('m1').classList).not.toContain('selected');
    });

    it('does not open the tasks dialog from the edit and delete buttons', () => {
      buttonsOf('m1').edit!.click();
      buttonsOf('m1').del!.click();
      const types = dialogSpy.open.calls.allArgs().map((args) => args[0]);
      expect(types).not.toContain(DialogModuleTasksComponent);
    });
  });

  describe('add and edit dialog', () => {
    type DialogArgs = [unknown, MatDialogConfig<DialogEditModuleData>];

    const closeDialogWith = (result: unknown): void => {
      dialogSpy.open.and.returnValue({ afterClosed: () => of(result) } as any);
    };

    const flush = async (): Promise<void> => {
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      fixture.detectChanges();
    };

    it('has no inline form on the page', () => {
      expect(el.querySelector('.module-form')).toBeNull();
      expect(el.querySelector('input')).toBeNull();
    });

    it('opens an empty dialog from the add button and adds the saved module', async () => {
      const result = { name: 'Docs', description: undefined, iconUrl: undefined };
      closeDialogWith(result);

      (el.querySelector('.add-module-btn') as HTMLButtonElement).click();
      await flush();

      expect(dialogSpy.open).toHaveBeenCalledTimes(1);
      const [type, config] = dialogSpy.open.calls.mostRecent().args as DialogArgs;
      expect(type).toBe(DialogEditModuleComponent);
      expect(config.data).toEqual({});
      expect(config.maxWidth).toBe('100vw');
      expect(config.maxHeight).toBe('90vh');
      expect(serviceSpy.add).toHaveBeenCalledOnceWith(result);
      expect(serviceSpy.update).not.toHaveBeenCalled();
    });

    it('opens the dialog filled from the edit button and updates the module', async () => {
      const result = {
        name: 'One v2',
        description: 'New desc',
        iconUrl: 'https://x.test/b.png',
      };
      closeDialogWith(result);

      buttonsOf('m1').edit!.click();
      await flush();

      const [type, config] = dialogSpy.open.calls.mostRecent().args as DialogArgs;
      expect(type).toBe(DialogEditModuleComponent);
      expect(config.data).toEqual({ module: modules()[1] });
      expect(serviceSpy.update).toHaveBeenCalledOnceWith('m1', result);
      expect(serviceSpy.add).not.toHaveBeenCalled();
      // the edit button does not select the card
      expect(fixture.componentInstance.selectedModuleId()).toBeNull();
    });

    it('changes nothing when the add dialog is cancelled or closed', async () => {
      closeDialogWith(undefined);
      await fixture.componentInstance.startAdd();
      expect(serviceSpy.add).not.toHaveBeenCalled();
      expect(serviceSpy.update).not.toHaveBeenCalled();
    });

    it('changes nothing when the edit dialog is cancelled or closed', async () => {
      closeDialogWith(undefined);
      await fixture.componentInstance.startEdit(modules()[1]);
      expect(serviceSpy.update).not.toHaveBeenCalled();
      expect(serviceSpy.add).not.toHaveBeenCalled();
    });

    it('does not open the dialog for GENERAL', async () => {
      closeDialogWith({ name: 'Hacked' });
      await fixture.componentInstance.startEdit(GENERAL_MODULE);
      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(serviceSpy.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('warns with the task count and does not delete a module with tasks', async () => {
      await fixture.componentInstance.remove(modules()[1]);
      expect(dialogSpy.open).not.toHaveBeenCalled();
      expect(serviceSpy.delete).not.toHaveBeenCalled();
      expect(snackSpy.open).toHaveBeenCalledWith(
        jasmine.objectContaining({
          type: 'ERROR',
          msg: T.F.MODULE.DELETE_HAS_TASKS,
          translateParams: { count: 2 },
        }),
      );
      expect(modules().length).toBe(2);
    });

    it('warns when the service reports linked tasks after confirmation', async () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      serviceSpy.delete.and.throwError(new ModuleHasTasksError('m2', 4));
      await fixture.componentInstance.remove(modules()[2]);
      expect(snackSpy.open).toHaveBeenCalledWith(
        jasmine.objectContaining({ translateParams: { count: 4 } }),
      );
    });

    it('opens the confirm dialog and deletes a module without tasks', async () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      await fixture.componentInstance.remove(modules()[2]);
      expect(dialogSpy.open).toHaveBeenCalledTimes(1);
      expect(serviceSpy.delete).toHaveBeenCalledWith('m2');
      expect(snackSpy.open).not.toHaveBeenCalled();
    });

    it('does not delete when the dialog is cancelled', async () => {
      modules.update((m) => [...m, { id: 'm2', name: 'Two' }]);
      dialogSpy.open.and.returnValue({ afterClosed: () => of(false) } as any);
      await fixture.componentInstance.remove(modules()[2]);
      expect(serviceSpy.delete).not.toHaveBeenCalled();
    });
  });
});

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TranslateModule } from '@ngx-translate/core';
import {
  DialogModuleTasksComponent,
  DialogModuleTasksData,
} from './dialog-module-tasks.component';

describe('DialogModuleTasksComponent', () => {
  let fixture: ComponentFixture<DialogModuleTasksComponent>;
  let el: HTMLElement;
  let dialogRefSpy: jasmine.SpyObj<MatDialogRef<DialogModuleTasksComponent>>;

  const setup = async (data: DialogModuleTasksData): Promise<void> => {
    dialogRefSpy = jasmine.createSpyObj('MatDialogRef', ['close']);
    await TestBed.configureTestingModule({
      imports: [
        DialogModuleTasksComponent,
        TranslateModule.forRoot(),
        NoopAnimationsModule,
      ],
      providers: [
        { provide: MatDialogRef, useValue: dialogRefSpy },
        { provide: MAT_DIALOG_DATA, useValue: data },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DialogModuleTasksComponent);
    el = fixture.nativeElement;
    fixture.detectChanges();
  };

  it('shows the module name as title and lists its tasks', async () => {
    await setup({
      module: { id: 'm1', name: 'One' },
      tasks: [
        { id: 't1', title: 'Task 1' },
        { id: 't2', title: 'Task 2' },
      ],
    });
    expect(el.querySelector('[mat-dialog-title]')!.textContent!.trim()).toBe('One');
    const items = Array.from(el.querySelectorAll('.module-task-item')).map((e) =>
      e.textContent!.trim(),
    );
    expect(items).toEqual(['Task 1', 'Task 2']);
    expect(el.querySelector('.module-no-tasks')).toBeNull();
  });

  it('shows the empty text for a module without tasks', async () => {
    await setup({ module: { id: 'm2', name: 'Two' }, tasks: [] });
    expect(el.querySelector('.module-task-item')).toBeNull();
    expect(el.querySelector('.module-no-tasks')!.textContent!.trim()).toBe(
      'F.MODULE.NO_TASKS',
    );
  });

  it('closes the dialog from the close icon and the cancel button', async () => {
    await setup({ module: { id: 'm1', name: 'One' }, tasks: [] });
    const closeBtn = el.querySelector('.module-tasks-close-btn') as HTMLButtonElement;
    expect(closeBtn.getAttribute('aria-label')).toBe('F.MODULE.CANCEL');
    expect(closeBtn.textContent).toContain('close');
    closeBtn.click();
    expect(dialogRefSpy.close).toHaveBeenCalledTimes(1);

    (el.querySelector('.module-tasks-cancel-btn') as HTMLButtonElement).click();
    expect(dialogRefSpy.close).toHaveBeenCalledTimes(2);
  });
});

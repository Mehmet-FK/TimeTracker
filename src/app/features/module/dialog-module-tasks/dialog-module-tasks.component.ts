import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { T } from '../../../t.const';
import { Module } from '../module.model';
import { Task } from '../../tasks/task.model';

export interface DialogModuleTasksData {
  module: Module;
  /** Non-archived tasks of the module. */
  tasks: Pick<Task, 'id' | 'title'>[];
}

/** Read-only list of the tasks of one module. */
@Component({
  selector: 'dialog-module-tasks',
  templateUrl: './dialog-module-tasks.component.html',
  styleUrl: './dialog-module-tasks.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [MatDialogModule, MatButton, MatIconButton, MatIcon, TranslatePipe],
})
export class DialogModuleTasksComponent {
  readonly data = inject<DialogModuleTasksData>(MAT_DIALOG_DATA);
  readonly T = T;
}

import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

export interface ConfirmModalData {
  title: string;
  message: string;
  confirmLabel: string;
  optionLabel?: string;
}

export interface ConfirmModalResult {
  confirmed: boolean;
  option: boolean;
}

@Component({
  selector: 'app-confirm-modal',
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule],
  templateUrl: './confirm-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss'],
})
export class ConfirmModalComponent {
  readonly data = inject<ConfirmModalData>(MAT_DIALOG_DATA);
  readonly option = signal(false);
}

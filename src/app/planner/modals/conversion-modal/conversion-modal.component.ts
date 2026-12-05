import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { materialTierBorderColor } from '../../data/material-metadata';
import { Material } from '../../models/planner.model';
import { ConversionAction } from '../../services/material-conversion';
import { PlannerStore } from '../../services/planner-store';

export interface ConversionModalData {
  materialId: string;
  actions: ConversionAction[];
  materials: Map<string, Material>;
}

@Component({
  selector: 'app-conversion-modal',
  imports: [DecimalPipe, NgTemplateOutlet, MatButtonModule, MatDialogModule, MatIconModule, MatTooltipModule],
  templateUrl: './conversion-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss', './conversion-modal.component.scss'],
})
export class ConversionModalComponent {
  readonly data = inject<ConversionModalData>(MAT_DIALOG_DATA);
  readonly store = inject(PlannerStore);
  readonly completed = signal<ReadonlySet<number>>(new Set());
  readonly error = signal('');
  readonly unavailableIcons = signal(new Set<string>());
  readonly spriteSheets = signal(new Set<string>());

  icon(id: string): string | undefined {
    const url = this.data.materials.get(id)?.iconUrl;
    return url && !this.unavailableIcons().has(url) ? url : undefined;
  }

  tierColor(id: string): string | undefined {
    return materialTierBorderColor(this.data.materials.get(id));
  }

  recordSprite(url: string, image: HTMLImageElement): void {
    if (image.naturalWidth === 2048 && [512, 1024, 2048].includes(image.naturalHeight)) {
      this.spriteSheets.update((sheets) => new Set(sheets).add(url));
    }
  }

  markIconUnavailable(url: string): void {
    this.unavailableIcons.update((icons) => new Set(icons).add(url));
  }

  name(id: string): string {
    return this.data.materials.get(id)?.name ?? id;
  }

  disabledReason(index: number): string {
    const action = this.data.actions[index];
    const pending = action.dependsOn.filter((dependency) => !this.completed().has(dependency));
    if (pending.length) {
      return `Apply prerequisite step${pending.length === 1 ? '' : 's'} ${
        pending.map((dependency) => dependency + 1).join(', ')} first.`;
    }
    if ((this.store.inventory()[action.fromId] ?? 0) < action.fromAmount) {
      return `Not enough ${this.name(action.fromId)} in owned inventory.`;
    }
    return '';
  }

  apply(index: number): void {
    const reason = this.disabledReason(index);
    if (this.completed().has(index) || reason) {
      this.error.set(reason || 'This conversion has already been applied.');
      return;
    }
    try {
      this.store.applyMaterialConversion(this.data.actions[index]);
      this.completed.update((completed) => new Set([...completed, index]));
      this.error.set('');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }
}

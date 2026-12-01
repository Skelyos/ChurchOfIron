import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { isWeaponCompatible, WeaponDefinition, WeaponEntry } from '../../data/weapon-progression';
import { GAMES, GameId, WeaponInstance } from '../../models/planner.model';
import { CatalogService } from '../../services/catalog-service';
import { PlannerStore } from '../../services/planner-store';
import { WeaponCatalog } from '../../services/weapon-catalog';

export interface WeaponModalData {
  game?: GameId;
  characterType?: string;
  restrictCompatibility: boolean;
  showCompatibility?: boolean;
  instance?: WeaponInstance;
  allowSaved: boolean;
  selectionOnly?: boolean;
}

@Component({
  selector: 'app-weapon-modal',
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule,
    MatInputModule, MatSelectModule],
  templateUrl: './weapon-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss'],
})
export class WeaponModalComponent {
  readonly data = inject<WeaponModalData>(MAT_DIALOG_DATA);
  readonly store = inject(PlannerStore);
  readonly catalog = inject(WeaponCatalog);
  private readonly characterCatalog = inject(CatalogService);
  private readonly ref = inject(MatDialogRef<WeaponModalComponent>);
  private readonly destroyRef = inject(DestroyRef);
  readonly games = GAMES;
  readonly game = signal<GameId>(this.data.game ?? this.data.instance?.game ?? 'zzz');
  readonly search = signal('');
  readonly draft = signal<WeaponInstance | null>(null);
  readonly definition = signal<WeaponDefinition | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly matches = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.catalog.entries().filter((entry) =>
      entry.game === this.game() && this.canSelect(entry) && entry.name.toLowerCase().includes(query));
  });
  readonly saved = computed(() => this.store.weapons().filter((weapon) => weapon.game === this.game() &&
    this.catalog.entries().some((entry) => entry.id === weapon.entityId &&
      this.canSelect(entry) &&
      entry.name.toLowerCase().includes(this.search().trim().toLowerCase()))));
  readonly attached = computed(() => {
    const draft = this.draft();
    if (!draft) return [];
    return this.store.goals().filter((goal) => goal.weaponId === draft.id)
      .map((goal) => this.characterCatalog.entries().find((entry) => entry.id === goal.entityId)?.name ?? goal.entityId);
  });

  constructor() {
    if (this.data.instance) void this.selectSaved(this.data.instance);
  }

  compatibility(entry: WeaponEntry): string {
    if (!this.data.characterType || !entry.type) return 'Compatibility unknown';
    if (entry.type === this.data.characterType) return 'Compatible';
    return entry.game === 'zzz' ? 'Specialty differs' : 'Incompatible';
  }

  private canSelect(entry: WeaponEntry): boolean {
    if (entry.game !== this.game()) return false;
    if (!this.data.restrictCompatibility || (entry.game !== 'wuwa' && entry.game !== 'endfield')) return true;
    return !!this.data.characterType && !!entry.type && entry.type === this.data.characterType;
  }

  entryFor(instance: WeaponInstance): WeaponEntry | undefined {
    return this.catalog.entries().find((entry) => entry.id === instance.entityId);
  }

  async selectSaved(instance: WeaponInstance): Promise<void> {
    const entry = this.entryFor(instance);
    if (!entry) {
      this.error.set('Saved weapon data is unavailable. Reload the weapon catalog.');
      return;
    }
    if (!this.canSelect(entry)) {
      this.error.set('This weapon is not compatible with the selected character.');
      return;
    }
    await this.select(entry, instance);
  }

  async select(entry: WeaponEntry, existing?: WeaponInstance): Promise<void> {
    if (!this.canSelect(entry)) {
      this.error.set('This weapon is not compatible with the selected character.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const definition = await this.catalog.loadDefinition(entry);
      if (this.destroyRef.destroyed) return;
      this.definition.set(definition);
      const draft = existing ? structuredClone(existing) : {
        id: crypto.randomUUID(), entityId: entry.id, game: entry.game,
        currentLevel: definition.minimumLevel,
        targetLevel: definition.minimumLevel + definition.levelCosts.length,
        currentPromoted: false, targetPromoted: false,
      };
      if (this.data.selectionOnly) {
        this.ref.close(draft);
      } else {
        this.draft.set(draft);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(`Could not load ${entry.name}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  setLevel(field: 'currentLevel' | 'targetLevel', value: number): void {
    this.draft.update((draft) => draft ? {
      ...draft, [field]: value,
      [field === 'currentLevel' ? 'currentPromoted' : 'targetPromoted']: false,
    } : draft);
  }

  setPromoted(field: 'currentPromoted' | 'targetPromoted', value: boolean): void {
    this.draft.update((draft) => draft ? { ...draft, [field]: value } : draft);
  }

  atCap(level: number): boolean {
    return this.definition()?.promotions.some((promotion) => promotion.level === level) ?? false;
  }

  save(): void {
    const draft = this.draft();
    const definition = this.definition();
    const entry = draft ? this.entryFor(draft) : undefined;
    if (!draft || !definition || !isWeaponCompatible(draft, definition) ||
        (this.data.restrictCompatibility && (!entry || !this.canSelect(entry)))) {
      const bounds = definition
        ? ` Levels must be between ${definition.minimumLevel} and ${definition.minimumLevel + definition.levelCosts.length}.`
        : '';
      this.error.set(`Enter valid levels and promotion states, with the current position at or below the target.${bounds}`);
      return;
    }
    this.ref.close(draft);
  }
}

import { Component, computed, DestroyRef, inject, signal, Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { CatalogEntry } from '../../data/catalog-common';
import { CHARACTER_LEVEL_PATH } from '../../data/character-experience';
import { isWeaponCompatible } from '../../data/weapon-progression';
import {
  characterLevelPromotionError, characterPromotionLevels, characterPromotionStage, characterSkillPrerequisiteError,
  hasVerifiedCorePrerequisites,
} from '../../data/character-progression';
import { GAMES, GameId, Goal, PathRange, PlannerEntity, UpgradePath, WeaponInstance } from '../../models/planner.model';
import { isGoalCompatible, pathPosition } from '../../services/calc';
import { CatalogService } from '../../services/catalog-service';
import { WeaponCatalog } from '../../services/weapon-catalog';
import { PlannerStore } from '../../services/planner-store';
import { WeaponModalComponent, WeaponModalData } from '../weapon-modal/weapon-modal.component';
import { ProgressionRangeComponent } from '../../components/progression-range/progression-range.component';

function initialDraftRanges(goal?: Goal, entity?: PlannerEntity): Record<string, PathRange> {
  if (!goal) return {};
  const ranges = structuredClone(goal.ranges);
  if (entity?.paths.some((path) => path.id === CHARACTER_LEVEL_PATH) && !ranges[CHARACTER_LEVEL_PATH]) {
    ranges[CHARACTER_LEVEL_PATH] = { current: 0, target: 0 };
  }
  for (const path of entity?.paths ?? []) {
    if (goal.game === 'endfield' && (path.id.startsWith('ability:') || path.id.startsWith('matrix:')) && !ranges[path.id]) {
      ranges[path.id] = { current: 0, target: 0 };
    }
  }
  return ranges;
}

export interface CharacterModalData {
  filter: Signal<GameId | 'all'>;
  goal?: Goal;
  entity?: PlannerEntity;
  reloadCatalog: () => Promise<void>;
  save: (id: string | null, entity: PlannerEntity, ranges: Record<string, PathRange>, weapon: WeaponInstance | null, weaponId?: string) => void;
}

@Component({
  selector: 'app-character-modal',
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatIconModule,
    ProgressionRangeComponent],
  templateUrl: './character-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss', './character-modal.component.scss'],
})
export class CharacterModalComponent {
  readonly data = inject<CharacterModalData>(MAT_DIALOG_DATA);
  readonly catalog = inject(CatalogService);
  readonly weapons = inject(WeaponCatalog);
  private readonly dialog = inject(MatDialog);
  private readonly ref = inject(MatDialogRef<CharacterModalComponent>);
  private readonly destroyRef = inject(DestroyRef);
  readonly pathPosition = pathPosition;
  readonly hasVerifiedCorePrerequisites = hasVerifiedCorePrerequisites;
  readonly search = signal('');
  readonly selectedEntity = signal<PlannerEntity | null>(this.data.entity ?? null);
  readonly draftRanges = signal<Record<string, PathRange>>(initialDraftRanges(this.data.goal, this.data.entity));
  readonly editingGoalId = signal<string | null>(this.data.goal?.id ?? null);
  readonly weaponId = signal<string | undefined>(this.data.goal?.weaponId);
  readonly weaponDraft = signal<WeaponInstance | null>(null);
  readonly characterLoading = signal(false);
  readonly characterError = signal('');
  readonly characterMessage = signal('');
  readonly keepCharacterOpen = signal(false);
  readonly activeSection = signal<'level' | 'skills' | 'weapon'>('level');
  readonly rangeInputErrors = signal<Record<string, string>>({});
  readonly weaponInputErrors = signal<Partial<Record<'current' | 'target', string>>>({});
  readonly weaponDefinitionError = signal('');
  readonly weaponDefinitionLoading = signal(false);
  private weaponLoadVersion = 0;
  readonly weaponInputError = computed(() => Object.values(this.weaponInputErrors()).find(Boolean) ?? '');
  public showDataInformation = signal(false);

  readonly promotionLevels = computed(() => {
    const entity = this.selectedEntity();
    return entity ? characterPromotionLevels(entity) : null;
  });

  readonly selectedWeapon = computed(() => this.weaponDraft() ?? this.weaponsForGoal() ?? null);
  readonly selectedWeaponDefinition = computed(() => {
    const weapon = this.selectedWeapon();
    return weapon ? this.weapons.definitions().get(weapon.entityId) : undefined;
  });
  readonly weaponAttachments = computed(() => {
    const weapon = this.selectedWeapon();
    return weapon ? this.store.goals().filter((goal) => goal.weaponId === weapon.id)
      .map((goal) => this.catalog.entities().get(goal.entityId)?.name ?? goal.entityId) : [];
  });
  readonly promotionMismatch = computed(() => {
    const entity = this.selectedEntity();
    return entity ? characterLevelPromotionError(entity, this.draftRanges()) : null;
  });

  readonly progressionSections = computed(() => {
    const entity = this.selectedEntity();
    if (!entity) return [];
    const groups = [
      { id: 'level', label: entity.game === 'wuwa' ? 'Resonator' : entity.game === 'zzz' ? 'Agent' : 'Operator',
        paths: entity.paths.filter((path) => path.id === CHARACTER_LEVEL_PATH || path.id === 'promotion') },
      { id: 'skills', label: entity.game === 'wuwa' ? 'Forte' : entity.game === 'zzz' ? 'Skills' : 'Combat skills',
        paths: entity.paths.filter((path) => path.id.startsWith('skill:') || path.id.startsWith('ability:') || path.id === 'core') },
      { id: 'talents', label: 'Talents',
        paths: entity.paths.filter((path) => path.id.startsWith('matrix:talent:')) },
      { id: 'attributes', label: 'Attributes',
        paths: entity.paths.filter((path) => path.id === 'matrix:attribute') },
      { id: 'base-skills', label: 'Base skills',
        paths: entity.paths.filter((path) => path.id.startsWith('matrix:base:')) },
      { id: 'nodes', label: entity.game === 'wuwa' ? 'Forte nodes' : 'Other upgrades',
        paths: entity.paths.filter((path) => path.id !== CHARACTER_LEVEL_PATH && path.id !== 'promotion' &&
          !path.id.startsWith('skill:') && !path.id.startsWith('ability:') && !path.id.startsWith('matrix:') && path.id !== 'core') },
    ];
    return groups.filter((group) => group.paths.length);
  });

  readonly catalogMatches = computed(() => {
    const q = this.search().trim().toLowerCase();
    return this.catalog.entries().filter(
      (entry) => (this.data.filter() === 'all' || entry.game === this.data.filter()) &&
        (!q || entry.name.toLowerCase().includes(q)),
    );
  });

  pathLabel(entity: PlannerEntity, path: UpgradePath): string {
    if (entity.game !== 'zzz') return path.label;
    const labels: Record<string, string> = {
      'skill:basic': 'Basic Attack', 'skill:dodge': 'Dodge', 'skill:special': 'Special Attack',
      'skill:chain': 'Chain Attack', 'skill:assist': 'Assist',
    };
    return labels[path.id] ?? path.label;
  }

  pathOffset(path: UpgradePath): number {
    return path.levelBased ? 1 : path.initialRank ?? 0;
  }

  coreRank(position: number): string {
    return position === 0 ? 'None' : String.fromCharCode(64 + position);
  }

  duplicateName(entry: CatalogEntry): boolean {
    return this.catalogMatches().filter((item) => item.game === entry.game && item.name === entry.name).length > 1;
  }

  gameName(id: GameId): string {
    return GAMES.find((game) => game.id === id)?.name ?? id;
  }

  weaponName(): string {
    const weapon = this.weaponDraft() ?? this.weaponsForGoal();
    if (!weapon) return this.weaponId() ? `Unresolved weapon: ${this.weaponId()}` : 'None';
    return this.weapons.entries().find((entry) => entry.id === weapon.entityId)?.name ?? weapon.entityId;
  }

  private weaponsForGoal(): WeaponInstance | undefined {
    return this.store.weapons().find((weapon) => weapon.id === this.weaponId());
  }

  private readonly store = inject(PlannerStore);

  chooseWeapon(edit = false): void {
    const entity = this.selectedEntity();
    if (!entity) return;
    const instance = this.weaponDraft() ?? this.weaponsForGoal();
    const data: WeaponModalData = {
      game: entity.game, characterType: entity.weaponType, restrictCompatibility: true, allowSaved: true,
      selectionOnly: !edit,
      ...(edit && instance ? { instance } : {}),
    };
    this.dialog.open<WeaponModalComponent, WeaponModalData, WeaponInstance>(WeaponModalComponent, {
      data, width: '760px', maxWidth: '95vw', maxHeight: '90vh', ariaLabel: 'Choose weapon',
    }).afterClosed().subscribe((weapon) => {
      if (weapon && !this.destroyRef.destroyed) {
        this.cancelWeaponLoad();
        this.weaponDraft.set(weapon);
        this.weaponId.set(weapon.id);
        this.weaponInputErrors.set({});
        this.weaponDefinitionError.set('');
      }
    });
  }

  detachWeapon(): void {
    this.cancelWeaponLoad();
    this.weaponDraft.set(null);
    this.weaponId.set(undefined);
    this.weaponInputErrors.set({});
    this.weaponDefinitionError.set('');
  }

  async showWeapon(): Promise<void> {
    this.activeSection.set('weapon');
    this.cancelWeaponLoad();
    const loadVersion = this.weaponLoadVersion;
    this.weaponDefinitionError.set('');
    const weapon = this.selectedWeapon();
    if (!weapon || this.selectedWeaponDefinition()) return;
    const entry = this.weapons.entries().find((item) => item.id === weapon.entityId);
    if (!entry) {
      this.weaponDefinitionError.set('Weapon data is unavailable. Reload the weapon catalog.');
      return;
    }
    this.weaponDefinitionLoading.set(true);
    try {
      await this.weapons.loadDefinition(entry);
    } catch (error) {
      if (!this.destroyRef.destroyed && loadVersion === this.weaponLoadVersion) {
        this.weaponDefinitionError.set(`Could not load weapon data: ${error instanceof Error ? error.message : String(error)}`);
      }
    } finally {
      if (!this.destroyRef.destroyed && loadVersion === this.weaponLoadVersion) this.weaponDefinitionLoading.set(false);
    }
  }

  private cancelWeaponLoad(): void {
    this.weaponLoadVersion++;
    this.weaponDefinitionLoading.set(false);
  }

  setWeaponLevel(side: 'current' | 'target', value: number | null): void {
    const weapon = this.selectedWeapon();
    if (!weapon) return;
    if (value === null || !Number.isInteger(value)) {
      this.weaponInputErrors.update((errors) => ({ ...errors, [side]: 'Enter a whole number for each weapon level.' }));
      return;
    }
    this.weaponInputErrors.update((errors) => ({ ...errors, [side]: undefined }));
    this.weaponDraft.set({
      ...weapon,
      [side === 'current' ? 'currentLevel' : 'targetLevel']: value,
      [side === 'current' ? 'currentPromoted' : 'targetPromoted']: false,
    });
  }

  setWeaponPromoted(side: 'current' | 'target', promoted: boolean): void {
    const weapon = this.selectedWeapon();
    if (weapon) this.weaponDraft.set({ ...weapon, [side === 'current' ? 'currentPromoted' : 'targetPromoted']: promoted });
  }

  weaponAtCap(level: number): boolean {
    return this.selectedWeaponDefinition()?.promotions.some((promotion) => promotion.level === level) ?? false;
  }

  async selectCharacter(entry: CatalogEntry): Promise<void> {
    this.characterError.set('');
    this.characterMessage.set('');
    this.characterLoading.set(true);
    try {
      const entity = await this.catalog.loadEntity(entry);
      if (this.destroyRef.destroyed) return;
      this.selectedEntity.set(entity);
      this.activeSection.set('level');
      this.rangeInputErrors.set({});
      if (this.data.goal?.entityId !== entity.id) this.detachWeapon();
      this.draftRanges.set(this.data.goal?.entityId === entity.id
        ? initialDraftRanges(this.data.goal, entity)
        : Object.fromEntries(entity.paths.map((path) =>
          [path.id, { current: 0, target: path.steps.length }])));
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.characterError.set(`Could not load ${entry.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    } finally {
      if (!this.destroyRef.destroyed) this.characterLoading.set(false);
    }
  }

  setDraftRange(pathId: string, field: 'current' | 'target', value: number | null, max: number): void {
    const range = this.draftRanges()[pathId];
    if (!range) return;
    this.characterMessage.set('');
    const key = `${pathId}:${field}`;
    if (value === null || !Number.isFinite(value)) {
      this.rangeInputErrors.update((errors) => ({ ...errors, [key]: `Enter a value for ${field} ${pathId}.` }));
      return;
    }
    this.rangeInputErrors.update((errors) => {
      const next = { ...errors };
      delete next[key];
      return next;
    });
    const v = Math.min(max, Math.max(0, Math.floor(value)));
    this.draftRanges.update((ranges) => {
      const next = { ...ranges, [pathId]: { ...range, [field]: v } };
      const boundaries = this.promotionLevels();
      if (pathId === CHARACTER_LEVEL_PATH && boundaries && ranges['promotion']) {
        next['promotion'] = {
          ...ranges['promotion'],
          [field]: characterPromotionStage(v + 1, false, boundaries),
        };
      }
      return next;
    });
  }

  setPromoted(side: 'current' | 'target', promoted: boolean): void {
    const boundaries = this.promotionLevels();
    const ranges = this.draftRanges();
    if (!boundaries || !ranges[CHARACTER_LEVEL_PATH] || !ranges['promotion']) return;
    const level = ranges[CHARACTER_LEVEL_PATH][side] + 1;
    const stage = characterPromotionStage(level, promoted, boundaries);
    this.setDraftRange('promotion', side, stage, boundaries.length);
  }

  atPromotionCap(side: 'current' | 'target'): boolean {
    const range = this.draftRanges()[CHARACTER_LEVEL_PATH];
    return !!range && !!this.promotionLevels()?.includes(range[side] + 1);
  }

  promoted(side: 'current' | 'target'): boolean {
    const boundaries = this.promotionLevels();
    const ranges = this.draftRanges();
    if (!boundaries || !ranges[CHARACTER_LEVEL_PATH] || !ranges['promotion']) return false;
    return ranges['promotion'][side] > characterPromotionStage(ranges[CHARACTER_LEVEL_PATH][side] + 1, false, boundaries);
  }

  saveCharacter(): void {
    const entity = this.selectedEntity();
    if (!entity) return;
    const id = this.editingGoalId();
    const ranges = structuredClone(this.draftRanges());
    const goal: Goal = { id: id ?? '', entityId: entity.id, game: entity.game, ranges };
    const rangeError = Object.values(this.rangeInputErrors())[0];
    if (rangeError) {
      this.characterError.set(rangeError);
      return;
    }
    if (!isGoalCompatible(goal, entity)) {
      this.characterMessage.set('');
      this.characterError.set('Each current value must be at or below its target, and all saved tracks must match the source. Add a new goal if the tracks have changed.');
      return;
    }
    const progressionError = characterLevelPromotionError(entity, ranges) ?? characterSkillPrerequisiteError(entity, ranges);
    if (progressionError) {
      this.characterMessage.set('');
      this.characterError.set(progressionError);
      return;
    }
    const weapon = this.weaponDraft();
    const weaponDefinition = this.selectedWeaponDefinition();
    if (this.weaponInputError() || (weapon && (!weaponDefinition || !isWeaponCompatible(weapon, weaponDefinition)))) {
      this.characterError.set(this.weaponInputError() || 'Enter valid weapon levels and promotion states before saving.');
      this.activeSection.set('weapon');
      return;
    }
    this.data.save(id, entity, ranges, this.weaponDraft(), this.weaponId());
    this.characterError.set('');
    if (this.keepCharacterOpen()) {
      if (!id) {
        this.selectedEntity.set(null);
        this.draftRanges.set({});
        this.search.set('');
        this.detachWeapon();
      }
      this.characterMessage.set(id ? 'Build saved.' : 'Goal added. Select another character.');
    } else {
      this.ref.close();
    }
  }
}

import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { GameId, Inventory, Material } from '../../models/planner.model';
import { EXPERIENCE_GROUPS, experienceGroup, planExperience } from '../../data/character-experience';
import { DecimalPipe } from '@angular/common';
import { MaterialGroup, MaterialRow } from './planner-materials.model';

export { MaterialGroup, MaterialRow, MaterialSection } from './planner-materials.model';

function hasBreakdown(row: MaterialRow | ReturnType<typeof planExperience>[number]): row is MaterialRow {
  return 'breakdown' in row;
}

const TIER_BORDER_COLORS: Record<GameId, Partial<Record<number, string>>> = {
  zzz: { 1: '#aeb6c2', 2: '#68aef0', 3: '#ae83e7', 4: '#e8b85b' },
  wuwa: { 1: '#aeb6c2', 2: '#70c98a', 3: '#68aef0', 4: '#ae83e7', 5: '#e8b85b' },
  endfield: { 1: '#aeb6c2', 2: '#70c98a', 3: '#68aef0', 4: '#ae83e7', 5: '#e8b85b', 6: '#e8894f' },
};

export function materialTierBorderColor(material: Material | undefined): string | undefined {
  return material?.tier === undefined ? undefined : TIER_BORDER_COLORS[material.game][material.tier];
}

@Component({
  selector: 'app-planner-materials',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, DecimalPipe],
  templateUrl: './planner-materials.component.html',
  styleUrls: ['../../planner-common.scss', './planner-materials.component.scss'],
})
export class PlannerMaterialsComponent {
  readonly groups = input.required<MaterialGroup[]>();
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly materials = input.required<Map<string, Material>>();
  readonly inventory = input.required<Inventory>();
  readonly unresolvedInventory = input.required<[string, number][]>();
  readonly characters = input<{ id: string; name: string }[]>([]);
  readonly inventoryChange = output<{ materialId: string; amount: number }>();
  readonly selectedCharacter = signal('');
  readonly showCompleted = signal(false);
  readonly editingMaterial = signal('');
  readonly collapsedGames = signal<ReadonlySet<GameId>>(new Set());
  readonly activeCharacter = computed(() =>
    this.characters().some((character) => character.id === this.selectedCharacter()) ? this.selectedCharacter() : '');
  readonly unavailableIcons = signal(new Set<string>());
  readonly spriteLayouts = signal(new Map<string, 0 | 60 | 120 | null>());
  readonly displayGroups = computed(() => this.groups().map((group) => ({
      ...group,
      sections: group.sections.map((section) => {
        const sourceRows = section.rows.filter((row) => !this.activeCharacter() ||
          row.characters.some((character) => character.id === this.activeCharacter()));
        return {
          ...section,
          experienceTotals: sourceRows.filter((row) => experienceGroup(row.materialId)),
          rows: sourceRows.flatMap((row) => {
            const experience = experienceGroup(row.materialId);
            return experience ? planExperience(experience, row.characters, this.inventory()) : [row];
          }).map((row) => ({
            ...row,
            breakdown: hasBreakdown(row) ? row.breakdown : undefined,
          })).filter((row) => this.showCompleted() || row.missing > 0 ||
            this.experienceItemIds.has(row.materialId) || row.materialId === this.editingMaterial())
            .sort((a, b) => this.compareMaterials(a.materialId, b.materialId)),
        };
      }).filter((section) => section.rows.length),
    })).filter((group) => group.sections.length));
  private readonly experienceItems = new Map(EXPERIENCE_GROUPS.flatMap((group) =>
    group.items.map((item, index) => [item.id, { group, index }] as const)));
  readonly experienceItemIds = new Set(this.experienceItems.keys());

  toggleGame(game: GameId): void {
    this.collapsedGames.update((collapsed) => {
      const next = new Set(collapsed);
      if (next.has(game)) next.delete(game);
      else next.add(game);
      return next;
    });
  }

  experienceName(id: string): string {
    if (id.endsWith(':weapon-exp')) return 'Weapon EXP';
    if (id === 'endfield:combat-exp') return 'Combat Record EXP';
    if (id === 'endfield:carrier-exp') return 'Cognitive Carrier EXP';
    return 'Character EXP';
  }

  setInventory(materialId: string, value: number | null): void {
    const amount = this.experienceItemIds.has(materialId) && typeof value === 'number' && Number.isFinite(value)
      ? Math.floor(value) : value ?? 0;
    this.inventoryChange.emit({ materialId, amount });
  }

  materialName(id: string): string {
    return this.materials().get(id)?.name ?? id;
  }

  tierBorderColor(id: string): string | undefined {
    return materialTierBorderColor(this.materials().get(id));
  }

  private compareMaterials(aId: string, bId: string): number {
    const materials = this.materials();
    const a = materials.get(aId);
    const b = materials.get(bId);
    const aName = a?.name ?? aId;
    const bName = b?.name ?? bId;
    const aExperience = this.experienceItems.get(aId);
    const bExperience = this.experienceItems.get(bId);
    const aFamily = aExperience ? materials.get(aExperience.group.items[0].id)?.family ?? aExperience.group.id :
      a?.family ?? aName.toLocaleLowerCase();
    const bFamily = bExperience ? materials.get(bExperience.group.items[0].id)?.family ?? bExperience.group.id :
      b?.family ?? bName.toLocaleLowerCase();
    return aFamily.localeCompare(bFamily) ||
      (b?.tier ?? (bExperience ? bExperience.group.items.length - bExperience.index : 0)) -
      (a?.tier ?? (aExperience ? aExperience.group.items.length - aExperience.index : 0)) ||
      aName.localeCompare(bName) ||
      aId.localeCompare(bId);
  }

  materialIcon(id: string): string | undefined {
    const url = this.materials().get(id)?.iconUrl;
    return url && !this.unavailableIcons().has(url) ? url : undefined;
  }

  recordSpriteLayout(url: string, image: HTMLImageElement): void {
    const layout = image.naturalWidth !== 2048 ? null :
      image.naturalHeight === 1024 ? 60 : image.naturalHeight === 2048 ? 120 : 0;
    this.spriteLayouts.update((layouts) => new Map(layouts).set(url, layout));
  }

  markIconUnavailable(url: string): void {
    this.unavailableIcons.update((icons) => new Set(icons).add(url));
  }
}

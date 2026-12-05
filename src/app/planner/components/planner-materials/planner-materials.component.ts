import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { GameId, Inventory, Material } from '../../models/planner.model';
import { EXPERIENCE_GROUPS, experienceGroup, planExperience } from '../../data/character-experience';
import { materialSortFamily, materialTierBorderColor } from '../../data/material-metadata';
import { MATERIAL_CONVERSION_FAMILIES } from '../../data/material-conversions';
import { DecimalPipe } from '@angular/common';
import { MaterialFilterOption, MaterialGroup, MaterialRow } from './planner-materials.model';
import { ConversionModalComponent, ConversionModalData } from '../../modals/conversion-modal/conversion-modal.component';

export { MaterialGroup, MaterialRow, MaterialSection } from './planner-materials.model';

export { materialTierBorderColor } from '../../data/material-metadata';

const TOP_SKILL_ITEMS = new Set(['zzz:100941', 'endfield:item_char_skill_crown']);

const ZZZ_SKILL_CHIP_TYPES: Record<string, string> = {
  '0': 'physical', '1': 'burn', '2': 'freeze', '3': 'shock',
  '5': 'ether', '6': 'windbite', '7': 'lumiflux',
};

@Component({
  selector: 'app-planner-materials',
  imports: [FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule,
    MatSlideToggleModule, MatTooltipModule, DecimalPipe],
  templateUrl: './planner-materials.component.html',
  styleUrls: ['../../planner-common.scss', './planner-materials.component.scss'],
})
export class PlannerMaterialsComponent {
  private readonly dialog = inject(MatDialog);
  readonly groups = input.required<MaterialGroup[]>();
  readonly hasTotals = input(true);
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly materials = input.required<Map<string, Material>>();
  readonly inventory = input.required<Inventory>();
  readonly unresolvedInventory = input.required<[string, number][]>();
  readonly options = input<MaterialFilterOption[]>([]);
  readonly selection = input('');
  readonly selectionChange = output<string>();
  readonly characterOptions = computed(() => this.options().filter((option) => option.kind === 'character'));
  readonly weaponOptions = computed(() => this.options().filter((option) => option.kind === 'weapon'));
  readonly inventoryChange = output<{ materialId: string; amount: number }>();
  readonly showCompleted = signal(false);
  readonly editingMaterial = signal('');
  readonly collapsedGames = signal<ReadonlySet<GameId>>(new Set());
  readonly unavailableIcons = signal(new Set<string>());
  readonly spriteLayouts = signal(new Map<string, 0 | 60 | 120 | null>());
  private readonly familyNames = computed(() => {
    const families = new Map<string, { tier: number; name: string }>();
    for (const material of this.materials().values()) {
      const family = materialSortFamily(material);
      const previous = families.get(family);
      const tier = material.tier ?? 0;
      if (!previous || tier > previous.tier || (tier === previous.tier && material.name.localeCompare(previous.name) < 0)) {
        families.set(family, { tier, name: material.name });
      }
    }
    return families;
  });
  readonly displayGroups = computed(() => this.groups().map((group) => {
    const incompleteConversionItems = new Set<string>();
    for (const section of group.sections) {
      for (const row of section.rows) {
        if (row.conversionCharacters && (row.missing > 0 || row.conversionActions?.length)) {
          const family = MATERIAL_CONVERSION_FAMILIES.find((item) => item.items.includes(row.materialId));
          family?.items.forEach((id) => incompleteConversionItems.add(id));
        }
      }
    }
    return {
      ...group,
      sections: group.sections.map((section) => {
        const sourceRows = section.rows;
        return {
          ...section,
          experienceTotals: sourceRows.filter((row) => experienceGroup(row.materialId)),
          rows: sourceRows.flatMap((row): MaterialRow[] => {
            const experience = experienceGroup(row.materialId);
            if (!experience) return [row];
            const planned = planExperience(experience, row.characters, this.inventory());
            return this.showCompleted() || planned.some((item) => item.missing > 0)
              ? planned : planned.filter((item) => item.materialId === this.editingMaterial());
          }).filter((row) => this.showCompleted() || row.missing > 0 ||
            this.experienceItemIds.has(row.materialId) || incompleteConversionItems.has(row.materialId) ||
            row.materialId === this.editingMaterial())
            .sort((a, b) => this.compareMaterials(a.materialId, b.materialId)),
        };
      }).filter((section) => section.rows.length),
    };
  }).filter((group) => group.sections.length));
  private readonly experienceItems = new Map(EXPERIENCE_GROUPS.flatMap((group) =>
    group.items.map((item, index) => [item.id, { group, index }] as const)));
  readonly experienceItemIds = new Set(this.experienceItems.keys());

  openConversion(row: MaterialRow): void {
    if (!row.conversionActions?.length) throw new Error('No suggested conversion is available.');
    const data: ConversionModalData = {
      materialId: row.materialId, actions: row.conversionActions, materials: this.materials(),
    };
    this.dialog.open(ConversionModalComponent, { data });
  }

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
    const conversionItem = this.groups().some((group) => group.sections.some((section) =>
      section.rows.some((row) => row.materialId === materialId && row.conversionCharacters)));
    const amount = (this.experienceItemIds.has(materialId) || conversionItem) && typeof value === 'number' && Number.isFinite(value)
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
    const aExperience = this.experienceItems.get(aId);
    const bExperience = this.experienceItems.get(bId);
    if (aExperience && bExperience) {
      return aExperience.group.id.localeCompare(bExperience.group.id) || aExperience.index - bExperience.index;
    }
    if (aExperience || bExperience) return aExperience ? -1 : 1;

    const aTop = TOP_SKILL_ITEMS.has(aId);
    const bTop = TOP_SKILL_ITEMS.has(bId);
    if (aTop || bTop) return aTop && bTop ? aId.localeCompare(bId) : aTop ? -1 : 1;

    const aChip = /^zzz:1001([123])([0123567])$/.exec(aId);
    const bChip = /^zzz:1001([123])([0123567])$/.exec(bId);
    if (aChip && bChip) {
      return ZZZ_SKILL_CHIP_TYPES[aChip[2]].localeCompare(ZZZ_SKILL_CHIP_TYPES[bChip[2]]) ||
        Number(bChip[1]) - Number(aChip[1]);
    }
    if (aChip || bChip) return aChip ? -1 : 1;

    const aFamily = a ? materialSortFamily(a) : aId;
    const bFamily = b ? materialSortFamily(b) : bId;
    const familyNames = this.familyNames();
    const aRepresentative = familyNames.get(aFamily);
    const bRepresentative = familyNames.get(bFamily);
    return Number(!aRepresentative?.tier) - Number(!bRepresentative?.tier) ||
      (bRepresentative?.tier ?? 0) - (aRepresentative?.tier ?? 0) ||
      (aRepresentative?.name ?? a?.name ?? aId).localeCompare(bRepresentative?.name ?? b?.name ?? bId) ||
      aFamily.localeCompare(bFamily) ||
      (b?.tier ?? 0) - (a?.tier ?? 0) ||
      (a?.name ?? aId).localeCompare(b?.name ?? bId) ||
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

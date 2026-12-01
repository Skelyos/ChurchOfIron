import { inject, Injectable, signal } from '@angular/core';
import { parseEndfieldJson, parseEndfieldWeapon, parseEndfieldWeaponEntries } from '../data/endfield-catalog';
import { parseWuwaWeapon, parseWuwaWeaponEntries } from '../data/wuwa-catalog';
import { parseZzzWeapon, parseZzzWeaponEntries } from '../data/zzz-catalog';
import { experienceGroup } from '../data/character-experience';
import { WeaponDefinition, WeaponEntry } from '../data/weapon-progression';
import { GameId } from '../models/planner.model';
import { CatalogService } from './catalog-service';
import { fetchSource } from './source-fetch';

const ZZZ_BASE = 'https://static.nanoka.cc/zzz';
const WUWA_BASE = 'https://api-v2.encore.moe/api/en';
const WUWA_LEVELS = 'https://raw.githubusercontent.com/Dimbreath/WutheringData/4bd1594354e73542371415addd81f2b80f278d3a/ConfigDB/WeaponLevel.json';
const ENDFIELD_BASE = 'https://endfield-assets.fffdan.com';

export interface CachedWeapons {
  entries: WeaponEntry[];
  definitions: WeaponDefinition[];
  status: string;
  wuwaLevels: unknown;
  endfield: { basics: unknown; levels: unknown; promotions: unknown; version: string } | null;
}

@Injectable({ providedIn: 'root' })
export class WeaponCatalog {
  private readonly catalog = inject(CatalogService);
  readonly entries = signal<WeaponEntry[]>([]);
  readonly definitions = signal(new Map<string, WeaponDefinition>());
  readonly status = signal<Record<GameId, string>>({ zzz: 'Not loaded', wuwa: 'Not loaded', endfield: 'Not loaded' });
  private wuwaLevels: unknown;
  private endfieldData: { basics: unknown; levels: unknown; promotions: unknown; version: string } | null = null;
  private readonly pending = new Map<string, { generation: number; task: Promise<WeaponDefinition> }>();
  private readonly generation: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };

  snapshot(game: GameId): CachedWeapons {
    return {
      entries: this.entries().filter((entry) => entry.game === game),
      definitions: [...this.definitions().values()].filter((item) => item.game === game),
      status: this.status()[game],
      wuwaLevels: game === 'wuwa' ? this.wuwaLevels : null,
      endfield: game === 'endfield' ? this.endfieldData : null,
    };
  }

  restore(game: GameId, snapshot: CachedWeapons): void {
    this.generation[game]++;
    this.entries.update((existing) => [...existing.filter((entry) => entry.game !== game), ...snapshot.entries]);
    this.definitions.update((existing) => new Map([
      ...[...existing].filter(([, item]) => item.game !== game),
      ...snapshot.definitions.map((item) => [item.id, item] as const),
    ]));
    if (game === 'wuwa') this.wuwaLevels = snapshot.wuwaLevels;
    if (game === 'endfield') this.endfieldData = snapshot.endfield;
    this.status.update((status) => ({ ...status, [game]: snapshot.status }));
  }

  invalidate(game: GameId): void {
    this.generation[game]++;
    this.entries.update((existing) => existing.filter((entry) => entry.game !== game));
    this.definitions.update((existing) => new Map([...existing].filter(([, item]) => item.game !== game)));
    this.status.update((status) => ({ ...status, [game]: 'Not loaded' }));
  }

  async load(game: GameId): Promise<void> {
    const generation = ++this.generation[game];
    this.status.update((status) => ({ ...status, [game]: 'Loading...' }));
    this.entries.update((existing) => existing.filter((entry) => entry.game !== game));
    this.definitions.update((existing) => new Map([...existing].filter(([, item]) => item.game !== game)));
    if (game === 'wuwa') this.wuwaLevels = undefined;
    if (game === 'endfield') this.endfieldData = null;
    try {
      let entries: WeaponEntry[];
      if (game === 'zzz') {
        const source = this.catalog.zzzSource();
        if (!source) throw new Error('ZZZ character catalog unavailable; retry data sources');
        entries = parseZzzWeaponEntries(await this.json(`${ZZZ_BASE}/${source.version}/weapon.json`), source.mode === 'beta')
          .map((entry) => ({ ...entry, sourceVersion: source.version }));
      } else if (game === 'wuwa') {
        const [index, levels] = await Promise.all([this.json(`${WUWA_BASE}/weapon`), this.json(WUWA_LEVELS)]);
        entries = parseWuwaWeaponEntries(index);
        if (generation !== this.generation[game]) return;
        this.wuwaLevels = levels;
      } else {
        const version = await this.version();
        if (this.catalog.status().endfield !== `Loaded Endfield Assets ${version}; release status unverified`) {
          throw new Error('Endfield character and weapon source revisions do not match');
        }
        const [basics, levels, promotions] = await Promise.all([
          this.endfieldJson('/table/WeaponBasicTable/all'),
          this.endfieldJson('/table/WeaponUpgradeTemplateTable/all'),
          this.endfieldJson('/table/WeaponBreakThroughTemplateTable/all'),
        ]);
        if (version !== await this.version()) throw new Error('Endfield source changed during loading; retry');
        entries = parseEndfieldWeaponEntries(basics, this.catalog.materials());
        if (generation !== this.generation[game]) return;
        this.endfieldData = { basics, levels, promotions, version };
      }
      if (generation !== this.generation[game]) return;
      if (!entries.length) throw new Error('Empty weapon catalog');
      this.entries.update((existing) => [...existing.filter((entry) => entry.game !== game), ...entries]);
      const source = game === 'zzz' ? this.catalog.zzzSource() : null;
      this.status.update((status) => ({ ...status, [game]: source
        ? `Loaded ${source.mode} W-Engine data ${source.version}` : 'Loaded weapon data' }));
    } catch (error) {
      if (generation !== this.generation[game]) return;
      const message = error instanceof Error ? error.message : String(error);
      this.status.update((status) => ({ ...status, [game]: `Weapon data unavailable: ${message}` }));
    }
  }

  async loadDefinition(entry: WeaponEntry): Promise<WeaponDefinition> {
    const existing = this.definitions().get(entry.id);
    if (existing) return existing;
    const generation = this.generation[entry.game];
    const pending = this.pending.get(entry.id);
    if (pending?.generation === generation) return pending.task;
    const task = this.fetchDefinition(entry, generation);
    this.pending.set(entry.id, { generation, task });
    try {
      return await task;
    } finally {
      if (this.pending.get(entry.id)?.task === task) this.pending.delete(entry.id);
    }
  }

  private async fetchDefinition(entry: WeaponEntry, generation: number): Promise<WeaponDefinition> {
    let definition: WeaponDefinition;
    const id = entry.id.split(':').pop() ?? '';
    if (entry.game === 'zzz') {
      if (!/^\d+$/.test(id)) throw new Error('Invalid W-Engine ID');
      if (!entry.sourceVersion || !/^\d+(?:\.\d+)*(?:\+\d+)?$/.test(entry.sourceVersion)) {
        throw new Error('Missing ZZZ source version; reload weapon catalog');
      }
      definition = parseZzzWeapon(entry, await this.json(`${ZZZ_BASE}/${entry.sourceVersion}/en/weapon/${id}.json`));
    } else if (entry.game === 'wuwa') {
      if (!/^\d+$/.test(id) || !this.wuwaLevels) throw new Error('Weapon data unavailable; reload catalog');
      definition = parseWuwaWeapon(entry, await this.json(`${WUWA_BASE}/weapon/${id}`), this.wuwaLevels);
    } else {
      if (!this.endfieldData || this.endfieldData.version !== await this.version()) {
        throw new Error('Endfield source changed; reload weapon catalog');
      }
      const { basics, levels, promotions } = this.endfieldData;
      definition = parseEndfieldWeapon(entry, basics, levels, promotions);
    }
    for (const cost of [...definition.levelCosts, ...definition.promotions.map((item) => item.cost)]) {
      for (const materialId of Object.keys(cost)) {
        const group = experienceGroup(materialId);
        if (group?.game === entry.game) {
          for (const item of group.items) {
            if (!this.catalog.materials().has(item.id)) throw new Error(`Missing weapon material ${item.id}`);
          }
        } else if (!this.catalog.materials().has(materialId)) {
          throw new Error(`Missing weapon material ${materialId}`);
        }
      }
    }
    if (generation !== this.generation[entry.game]) throw new Error('Weapon catalog changed; retry');
    this.definitions.update((existing) => new Map(existing).set(definition.id, definition));
    return definition;
  }

  private async json(url: string): Promise<unknown> {
    const response = await fetchSource(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }

  private async endfieldJson(path: string): Promise<unknown> {
    const response = await fetchSource(`${ENDFIELD_BASE}${path}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return parseEndfieldJson(await response.text());
  }

  private async version(): Promise<string> {
    const response = await fetchSource(`${ENDFIELD_BASE}/version`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const version = (await response.text()).trim();
    if (!version) throw new Error('Missing Endfield source version');
    return version;
  }
}

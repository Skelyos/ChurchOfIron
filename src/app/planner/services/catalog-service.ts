import { inject, Injectable, signal } from '@angular/core';
import { CatalogEntry } from '../data/catalog-common';
import { GameId, Material, PlannerEntity } from '../models/planner.model';
import { experienceGroup, EXPERIENCE_GROUPS } from '../data/character-experience';
import { CatalogProvider, ZzzDataMode, ZzzSource } from './catalog-providers/catalog-provider';
import { EndfieldCatalogProvider } from './catalog-providers/endfield-catalog.provider';
import { WuwaCatalogProvider } from './catalog-providers/wuwa-catalog.provider';
import { ZzzCatalogProvider } from './catalog-providers/zzz-catalog.provider';

type SupportedGame = GameId;

@Injectable({ providedIn: 'root' })
export class CatalogService {
  readonly entries = signal<CatalogEntry[]>([]);
  readonly entities = signal(new Map<string, PlannerEntity>());
  readonly materials = signal(new Map<string, Material>());
  readonly status = signal<Record<SupportedGame, string>>({ zzz: 'Not loaded', wuwa: 'Not loaded', endfield: 'Not loaded' });
  readonly zzzSource = signal<ZzzSource | null>(null);
  private readonly pending = new Map<string, { generation: number; task: Promise<PlannerEntity> }>();
  private readonly generation: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };
  private readonly providers: Record<SupportedGame, CatalogProvider> = {
    zzz: inject(ZzzCatalogProvider),
    wuwa: inject(WuwaCatalogProvider),
    endfield: inject(EndfieldCatalogProvider),
  };

  invalidate(game: SupportedGame): void {
    this.generation[game]++;
    this.entries.update((existing) => existing.filter((entry) => entry.game !== game));
    this.entities.update((existing) => new Map([...existing].filter(([, entity]) => entity.game !== game)));
    this.materials.update((existing) => new Map([...existing].filter(([, material]) => material.game !== game)));
    if (game === 'zzz') this.zzzSource.set(null);
    this.status.update((s) => ({ ...s, [game]: 'Not loaded' }));
  }

  async load(game: SupportedGame, mode: ZzzDataMode = 'live'): Promise<void> {
    const generation = ++this.generation[game];
    this.status.update((s) => ({ ...s, [game]: 'Loading...' }));
    try {
      const snapshot = await this.providers[game].loadCatalog(mode);
      if (generation !== this.generation[game]) return;
      this.entries.update((existing) => [...existing.filter((entry) => entry.game !== game), ...snapshot.entries]);
      this.materials.update((existing) => snapshot.replaceGameMaterials
        ? new Map([...existing].filter(([, material]) => material.game !== game).concat([...snapshot.materials]))
        : new Map([...existing, ...snapshot.materials]));
      this.entities.update((existing) => new Map([...existing].filter(([, entity]) => entity.game !== game)));
      if (game === 'zzz') this.zzzSource.set(snapshot.zzzSource ?? null);
      this.status.update((s) => ({ ...s, [game]: snapshot.status }));
    } catch (error) {
      if (generation !== this.generation[game]) return;
      const message = error instanceof Error ? error.message : String(error);
      const stale = this.entries().some((entry) => entry.game === game) ? '; previously loaded data may be stale' : '';
      this.status.update((s) => ({ ...s, [game]: `Unable to load: ${message}${stale}` }));
    }
  }

  async loadEntity(entry: CatalogEntry): Promise<PlannerEntity> {
    const existing = this.entities().get(entry.id);
    if (existing) return existing;
    const generation = this.generation[entry.game];
    const pending = this.pending.get(entry.id);
    if (pending?.generation === generation) return pending.task;
    const task = this.fetchEntity(entry, generation);
    this.pending.set(entry.id, { generation, task });
    try {
      return await task;
    } finally {
      if (this.pending.get(entry.id)?.task === task) this.pending.delete(entry.id);
    }
  }

  private async fetchEntity(entry: CatalogEntry, generation: number): Promise<PlannerEntity> {
    const entity = await this.providers[entry.game].loadEntity(entry);
    if (generation !== this.generation[entry.game]) throw new Error('Character catalog changed; retry');
    return this.saveEntity(entity);
  }

  private saveEntity(entity: PlannerEntity): PlannerEntity {
    for (const path of entity.paths) {
      for (const step of path.steps) {
        for (const id of Object.keys(step.cost)) {
          if (experienceGroup(id)?.game !== entity.game && !this.materials().has(id)) throw new Error(`Missing material ${id}`);
        }
      }
    }
    for (const group of EXPERIENCE_GROUPS.filter((item) => item.game === entity.game && !item.id.endsWith(':weapon-exp'))) {
      for (const item of group.items) {
        if (!this.materials().has(item.id)) throw new Error(`Missing material ${item.id}`);
      }
    }
    this.entities.update((existing) => new Map(existing).set(entity.id, entity));
    return entity;
  }
}

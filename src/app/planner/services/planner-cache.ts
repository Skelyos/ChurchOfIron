import { Injectable, signal } from '@angular/core';
import { GameId } from '../models/planner.model';
import { CachedCatalog } from './catalog-service';
import { ZzzDataMode } from './catalog-providers/catalog-provider';
import { CachedWeapons } from './weapon-catalog';

export interface GameCache {
  schema: 1;
  game: GameId;
  mode: ZzzDataMode;
  refreshedAt: string;
  catalog: CachedCatalog;
  weapons: CachedWeapons;
}

export interface EventCache {
  schema: 1;
  game: GameId;
  refreshedAt: string;
  data: unknown;
}

function validDate(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function validCost(value: unknown): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every((amount) => typeof amount === 'number' && Number.isFinite(amount) && amount >= 0);
}

export function isGameCache(value: unknown, game: GameId, mode: ZzzDataMode): value is GameCache {
  if (!value || typeof value !== 'object') return false;
  const record = value as GameCache;
  const catalog = record.catalog;
  const weapons = record.weapons;
  if (record.schema !== 1 || record.game !== game || record.mode !== mode || !validDate(record.refreshedAt) ||
      !catalog || !weapons || !Array.isArray(catalog.entries) || !Array.isArray(catalog.entities) ||
      !Array.isArray(catalog.materials) || !Array.isArray(weapons.entries) || !Array.isArray(weapons.definitions) ||
      !catalog.entries.length || !catalog.materials.length || !weapons.entries.length ||
      typeof catalog.status !== 'string' || typeof weapons.status !== 'string') return false;
  if (![...catalog.entries, ...catalog.entities, ...catalog.materials, ...weapons.entries, ...weapons.definitions]
    .every((item) => item && item.game === game && typeof item.id === 'string' && typeof item.name === 'string')) return false;
  const characterIds = new Set(catalog.entries.map((entry) => entry.id));
  const weaponIds = new Set(weapons.entries.map((entry) => entry.id));
  if (catalog.entries.some((entry) => !Array.isArray(entry.attributes)) ||
      catalog.entities.some((entity) => !characterIds.has(entity.id) || !Array.isArray(entity.paths) ||
        entity.paths.some((path) => !path || typeof path.id !== 'string' || typeof path.label !== 'string' ||
          !Array.isArray(path.steps) || path.steps.some((step) =>
            !step || typeof step.label !== 'string' || !validCost(step.cost)))) ||
      weapons.definitions.some((definition) => !weaponIds.has(definition.id) ||
        !Number.isInteger(definition.minimumLevel) || !Array.isArray(definition.levelCosts) ||
        !definition.levelCosts.every(validCost) || !Array.isArray(definition.promotions) ||
        definition.promotions.some((promotion) => !promotion || !Number.isInteger(promotion.level) ||
          !validCost(promotion.cost)))) return false;
  if (game === 'zzz' && (!catalog.zzzSource || catalog.zzzSource.mode !== mode ||
      !catalog.zzzSource.version ||
      [...catalog.entries, ...weapons.entries].some((entry) => entry.sourceVersion !== catalog.zzzSource?.version))) return false;
  if (game === 'endfield' && (!catalog.endfield || !weapons.endfield ||
      catalog.endfield.version !== weapons.endfield.version || !catalog.endfield.levelPath)) return false;
  if (game === 'wuwa' && !weapons.wuwaLevels) return false;
  return true;
}

export function isEventCache(value: unknown, game: GameId): value is EventCache {
  if (!value || typeof value !== 'object') return false;
  const record = value as EventCache;
  return record.schema === 1 && record.game === game && validDate(record.refreshedAt) && record.data != null;
}

function mergeDetails(previous: GameCache, next: GameCache): GameCache {
  const entities = new Map(previous.catalog.entities.map((entity) => [entity.id, entity]));
  const definitions = new Map(previous.weapons.definitions.map((definition) => [definition.id, definition]));
  next.catalog.entities.forEach((entity) => entities.set(entity.id, entity));
  next.weapons.definitions.forEach((definition) => definitions.set(definition.id, definition));
  return {
    ...next,
    catalog: { ...next.catalog, entities: [...entities.values()] },
    weapons: { ...next.weapons, definitions: [...definitions.values()] },
  };
}

@Injectable({ providedIn: 'root' })
export class PlannerCache {
  readonly error = signal('');
  private database?: Promise<IDBDatabase>;
  private writes = Promise.resolve();

  private open(): Promise<IDBDatabase> {
    if (!this.database) {
      this.database = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('planner-source-cache', 1);
        let blocked = false;
        request.onupgradeneeded = () => request.result.createObjectStore('snapshots');
        request.onsuccess = () => {
          if (blocked) {
            request.result.close();
            return;
          }
          request.result.onversionchange = () => {
            request.result.close();
            this.database = undefined;
          };
          resolve(request.result);
        };
        request.onerror = () => reject(request.error ?? new Error('Unable to open planner cache'));
        request.onblocked = () => {
          blocked = true;
          reject(new Error('Planner cache upgrade is blocked'));
        };
      }).catch((error: unknown) => {
        this.database = undefined;
        throw error;
      });
    }
    return this.database;
  }

  async read(key: string): Promise<unknown> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const request = database.transaction('snapshots', 'readonly').objectStore('snapshots').get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Unable to read planner cache'));
    });
  }

  write(key: string, value: GameCache | EventCache): Promise<void> {
    const task = this.writes.catch(() => undefined).then(async () => {
      const database = await this.open();
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('snapshots', 'readwrite');
        const store = transaction.objectStore('snapshots');
        const request = store.get(key);
        request.onsuccess = () => {
          const previous: unknown = request.result;
          if ('mode' in value && isGameCache(previous, value.game, value.mode)) {
            const order = Date.parse(previous.refreshedAt) - Date.parse(value.refreshedAt);
            if (order > 0) return;
            const sameRevision = value.game !== 'zzz' || previous.catalog.zzzSource?.version === value.catalog.zzzSource?.version;
            const sameEndfield = value.game !== 'endfield' ||
              previous.catalog.endfield?.version === value.catalog.endfield?.version;
            store.put(order === 0 && sameRevision && sameEndfield ? mergeDetails(previous, value) : value, key);
          } else if (!('mode' in value) && isEventCache(previous, value.game) &&
              Date.parse(previous.refreshedAt) > Date.parse(value.refreshedAt)) {
            return;
          } else {
            store.put(value, key);
          }
        };
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save planner cache'));
        transaction.onabort = () => reject(transaction.error ?? new Error('Planner cache write aborted'));
      });
    });
    this.writes = task;
    return task;
  }

  report(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.error.set(`Planner cache unavailable: ${message}`);
    console.error('Planner cache unavailable', error);
  }
}

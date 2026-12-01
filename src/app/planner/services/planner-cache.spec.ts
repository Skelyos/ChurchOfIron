import { TestBed } from '@angular/core/testing';
import { GameCache, isGameCache, PlannerCache } from './planner-cache';

describe('planner source cache validation', () => {
  const record = {
    schema: 1, game: 'zzz', mode: 'live', refreshedAt: '2026-12-01T00:00:00.000Z',
    catalog: {
      entries: [{ game: 'zzz', id: 'zzz:1', name: 'A', attributes: [], sourceVersion: '3.3' }],
      entities: [], materials: [{ game: 'zzz', id: 'zzz:10', name: 'Material' }], status: 'Loaded',
      zzzSource: { mode: 'live', version: '3.3' }, endfield: null,
    },
    weapons: {
      entries: [{ game: 'zzz', id: 'zzz:weapon:1', name: 'Weapon', sourceVersion: '3.3' }],
      definitions: [], status: 'Loaded', wuwaLevels: null, endfield: null,
    },
  };

  it('rejects mismatched ZZZ modes and revisions', () => {
    expect(isGameCache(record, 'zzz', 'live')).toBeTrue();
    expect(isGameCache(record, 'zzz', 'beta')).toBeFalse();
    expect(isGameCache({
      ...record, weapons: { ...record.weapons, entries: [{ ...record.weapons.entries[0], sourceVersion: '3.4' }] },
    }, 'zzz', 'live')).toBeFalse();
  });

  it('rejects mixed Endfield revisions', () => {
    const endfield = {
      ...record, game: 'endfield',
      catalog: { ...record.catalog, entries: [{ game: 'endfield', id: 'endfield:1', name: 'A', attributes: [] }],
        materials: [{ game: 'endfield', id: 'endfield:item', name: 'Material' }], zzzSource: null,
        endfield: { version: 'a', levelPath: { id: 'level', label: 'Level', steps: [] }, characterTranslations: {} } },
      weapons: { ...record.weapons, entries: [{ game: 'endfield', id: 'endfield:weapon:1', name: 'Weapon' }],
        endfield: { version: 'b', basics: {}, levels: {}, promotions: {} } },
    };
    expect(isGameCache(endfield, 'endfield', 'live')).toBeFalse();
    endfield.weapons.endfield.version = 'a';
    expect(isGameCache(endfield, 'endfield', 'live')).toBeTrue();
  });

  it('does not replace newer snapshots and merges details saved by separate tabs', async () => {
    const cache = TestBed.inject(PlannerCache);
    const key = `test:${crypto.randomUUID()}`;
    const first: GameCache = {
      schema: 1, game: 'zzz', mode: 'live', refreshedAt: '2026-12-01T00:00:00.000Z',
      catalog: {
        entries: [
          { id: 'zzz:1', game: 'zzz', name: 'A', attributes: [], beta: false, sourceVersion: '3.3' },
          { id: 'zzz:2', game: 'zzz', name: 'B', attributes: [], beta: false, sourceVersion: '3.3' },
        ],
        entities: [{ id: 'zzz:1', game: 'zzz', name: 'A', kind: 'character', paths: [] }],
        materials: [{ id: 'zzz:10', game: 'zzz', name: 'Material' }],
        status: 'Loaded', zzzSource: { mode: 'live', version: '3.3' }, endfield: null,
      },
      weapons: {
        entries: [{ id: 'zzz:weapon:1', game: 'zzz', name: 'Weapon', sourceVersion: '3.3' }],
        definitions: [], status: 'Loaded', wuwaLevels: null, endfield: null,
      },
    };
    const second: GameCache = {
      ...first, catalog: { ...first.catalog, entities: [
        { id: 'zzz:2', game: 'zzz', name: 'B', kind: 'character', paths: [] },
      ] },
    };
    await cache.write(key, first);
    await cache.write(key, second);
    const merged = await cache.read(key);
    expect(isGameCache(merged, 'zzz', 'live')).toBeTrue();
    if (!isGameCache(merged, 'zzz', 'live')) fail('Missing game cache');
    else expect(merged.catalog.entities.map((entity) => entity.id)).toEqual(['zzz:1', 'zzz:2']);
    await cache.write(key, { ...first, refreshedAt: '2026-11-30T00:00:00.000Z' });
    const latest = await cache.read(key);
    expect(isGameCache(latest, 'zzz', 'live') && latest.refreshedAt).toBe(first.refreshedAt);
  });
});

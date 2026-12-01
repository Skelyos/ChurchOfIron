import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CatalogService } from './catalog-service';
import { WeaponCatalog } from './weapon-catalog';
import { Material } from '../models/planner.model';
import { weaponCost } from '../data/weapon-progression';

describe('weapon catalog loading', () => {
  const index = { '12001': { en: 'Engine', type: 1 } };
  const detail = {
    id: 12001,
    level: Object.fromEntries(Array.from({ length: 60 }, (_, level) => [level, { exp: 30 }])),
    materials: '10:7200|10:16800|10:36000|10:60000|10:120000',
  };
  const response = (data: unknown): Response => new Response(JSON.stringify(data), { status: 200 });

  beforeEach(() => {
    const ids = ['10', '301001', '301002', '301003'];
    const materials = new Map<string, Material>(ids.map((id) =>
      [`zzz:${id}`, { id: `zzz:${id}`, game: 'zzz', name: id }]));
    TestBed.configureTestingModule({ providers: [{
      provide: CatalogService, useValue: {
        materials: signal(materials), status: signal({ zzz: 'test', wuwa: 'test', endfield: 'test' }),
        zzzSource: signal({ version: '3.3', mode: 'live' }),
      },
    }] });
  });

  it('makes W-Engine EXP and modification costs available for totals', async () => {
    spyOn(window, 'fetch').and.callFake(async (url) =>
      response(String(url).includes('/en/weapon/') ? detail : index));
    const catalog = TestBed.inject(WeaponCatalog);
    await catalog.load('zzz');
    const definition = await catalog.loadDefinition(catalog.entries()[0]);
    expect(weaponCost({
      id: 'copy', entityId: definition.id, game: 'zzz', currentLevel: 0, targetLevel: 11,
      currentPromoted: false, targetPromoted: false,
    }, definition)).toEqual({ 'zzz:weapon-exp': 330, 'zzz:10': 7200 });
    expect(catalog.entries()[0].name).toBe('Engine');
    expect(catalog.entries()[0].beta).toBeFalse();
  });

  it('loads W-Engine indexes and details from the selected character catalog version', async () => {
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async (url) =>
      response(String(url).includes('/en/weapon/') ? detail : index));
    const catalog = TestBed.inject(WeaponCatalog);
    TestBed.inject(CatalogService).zzzSource.set({ version: '3.5.0+123', mode: 'beta' });
    await catalog.load('zzz');
    expect(catalog.entries()[0].beta).toBeTrue();
    await catalog.loadDefinition(catalog.entries()[0]);
    expect(fetchSpy.calls.allArgs().map(([url]) => String(url))).toEqual([
      'https://static.nanoka.cc/zzz/3.5.0+123/weapon.json',
      'https://static.nanoka.cc/zzz/3.5.0+123/en/weapon/12001.json',
    ]);
  });

  it('does not restore a definition fetched before a catalog refresh', async () => {
    let finish!: (value: Response) => void;
    spyOn(window, 'fetch').and.callFake((url) => String(url).includes('/en/weapon/')
      ? new Promise<Response>((resolve) => { finish = resolve; })
      : Promise.resolve(response(index)));
    const catalog = TestBed.inject(WeaponCatalog);
    await catalog.load('zzz');
    const oldRequest = catalog.loadDefinition(catalog.entries()[0]);
    await catalog.load('zzz');
    finish(response(detail));
    await expectAsync(oldRequest).toBeRejectedWithError('Weapon catalog changed; retry');
    expect(catalog.definitions().size).toBe(0);
  });
});

import { Injectable } from '@angular/core';
import { CatalogEntry, object } from '../../data/catalog-common';
import { parseZzzDetail, parseZzzIndex, parseZzzMaterials } from '../../data/zzz-catalog';
import { PlannerEntity } from '../../models/planner.model';
import { CatalogProvider, CatalogSnapshot, ZzzDataMode } from './catalog-provider';
import { fetchSource } from '../source-fetch';

const ZZZ_BASE = 'https://static.nanoka.cc/zzz';

@Injectable({ providedIn: 'root' })
export class ZzzCatalogProvider implements CatalogProvider {
  readonly game = 'zzz' as const;

  async loadCatalog(mode: ZzzDataMode = 'live'): Promise<CatalogSnapshot> {
    const manifest = object(object(await this.json('https://static.nanoka.cc/manifest.json'))['zzz']);
    const version = manifest[mode === 'live' ? 'live' : 'latest'];
    if (typeof version !== 'string' || !/^\d+(?:\.\d+)*(?:\+\d+)?$/.test(version)) {
      throw new Error(`Invalid Nanoka ${mode} version`);
    }
    const base = `${ZZZ_BASE}/${version}`;
    const [index, items] = await Promise.all([
      this.json(`${base}/character.json`),
      this.json(`${base}/en/item.json`),
    ]);
    const entries = parseZzzIndex(index, mode === 'beta').map((entry) => ({ ...entry, sourceVersion: version }));
    const materials = parseZzzMaterials(items);
    if (!entries.length || !materials.size) throw new Error('Empty catalog');
    return { entries, materials, status: `Loaded ${mode} dataset ${version}`, replaceGameMaterials: true,
      zzzSource: { version, mode } };
  }

  async loadEntity(entry: CatalogEntry): Promise<PlannerEntity> {
    const id = entry.id.startsWith('zzz:') ? entry.id.slice('zzz:'.length) : '';
    if (!/^\d+$/.test(id)) throw new Error('Invalid character ID');
    if (!entry.sourceVersion || !/^\d+(?:\.\d+)*(?:\+\d+)?$/.test(entry.sourceVersion)) {
      throw new Error('Missing ZZZ source version; reload catalog');
    }
    const data = await this.json(`${ZZZ_BASE}/${entry.sourceVersion}/en/character/${id}.json`);
    return parseZzzDetail(entry, data);
  }

  private async json(url: string): Promise<unknown> {
    const response = await fetchSource(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
}

import { CatalogEntry } from '../../data/catalog-common';
import { GameId, Material, PlannerEntity } from '../../models/planner.model';

export type ZzzDataMode = 'live' | 'beta';
export interface ZzzSource {
  version: string;
  mode: ZzzDataMode;
}

export interface CatalogSnapshot {
  entries: CatalogEntry[];
  materials: Map<string, Material>;
  status: string;
  replaceGameMaterials?: boolean;
  zzzSource?: ZzzSource;
}

export interface CatalogProvider {
  readonly game: GameId;
  loadCatalog(mode?: ZzzDataMode): Promise<CatalogSnapshot>;
  loadEntity(entry: CatalogEntry): Promise<PlannerEntity>;
}

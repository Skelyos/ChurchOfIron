import { CatalogEntry } from '../../data/catalog-common';
import { GameId, Material, PlannerEntity, UpgradePath } from '../../models/planner.model';

export type ZzzDataMode = 'live' | 'beta';
export interface ZzzSource {
  version: string;
  mode: ZzzDataMode;
}

export interface EndfieldCatalogState {
  version: string;
  levelPath: UpgradePath;
  characterTranslations: unknown;
}

export interface CatalogSnapshot {
  entries: CatalogEntry[];
  materials: Map<string, Material>;
  status: string;
  replaceGameMaterials?: boolean;
  zzzSource?: ZzzSource;
  endfield?: EndfieldCatalogState;
}

export interface CatalogProvider {
  readonly game: GameId;
  loadCatalog(mode?: ZzzDataMode): Promise<CatalogSnapshot>;
  loadEntity(entry: CatalogEntry): Promise<PlannerEntity>;
}

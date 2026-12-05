import { GameId } from '../models/planner.model';

export interface MaterialConversionFamily {
  game: GameId;
  items: readonly string[];
  dismantle: boolean;
}

const zzzFamily = (ids: number[]): MaterialConversionFamily => ({
  game: 'zzz', items: ids.map((id) => `zzz:${id}`), dismantle: true,
});
const wuwaFamily = (prefix: string): MaterialConversionFamily => ({
  game: 'wuwa', items: [1, 2, 3, 4].map((tier) => `wuwa:${prefix}${tier}`), dismantle: false,
});

export const MATERIAL_CONVERSION_FAMILIES: readonly MaterialConversionFamily[] = [
  ...[1, 2, 3, 4, 5, 6, 7].map((type) => zzzFamily([100210 + type, 100220 + type, 100230 + type])),
  ...[0, 1, 2, 3, 5, 6, 7].map((type) => zzzFamily([100110 + type, 100120 + type, 100130 + type])),
  ...[0, 1, 2, 3, 4, 5, 6].map((type) => zzzFamily([101010 + type, 101020 + type, 101030 + type])),
  ...[
    '4110001', '4110002', '4110003', '4110004', '4110005', '4110006', '4110007', '4110008', '4110009',
    '4302001', '4302002', '4302003', '4302004', '4302005',
    '4302101', '4302102', '4302103', '4302104', '4302105',
  ].map(wuwaFamily),
];

import { Material } from '../models/planner.model';

const TIER_PREFIX = /^(?:elementary|intermediate|advanced|trainee|official|senior|basic|buster|specialized|low(?:[- ]frequency)?|medium(?:[- ]frequency)?|high(?:[- ]frequency)?|lf|mf|hf|ff)\s+/i;

const WUWA_MATERIAL_FAMILIES = new Set([
  '4110001', '4110002', '4110003', '4110004', '4110005', '4110006', '4110007', '4110008', '4110009',
  '4302001', '4302002', '4302003', '4302004', '4302005',
  '4302101', '4302102', '4302103', '4302104', '4302105',
]);

const ENDFIELD_MATERIAL_FAMILIES: Record<string, string> = {
  'item_char_break_stage_1_2': 'character promotion',
  'item_char_break_stage_3_4': 'character promotion',
  'item_char_skill_level_1_6': 'character skill',
  'item_char_skill_level_7_12': 'character skill',
  'item_char_skill_level_10_12': 'character skill',
  'item_weapon_break_low': 'weapon promotion',
  'item_weapon_break_high': 'weapon promotion',
};

export function materialFamily(name: string, id: string): string {
  const family = name.trim().replace(TIER_PREFIX, '').trim();
  return (family || id).toLocaleLowerCase();
}

export function materialSortFamily(material: Material): string {
  const component = /^zzz:1010[123]([0-6])$/.exec(material.id);
  if (component) return `zzz:weapon-component:${component[1]}`;
  const wuwa = /^wuwa:(\d{7})[1-4]$/.exec(material.id);
  if (wuwa && WUWA_MATERIAL_FAMILIES.has(wuwa[1])) return `wuwa:family:${wuwa[1]}`;
  const endfield = material.id.startsWith('endfield:') ? ENDFIELD_MATERIAL_FAMILIES[material.id.slice(9)] : undefined;
  if (endfield) return `endfield:family:${endfield}`;
  return `${material.game}:${material.family ?? materialFamily(material.name, material.id)}`;
}

export function materialTier(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

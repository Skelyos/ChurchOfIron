import { GameId, MaterialCost, WeaponInstance } from '../models/planner.model';

export interface WeaponEntry {
  id: string;
  game: GameId;
  name: string;
  type?: string;
  rarity?: number;
  beta?: boolean;
  sourceVersion?: string;
}

export interface WeaponPromotion {
  level: number;
  cost: MaterialCost;
}

export interface WeaponDefinition {
  id: string;
  game: GameId;
  name: string;
  type?: string;
  minimumLevel: number;
  levelCosts: MaterialCost[];
  promotions: WeaponPromotion[];
  costsUnavailable?: string;
}

export function weaponPromotionStage(
  weapon: WeaponDefinition,
  level: number,
  promoted: boolean,
): number {
  return weapon.promotions.filter((promotion) =>
    promotion.level < level || (promotion.level === level && promoted)).length;
}

export function isWeaponCompatible(instance: WeaponInstance, weapon: WeaponDefinition): boolean {
  const maxLevel = weapon.minimumLevel + weapon.levelCosts.length;
  if (instance.entityId !== weapon.id || instance.game !== weapon.game ||
      !Number.isInteger(instance.currentLevel) || !Number.isInteger(instance.targetLevel) ||
      instance.currentLevel < weapon.minimumLevel || instance.targetLevel > maxLevel ||
      instance.currentLevel > instance.targetLevel ||
      typeof instance.currentPromoted !== 'boolean' || typeof instance.targetPromoted !== 'boolean') return false;
  if ((instance.currentPromoted && !weapon.promotions.some((p) => p.level === instance.currentLevel)) ||
      (instance.targetPromoted && !weapon.promotions.some((p) => p.level === instance.targetLevel))) return false;
  return weaponPromotionStage(weapon, instance.currentLevel, instance.currentPromoted) <=
    weaponPromotionStage(weapon, instance.targetLevel, instance.targetPromoted);
}

export function weaponCost(instance: WeaponInstance, weapon: WeaponDefinition): MaterialCost {
  if (weapon.costsUnavailable) throw new Error(weapon.costsUnavailable);
  if (!isWeaponCompatible(instance, weapon)) throw new Error('Invalid weapon progression');
  const total: MaterialCost = {};
  const add = (cost: MaterialCost) => {
    for (const [id, amount] of Object.entries(cost)) total[id] = (total[id] ?? 0) + amount;
  };
  for (let level = instance.currentLevel; level < instance.targetLevel; level++) {
    add(weapon.levelCosts[level - weapon.minimumLevel]);
  }
  const currentStage = weaponPromotionStage(weapon, instance.currentLevel, instance.currentPromoted);
  const targetStage = weaponPromotionStage(weapon, instance.targetLevel, instance.targetPromoted);
  weapon.promotions.slice(currentStage, targetStage).forEach((promotion) => add(promotion.cost));
  return total;
}

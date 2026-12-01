import { GameId, PathRange, PlannerEntity, UpgradePath } from '../models/planner.model';
import { CHARACTER_LEVEL_PATH } from './character-experience';

const PROMOTION_LEVELS: Record<GameId, readonly number[]> = {
  zzz: [10, 20, 30, 40, 50],
  wuwa: [20, 40, 50, 60, 70, 80],
  endfield: [20, 40, 60, 80],
};

export function characterPromotionLevels(entity: PlannerEntity): readonly number[] | null {
  const level = entity.paths.find((path) => path.id === CHARACTER_LEVEL_PATH);
  const promotion = entity.paths.find((path) => path.id === 'promotion');
  const boundaries = PROMOTION_LEVELS[entity.game];
  const maximumLevel = entity.game === 'zzz' ? 60 : 90;
  const prefix = entity.game === 'wuwa' ? 'Ascension' : 'Promotion';
  return level && promotion && promotion.steps.length === boundaries.length &&
    promotion.steps.every((step, index) => step.label === `${prefix} ${index + 1}`) &&
    level.steps.length + 1 === maximumLevel ? boundaries : null;
}

export function characterPromotionStage(level: number, promoted: boolean, boundaries: readonly number[]): number {
  return boundaries.filter((boundary) => boundary < level || (boundary === level && promoted)).length;
}

export function characterLevelPromotionError(
  entity: PlannerEntity, ranges: Record<string, PathRange>,
): string | null {
  const boundaries = characterPromotionLevels(entity);
  const levels = ranges[CHARACTER_LEVEL_PATH];
  const promotions = ranges['promotion'];
  if (!boundaries || !levels || !promotions) return null;
  for (const side of ['current', 'target'] as const) {
    const level = levels[side] + 1;
    const minimum = characterPromotionStage(level, false, boundaries);
    const maximum = characterPromotionStage(level, true, boundaries);
    if (promotions[side] < minimum || promotions[side] > maximum) {
      return `${side === 'current' ? 'Current' : 'Target'} level and ${entity.game === 'wuwa' ? 'ascension' : 'promotion'} do not match. Correct the saved values before saving.`;
    }
  }
  return null;
}

export function characterSkillPrerequisiteError(
  entity: PlannerEntity, ranges: Record<string, PathRange>,
): string | null {
  const levels = ranges[CHARACTER_LEVEL_PATH];
  const core = ranges['core'];
  const corePath = entity.paths.find((path) => path.id === 'core');
  if (!levels || !core || !hasVerifiedCorePrerequisites(entity, corePath)) return null;
  const requiredLevels = [15, 25, 35, 45, 55, 60];
  for (const side of ['current', 'target'] as const) {
    if (core[side] > 0 && levels[side] + 1 < requiredLevels[core[side] - 1]) {
      return `${side === 'current' ? 'Current' : 'Target'} core skill requires character level ${requiredLevels[core[side] - 1]}.`;
    }
  }
  return null;
}

export function hasVerifiedCorePrerequisites(entity: PlannerEntity, path: UpgradePath | undefined): boolean {
  return entity.game === 'zzz' && path?.id === 'core' && path.steps.length === 6 &&
    path.steps.every((step, index) => step.label === `Core ${index + 1}`);
}

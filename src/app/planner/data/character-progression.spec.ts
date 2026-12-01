import { characterLevelPromotionError, characterPromotionLevels, characterPromotionStage, characterSkillPrerequisiteError } from './character-progression';
import { GameId, PlannerEntity } from '../models/planner.model';

function entity(game: GameId, maxLevel: number, promotions: number): PlannerEntity {
  const steps = (count: number) => Array.from({ length: count }, () => ({ label: '', cost: {} }));
  return { id: game, game, name: game, kind: 'character', paths: [
    { id: 'character-level', label: 'Level', levelBased: true, steps: steps(maxLevel - 1) },
    { id: 'promotion', label: 'Promotion', steps: steps(promotions).map((step, i) =>
      ({ ...step, label: `${game === 'wuwa' ? 'Ascension' : 'Promotion'} ${i + 1}` })) },
  ] };
}

describe('character progression boundaries', () => {
  it('distinguishes unpromoted and promoted states at each game boundary', () => {
    for (const [game, max, count, cap] of [
      ['zzz', 60, 5, 10], ['wuwa', 90, 6, 20], ['endfield', 90, 4, 20],
    ] as const) {
      const character = entity(game, max, count);
      const boundaries = characterPromotionLevels(character)!;
      expect(characterPromotionStage(cap, false, boundaries)).toBe(0);
      expect(characterPromotionStage(cap, true, boundaries)).toBe(1);
      expect(characterPromotionStage(cap + 1, false, boundaries)).toBe(1);
      expect(characterLevelPromotionError(character, {
        'character-level': { current: cap - 1, target: cap },
        promotion: { current: 0, target: 0 },
      })).toContain('Target');
      expect(characterLevelPromotionError(character, {
        'character-level': { current: cap - 1, target: cap - 1 },
        promotion: { current: 0, target: 1 },
      })).toBeNull();
    }
  });

  it('does not infer boundaries for incomplete progression data', () => {
    expect(characterPromotionLevels(entity('zzz', 60, 2))).toBeNull();
  });

  it('requires the correct agent level for each ZZZ core skill rank', () => {
    const character = entity('zzz', 60, 5);
    character.paths.push({ id: 'core', label: 'Core', steps: Array.from({ length: 6 }, (_, i) =>
      ({ label: `Core ${i + 1}`, cost: {} })) });
    const ranges = { 'character-level': { current: 13, target: 58 }, core: { current: 1, target: 6 } };
    expect(characterSkillPrerequisiteError(character, ranges)).toContain('Current core skill requires character level 15');
    ranges['character-level'].current = 14;
    expect(characterSkillPrerequisiteError(character, ranges)).toContain('Target core skill requires character level 60');
    ranges['character-level'].target = 59;
    expect(characterSkillPrerequisiteError(character, ranges)).toBeNull();
  });
});

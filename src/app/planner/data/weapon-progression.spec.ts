import { WeaponInstance } from '../models/planner.model';
import { isWeaponCompatible, WeaponDefinition, weaponCost } from './weapon-progression';

describe('weapon progression', () => {
  const weapon: WeaponDefinition = {
    id: 'zzz:weapon:1', game: 'zzz', name: 'Engine', minimumLevel: 0,
    levelCosts: Array.from({ length: 20 }, () => ({ 'zzz:weapon-exp': 10 })),
    promotions: [{ level: 10, cost: { 'zzz:promotion': 2 } }],
  };
  const instance: WeaponInstance = {
    id: 'copy', entityId: weapon.id, game: 'zzz', currentLevel: 0, targetLevel: 10,
    currentPromoted: false, targetPromoted: false,
  };

  it('only includes a boundary promotion when requested or required to pass it', () => {
    expect(weaponCost(instance, weapon)).toEqual({ 'zzz:weapon-exp': 100 });
    expect(weaponCost({ ...instance, targetPromoted: true }, weapon))
      .toEqual({ 'zzz:weapon-exp': 100, 'zzz:promotion': 2 });
    expect(weaponCost({ ...instance, currentLevel: 10, targetLevel: 11 }, weapon))
      .toEqual({ 'zzz:weapon-exp': 10, 'zzz:promotion': 2 });
    expect(weaponCost({ ...instance, currentLevel: 10, currentPromoted: true, targetLevel: 11 }, weapon))
      .toEqual({ 'zzz:weapon-exp': 10 });
  });

  it('rejects reversed stages, invalid levels, and promotion flags away from a cap', () => {
    expect(isWeaponCompatible({ ...instance, currentLevel: 10, currentPromoted: true }, weapon)).toBeFalse();
    expect(isWeaponCompatible({ ...instance, currentLevel: 1, currentPromoted: true }, weapon)).toBeFalse();
    expect(isWeaponCompatible({ ...instance, targetLevel: 21 }, weapon)).toBeFalse();
    expect(() => weaponCost({ ...instance, targetLevel: -1 }, weapon)).toThrowError('Invalid weapon progression');
  });
});

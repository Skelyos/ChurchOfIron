import { isWeaponCompatible, weaponCost } from './weapon-progression';
import { parseEndfieldWeapon, parseEndfieldWeaponEntries } from './endfield-catalog';
import { parseWuwaWeapon, parseWuwaWeaponEntries } from './wuwa-catalog';
import { parseZzzWeapon, parseZzzWeaponEntries } from './zzz-catalog';

describe('weapon catalog data', () => {
  it('parses W-Engine level zero and promotion costs', () => {
    const [entry] = parseZzzWeaponEntries({ '12001': { en: 'Engine', type: 1 } }, true);
    const weapon = parseZzzWeapon(entry, {
      id: 12001,
      level: Object.fromEntries(Array.from({ length: 60 }, (_, level) => [level, { exp: 30 }])),
      materials: '10:7200,101010:2|10:16800,101020:7|10:36000,101020:12|10:60000,101030:6|10:120000,101030:12',
    });
    expect(weaponCost({
      id: 'copy', entityId: entry.id, game: 'zzz', currentLevel: 0, targetLevel: 10,
      currentPromoted: false, targetPromoted: true,
    }, weapon)).toEqual({ 'zzz:weapon-exp': 300, 'zzz:10': 7200, 'zzz:101010': 2 });
  });

  it('calculates the full Nanoka costs for Ode of Resurrected Wings', () => {
    const [entry] = parseZzzWeaponEntries({ '14158': { en: 'Ode of Resurrected Wings', type: 3 } }, true);
    const exp = [
      50, 100, 150, 200, 300, 400, 500, 600, 750, 950,
      1200, 1290, 1380, 1465, 1555, 1640, 1735, 1825, 1910, 2000,
      3120, 3315, 3510, 3705, 3900, 4100, 4295, 4490, 4685, 4880,
      7200, 7600, 8000, 8400, 8800, 9200, 9600, 10000, 10400, 10800,
      11400, 12200, 13000, 13800, 14600, 15400, 16200, 17000, 17800, 18600,
      22800, 24400, 26000, 27600, 29200, 30800, 32400, 34000, 35600, 37200,
    ];
    const weapon = parseZzzWeapon(entry, {
      id: 14158, level: Object.fromEntries(exp.map((value, level) => [level, { exp: value }])),
      materials: '10:12000,101012:4|10:28000,101022:12|10:60000,101022:20|10:100000,101032:10|10:200000,101032:20',
    });
    const instance = {
      id: 'copy', entityId: entry.id, game: 'zzz' as const, currentLevel: 0, targetLevel: 60,
      currentPromoted: false, targetPromoted: false,
    };
    expect(weaponCost(instance, weapon)).toEqual({
      'zzz:weapon-exp': 600000, 'zzz:10': 400000,
      'zzz:101012': 4, 'zzz:101022': 32, 'zzz:101032': 30,
    });
    expect(weaponCost({ ...instance, targetLevel: 10, targetPromoted: true }, weapon)).toEqual({
      'zzz:weapon-exp': 4000, 'zzz:10': 12000, 'zzz:101012': 4,
    });
  });

  it('includes WuWa EXP currency and ascension currency', () => {
    const [entry] = parseWuwaWeaponEntries({ weapons: [{ Id: 21010074, Name: 'Autumntrace', Type: 1, QualityId: 4 }] });
    const levels = Array.from({ length: 90 }, (_, index) => ({ LevelId: 4, Level: index + 1, Exp: 1000 }));
    const breaches = [20, 40, 50, 60, 70, 80].map((level) => ({
      LevelLimit: level, GoldConsume: 8000, Consume: [{ Key: 41100011, Value: 5 }],
    }));
    const weapon = parseWuwaWeapon(entry, { ItemId: 21010074, QualityId: 4, LevelId: 4, Breaches: breaches }, levels);
    expect(weaponCost({
      id: 'copy', entityId: entry.id, game: 'wuwa', currentLevel: 20, targetLevel: 21,
      currentPromoted: false, targetPromoted: false,
    }, weapon)).toEqual({ 'wuwa:weapon-exp': 1000, 'wuwa:2': 8400, 'wuwa:41100011': 5 });
    expect(() => parseWuwaWeapon(entry, {
      ItemId: 21010074, QualityId: 4, LevelId: 4, Breaches: breaches.slice(0, 5),
    }, levels)).toThrowError('Invalid weapon ascension data');
  });

  it('caps one- and two-star WuWa weapons at 70 without including the level-70 ascension', () => {
    for (const rarity of [1, 2]) {
      const id = 21010010 + rarity;
      const [entry] = parseWuwaWeaponEntries({ weapons: [{ Id: id, Name: 'Training', Type: 1, QualityId: rarity }] });
      const levels = Array.from({ length: 69 }, (_, index) => ({ LevelId: rarity, Level: index + 1, Exp: 1000 }));
      const breaches = [20, 40, 50, 60, 70].map((level, index) => ({
        LevelLimit: level, GoldConsume: 2000 * rarity * [1, 2, 4, 6, 8][index],
        Consume: [{ Key: 41100011, Value: 1 }],
      }));
      const weapon = parseWuwaWeapon(entry, { ItemId: id, QualityId: rarity, LevelId: rarity, Breaches: breaches }, levels);
      const instance = {
        id: 'copy', entityId: entry.id, game: 'wuwa' as const, currentLevel: 1, targetLevel: 70,
        currentPromoted: false, targetPromoted: false,
      };
      expect(entry.rarity).toBe(rarity);
      expect(weapon.levelCosts.length).toBe(69);
      expect(weapon.promotions.map((promotion) => promotion.level)).toEqual([20, 40, 50, 60]);
      expect(weaponCost(instance, weapon)).toEqual({
        'wuwa:weapon-exp': 69000, 'wuwa:2': 27600 + 26000 * rarity, 'wuwa:41100011': 4,
      });
      expect(isWeaponCompatible({ ...instance, targetLevel: 71 }, weapon)).toBeFalse();
      expect(isWeaponCompatible({ ...instance, currentLevel: 70, currentPromoted: true }, weapon)).toBeFalse();
      expect(() => parseWuwaWeapon(entry, {
        ItemId: id, QualityId: rarity, LevelId: rarity, Breaches: breaches.slice(0, 3),
      }, levels)).toThrowError('Invalid weapon ascension data');
    }
  });

  it('requires reliable WuWa rarity and retains the 90 cap for three- to five-star weapons', () => {
    const levels = Array.from({ length: 89 }, (_, index) => ({ LevelId: 3, Level: index + 1, Exp: 1000 }));
    const breaches = [20, 40, 50, 60, 70, 80].map((level) => ({
      LevelLimit: level, GoldConsume: 1000, Consume: [{ Key: 41100011, Value: 1 }],
    }));
    for (const rarity of [3, 4, 5]) {
      const [entry] = parseWuwaWeaponEntries({ weapons: [{ Id: 21010013, Name: 'Weapon', Type: 1, QualityId: rarity }] });
      const weapon = parseWuwaWeapon(entry, { ItemId: 21010013, QualityId: rarity, LevelId: 3, Breaches: breaches }, levels);
      expect(weapon.levelCosts.length).toBe(89);
      expect(weapon.promotions.map((promotion) => promotion.level)).toEqual([20, 40, 50, 60, 70, 80]);
      expect(() => parseWuwaWeapon(entry, {
        ItemId: 21010013, QualityId: 1, LevelId: 3, Breaches: breaches,
      }, levels)).toThrowError('Invalid weapon rarity');
      expect(() => parseWuwaWeapon(entry, { ItemId: 21010013, LevelId: 3, Breaches: breaches }, levels))
        .toThrowError('Invalid weapon rarity');
    }
  });

  it('uses Endfield level and tuning templates without counting the initial free stage', () => {
    const id = 'wpn_sword_001';
    const basic = { weaponId: id, weaponType: 1, maxLv: 90, levelTemplateId: 'level', breakthroughTemplateId: 'break' };
    const basics = { [id]: basic };
    const [entry] = parseEndfieldWeaponEntries(basics, new Map([[
      `endfield:${id}`, { id: `endfield:${id}`, game: 'endfield', name: 'Sword' },
    ]]));
    const levels = { level: { list: Array.from({ length: 89 }, (_, index) => ({
      weaponLv: index + 1, lvUpExp: 200, lvUpGold: 10,
    })) } };
    const promotions = { break: { list: [
      { breakthroughShowLv: 0, breakthroughLv: 1, breakItemList: [], breakthroughGold: 0 },
      ...[20, 40, 60, 80].map((level, index) => ({
        breakthroughShowLv: index + 1, breakthroughLv: level,
        breakItemList: [{ id: 'item_weapon_break_low', count: 5 }], breakthroughGold: 2200,
      })),
    ] } };
    const weapon = parseEndfieldWeapon(entry, basics, levels, promotions);
    expect(weaponCost({
      id: 'copy', entityId: entry.id, game: 'endfield', currentLevel: 20, targetLevel: 21,
      currentPromoted: false, targetPromoted: false,
    }, weapon)).toEqual({
      'endfield:weapon-exp': 200, 'endfield:item_gold': 2210, 'endfield:item_weapon_break_low': 5,
    });
  });
});

import { WeaponDefinition } from '../data/weapon-progression';
import { GAMES, Goal, Material, PlannerEntity, WeaponInstance } from '../models/planner.model';
import { aggregateMaterialGroups } from './material-aggregation';

describe('weapon material aggregation', () => {
  const character: PlannerEntity = {
    id: 'zzz:character', game: 'zzz', name: 'Character', kind: 'character',
    paths: [{ id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { 'zzz:10': 30 } }] }],
  };
  const goal: Goal = {
    id: 'goal-1', entityId: character.id, game: 'zzz', weaponId: 'weapon-1',
    ranges: { promotion: { current: 0, target: 1 } },
  };
  const definition: WeaponDefinition = {
    id: 'zzz:weapon:1', game: 'zzz', name: 'Engine', minimumLevel: 0,
    levelCosts: [{ 'zzz:10': 20, 'zzz:weapon-exp': 100 }], promotions: [],
  };
  const weapon: WeaponInstance = {
    id: 'weapon-1', entityId: definition.id, game: 'zzz', currentLevel: 0, targetLevel: 1,
    currentPromoted: false, targetPromoted: false,
  };

  it('allocates a tier family once across character and weapon sections and exposes unused tiers', () => {
    const ids = ['zzz:100211', 'zzz:100221', 'zzz:100231'];
    const materials = new Map(ids.map((id) => [id, { id, name: id, game: 'zzz' } as Material]));
    const entity = { ...character, paths: [{ id: 'promotion', label: 'Promotion',
      steps: [{ label: 'First', cost: { [ids[2]]: 1 } }] }] };
    const engine = { ...definition, levelCosts: [{ [ids[2]]: 1 }] };
    const groups = aggregateMaterialGroups(
      GAMES, [goal], new Map([[entity.id, entity]]), { [ids[0]]: 9 },
      [weapon], new Map([[engine.id, engine]]), materials,
    );
    const rows = groups[0].sections.flatMap((section) => section.rows);
    expect(rows.map((row) => row.materialId).sort()).toEqual([...ids].sort());
    const high = rows.find((row) => row.materialId === ids[2])!;
    expect([high.required, high.owned, high.missing]).toEqual([2, 0, 1]);
    expect(high.conversionSteps?.length).toBe(2);
    expect(high.breakdown?.map((part) => part.required)).toEqual([1, 1]);
    expect(rows.find((row) => row.materialId === ids[0])?.owned).toBe(9);
  });

  it('does not infer recipes from similarly named materials', () => {
    const materials = new Map<string, Material>([
      ['zzz:10', { id: 'zzz:10', name: 'Specialized Example', game: 'zzz', family: 'example', tier: 3 }],
      ['zzz:11', { id: 'zzz:11', name: 'Basic Example', game: 'zzz', family: 'example', tier: 1 }],
    ]);
    const groups = aggregateMaterialGroups(GAMES, [goal], new Map([[character.id, character]]),
      { 'zzz:11': 300 }, [], new Map(), materials);
    expect(groups[0].sections[0].rows[0].missing).toBe(30);
    expect(groups[0].sections[0].rows.length).toBe(1);
  });

  it('uses the WuWa recipe in the upward direction only', () => {
    const ids = ['wuwa:41100011', 'wuwa:41100012', 'wuwa:41100013', 'wuwa:41100014'];
    const materials = new Map(ids.map((id) => [id, { id, name: id, game: 'wuwa' } as Material]));
    const resonator: PlannerEntity = { id: 'wuwa:a', name: 'A', game: 'wuwa', kind: 'character', paths: [{
      id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { [ids[1]]: 1, [ids[3]]: 1 } }],
    }] };
    const wuwaGoal: Goal = { id: 'a', entityId: resonator.id, game: 'wuwa',
      ranges: { promotion: { current: 0, target: 1 } } };
    const rows = aggregateMaterialGroups(GAMES, [wuwaGoal], new Map([[resonator.id, resonator]]),
      { [ids[0]]: 27, [ids[3]]: 1 }, [], new Map(), materials)[0].sections.flatMap((section) => section.rows);
    expect(rows.find((row) => row.materialId === ids[1])?.missing).toBe(0);
    expect(rows.find((row) => row.materialId === ids[1])?.conversionSteps).toEqual([
      { fromId: ids[0], fromAmount: 3, toId: ids[1], toAmount: 1 },
    ]);
    const reverse = aggregateMaterialGroups(GAMES, [wuwaGoal], new Map([[resonator.id, resonator]]),
      { [ids[3]]: 2 }, [], new Map(), materials)[0].sections.flatMap((section) => section.rows);
    expect(reverse.find((row) => row.materialId === ids[1])?.missing).toBe(1);
  });

  it('counts shared instances once and unattached copies separately with shared inventory', () => {
    const groups = aggregateMaterialGroups(
      GAMES, [goal, { ...goal, id: 'goal-2' }], new Map([[character.id, character]]),
      { 'zzz:10': 50 }, [weapon, { ...weapon, id: 'unattached-copy' }],
      new Map([[definition.id, definition]]),
    );
    const shared = groups[0].sections.find((section) => section.id === 'shared-materials')!;
    const currency = shared.rows.find((row) => row.materialId === 'zzz:10')!;
    expect(currency.required).toBe(100);
    expect(currency.owned).toBe(50);
    expect(currency.missing).toBe(50);
    expect(currency.breakdown).toEqual([
      { sectionId: 'promotion', sectionLabel: 'Promotion', required: 60 },
      { sectionId: 'weapon-progression', sectionLabel: 'Weapon Progression', required: 40 },
    ]);
    const weaponSection = groups[0].sections.find((section) => section.id === 'weapon-progression')!;
    expect(weaponSection.rows.find((row) => row.materialId === 'zzz:weapon-exp')?.required).toBe(200);
  });

  it('excludes unavailable or invalid weapons without dropping character costs', () => {
    const groups = aggregateMaterialGroups(
      GAMES, [goal], new Map([[character.id, character]]), {},
      [{ ...weapon, targetLevel: 2 }, { ...weapon, id: 'missing', entityId: 'zzz:weapon:missing' }],
      new Map([[definition.id, definition]]),
    );
    expect(groups[0].sections).toEqual([{
      id: 'promotion', label: 'Promotion', rows: [{
        materialId: 'zzz:10', required: 30, owned: 0, missing: 30,
        characters: [{ id: character.id, name: character.name, required: 30 }],
      }],
    }]);
  });

  it('omits all costs from a weapon with unverified data', () => {
    const groups = aggregateMaterialGroups(
      GAMES, [goal], new Map([[character.id, character]]), {}, [weapon],
      new Map([[definition.id, { ...definition, costsUnavailable: 'Unverified currency' }]]),
    );
    expect(groups[0].sections[0].rows[0].required).toBe(30);
    expect(groups[0].sections.length).toBe(1);
  });
});

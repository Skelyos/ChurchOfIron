import { WeaponDefinition } from '../data/weapon-progression';
import { GAMES, Goal, PlannerEntity, WeaponInstance } from '../models/planner.model';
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

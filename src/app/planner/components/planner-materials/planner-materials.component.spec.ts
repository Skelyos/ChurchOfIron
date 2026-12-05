import { TestBed } from '@angular/core/testing';
import { parseZzzMaterials } from '../../data/zzz-catalog';
import { GAMES, GameId, Goal, Material, PlannerEntity } from '../../models/planner.model';
import { aggregateMaterialGroups } from '../../services/material-aggregation';
import { materialTierBorderColor, PlannerMaterialsComponent } from './planner-materials.component';

describe('planner material display', () => {
  it('places a full-sized conversion button at the top right of the material details', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const row = { required: 2, owned: 0, missing: 2, characters: [] };
    fixture.componentRef.setInput('groups', [{
      game: GAMES[0], sections: [{ id: 'promotion', label: 'Promotion', rows: [
        { ...row, materialId: 'zzz:a' },
        { ...row, materialId: 'zzz:b', conversionActions: [
          { fromId: 'zzz:a', fromAmount: 3, toId: 'zzz:b', toAmount: 1, dependsOn: [] },
        ] },
      ] }],
    }]);
    fixture.componentRef.setInput('materials', new Map());
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const summaries = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.material-summary');
    expect(summaries.length).toBe(2);
    expect(summaries[1].getBoundingClientRect().height).toBe(summaries[0].getBoundingClientRect().height);
    expect(summaries[1].querySelector('button')).toBeNull();
    const details = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.material-details')[1];
    const button = details.querySelector('button')!.getBoundingClientRect();
    const bounds = details.getBoundingClientRect();
    expect(button.height).toBe(32);
    expect(button.top).toBe(bounds.top + 12);
    expect(button.right).toBe(bounds.right - 12);
    fixture.destroy();
  });

  it('keeps a conversion family visible until its suggested conversions are applied', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const ids = ['zzz:100211', 'zzz:100221', 'zzz:100231'];
    const materials = new Map(ids.map((id, index) => [id, {
      id, game: 'zzz' as const, name: ['Basic Seal', 'Advanced Seal', 'Specialty Seal'][index], tier: index + 1,
    }]));
    const entity: PlannerEntity = { id: 'zzz:a', game: 'zzz', name: 'A', kind: 'character', paths: [{
      id: 'promotion', label: 'Promotion', steps: [{ label: 'Promotion', cost: { [ids[2]]: 1 } }],
    }] };
    const goal: Goal = { id: 'a', game: 'zzz', entityId: entity.id, ranges: { promotion: { current: 0, target: 1 } } };
    const update = (inventory: Record<string, number>) => {
      fixture.componentRef.setInput('inventory', inventory);
      fixture.componentRef.setInput('groups', aggregateMaterialGroups(GAMES, [goal],
        new Map([[entity.id, entity]]), inventory, [], new Map(), materials));
    };
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.componentInstance.inventoryChange.subscribe(({ materialId, amount }) => update({ [materialId]: amount }));
    update({});
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    const low = root.querySelector<HTMLInputElement>('[aria-label="Owned Basic Seal"]')!;
    low.focus();
    low.value = '3';
    low.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    low.value = '9';
    low.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(document.activeElement).toBe(low);
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    low.blur();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    expect(root.querySelector('[aria-label="Review conversions for Specialty Seal"]')).not.toBeNull();
    expect(root.querySelector('[aria-label="Owned Specialty Seal"]')?.closest('.material-card')?.textContent)
      .toContain('Missing 0');
    update({ [ids[1]]: 3 });
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    expect(root.querySelector('[aria-label="Review conversions for Specialty Seal"]')).not.toBeNull();
    update({ [ids[2]]: 1 });
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(0);
    expect(root.textContent).toContain('No missing materials for this filter');
    const toggle = root.querySelector<HTMLButtonElement>('mat-slide-toggle button[role="switch"]')!;
    toggle.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    expect(root.querySelector('[aria-label="Review conversions for Specialty Seal"]')).toBeNull();
    toggle.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(0);
    update({});
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card input').length).toBe(3);
    fixture.destroy();
  });

  it('checks conversion-family completion across sections independently of other families', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const ids = ['zzz:100211', 'zzz:100221', 'zzz:100231', 'zzz:100212', 'zzz:100222', 'zzz:100232'];
    const materials = new Map(ids.map((id) => [id, { id, game: 'zzz' as const, name: id }]));
    const entity: PlannerEntity = { id: 'zzz:a', game: 'zzz', name: 'A', kind: 'character', paths: [
      { id: 'promotion', label: 'Promotion', steps: [{ label: 'Promotion', cost: { [ids[0]]: 1, [ids[5]]: 1 } }] },
      { id: 'core', label: 'Core', steps: [{ label: 'Core', cost: { [ids[2]]: 1 } }] },
    ] };
    const goal: Goal = { id: 'a', game: 'zzz', entityId: entity.id, ranges: {
      promotion: { current: 0, target: 1 }, core: { current: 0, target: 1 },
    } };
    const inventory = { [ids[0]]: 1, [ids[5]]: 1 };
    fixture.componentRef.setInput('groups', aggregateMaterialGroups(
      GAMES, [goal], new Map([[entity.id, entity]]), inventory, [], new Map(), materials,
    ));
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('inventory', inventory);
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    for (const id of ids.slice(0, 3)) {
      expect(root.querySelector(`[aria-label="Owned ${id}"]`)).not.toBeNull();
    }
    for (const id of ids.slice(3)) {
      expect(root.querySelector(`[aria-label="Owned ${id}"]`)).toBeNull();
    }
    root.querySelector<HTMLButtonElement>('mat-slide-toggle button[role="switch"]')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(6);
    fixture.destroy();
  });

  it('collapses game groups independently and retains their state when filters hide them', async () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const groups = GAMES.slice(0, 2).map((game, index) => ({
      game,
      sections: [{ id: 'promotion', label: 'Promotion', rows: [{
        materialId: `${game.id}:item`, required: 2, owned: 1, missing: 1,
        characters: [{ id: `character-${index}`, name: `Character ${index}`, required: 2 }],
      }] }],
    }));
    fixture.componentRef.setInput('groups', groups);
    fixture.componentRef.setInput('materials', new Map());
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const button = (index: number) => root.querySelector<HTMLButtonElement>(
      `[aria-controls="materials-game-${groups[index].game.id}"]`)!;
    const content = (index: number) => root.querySelector<HTMLElement>(
      `#materials-game-${groups[index].game.id}`)!;
    expect(button(0).getAttribute('aria-expanded')).toBe('true');
    expect(content(0).hidden).toBeFalse();
    expect(content(1).hidden).toBeFalse();
    button(0).click();
    fixture.detectChanges();
    expect(button(0).getAttribute('aria-expanded')).toBe('false');
    expect(content(0).hidden).toBeTrue();
    expect(getComputedStyle(content(0)).display).toBe('none');
    expect(content(1).hidden).toBeFalse();

    fixture.componentRef.setInput('groups', [groups[1]]);
    fixture.detectChanges();
    expect(root.querySelector(`#materials-game-${groups[0].game.id}`)).toBeNull();
    fixture.componentRef.setInput('groups', groups);
    fixture.detectChanges();
    expect(content(0).hidden).toBeTrue();
    expect(button(0).getAttribute('aria-expanded')).toBe('false');
    button(0).click();
    fixture.detectChanges();
    expect(content(0).hidden).toBeFalse();
    expect(button(0).getAttribute('aria-expanded')).toBe('true');
    await fixture.whenStable();
    expect(content(0).querySelector<HTMLInputElement>('input')?.value).toBe('1');
    fixture.destroy();
  });

  it('keeps an edited completed item until blur', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const group = {
      game: GAMES[0],
      sections: [{ id: 'promotion', label: 'Promotion', rows: [
        { materialId: 'zzz:shared', required: 10, owned: 3, missing: 7, characters: [
          { id: 'a', name: 'Alpha', required: 4 }, { id: 'b', name: 'Beta', required: 6 },
        ] },
        { materialId: 'zzz:done', required: 2, owned: 2, missing: 0, characters: [
          { id: 'a', name: 'Alpha', required: 2 },
        ] },
        { materialId: 'zzz:other', required: 1, owned: 0, missing: 1, characters: [
          { id: 'b', name: 'Beta', required: 1 },
        ] },
      ] }],
    };
    fixture.componentRef.setInput('groups', [group]);
    fixture.componentRef.setInput('materials', new Map());
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.material-card').length).toBe(2);
    const input = root.querySelector<HTMLInputElement>('[aria-label="Owned zzz:shared"]')!;
    const card = input.closest('.material-card')!;
    expect(card.textContent).toContain('Required 10');
    expect(card.querySelector('details')).toBeNull();
    expect(card.querySelector('.material-characters')?.textContent).toContain('Alpha');
    expect(card.querySelector('.material-characters')?.textContent).toContain('Beta');
    input.dispatchEvent(new Event('focus'));
    group.sections[0].rows[0] = { ...group.sections[0].rows[0], owned: 10, missing: 0 };
    fixture.componentRef.setInput('groups', [{ ...group }]);
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Owned zzz:shared"]')).not.toBeNull();
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(1);
    const toggle = root.querySelector<HTMLButtonElement>('mat-slide-toggle button[role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(root.querySelectorAll('.material-card').length).toBe(1);
    fixture.destroy();
  });

  it('displays the EXP total and item plan supplied by the selected aggregate', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    fixture.componentRef.setInput('groups', [{
      game: GAMES[0],
      sections: [{ id: 'character-leveling', label: 'Character Leveling', rows: [{
        materialId: 'zzz:character-exp', required: 100, owned: 0, missing: 100,
        characters: [{ id: 'b', name: 'Beta', required: 100 }],
      }] }],
    }]);
    fixture.componentRef.setInput('materials', new Map());
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Character EXP needed: 100');
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    fixture.destroy();
  });

  it('keeps all WuWa EXP tiers while missing and hides the family when fully covered', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    fixture.componentRef.setInput('groups', [{
      game: GAMES.find((game) => game.id === 'wuwa')!,
      sections: [{ id: 'character-leveling', label: 'Character Leveling', rows: [{
        materialId: 'wuwa:character-exp', required: 1200, owned: 0, missing: 1200,
        characters: [{ id: 'wuwa:character', name: 'Character', required: 1200 }],
      }] }],
    }]);
    fixture.componentRef.setInput('materials', new Map([
      ['wuwa:43010004', { id: 'wuwa:43010004', game: 'wuwa', name: 'Premium Resonance Potion', family: 'premium resonance potion', tier: 5 }],
      ['wuwa:43010003', { id: 'wuwa:43010003', game: 'wuwa', name: 'Advanced Resonance Potion', family: 'resonance potion', tier: 4 }],
      ['wuwa:43010002', { id: 'wuwa:43010002', game: 'wuwa', name: 'Medium Resonance Potion', family: 'resonance potion', tier: 3 }],
      ['wuwa:43010001', { id: 'wuwa:43010001', game: 'wuwa', name: 'Basic Resonance Potion', family: 'resonance potion', tier: 2 }],
    ]));
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.componentInstance.inventoryChange.subscribe(({ materialId, amount }) =>
      fixture.componentRef.setInput('inventory', { [materialId]: amount }));
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const inputs = () => root.querySelectorAll<HTMLInputElement>('.material-card input');
    expect(inputs().length).toBe(4);
    const order = () => Array.from(inputs(), (input) => input.getAttribute('aria-label'));
    const originalOrder = order();
    expect(originalOrder).toEqual([
      'Owned Premium Resonance Potion', 'Owned Advanced Resonance Potion',
      'Owned Medium Resonance Potion', 'Owned Basic Resonance Potion',
    ]);
    const high = root.querySelector<HTMLInputElement>('[aria-label="Owned Premium Resonance Potion"]')!;
    high.focus();
    fixture.detectChanges();
    expect(document.activeElement).toBe(high);
    expect(order()).toEqual(originalOrder);
    high.value = '1';
    high.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(document.activeElement).toBe(high);
    expect(inputs().length).toBe(1);
    expect(root.querySelector('.material-section')?.textContent).toContain('Character EXP needed: 1,200');
    expect(root.querySelector<HTMLInputElement>('[aria-label="Owned Premium Resonance Potion"]')?.value).toBe('1');
    high.blur();
    fixture.detectChanges();
    expect(inputs().length).toBe(0);
    const toggle = root.querySelector<HTMLButtonElement>('mat-slide-toggle button[role="switch"]')!;
    toggle.click();
    fixture.detectChanges();
    expect(order()).toEqual(originalOrder);
    const visibleHigh = root.querySelector<HTMLInputElement>('[aria-label="Owned Premium Resonance Potion"]')!;
    visibleHigh.value = '0';
    visibleHigh.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    toggle.click();
    fixture.detectChanges();
    expect(order()).toEqual(originalOrder);
    fixture.destroy();
  });

  it('animates recognized boss sheets and retains a still frame or placeholder as needed', () => {
    const materials = parseZzzMaterials({
      '110003': { name: 'Finale Dance Shoes', rank: 4, icon: 'ExBigBoss003' },
    });
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    fixture.componentRef.setInput('groups', [{
      game: GAMES.find((game) => game.id === 'zzz')!,
      sections: [{ id: 'core', label: 'Core Skill', rows: [
        { materialId: 'zzz:110003', required: 1, owned: 0, missing: 1, characters: [] },
      ] }],
    }]);
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const icon = root.querySelector<HTMLImageElement>('.sprite-icon img')!;
    const container = icon.parentElement!;
    const load = (width: number, height: number) => {
      Object.defineProperty(icon, 'naturalWidth', { configurable: true, value: width });
      Object.defineProperty(icon, 'naturalHeight', { configurable: true, value: height });
      icon.dispatchEvent(new Event('load'));
      fixture.detectChanges();
    };

    load(2048, 2048);
    expect(container.classList.contains('sprite-sheet')).toBeTrue();
    expect(icon.classList.contains('sprite-120')).toBeTrue();
    if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      const animation = icon.getAnimations()[0];
      expect(animation).toBeDefined();
      expect(container.clientHeight).toBeGreaterThan(0);
      animation.pause();
      animation.currentTime = 435;
      expect(parseFloat(getComputedStyle(icon).left)).toBeCloseTo(0, 1);
      expect(parseFloat(getComputedStyle(icon).top)).toBeCloseTo(-container.clientHeight, 1);
      animation.currentTime = 3990;
      expect(parseFloat(getComputedStyle(icon).left)).toBeCloseTo(-2 * container.clientWidth, 1);
      expect(parseFloat(getComputedStyle(icon).top)).toBeCloseTo(-9 * container.clientHeight, 1);
    } else {
      expect(icon.getAnimations().length).toBe(0);
    }
    load(2048, 1024);
    expect(icon.classList.contains('sprite-60')).toBeTrue();
    expect(icon.classList.contains('sprite-120')).toBeFalse();
    if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      const animation = icon.getAnimations()[0];
      animation.pause();
      animation.currentTime = 1990;
      expect(parseFloat(getComputedStyle(icon).left)).toBeCloseTo(-7 * container.clientWidth, 1);
      expect(parseFloat(getComputedStyle(icon).top)).toBeCloseTo(-4 * container.clientHeight, 1);
    }
    load(2048, 512);
    expect(container.classList.contains('sprite-sheet')).toBeTrue();
    expect(icon.classList.contains('sprite-60')).toBeFalse();
    load(156, 156);
    expect(container.classList.contains('sprite-sheet')).toBeFalse();
    icon.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(root.querySelector('.material-icon-placeholder')).not.toBeNull();
    fixture.destroy();
  });

  it('uses the game-specific rarity scale and leaves unknown tiers unbordered', () => {
    const cases: { game: GameId; colors: string[] }[] = [
      { game: 'zzz', colors: ['#aeb6c2', '#68aef0', '#ae83e7', '#e8b85b'] },
      { game: 'wuwa', colors: ['#aeb6c2', '#70c98a', '#68aef0', '#ae83e7', '#e8b85b'] },
      { game: 'endfield', colors: ['#aeb6c2', '#70c98a', '#68aef0', '#ae83e7', '#e8b85b', '#e8894f'] },
    ];
    for (const { game, colors } of cases) {
      colors.forEach((color, index) => {
        expect(materialTierBorderColor({ id: 'item', game, name: 'Item', tier: index + 1 })).toBe(color);
      });
      expect(materialTierBorderColor({ id: 'item', game, name: 'Item' })).toBeUndefined();
      expect(materialTierBorderColor({ id: 'item', game, name: 'Item', tier: 99 })).toBeUndefined();
    }
    expect(materialTierBorderColor(undefined)).toBeUndefined();
  });

  it('sorts promotion material families by highest-tier name and retains borders when an icon fails', () => {
    const materials = parseZzzMaterials({
      '100211': { name: 'Basic Attack Certification Seal', rank: 1 },
      '100221': { name: 'Advanced Attack Certification Seal', rank: 2 },
      '100231': { name: "Pioneer's Certification Seal", rank: 3, icon: 'Assets/AvatarRankDamage03.png' },
      '100212': { name: 'Basic Stun Certification Seal', rank: 1 },
      '100232': { name: 'Buster Certification Seal', rank: 3 },
      '471': { name: 'Seal of Contract', rank: 4 },
    });
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const rows = [...materials.keys()].map((materialId) => ({
      materialId, required: 1, owned: 0, missing: 1, characters: [],
    }));
    fixture.componentRef.setInput('groups', [{
      game: GAMES.find((game) => game.id === 'zzz')!,
      sections: [{ id: 'promotion', label: 'Promotion', rows }],
    }]);
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const cards = Array.from(root.querySelectorAll<HTMLElement>('.material-card'));
    expect(cards.map((card) => card.querySelector('h4')?.textContent?.trim())).toEqual([
      'Seal of Contract', 'Buster Certification Seal', 'Basic Stun Certification Seal', "Pioneer's Certification Seal",
      'Advanced Attack Certification Seal', 'Basic Attack Certification Seal',
    ]);
    const icon = cards[3].querySelector<HTMLImageElement>('img')!;
    expect(icon.style.borderColor).toBe('rgb(174, 131, 231)');
    icon.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const placeholder = cards[3].querySelector<HTMLElement>('.material-icon-placeholder')!;
    expect(placeholder.classList.contains('tier-border')).toBeTrue();
    expect(placeholder.style.borderColor).toBe('rgb(174, 131, 231)');
    expect(cards[5].querySelector<HTMLElement>('.material-icon-placeholder')?.style.borderColor).toBe('rgb(174, 182, 194)');
    fixture.destroy();
  });

  it('prioritizes EXP and ZZZ skill chips in each section, then orders material families', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const row = (materialId: string) => ({
      materialId, required: 1, owned: 0, missing: 1,
      characters: [{ id: 'character', name: 'Character', required: 1 }],
    });
    const sections = [
      { game: GAMES.find((game) => game.id === 'zzz')!, id: 'skill-leveling', ids: [
        'zzz:unknown', 'zzz:100110', 'zzz:other-chip', 'zzz:100131', 'zzz:100111',
        'zzz:100130', 'zzz:high-b', 'zzz:high-a', 'zzz:character-exp', 'zzz:100941',
      ] },
      { game: GAMES.find((game) => game.id === 'wuwa')!, id: 'weapon-progression', ids: [
        'wuwa:low', 'wuwa:weapon-exp', 'wuwa:high',
      ] },
      { game: GAMES.find((game) => game.id === 'endfield')!, id: 'shared-materials', ids: [
        'endfield:low', 'endfield:combat-exp', 'endfield:carrier-exp', 'endfield:weapon-exp', 'endfield:high',
        'endfield:item_char_skill_crown',
      ] },
    ];
    fixture.componentRef.setInput('groups', sections.map(({ game, id, ids }) => ({
      game, sections: [{ id, label: id, rows: ids.map(row) }],
    })));
    fixture.componentRef.setInput('materials', new Map<string, Material>([
      ['zzz:100110', { id: 'zzz:100110', game: 'zzz', name: 'Basic Physical Chip', tier: 1 }],
      ['zzz:100130', { id: 'zzz:100130', game: 'zzz', name: 'Specialized Physical Chip', tier: 3 }],
      ['zzz:100111', { id: 'zzz:100111', game: 'zzz', name: 'Basic Burn Chip', tier: 1 }],
      ['zzz:100131', { id: 'zzz:100131', game: 'zzz', name: 'Specialized Burn Chip', tier: 3 }],
      ['zzz:other-chip', { id: 'zzz:other-chip', game: 'zzz', name: 'W-Engine Chip', tier: 4 }],
      ['zzz:high-b', { id: 'zzz:high-b', game: 'zzz', name: 'Beta', tier: 3 }],
      ['zzz:high-a', { id: 'zzz:high-a', game: 'zzz', name: 'Alpha', tier: 3 }],
      ['zzz:100941', { id: 'zzz:100941', game: 'zzz', name: 'Hamster Cage Pass', tier: 4 }],
      ['endfield:item_char_skill_crown', { id: 'endfield:item_char_skill_crown', game: 'endfield', name: 'Mark of Perseverance', tier: 5 }],
      ['zzz:unknown', { id: 'zzz:unknown', game: 'zzz', name: 'Unknown' }],
      ['wuwa:low', { id: 'wuwa:low', game: 'wuwa', name: 'Low', tier: 1 }],
      ['wuwa:high', { id: 'wuwa:high', game: 'wuwa', name: 'High', tier: 5 }],
      ['endfield:low', { id: 'endfield:low', game: 'endfield', name: 'Low', tier: 1 }],
      ['endfield:high', { id: 'endfield:high', game: 'endfield', name: 'High', tier: 6 }],
    ]));
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.detectChanges();

    const ids = () => fixture.componentInstance.displayGroups().map((group) =>
      group.sections[0].rows.map((item) => item.materialId));
    const expected = [
      ['zzz:300003', 'zzz:300002', 'zzz:300001', 'zzz:100941',
        'zzz:100131', 'zzz:100111', 'zzz:100130', 'zzz:100110',
        'zzz:other-chip', 'zzz:high-a', 'zzz:high-b', 'zzz:unknown'],
      ['wuwa:43020004', 'wuwa:43020003', 'wuwa:43020002', 'wuwa:43020001', 'wuwa:high', 'wuwa:low'],
      ['endfield:item_expcard_stage2_high', 'endfield:item_expcard_stage2_low',
        'endfield:item_expcard_stage1_high', 'endfield:item_expcard_stage1_mid', 'endfield:item_expcard_stage1_low',
        'endfield:item_weapon_expcard_high', 'endfield:item_weapon_expcard_mid', 'endfield:item_weapon_expcard_low',
        'endfield:item_char_skill_crown', 'endfield:high', 'endfield:low'],
    ];
    expect(ids()).toEqual(expected);
    fixture.componentRef.setInput('inventory', { 'wuwa:43020004': 1 });
    fixture.detectChanges();
    expect(ids()).toEqual([expected[0], ['wuwa:high', 'wuwa:low'], expected[2]]);
    fixture.destroy();
  });

  it('groups named progression series using cached material metadata', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    const materials = new Map<string, Material>([
      ['wuwa:41100084', { id: 'wuwa:41100084', game: 'wuwa', name: 'Intact Exoswarm Pendant', tier: 5, family: 'intact exoswarm pendant' }],
      ['wuwa:41100083', { id: 'wuwa:41100083', game: 'wuwa', name: 'Chipped Exoswarm Pendant', tier: 4, family: 'chipped exoswarm pendant' }],
      ['wuwa:41100082', { id: 'wuwa:41100082', game: 'wuwa', name: 'Worn Exoswarm Pendant', tier: 3, family: 'worn exoswarm pendant' }],
      ['wuwa:41100081', { id: 'wuwa:41100081', game: 'wuwa', name: 'Fractured Exoswarm Pendant', tier: 2, family: 'fractured exoswarm pendant' }],
      ['wuwa:43021024', { id: 'wuwa:43021024', game: 'wuwa', name: 'Reverb Combustor', tier: 5, family: 'reverb combustor' }],
      ['wuwa:43021023', { id: 'wuwa:43021023', game: 'wuwa', name: 'Remnant Combustor', tier: 4, family: 'remnant combustor' }],
      ['wuwa:43021022', { id: 'wuwa:43021022', game: 'wuwa', name: 'Aftertune Combustor', tier: 3, family: 'aftertune combustor' }],
      ['wuwa:43021021', { id: 'wuwa:43021021', game: 'wuwa', name: 'Incomplete Combustor', tier: 2, family: 'incomplete combustor' }],
      ['endfield:item_weapon_break_low', { id: 'endfield:item_weapon_break_low', game: 'endfield', name: 'Cast Die', tier: 3 }],
      ['endfield:item_weapon_break_high', { id: 'endfield:item_weapon_break_high', game: 'endfield', name: 'Heavy Cast Die', tier: 4 }],
      ['endfield:other', { id: 'endfield:other', game: 'endfield', name: 'Gem', tier: 3 }],
      ['zzz:101010', { id: 'zzz:101010', game: 'zzz', name: 'Attack Component', tier: 1, family: 'attack component' }],
      ['zzz:101020', { id: 'zzz:101020', game: 'zzz', name: 'Reinforced Attack Component', tier: 2, family: 'reinforced attack component' }],
      ['zzz:101030', { id: 'zzz:101030', game: 'zzz', name: 'Specialized Attack Component', tier: 3, family: 'attack component' }],
    ]);
    const row = (materialId: string, missing: number) => ({
      materialId, required: 1, owned: 1 - missing, missing, characters: [],
    });
    const wuwaIds = ['wuwa:43021022', 'wuwa:41100081', 'wuwa:43021024', 'wuwa:41100083',
      'wuwa:43021021', 'wuwa:41100084', 'wuwa:43021023', 'wuwa:41100082'];
    fixture.componentRef.setInput('groups', [
      { game: GAMES.find((game) => game.id === 'zzz')!, sections: [{
        id: 'weapon-progression', label: 'Weapon Progression', rows: [
          row('zzz:101010', 1), row('zzz:101020', 1), row('zzz:101030', 1),
        ],
      }] },
      { game: GAMES.find((game) => game.id === 'wuwa')!, sections: [{
        id: 'weapon-progression', label: 'Weapon Progression', rows: wuwaIds.map((id) => row(id, id.endsWith('84') ? 0 : 1)),
      }] },
      { game: GAMES.find((game) => game.id === 'endfield')!, sections: [{
        id: 'weapon-progression', label: 'Weapon Progression', rows: [
          row('endfield:item_weapon_break_low', 1), row('endfield:other', 1), row('endfield:item_weapon_break_high', 1),
        ],
      }] },
    ]);
    fixture.componentRef.setInput('materials', materials);
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.componentInstance.showCompleted.set(true);
    fixture.detectChanges();
    const ids = () => fixture.componentInstance.displayGroups().map((group) =>
      group.sections[0].rows.map((item) => item.materialId));
    expect(ids()).toEqual([
      ['zzz:101030', 'zzz:101020', 'zzz:101010'],
      ['wuwa:41100084', 'wuwa:41100083', 'wuwa:41100082', 'wuwa:41100081',
        'wuwa:43021024', 'wuwa:43021023', 'wuwa:43021022', 'wuwa:43021021'],
      ['endfield:item_weapon_break_high', 'endfield:item_weapon_break_low', 'endfield:other'],
    ]);
    fixture.componentInstance.showCompleted.set(false);
    fixture.detectChanges();
    expect(ids()[1]).toEqual([
      'wuwa:41100083', 'wuwa:41100082', 'wuwa:41100081',
      'wuwa:43021024', 'wuwa:43021023', 'wuwa:43021022', 'wuwa:43021021',
    ]);
    fixture.destroy();
  });
});

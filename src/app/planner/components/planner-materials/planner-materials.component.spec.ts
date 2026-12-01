import { TestBed } from '@angular/core/testing';
import { parseZzzMaterials } from '../../data/zzz-catalog';
import { GAMES, GameId } from '../../models/planner.model';
import { materialTierBorderColor, PlannerMaterialsComponent } from './planner-materials.component';

describe('planner material display', () => {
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
    fixture.componentRef.setInput('characters', [
      { id: 'character-0', name: 'Character 0' }, { id: 'character-1', name: 'Character 1' },
    ]);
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

    fixture.componentInstance.selectedCharacter.set('character-1');
    fixture.detectChanges();
    expect(root.querySelector(`#materials-game-${groups[0].game.id}`)).toBeNull();
    fixture.componentInstance.selectedCharacter.set('');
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

  it('filters materials without reallocating shared totals and keeps an edited completed item until blur', () => {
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
    fixture.componentRef.setInput('characters', [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.material-card').length).toBe(2);
    const select = root.querySelector<HTMLSelectElement>('select')!;
    select.value = 'a';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(1);
    expect(root.querySelector('.material-card')?.textContent).toContain('Required 10');
    expect(root.textContent).toContain('remain shared');
    expect(root.querySelector('.material-card details')).toBeNull();
    expect(root.querySelector('.material-characters')?.textContent).toContain('Alpha');
    expect(root.querySelector('.material-characters')?.textContent).toContain('Beta');

    const input = root.querySelector<HTMLInputElement>('[aria-label="Owned zzz:shared"]')!;
    input.dispatchEvent(new Event('focus'));
    group.sections[0].rows[0] = { ...group.sections[0].rows[0], owned: 10, missing: 0 };
    fixture.componentRef.setInput('groups', [{ ...group }]);
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Owned zzz:shared"]')).not.toBeNull();
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(0);
    root.querySelector<HTMLInputElement>('.material-filters input[type="checkbox"]')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(2);

    fixture.componentRef.setInput('characters', [{ id: 'b', name: 'Beta' }]);
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    fixture.destroy();
  });

  it('retains the shared EXP item plan when filtering by a contributing character', () => {
    const fixture = TestBed.createComponent(PlannerMaterialsComponent);
    fixture.componentRef.setInput('groups', [{
      game: GAMES[0],
      sections: [{ id: 'character-leveling', label: 'Character Leveling', rows: [{
        materialId: 'zzz:character-exp', required: 3100, owned: 0, missing: 3100,
        characters: [{ id: 'a', name: 'Alpha', required: 3000 }, { id: 'b', name: 'Beta', required: 100 }],
      }] }],
    }]);
    fixture.componentRef.setInput('materials', new Map());
    fixture.componentRef.setInput('inventory', {});
    fixture.componentRef.setInput('unresolvedInventory', []);
    fixture.componentRef.setInput('characters', [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }]);
    fixture.componentInstance.selectedCharacter.set('b');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Character EXP needed: 3,100');
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    fixture.destroy();
  });

  it('keeps all WuWa EXP item inputs available when the suggestion changes or is fully covered', () => {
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
    expect(order()).toEqual(originalOrder);
    expect(inputs().length).toBe(4);
    expect(root.querySelector('.material-section')?.textContent).toContain('Character EXP needed: 1,200');
    expect(Array.from(root.querySelectorAll('.material-summary')).every((summary) =>
      summary.textContent?.includes('Missing 0'))).toBeTrue();
    expect(root.querySelector<HTMLInputElement>('[aria-label="Owned Premium Resonance Potion"]')?.value).toBe('1');
    high.value = '0';
    high.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(document.activeElement).toBe(high);
    expect(order()).toEqual(originalOrder);
    high.blur();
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

  it('sorts promotion families by descending tier and retains borders when an icon fails', () => {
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
      "Pioneer's Certification Seal", 'Advanced Attack Certification Seal', 'Basic Attack Certification Seal',
      'Seal of Contract', 'Buster Certification Seal', 'Basic Stun Certification Seal',
    ]);
    const icon = cards[0].querySelector<HTMLImageElement>('img')!;
    expect(icon.style.borderColor).toBe('rgb(174, 131, 231)');
    icon.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    const placeholder = cards[0].querySelector<HTMLElement>('.material-icon-placeholder')!;
    expect(placeholder.classList.contains('tier-border')).toBeTrue();
    expect(placeholder.style.borderColor).toBe('rgb(174, 131, 231)');
    expect(cards[2].querySelector<HTMLElement>('.material-icon-placeholder')?.style.borderColor).toBe('rgb(174, 182, 194)');
    fixture.destroy();
  });
});

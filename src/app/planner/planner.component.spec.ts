import { signal } from '@angular/core';
import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatSelect } from '@angular/material/select';
import { OverlayContainer } from '@angular/cdk/overlay';
import { MatDialog } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { PlannerComponent } from './planner.component';
import { CatalogService } from './services/catalog-service';
import { EMPTY_STATE, PlannerStorage } from './services/planner-storage';
import { CatalogEntry } from './data/catalog-common';
import { Material, PlannerEntity } from './models/planner.model';
import { CharacterModalComponent } from './modals/character-modal/character-modal.component';
import { PlannerStore } from './services/planner-store';
import { EventsModalComponent } from './modals/events-modal/events-modal.component';
import { StaminaSettingsModalComponent } from './modals/stamina-settings-modal/stamina-settings-modal.component';
import { characterLevelPath } from './data/character-experience';
import { parseEndfieldLevelPath } from './data/endfield-catalog';
import { WeaponCatalog } from './services/weapon-catalog';
import { WeaponModalComponent, WeaponModalData } from './modals/weapon-modal/weapon-modal.component';
import { WeaponDefinition, WeaponEntry } from './data/weapon-progression';
import { EventFeed } from './services/event-feed';
import { AppUpdate } from './services/app-update';
import { PlannerCache } from './services/planner-cache';
import { serverEventInput } from './services/event-time';
import { eventStateKey, serverEventDate } from './services/event-recurrence';

describe('planner dialogs', () => {
  const entry: CatalogEntry = { id: 'zzz:1', name: 'Test character', game: 'zzz', attributes: [], beta: true };
  const entity: PlannerEntity = {
    ...entry, kind: 'character',
    paths: [{ id: 'promotion', label: 'Promotion', steps: [
      { label: 'First', cost: { 'zzz:1': 2 } }, { label: 'Second', cost: { 'zzz:1': 3 } },
    ] }],
  };
  const weaponEntry = { id: 'zzz:weapon:1', game: 'zzz' as const, name: 'Test engine', type: '1' };
  const weaponDefinition: WeaponDefinition = {
    ...weaponEntry, minimumLevel: 0,
    levelCosts: [{ 'zzz:1': 10, 'zzz:weapon-exp': 100 }], promotions: [],
  };
  let overlay: HTMLElement;

  beforeEach(async () => {
    localStorage.setItem('planner-view-v1', JSON.stringify({ showHiddenEvents: true }));
    const entities = signal(new Map<string, PlannerEntity>());
    await TestBed.configureTestingModule({
      imports: [PlannerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: AppUpdate, useValue: {
          version: 'test', build: 'test', ready: signal(false), error: signal(''),
        } },
        { provide: PlannerCache, useValue: {
          error: signal(''), read: async () => undefined, write: async () => {}, report: () => {},
        } },
        { provide: PlannerStorage, useValue: { load: () => structuredClone(EMPTY_STATE), save: () => {} } },
        { provide: CatalogService, useValue: {
          entries: signal([entry]), entities, materials: signal(new Map([['zzz:1', {
            id: 'zzz:1', game: 'zzz', name: 'Material', iconUrl: 'https://static.nanoka.cc/assets/zzz/IconCoin.webp',
          }]])),
          status: signal({ zzz: 'Loaded test', wuwa: 'Loaded test', endfield: 'Loaded test' }), load: async () => {},
          zzzSource: signal(null),
          snapshot: () => ({ entries: [], entities: [], materials: [], status: 'Loaded test', zzzSource: null, endfield: null }),
          restore: () => {},
          invalidate: () => {},
          loadEntity: async () => {
            entities.update((value) => new Map(value).set(entity.id, entity));
            return entity;
          },
        } },
        { provide: WeaponCatalog, useValue: {
          entries: signal([weaponEntry]), definitions: signal(new Map([[weaponEntry.id, weaponDefinition]])),
          status: signal({ zzz: 'Loaded test', wuwa: 'Loaded test', endfield: 'Loaded test' }),
          snapshot: () => ({ entries: [], definitions: [], status: 'Loaded test', wuwaLevels: null, endfield: null }),
          restore: () => {},
          load: async () => {}, invalidate: () => {}, loadDefinition: async () => weaponDefinition,
        } },
        { provide: EventFeed, useValue: {
          state: signal({
            zzz: { events: [], version: null, loading: false, error: null, refreshedAt: null },
            wuwa: { events: [], version: null, loading: false, error: null, refreshedAt: null },
            endfield: { events: [], version: null, loading: false, error: null, refreshedAt: null },
          }),
          load: async () => {}, restore: async () => {},
        } },
      ],
    }).compileComponents();
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });

  function clickText(root: ParentNode, text: string): void {
    const button = Array.from(root.querySelectorAll('button')).find((item) => item.textContent?.trim() === text);
    if (!button) throw new Error(`Button not found: ${text}`);
    button.click();
  }

  function selectEventGame(name: string): void {
    const select = overlay.querySelector<HTMLElement>('mat-select');
    if (!select) throw new Error('Game selector not found');
    select.click();
    flushMicrotasks();
    tick(500);
    const option = Array.from(overlay.querySelectorAll<HTMLElement>('mat-option'))
      .find((item) => item.textContent?.trim() === name);
    if (!option) throw new Error(`Game option not found: ${name}`);
    option.click();
    flushMicrotasks();
    tick(500);
  }

  function checkKeepOpen(): void {
    const checkbox = overlay.querySelector<HTMLInputElement>('mat-checkbox input');
    if (!checkbox) throw new Error('Keep open checkbox not found');
    expect(checkbox.checked).toBeFalse();
    checkbox.click();
    expect(checkbox.checked).toBeTrue();
  }

  function characterModal(): CharacterModalComponent {
    const instance = TestBed.inject(MatDialog).openDialogs[0]?.componentInstance;
    if (!(instance instanceof CharacterModalComponent)) throw new Error('Character modal not found');
    return instance;
  }

  function eventsModal(): EventsModalComponent {
    const instance = TestBed.inject(MatDialog).openDialogs[0]?.componentInstance;
    if (!(instance instanceof EventsModalComponent)) throw new Error('Events modal not found');
    return instance;
  }

  function weaponModal(): WeaponModalComponent {
    const dialogs = TestBed.inject(MatDialog).openDialogs;
    const instance = dialogs[dialogs.length - 1]?.componentInstance;
    if (!(instance instanceof WeaponModalComponent)) throw new Error('Weapon modal not found');
    return instance;
  }

  function staminaModal(): StaminaSettingsModalComponent {
    const instance = TestBed.inject(MatDialog).openDialogs[0]?.componentInstance;
    if (!(instance instanceof StaminaSettingsModalComponent)) throw new Error('Stamina settings modal not found');
    return instance;
  }

  function expectDialogActions(labels: string[]): void {
    const actions = overlay.querySelector<HTMLElement>('mat-dialog-actions');
    if (!actions) throw new Error('Dialog actions not found');
    const buttons = Array.from(actions.querySelectorAll<HTMLButtonElement>('button'));
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(labels);
    const bounds = actions.getBoundingClientRect();
    expect(buttons[0].getBoundingClientRect().left - bounds.left).toBeLessThan(32);
    expect(bounds.right - buttons[buttons.length - 1].getBoundingClientRect().right).toBeLessThan(32);
  }

  it('restores a cached game offline and marks affected tab titles as potentially stale', fakeAsync(() => {
    const savedEntry = { ...entry, sourceVersion: '3.3' };
    const cached = {
      schema: 1, game: 'zzz', mode: 'live', refreshedAt: new Date().toISOString(),
      catalog: { entries: [savedEntry], entities: [{ ...entity, sourceVersion: '3.3' }],
        materials: [{ id: 'zzz:1', game: 'zzz' as const, name: 'Material' }],
        status: 'Loaded live dataset 3.3', zzzSource: { mode: 'live' as const, version: '3.3' }, endfield: null },
      weapons: { entries: [{ ...weaponEntry, sourceVersion: '3.3' }], definitions: [weaponDefinition],
        status: 'Loaded weapon data', wuwaLevels: null, endfield: null },
    };
    const cache = TestBed.inject(PlannerCache);
    spyOn(cache, 'read').and.callFake(async (key) => key === 'game:zzz:live' ? cached : undefined);
    const restoreCatalog = spyOn(TestBed.inject(CatalogService), 'restore');
    const restoreWeapons = spyOn(TestBed.inject(WeaponCatalog), 'restore');
    spyOnProperty(navigator, 'onLine', 'get').and.returnValue(false);
    const fixture = TestBed.createComponent(PlannerComponent);
    flushMicrotasks();
    fixture.detectChanges();
    expect(restoreCatalog).toHaveBeenCalledWith('zzz', cached.catalog);
    expect(restoreWeapons).toHaveBeenCalledWith('zzz', cached.weapons);
    expect(fixture.componentInstance.gameData().zzz.cached).toBeTrue();
    expect(fixture.nativeElement.querySelector('#goals-tab').getAttribute('aria-label')).toContain('data may be stale');
    expect(fixture.nativeElement.querySelector('#goals-tab mat-icon')?.textContent).toContain('warning');
    fixture.destroy();
  }));

  it('retains the last coherent cache and refresh time when a game refresh fails', fakeAsync(() => {
    const savedEntry = { ...entry, sourceVersion: '3.3' };
    const cached = {
      schema: 1, game: 'zzz', mode: 'live', refreshedAt: new Date().toISOString(),
      catalog: { entries: [savedEntry], entities: [], materials: [{ id: 'zzz:1', game: 'zzz' as const, name: 'Material' }],
        status: 'Loaded live dataset 3.3', zzzSource: { mode: 'live' as const, version: '3.3' }, endfield: null },
      weapons: { entries: [{ ...weaponEntry, sourceVersion: '3.3' }], definitions: [],
        status: 'Loaded weapon data', wuwaLevels: null, endfield: null },
    };
    spyOn(TestBed.inject(PlannerCache), 'read').and.callFake(async (key) => key === 'game:zzz:live' ? cached : undefined);
    const catalog = TestBed.inject(CatalogService);
    const weapons = TestBed.inject(WeaponCatalog);
    spyOn(catalog, 'snapshot').and.returnValue(cached.catalog);
    spyOn(weapons, 'snapshot').and.returnValue(cached.weapons);
    const restore = spyOn(catalog, 'restore');
    spyOn(catalog, 'load').and.callFake(async (game) => {
      if (game === 'zzz') catalog.status.update((status) => ({ ...status, zzz: 'Unable to load: HTTP 503' }));
    });
    const fixture = TestBed.createComponent(PlannerComponent);
    flushMicrotasks();
    void fixture.componentInstance.loadCatalog();
    flushMicrotasks();
    expect(restore).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.gameData().zzz.refreshedAt).toBe(cached.refreshedAt);
    expect(fixture.componentInstance.gameData().zzz.error).toContain('503');
    expect(fixture.componentInstance.gameData().zzz.cached).toBeTrue();
    fixture.destroy();
  }));

  it('marks game data and event feeds stale only after their respective refresh intervals', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.filter.set('zzz');
    component.online.set(true);
    component.now.set(new Date('2026-12-01T23:59:59Z'));
    component.gameData.update((state) => ({
      ...state, zzz: { refreshedAt: '2026-12-01T00:00:00Z', cached: true, loading: false, error: null },
    }));
    component.eventFeed.state.update((state) => ({
      ...state, zzz: { ...state.zzz, refreshedAt: '2026-12-01T23:00:00Z' },
    }));
    expect(component.staleGames()).toBeFalse();
    expect(component.staleEvents()).toBeFalse();
    component.now.set(new Date('2026-12-02T00:00:00Z'));
    expect(component.staleGames()).toBeTrue();
    expect(component.staleEvents()).toBeTrue();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#events-tab').getAttribute('aria-label')).toContain('Manage settings');
    fixture.destroy();
  });

  it('offers an explicit reload confirmation only after an app update is ready', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-label="Update available"]')).toBeNull();
    TestBed.inject(AppUpdate).ready.set(true);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('[aria-label="Update available"]').click();
    flushMicrotasks();
    expect(overlay.textContent).toContain('Unsaved dialog edits will be lost');
    clickText(overlay, 'Cancel');
    flushMicrotasks();
    fixture.destroy();
  }));

  it('switches sections with accessible tabs and keeps collapsed warnings visible', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    component.store.addGoal(entity, { promotion: { current: 2, target: 1 } });
    component.store.addGoal({ ...entity, id: 'zzz:unresolved' });
    component.store.saveWeapon({
      id: 'saved-weapon', entityId: 'zzz:unknown', game: 'zzz', currentLevel: 0, targetLevel: 1,
      currentPromoted: false, targetPromoted: false,
    });

    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs.map((tab) => tab.textContent?.trim()))
      .toEqual(['Materials', 'Events', 'Goals', 'Weapons', 'Manage settings']);
    const goals = root.querySelector<HTMLButtonElement>('#goals-tab')!;
    const weapons = root.querySelector<HTMLButtonElement>('#weapons-tab')!;
    const events = root.querySelector<HTMLButtonElement>('#events-tab')!;
    expect(goals.getAttribute('aria-selected')).toBe('true');
    expect(root.querySelector<HTMLElement>('#weapons-panel')?.hidden).toBeTrue();
    expect(root.querySelector<HTMLElement>('#events-panel')?.hidden).toBeTrue();
    expect(root.querySelector('details.overview app-planner-events')).toBeNull();
    const overview = root.querySelector<HTMLDetailsElement>('details.overview')!;
    overview.open = true;
    const stamina = overview.querySelector<HTMLElement>('.stamina-card')!;
    const container = overview.querySelector<HTMLElement>('.planner-overview')!;
    expect(stamina.getBoundingClientRect().width).toBeGreaterThan(0);
    expect(stamina.getBoundingClientRect().width).toBeCloseTo(container.clientWidth - 24, 0);
    const goalRows = root.querySelectorAll<HTMLDetailsElement>('app-planner-goals details');
    expect(goalRows.length).toBe(2);
    expect(goalRows[0].open).toBeFalse();
    expect(goalRows[0].querySelector('.warning-icon')?.getAttribute('aria-label')).toContain('excluded from totals');
    expect(goalRows[1].querySelector('.warning-icon')?.getAttribute('aria-label')).toContain('costs are unavailable');
    goalRows[0].querySelector('summary')!.click();
    expect(goalRows[0].open).toBeTrue();
    expect(goalRows[0].querySelector('button')?.textContent).toContain('Edit build');

    goals.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(weapons.getAttribute('aria-selected')).toBe('true');
    expect(root.querySelector<HTMLElement>('#goals-panel')?.hidden).toBeTrue();
    expect(root.querySelector<HTMLElement>('#weapons-panel')?.hidden).toBeFalse();
    const weapon = root.querySelector<HTMLElement>('app-planner-weapons .detail-card')!;
    expect(weapon.querySelector('details')).toBeNull();
    const editWeapon = spyOn(component, 'openWeaponDialog');
    const deleteWeapon = spyOn(component, 'deleteWeapon');
    const buttons = weapon.querySelectorAll<HTMLButtonElement>('button');
    expect(buttons.length).toBe(2);
    buttons[0].click();
    buttons[1].click();
    expect(editWeapon).toHaveBeenCalledWith(component.store.weapons()[0]);
    expect(deleteWeapon).toHaveBeenCalledWith(component.store.weapons()[0]);
    expect(weapon.querySelector('.warning-icon')?.getAttribute('aria-label')).toContain('costs are omitted');
    weapons.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    goals.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(events.getAttribute('aria-selected')).toBe('true');
    expect(root.querySelector<HTMLElement>('#events-panel')?.hidden).toBeFalse();
    expect(root.querySelector<HTMLElement>('#weapons-panel')?.hidden).toBeTrue();
    fixture.destroy();
  });

  it('switches ZZZ data mode and remembers it across visits', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    flushMicrotasks();
    const component = fixture.componentInstance;
    const load = spyOn(component.catalog, 'load').and.resolveTo();
    const clearCharacters = spyOn(component.catalog, 'invalidate').and.callThrough();
    const clearWeapons = spyOn(component.weaponCatalog, 'invalidate').and.callThrough();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('#settings-tab')!.click();
    fixture.detectChanges();
    expect(root.querySelector('#settings-tab')?.getAttribute('aria-selected')).toBe('true');
    expect(component.zzzDataMode()).toBe('live');
    clickText(root.querySelector('#settings-panel')!, 'Beta');
    fixture.detectChanges();
    flushMicrotasks();
    expect(component.zzzDataMode()).toBe('beta');
    expect(clearCharacters).toHaveBeenCalledWith('zzz');
    expect(clearWeapons).toHaveBeenCalledWith('zzz');
    expect(load).toHaveBeenCalledWith('zzz', 'beta');
    fixture.destroy();
    const second = TestBed.createComponent(PlannerComponent);
    second.detectChanges();
    flushMicrotasks();
    expect(second.componentInstance.zzzDataMode()).toBe('beta');
    expect(load).toHaveBeenCalledWith('zzz', 'beta');
    second.destroy();
  }));

  it('shows character and weapon source statuses by game in settings and retries them', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.filter.set('wuwa');
    component.activeTab.set('settings');
    component.catalog.status.set({
      zzz: 'Loaded live dataset 3.3', wuwa: 'Loaded live Encore.moe data', endfield: 'Unable to load: HTTP 503',
    });
    component.weaponCatalog.status.set({
      zzz: 'Loaded live W-Engine data 3.3', wuwa: 'Loaded weapon data', endfield: 'Weapon data unavailable: HTTP 503',
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const sections = root.querySelectorAll<HTMLElement>('#settings-panel .game-settings');
    expect(sections.length).toBe(3);
    expect(sections[0].textContent).toContain('Zenless Zone Zero');
    expect(sections[0].textContent).toContain("Nanoka's live dataset");
    expect(sections[0].textContent).toContain('Characters: Loaded live dataset 3.3');
    expect(sections[0].textContent).toContain('W-Engines: Loaded live W-Engine data 3.3');
    expect(sections[1].textContent).toContain('Wuthering Waves');
    expect(sections[1].textContent).toContain('Encore.moe');
    expect(sections[1].textContent).toContain('WutheringData');
    expect(sections[1].textContent).toContain('Characters: Loaded live Encore.moe data');
    expect(sections[1].textContent).toContain('Weapons: Loaded weapon data');
    expect(sections[2].textContent).toContain('Arknights: Endfield');
    expect(sections[2].textContent).toContain('Endfield Assets');
    expect(sections[2].textContent).toContain('Outfitting costs are excluded pending verification');
    expect(sections[2].textContent).toContain('Characters: Unable to load: HTTP 503');
    expect(sections[2].textContent).toContain('Weapons: Weapon data unavailable: HTTP 503');
    expect(root.querySelector('#weapons-panel')?.textContent).not.toContain('Loaded weapon data');
    expect(root.querySelector('#weapons-panel [aria-label="Toggle weapon data information"]')).toBeNull();
    const retry = spyOn(component, 'loadCatalog').and.resolveTo();
    clickText(root.querySelector('#settings-panel')!, 'Refresh data');
    expect(retry).toHaveBeenCalled();
    fixture.destroy();
  });

  it('shows per-game event refresh status and filters read-only automatic and manual events', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const feed = TestBed.inject(EventFeed);
    const refresh = spyOn(feed, 'load').and.resolveTo();
    component.now.set(new Date('2026-12-01T12:00:00Z'));
    component.store.saveEvent({
      id: 'manual', game: 'zzz', name: 'Manual ended', description: '',
      startsAt: '2026-11-29T00:00:00Z', endsAt: '2026-11-30T00:00:00Z', source: 'manual',
    });
    feed.state.update((state) => ({
      ...state,
      zzz: { ...state.zzz, events: [{ id: 'auto', game: 'zzz', name: 'Automatic', description: '',
        startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-02T00:00:00Z',
        source: 'starrailassistant', category: 'activity' }], loading: false, error: 'HTTP 503',
        refreshedAt: '2026-11-30T00:00:00Z' },
      wuwa: { ...state.wuwa, loading: true },
    }));
    component.showHiddenEvents.set(true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll<HTMLElement>('.event-card');
    expect(cards.length).toBe(2);
    expect(cards[0].textContent).not.toContain('StarRailAssistant');
    expect(cards[0].querySelector('app-event-actions')).not.toBeNull();
    expect(cards[1].textContent).toContain('Manual ended');
    expect(cards[1].querySelector('app-event-actions [aria-label="Delete event"]')).not.toBeNull();
    expect(cards[1].querySelectorAll('.event-actions button').length).toBe(1);
    expect(component.store.exportJson()).not.toContain('Automatic');
    expect(root.querySelector('#events-tab')?.getAttribute('aria-label')).toContain('Manage settings');
    const toggle = root.querySelector<HTMLButtonElement>('[aria-label="Show hidden events"]')!;
    toggle.click();
    fixture.detectChanges();
    expect(component.visibleEvents().map((event) => event.name)).toEqual(['Automatic']);
    expect(Array.from(root.querySelectorAll('app-planner-event-summary li'), (item) => item.textContent?.trim()))
      .toEqual(['1 current', '0 upcoming', '1 ended', '0 completed']);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(JSON.parse(localStorage.getItem('planner-view-v1')!).showHiddenEvents).toBeFalse();
    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(component.visibleEvents()).toEqual([]);
    component.activeTab.set('settings');
    fixture.detectChanges();
    const sections = root.querySelectorAll<HTMLElement>('#settings-panel .game-settings');
    expect(sections[0].textContent).toContain('Unable to refresh: HTTP 503');
    expect(sections[0].textContent).toContain('previous results may be stale');
    expect(sections[0].textContent).toContain(component.eventDate('2026-11-30T00:00:00Z'));
    expect(sections[1].textContent).toContain('Loading...');
    expect(sections[2].textContent).toContain('Never');
    feed.state.update((state) => ({ ...state, wuwa: { ...state.wuwa, loading: false } }));
    fixture.detectChanges();
    clickText(root.querySelector('#settings-panel')!, 'Refresh data');
    expect(refresh).toHaveBeenCalledWith('zzz');
    expect(refresh).toHaveBeenCalledWith('wuwa');
    expect(refresh).toHaveBeenCalledWith('endfield');
    fixture.destroy();
    const reopened = TestBed.createComponent(PlannerComponent);
    expect(reopened.componentInstance.showHiddenEvents()).toBeFalse();
    reopened.destroy();
  });

  it('orders events by running (ending soonest), upcoming (starting soonest), then ended', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    const event = (id: string, startsAt: string, endsAt: string) => component.store.saveEvent({
      id, game: 'zzz', name: id, description: '', startsAt, endsAt, source: 'manual',
    });
    event('upcoming-late', '2026-12-15T00:00:00Z', '2026-12-16T00:00:00Z');
    event('ended-old', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z');
    event('running-late', '2026-12-01T00:00:00Z', '2026-12-20T00:00:00Z');
    event('upcoming-soon', '2026-12-11T00:00:00Z', '2026-12-30T00:00:00Z');
    event('ended-recent', '2026-12-01T00:00:00Z', '2026-12-09T00:00:00Z');
    event('running-soon', '2026-12-09T00:00:00Z', '2026-12-12T00:00:00Z');
    component.showHiddenEvents.set(true);
    expect(component.visibleEvents().map((item) => item.name)).toEqual([
      'running-soon', 'running-late', 'upcoming-soon', 'upcoming-late', 'ended-recent', 'ended-old',
    ]);
    expect(component.eventSummary()).toEqual({ current: 2, upcoming: 2, ended: 2, completed: 0 });
    component.showHiddenEvents.set(false);
    expect(component.visibleEvents().map((item) => item.name)).toEqual(['running-soon', 'running-late']);
    expect(component.eventSummary()).toEqual({ current: 2, upcoming: 2, ended: 2, completed: 0 });
    component.filter.set('wuwa');
    expect(component.eventSummary()).toEqual({ current: 0, upcoming: 0, ended: 0, completed: 0 });
    fixture.destroy();
  });

  it('shows upcoming events only when requested or once their start time is reached', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    component.showHiddenEvents.set(false);
    component.store.saveEvent({
      id: 'upcoming', game: 'zzz', name: 'Upcoming', description: '', source: 'manual',
      startsAt: '2026-12-10T00:01:00Z', endsAt: '2026-12-11T00:00:00Z',
    });
    component.activeTab.set('events');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const toggle = root.querySelector<HTMLButtonElement>('[aria-label="Show hidden events"]')!;
    expect(toggle.title).toContain('upcoming');
    expect(root.querySelector('.event-card')).toBeNull();
    expect(component.eventSummary().upcoming).toBe(1);
    toggle.click();
    fixture.detectChanges();
    expect(root.querySelector('.event-card')?.textContent).toContain('Upcoming');
    toggle.click();
    component.now.set(new Date('2026-12-10T00:01:00Z'));
    fixture.detectChanges();
    expect(root.querySelector('.event-card')?.textContent).toContain('Upcoming');
    expect(component.eventSummary()).toEqual({ current: 1, upcoming: 0, ended: 0, completed: 0 });
    fixture.destroy();
  });

  it('applies local overrides, snoozes and completion to events', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    component.showHiddenEvents.set(false);
    component.eventFeed.state.update((state) => ({
      ...state,
      zzz: { ...state.zzz, events: [{
        id: 'feed', game: 'zzz', name: 'Feed', description: 'old',
        startsAt: '2026-12-09T00:00:00Z', endsAt: '2026-12-20T00:00:00Z',
        source: 'starrailassistant', category: 'activity',
      }] },
    }));
    for (const id of ['a', 'b']) {
      component.store.saveEvent({
        id, game: 'zzz', name: id, description: '',
        startsAt: '2026-12-09T00:00:00Z', endsAt: '2026-12-20T00:00:00Z', source: 'manual',
      });
    }
    component.store.setEventOverride('feed', { name: 'Fixed', endsAt: '2026-12-25T00:00:00Z' });
    expect(component.visibleEvents().find((event) => event.id === 'feed'))
      .toEqual(jasmine.objectContaining({ name: 'Fixed', description: 'old', endsAt: '2026-12-25T00:00:00Z' }));
    component.store.hideEvent('a', '2026-12-12T00:00:00Z');
    component.store.completeEvent('b');
    expect(component.visibleEvents().map((event) => event.id)).toEqual(['feed']);
    expect(component.eventSummary()).toEqual({ current: 2, upcoming: 0, ended: 0, completed: 1 });
    component.showHiddenEvents.set(true);
    const items = component.eventsByGame()[0].events;
    expect(items.map((item) => item.event.id).sort()).toEqual(['a', 'b', 'feed']);
    expect(items.find((item) => item.event.id === 'a')?.hiddenUntil).toBeDefined();
    expect(items.find((item) => item.event.id === 'b')?.completed).toBeTrue();
    expect(items.find((item) => item.event.id === 'feed')?.edited).toBeTrue();
    component.showHiddenEvents.set(false);
    component.now.set(new Date('2026-12-13T00:00:00Z'));
    expect(component.visibleEvents().map((event) => event.id).sort()).toEqual(['a', 'feed']);
    component.store.removeEvent('b');
    expect(component.store.eventCompleted()).toEqual({});
    fixture.destroy();
  });

  it('confirms deletion of custom events in every event state', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    component.showHiddenEvents.set(true);
    for (const id of ['active', 'hidden', 'completed', 'ended']) {
      component.store.saveEvent({
        id, game: 'zzz', name: id, description: '', source: 'manual',
        startsAt: id === 'active' ? '2026-12-09T23:00:00Z' : '2026-12-09T00:00:00Z',
        endsAt: id === 'ended' ? '2026-12-09T12:00:00Z' :
          id === 'active' ? '2026-12-10T12:00:00Z' : '2026-12-20T00:00:00Z',
        ...(id === 'active' ? {
          timeBasis: 'server' as const, recurrence: { frequency: 'daily' as const, end: { type: 'never' as const } },
        } : {}),
      });
    }
    component.store.hideEvent('hidden', '2026-12-12T00:00:00Z');
    component.store.completeEvent('completed');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    for (const [id, otherActions] of [
      ['active', ['Complete event', 'Edit event', 'Snooze event']],
      ['hidden', ['Unhide event', 'Complete event', 'Edit event']],
      ['completed', ['Restore event', 'Edit event']],
      ['ended', []],
    ] as const) {
      const card = Array.from(root.querySelectorAll<HTMLElement>('.event-card'))
        .find((item) => item.querySelector('.event-name')?.textContent?.trim() === id)!;
      const buttons = Array.from(card.querySelectorAll<HTMLButtonElement>('.event-actions button'));
      expect(buttons.map((button) => button.getAttribute('aria-label') ?? button.textContent?.trim()))
        .toEqual([...otherActions, 'Delete event']);
      expect(buttons[buttons.length - 1].closest('app-event-actions')).not.toBeNull();
      buttons[buttons.length - 1].click();
      tick(500);
      fixture.detectChanges();
      expect(component.store.events().some((event) => event.id === id)).toBeTrue();
      expect(overlay.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Confirm event deletion');
      expect(overlay.textContent).toContain(`Delete "${id}"?`);
      if (id === 'active') {
        expect(overlay.textContent).toContain('entire repeating series');
        clickText(overlay, 'Cancel');
        tick(500);
        fixture.detectChanges();
        expect(component.store.events().some((event) => event.id === id)).toBeTrue();
        buttons[buttons.length - 1].click();
        tick(500);
        fixture.detectChanges();
      } else {
        expect(overlay.textContent).not.toContain('entire repeating series');
      }
      clickText(overlay, 'Delete');
      tick(500);
      fixture.detectChanges();
      expect(component.store.events().some((event) => event.id === id)).toBeFalse();
    }
    expect(component.store.events()).toEqual([]);
    fixture.destroy();
  }));

  it('uses compact state actions and hides complete and edit for ended events', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    component.showHiddenEvents.set(true);
    for (const id of ['hidden', 'completed', 'both', 'ended-completed']) {
      component.store.saveEvent({
        id, game: 'zzz', name: id, description: '', source: 'manual',
        startsAt: '2026-12-01T00:00:00Z',
        endsAt: id === 'ended-completed' ? '2026-12-09T00:00:00Z' : '2026-12-20T00:00:00Z',
      });
    }
    component.store.hideEvent('hidden', '2026-12-12T00:00:00Z');
    component.store.hideEvent('both', '2026-12-12T00:00:00Z');
    for (const id of ['completed', 'both', 'ended-completed']) component.store.completeEvent(id);
    component.eventFeed.state.update((state) => ({ ...state, zzz: { ...state.zzz, events: [{
      id: 'ended-feed', game: 'zzz', name: 'ended-feed', description: '', source: 'starrailassistant',
      category: 'activity', startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-09T00:00:00Z',
    }] } }));
    component.activeTab.set('events');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const card = (name: string) => Array.from(root.querySelectorAll<HTMLElement>('.event-card'))
      .find((element) => element.querySelector('.event-name')?.textContent?.trim() === name)!;
    const actions = (name: string) => Array.from(card(name).querySelectorAll<HTMLButtonElement>('.event-actions button'))
      .map((button) => button.getAttribute('aria-label'));
    expect(actions('hidden')).toEqual(['Unhide event', 'Complete event', 'Edit event', 'Delete event']);
    expect(actions('completed')).toEqual(['Restore event', 'Edit event', 'Delete event']);
    expect(actions('both')).toEqual(['Unhide event', 'Restore event', 'Edit event', 'Delete event']);
    expect(actions('ended-completed')).toEqual(['Restore event', 'Delete event']);
    expect(actions('ended-feed')).toEqual([]);
    expect(card('ended-feed').querySelector('.event-actions')).toBeNull();
    const endedCard = card('ended-feed');
    const countdown = endedCard.querySelector('.event-countdown')!;
    expect(endedCard.getBoundingClientRect().right - countdown.getBoundingClientRect().right).toBeGreaterThanOrEqual(16);
    expect(card('hidden').querySelectorAll('.snooze button').length).toBe(4);
    const complete = spyOn(component, 'completeEvent');
    const edit = spyOn(component, 'openEventsDialog');
    card('hidden').querySelector<HTMLButtonElement>('[aria-label="Complete event"]')!.click();
    card('completed').querySelector<HTMLButtonElement>('[aria-label="Edit event"]')!.click();
    expect(complete).toHaveBeenCalledWith(jasmine.objectContaining({ id: 'hidden' }));
    expect(edit).toHaveBeenCalledWith(jasmine.objectContaining({ id: 'completed' }));
    card('hidden').querySelector<HTMLButtonElement>('[aria-label="Unhide event"]')!.click();
    card('both').querySelector<HTMLButtonElement>('[aria-label="Restore event"]')!.click();
    fixture.detectChanges();
    expect(component.store.eventHidden()['hidden']).toBeUndefined();
    expect(component.store.eventCompleted()['both']).toBeUndefined();
    expect(component.store.eventHidden()['both']).toBeDefined();
    expect(card('both').querySelector('.event-toggle')?.getAttribute('aria-expanded')).toBe('false');
    fixture.destroy();
  });

  it('resets an edited automatic event only from its edit dialog', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-10T00:00:00Z'));
    component.eventFeed.state.update((state) => ({
      ...state,
      zzz: { ...state.zzz, events: [{
        id: 'feed-reset', game: 'zzz', name: 'Original', description: '',
        startsAt: '2026-12-09T00:00:00Z', endsAt: '2026-12-20T00:00:00Z',
        source: 'starrailassistant', category: 'activity',
      }] },
    }));
    component.store.setEventOverride('feed-reset', { name: 'Edited' });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector<HTMLElement>('.event-card')!;
    expect(card.textContent).toContain('Edited');
    expect(card.textContent).not.toContain('Reset to original');
    expect(card.querySelector('[aria-label="Delete event"]')).toBeNull();
    card.querySelector<HTMLButtonElement>('[aria-label="Edit event"]')!.click();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Edit automatic event');
    clickText(overlay, 'Reset to original');
    tick(500);
    fixture.detectChanges();
    expect(component.store.eventOverrides()['feed-reset']).toBeUndefined();
    expect(root.querySelector('.event-card')?.textContent).toContain('Original');
    fixture.destroy();
  }));

  it('groups events by game and follows the game filter', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.store.saveEvent({
      id: 'zzz-event', game: 'zzz', name: 'ZZZ event', description: '',
      startsAt: '2026-12-02T00:00:00Z', endsAt: '2026-12-03T00:00:00Z', source: 'manual',
    });
    component.eventFeed.state.update((state) => ({
      ...state,
      wuwa: { ...state.wuwa, events: [{
        id: 'wuwa-event', game: 'wuwa', name: 'WuWa event', description: '',
        startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-03T00:00:00Z',
        source: 'starrailassistant', category: 'activity', coverUrl: 'https://example.com/wuwa.png',
      }] },
    }));
    component.activeTab.set('events');
    fixture.detectChanges();
    const events = fixture.nativeElement.querySelector('app-planner-events') as HTMLElement;
    expect(events.querySelector('.event-cover')).toBeNull();
    const wuwaCard = Array.from(events.querySelectorAll<HTMLElement>('.event-card'))
      .find((card) => card.querySelector('.event-name')?.textContent?.trim() === 'WuWa event')!;
    wuwaCard.querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    const cover = events.querySelector<HTMLImageElement>('.event-cover')!;
    expect(cover.getAttribute('src')).toBe('https://example.com/wuwa.png');
    expect(events.querySelectorAll('.event-cover').length).toBe(1);
    wuwaCard.querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    expect(events.querySelector('.event-cover')).toBeNull();
    wuwaCard.querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    events.querySelector<HTMLImageElement>('.event-cover')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(events.querySelector('.event-cover')).toBeNull();
    let headings = Array.from(events.querySelectorAll('h3'));
    expect(headings.map((heading) => heading.textContent?.trim()))
      .toEqual(['Zenless Zone Zero', 'Wuthering Waves', 'Arknights: Endfield']);
    expect(headings[0].nextElementSibling?.textContent).toContain('ZZZ event');
    expect(headings[1].nextElementSibling?.textContent).toContain('WuWa event');
    expect(headings[2].nextElementSibling?.textContent).toContain('No events for Arknights: Endfield');

    component.filter.set('wuwa');
    fixture.detectChanges();
    headings = Array.from(events.querySelectorAll('h3'));
    expect(headings.map((heading) => heading.textContent?.trim())).toEqual(['Wuthering Waves']);
    expect(events.textContent).toContain('WuWa event');
    expect(events.textContent).not.toContain('ZZZ event');
    fixture.destroy();
  });

  it('remembers independent card expansion without toggling when event actions are used', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-01T12:00:00Z'));
    for (const id of ['one', 'two']) {
      component.store.saveEvent({
        id, game: 'zzz', name: id, description: `Details for ${id}`, source: 'manual',
        startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-03T00:00:00Z',
      });
    }
    component.activeTab.set('events');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const cards = root.querySelectorAll<HTMLElement>('.event-card');
    const first = cards[0].querySelector<HTMLButtonElement>('.event-toggle')!;
    const second = cards[1].querySelector<HTMLButtonElement>('.event-toggle')!;
    expect(first.getAttribute('aria-expanded')).toBe('false');
    const headerBounds = first.getBoundingClientRect();
    const actionBounds = cards[0].querySelector('.event-actions')!.getBoundingClientRect();
    expect(actionBounds.left).toBeGreaterThanOrEqual(headerBounds.right);
    expect(actionBounds.top).toBeLessThan(headerBounds.bottom);
    expect(cards[0].textContent).not.toContain('Details for one');
    expect(cards[0].textContent).not.toContain('Manual');
    cards[0].style.width = '280px';
    cards[0].querySelector<HTMLButtonElement>('[aria-label="Snooze event"]')!.click();
    fixture.detectChanges();
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(cards[0].scrollWidth).toBeLessThanOrEqual(cards[0].clientWidth);
    cards[0].querySelector<HTMLButtonElement>('[aria-label="Cancel snooze"]')!.click();
    cards[0].style.width = '';
    fixture.detectChanges();
    first.click();
    fixture.detectChanges();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(second.getAttribute('aria-expanded')).toBe('false');
    expect(cards[0].textContent).toContain('Details for one');
    expect(cards[0].textContent).toContain('Manual');
    cards[0].querySelector<HTMLButtonElement>('[aria-label="Snooze event"]')!.click();
    fixture.detectChanges();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    expect(cards[0].querySelector('[aria-label="Confirm snooze"]')).not.toBeNull();
    component.filter.set('wuwa');
    fixture.detectChanges();
    component.filter.set('all');
    fixture.detectChanges();
    expect(root.querySelector('.event-toggle')?.getAttribute('aria-expanded')).toBe('true');
    fixture.destroy();

    const reopened = TestBed.createComponent(PlannerComponent);
    reopened.detectChanges();
    const toggles = (reopened.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.event-toggle');
    expect(toggles[0].getAttribute('aria-expanded')).toBe('true');
    expect(toggles[1].getAttribute('aria-expanded')).toBe('false');
    toggles[0].click();
    reopened.detectChanges();
    expect(toggles[0].getAttribute('aria-expanded')).toBe('false');
    reopened.destroy();
    const collapsed = TestBed.createComponent(PlannerComponent);
    collapsed.detectChanges();
    expect((collapsed.nativeElement as HTMLElement).querySelector('.event-toggle')?.getAttribute('aria-expanded'))
      .toBe('false');
    collapsed.destroy();
  });

  it('defaults the next recurring occurrence to collapsed', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-01T01:00:00Z'));
    component.store.saveEvent({
      id: 'series-expansion', game: 'zzz', name: 'Daily', description: 'Daily details', source: 'manual',
      timeBasis: 'server', startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-01T02:00:00Z',
      recurrence: { frequency: 'daily', end: { type: 'count', count: 2 } },
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    root.querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.event-toggle')?.getAttribute('aria-expanded')).toBe('true');
    component.now.set(new Date('2026-12-01T02:00:00Z'));
    fixture.detectChanges();
    expect(root.querySelector('.event-toggle')?.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.event-card')?.textContent).not.toContain('Daily details');
    fixture.destroy();
  });

  it('updates game section headings with feed versions and the selected ZZZ Beta version', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    component.store.addGoal(entity, { promotion: { current: 0, target: 1 } });
    component.eventFeed.state.update((state) => ({
      ...state,
      zzz: { ...state.zzz, version: '3.3' },
      wuwa: { ...state.wuwa, version: '3.8' },
      endfield: { ...state.endfield, version: '1.7' },
    }));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const headings = (selector: string) =>
      Array.from(root.querySelectorAll<HTMLElement>(`${selector} h3`), (heading) => heading.textContent?.trim());
    const expected = ['Zenless Zone Zero (3.3)', 'Wuthering Waves (3.8)', 'Arknights: Endfield (1.7)'];
    expect(headings('app-planner-events')).toEqual(expected);
    expect(headings('app-planner-goals')).toEqual(expected);
    expect(headings('app-planner-weapons')).toEqual(expected);
    expect(headings('app-planner-stamina')).toEqual(expected);
    expect(headings('#settings-panel .game-settings')).toEqual(expected);
    expect(headings('app-planner-materials')).toEqual([expected[0]]);

    component.catalog.zzzSource.set({ mode: 'live', version: '3.3' });
    component.setZzzDataMode('beta');
    fixture.detectChanges();
    expect(headings('app-planner-events')[0]).toBe('Zenless Zone Zero (Beta)');
    component.catalog.zzzSource.set({ mode: 'beta', version: '3.5' });
    fixture.detectChanges();
    for (const selector of ['app-planner-events', 'app-planner-goals', 'app-planner-weapons',
      'app-planner-stamina', 'app-planner-materials', '#settings-panel .game-settings']) {
      expect(headings(selector)[0]).toBe('Zenless Zone Zero (3.5 Beta)');
    }

    component.openStaminaSettings();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('h3')?.textContent?.trim()).toBe('Zenless Zone Zero (3.5 Beta)');
    component.setZzzDataMode('live');
    fixture.detectChanges();
    expect(headings('app-planner-events')[0]).toBe(expected[0]);
    expect(overlay.querySelector('h3')?.textContent?.trim()).toBe(expected[0]);
    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(headings('app-planner-events')).toEqual([expected[1]]);
    fixture.destroy();
  }));

  it('groups saved weapons by game and follows the game filter', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.store.saveWeapon({
      id: 'wuwa-weapon', entityId: 'wuwa:weapon:1', game: 'wuwa', currentLevel: 1, targetLevel: 10,
      currentPromoted: false, targetPromoted: false,
    });
    component.store.saveWeapon({
      id: 'zzz-weapon', entityId: weaponEntry.id, game: 'zzz', currentLevel: 0, targetLevel: 1,
      currentPromoted: false, targetPromoted: false,
    });
    fixture.detectChanges();

    const weapons = fixture.nativeElement.querySelector('app-planner-weapons') as HTMLElement;
    const headings = Array.from(weapons.querySelectorAll('h3'));
    expect(headings.map((heading) => heading.textContent?.trim()))
      .toEqual(['Zenless Zone Zero', 'Wuthering Waves', 'Arknights: Endfield']);
    expect(headings[0].nextElementSibling?.textContent).toContain('Test engine');
    expect(headings[0].nextElementSibling?.textContent).not.toContain('Zenless Zone Zero');
    expect(headings[1].nextElementSibling?.textContent).toContain('wuwa:weapon:1');
    expect(headings[1].nextElementSibling?.textContent).not.toContain('Wuthering Waves');
    expect(headings[2].nextElementSibling?.textContent).toContain('No saved weapons for Arknights: Endfield');

    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(Array.from(weapons.querySelectorAll('h3')).map((heading) => heading.textContent?.trim()))
      .toEqual(['Wuthering Waves']);
    expect(weapons.querySelectorAll('.detail-card').length).toBe(1);
    expect(weapons.textContent).not.toContain('Test engine');
    fixture.destroy();
  });

  it('loads weapon catalogs without any character goals and does not wait for other games', fakeAsync(() => {
    const catalog = TestBed.inject(CatalogService);
    spyOn(catalog, 'load').and.callFake((game) => game === 'endfield'
      ? new Promise<void>(() => {}) : Promise.resolve());
    const loadWeapons = spyOn(TestBed.inject(WeaponCatalog), 'load').and.resolveTo();
    const fixture = TestBed.createComponent(PlannerComponent);
    flushMicrotasks();
    expect(loadWeapons).toHaveBeenCalledWith('zzz');
    expect(loadWeapons).toHaveBeenCalledWith('wuwa');
    expect(loadWeapons).not.toHaveBeenCalledWith('endfield');
    fixture.destroy();
  }));

  it('defaults low-rarity WuWa weapons to level 70 and rejects higher levels', fakeAsync(() => {
    const catalog = TestBed.inject(WeaponCatalog);
    const lowEntry = { id: 'wuwa:weapon:21010011', game: 'wuwa' as const, name: 'Training', type: '1', rarity: 1 };
    const definition: WeaponDefinition = {
      ...lowEntry, minimumLevel: 1,
      levelCosts: Array.from({ length: 69 }, () => ({ 'wuwa:weapon-exp': 100 })),
      promotions: [20, 40, 50, 60].map((level) => ({ level, cost: { 'wuwa:2': 100 } })),
    };
    spyOn(catalog, 'loadDefinition').and.resolveTo(definition);
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    fixture.componentInstance.openWeaponDialog();
    flushMicrotasks();
    weaponModal().game.set('wuwa');
    weaponModal().select(lowEntry);
    tick(500);
    fixture.detectChanges();
    expect(weaponModal().draft()?.targetLevel).toBe(70);
    expect(overlay.querySelector<HTMLInputElement>('input[aria-label="Target level"]')?.max ??
      overlay.querySelectorAll<HTMLInputElement>('input[type="number"]')[1].max).toBe('70');
    weaponModal().setLevel('targetLevel', 71);
    weaponModal().save();
    expect(weaponModal().error()).toContain('between 1 and 70');
    expect(fixture.componentInstance.store.weapons()).toEqual([]);
    weaponModal().setLevel('targetLevel', 70);
    weaponModal().save();
    tick(500);
    expect(fixture.componentInstance.store.weapons()[0].targetLevel).toBe(70);
    fixture.destroy();
  }));

  it('only offers matching weapon types for WuWa and Endfield character attachments', fakeAsync(() => {
    const catalog = TestBed.inject(WeaponCatalog);
    const store = TestBed.inject(PlannerStore);
    const dialog = TestBed.inject(MatDialog);
    const loadDefinition = spyOn(catalog, 'loadDefinition').and.resolveTo(weaponDefinition);

    for (const game of ['wuwa', 'endfield'] as const) {
      const entries: WeaponEntry[] = [
        { id: `${game}:weapon:matching`, game, name: 'Matching weapon', type: '1' },
        { id: `${game}:weapon:other`, game, name: 'Other weapon', type: '2' },
        { id: `${game}:weapon:unknown`, game, name: 'Unknown weapon' },
      ];
      catalog.entries.update((existing) => [...existing.filter((item) => item.game !== game), ...entries]);
      const saved = entries.map((entry) => ({
        id: `${entry.id}:saved`, entityId: entry.id, game, currentLevel: 1, targetLevel: 1,
        currentPromoted: false, targetPromoted: false,
      }));
      saved.forEach((weapon) => store.saveWeapon(weapon));

      const modalRef = dialog.open<WeaponModalComponent, WeaponModalData>(WeaponModalComponent, {
        data: { game, characterType: '1', restrictCompatibility: true, allowSaved: true },
      });
      const modal = modalRef.componentInstance;
      expect(modal.matches()).toEqual([entries[0]]);
      expect(modal.saved().map((weapon) => weapon.entityId)).toEqual([entries[0].id]);

      modal.select(entries[1]);
      expect(modal.draft()).toBeNull();
      expect(modal.error()).toContain('not compatible');
      modal.selectSaved(saved[1]);
      expect(modal.draft()).toBeNull();
      expect(loadDefinition).not.toHaveBeenCalled();
      modalRef.close();

      const unknownTypeRef = dialog.open<WeaponModalComponent, WeaponModalData>(WeaponModalComponent, {
        data: { game, restrictCompatibility: true, allowSaved: true },
      });
      expect(unknownTypeRef.componentInstance.matches()).toEqual([]);
      unknownTypeRef.close();
    }
  }));

  it('uses a Material game selector without showing source statuses in the weapon picker', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    TestBed.inject(WeaponCatalog).status.update((status) => ({
      ...status, zzz: 'Loaded beta W-Engine data',
    }));
    clickText(fixture.nativeElement, 'Add weapon');
    flushMicrotasks();
    tick(500);
    fixture.detectChanges();

    expect(overlay.querySelector('mat-select')).not.toBeNull();
    expect(overlay.querySelector('#weapon-game')).toBeNull();
    expect(overlay.textContent).not.toContain('Loaded beta W-Engine data');
    expect(overlay.textContent).not.toContain('Compatibility unknown');

    expect(overlay.querySelector('[aria-label="Toggle weapon data information"]')).toBeNull();
    selectEventGame('Wuthering Waves');
    expect(weaponModal().game()).toBe('wuwa');
    fixture.destroy();
  }));

  it('does not show data information or source statuses in the character picker', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    TestBed.inject(CatalogService).status.set({
      zzz: 'Loaded live dataset 3.3', wuwa: 'Loaded live Encore.moe data', endfield: 'Unable to load: HTTP 503',
    });
    clickText(fixture.nativeElement, 'Add character');
    flushMicrotasks();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[aria-label="Toggle Data Information"]')).toBeNull();
    expect(overlay.textContent).not.toContain('Character and weapon data from Encore.moe');
    expect(overlay.textContent).not.toContain('Outfitting costs are excluded pending verification');
    expect(overlay.textContent).not.toContain('Loaded live dataset 3.3');
    expect(overlay.textContent).not.toContain('Loaded live Encore.moe data');
    expect(overlay.textContent).not.toContain('Unable to load: HTTP 503');
    expect(overlay.textContent).not.toContain('Retry data sources');
    fixture.destroy();
  }));

  it('remembers the game filter, Events tab and Stamina state', () => {
    const first = TestBed.createComponent(PlannerComponent);
    first.detectChanges();
    first.componentInstance.filter.set('wuwa');
    first.componentInstance.activeTab.set('events');
    first.componentInstance.overviewOpen.set(true);
    first.detectChanges();
    first.destroy();

    const second = TestBed.createComponent(PlannerComponent);
    second.detectChanges();
    expect(second.componentInstance.filter()).toBe('wuwa');
    expect(second.componentInstance.activeTab()).toBe('events');
    expect(second.nativeElement.querySelector('#events-panel').hidden).toBeFalse();
    expect(second.nativeElement.querySelector('details.overview').open).toBeTrue();
    second.destroy();
  });

  it('creates a weapon with a character, shares it, and confirms deletion without losing characters', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.openCharacterDialog();
    flushMicrotasks();
    characterModal().selectCharacter(entry);
    flushMicrotasks();
    characterModal().chooseWeapon();
    flushMicrotasks();
    expect(weaponModal().compatibility(weaponEntry)).toBe('Compatibility unknown');
    fixture.detectChanges();
    expect(overlay.textContent).toContain('Compatibility unknown');
    weaponModal().select(weaponEntry);
    flushMicrotasks();
    expect(component.store.weapons()).toEqual([]);
    tick(500);
    characterModal().saveCharacter();
    tick(500);
    expect(component.store.weapons().length).toBe(1);
    const id = component.store.weapons()[0].id;
    expect(component.store.goals()[0].weaponId).toBe(id);
    expect(component.totalsByGame()[0].sections.find((section) => section.id === 'shared-materials')
      ?.rows.find((row) => row.materialId === 'zzz:1')?.required).toBe(15);

    component.openCharacterDialog();
    flushMicrotasks();
    characterModal().selectCharacter(entry);
    flushMicrotasks();
    characterModal().chooseWeapon();
    flushMicrotasks();
    expect(weaponModal().saved().length).toBe(1);
    weaponModal().selectSaved(component.store.weapons()[0]);
    flushMicrotasks();
    tick(500);
    characterModal().saveCharacter();
    tick(500);
    expect(component.store.goals().map((goal) => goal.weaponId)).toEqual([id, id]);
    expect(component.store.weapons().length).toBe(1);
    expect(component.store.requirementsFor('zzz').find((row) => row.materialId === 'zzz:1')?.required).toBe(20);

    component.deleteWeapon(component.store.weapons()[0]);
    tick(500);
    fixture.detectChanges();
    expect(overlay.textContent).toContain('Delete this weapon and detach it from: Test character, Test character?');
    clickText(overlay, 'Cancel');
    tick(500);
    expect(component.store.weapons().length).toBe(1);
    component.deleteWeapon(component.store.weapons()[0]);
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'Delete');
    tick(500);
    expect(component.store.weapons()).toEqual([]);
    expect(component.store.goals().every((goal) => !goal.weaponId)).toBeTrue();
    fixture.destroy();
  }));

  it('confirms character deletion and only deletes the weapon when the checkbox is ticked', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.openWeaponDialog();
    flushMicrotasks();
    weaponModal().select(weaponEntry);
    flushMicrotasks();
    weaponModal().save();
    tick(500);
    const weaponId = component.store.weapons()[0].id;
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    component.store.addGoal(entity, undefined, weaponId);
    component.store.addGoal(entity, undefined, weaponId);
    const [first, second] = component.store.goals().map((goal) => goal.id);

    component.deleteGoal(first);
    tick(500);
    fixture.detectChanges();
    expect(overlay.textContent).toContain('Delete Test character and its material goals?');
    expect(overlay.querySelector<HTMLInputElement>('mat-checkbox input')?.checked).toBeFalse();
    clickText(overlay, 'Cancel');
    tick(500);
    expect(component.store.goals().length).toBe(2);

    component.deleteGoal(first);
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'Delete');
    tick(500);
    expect(component.store.goals().map((goal) => goal.id)).toEqual([second]);
    expect(component.store.weapons().length).toBe(1);

    component.deleteGoal(second);
    tick(500);
    fixture.detectChanges();
    overlay.querySelector<HTMLInputElement>('mat-checkbox input')?.click();
    fixture.detectChanges();
    clickText(overlay, 'Delete');
    tick(500);
    expect(component.store.goals()).toEqual([]);
    expect(component.store.weapons()).toEqual([]);
    fixture.destroy();
  }));

  it('keeps unattached copies, shares edits, and warns when weapon costs are unavailable', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.openWeaponDialog();
    flushMicrotasks();
    weaponModal().select(weaponEntry);
    flushMicrotasks();
    weaponModal().save();
    tick(500);
    const weapon = component.store.weapons()[0];
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    component.store.addGoal(entity, undefined, weapon.id);
    component.store.addGoal(entity, undefined, weapon.id);
    component.openCharacterDialog(component.store.goals()[0]);
    flushMicrotasks();
    characterModal().chooseWeapon(true);
    flushMicrotasks();
    expect(weaponModal().attached()).toEqual(['Test character', 'Test character']);
    weaponModal().setLevel('targetLevel', 0);
    weaponModal().save();
    tick(500);
    expect(component.store.weapons()[0].targetLevel).toBe(1);
    characterModal().saveCharacter();
    tick(500);
    expect(component.store.weapons()[0].targetLevel).toBe(0);
    component.store.removeGoal(component.store.goals()[0].id);
    component.store.removeGoal(component.store.goals()[0].id);
    expect(component.store.weapons().length).toBe(1);
    component.weaponCatalog.definitions.set(new Map([[weaponEntry.id, {
      ...weaponDefinition, costsUnavailable: 'Costs cannot be verified.',
    }]]));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-planner-weapons .warning-icon')
      .getAttribute('aria-label')).toContain('Costs cannot be verified.');
    expect(component.totalsByGame()).toEqual([]);
    fixture.destroy();
  }));

  it('creates and edits builds in a dialog without saving cancelled changes', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    const characterButton = overlay.querySelector<HTMLButtonElement>('.catalog-entry');
    expect(characterButton).not.toBeNull();
    characterButton?.click();
    tick(500);
    fixture.detectChanges();
    expectDialogActions(['Cancel', 'Back', 'Add goal']);
    const component = fixture.componentInstance;
    characterModal().setDraftRange('promotion', 'target', 1, 2);
    clickText(overlay, 'Cancel');
    tick(500);
    fixture.detectChanges();
    expect(component.store.goals()).toEqual([]);

    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    tick(500);
    fixture.detectChanges();
    characterModal().setDraftRange('promotion', 'current', 2, 2);
    characterModal().setDraftRange('promotion', 'target', 1, 2);
    characterModal().saveCharacter();
    expect(characterModal().characterError()).toContain('current value');
    expect(component.store.goals()).toEqual([]);
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    characterModal().setDraftRange('promotion', 'current', 0, 2);
    characterModal().saveCharacter();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')).toBeNull();
    expect(component.store.goals()[0].ranges['promotion']).toEqual({ current: 0, target: 1 });
    expect(component.store.requirementsFor('zzz')[0].required).toBe(2);

    clickText(fixture.nativeElement, 'Edit build');
    tick(500);
    fixture.detectChanges();
    characterModal().setDraftRange('promotion', 'target', 2, 2);
    characterModal().saveCharacter();
    tick(500);
    expect(component.store.goals()[0].ranges['promotion'].target).toBe(2);
    expect(component.store.requirementsFor('zzz')[0].required).toBe(5);
    fixture.destroy();
  }));

  it('switches progression sections and links level to promotion at caps', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const leveledEntity: PlannerEntity = { ...entity, paths: [
      characterLevelPath('zzz', Array(59).fill(100)),
      { id: 'promotion', label: 'Promotion', steps: Array.from({ length: 5 }, (_, i) =>
        ({ label: `Promotion ${i + 1}`, cost: { 'zzz:1': i + 1 } })) },
    ] };
    spyOn(component.catalog, 'loadEntity').and.resolveTo(leveledEntity);
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')!.click();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.textContent).toContain('Level');
    const modal = characterModal();
    modal.setDraftRange('character-level', 'current', 9, 59);
    fixture.detectChanges();
    expect(modal.draftRanges()['promotion'].current).toBe(0);
    modal.setPromoted('current', true);
    expect(modal.draftRanges()['promotion'].current).toBe(1);
    modal.setDraftRange('character-level', 'target', 10, 59);
    fixture.detectChanges();
    expect(modal.draftRanges()['promotion'].target).toBe(1);
    clickText(overlay, 'Skills');
    tick();
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.textContent).toContain('Skills');
    modal.saveCharacter();
    tick(500);
    expect(component.store.goals()[0].ranges['promotion']).toEqual({ current: 1, target: 1 });
    fixture.destroy();
  }));

  it('edits an attached shared weapon in the weapon section only when the build is saved', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    const weapon = {
      id: 'shared', entityId: weaponEntry.id, game: 'zzz' as const,
      currentLevel: 0, targetLevel: 1, currentPromoted: false, targetPromoted: false,
    };
    component.store.saveWeapon(weapon);
    component.store.addGoal(entity, undefined, weapon.id);
    component.store.addGoal(entity, undefined, weapon.id);
    fixture.detectChanges();
    component.openCharacterDialog(component.store.goals()[0]);
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'W-Engine');
    tick();
    fixture.detectChanges();
    expect(overlay.textContent).toContain('Changes affect all attached characters');
    const target = overlay.querySelector<HTMLInputElement>('[aria-label="Target weapon level"]')!;
    target.value = '';
    target.dispatchEvent(new Event('input'));
    characterModal().saveCharacter();
    expect(characterModal().characterError()).toContain('whole number');
    expect(component.store.weapons()[0].targetLevel).toBe(1);
    target.value = '0';
    target.dispatchEvent(new Event('input'));
    expect(component.store.weapons()[0].targetLevel).toBe(1);
    clickText(overlay, 'Level');
    clickText(overlay, 'W-Engine');
    tick();
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Target weapon level"]')?.value).toBe('0');
    characterModal().saveCharacter();
    tick(500);
    expect(component.store.weapons()[0].targetLevel).toBe(0);
    expect(component.store.goals().map((goal) => goal.weaponId)).toEqual(['shared', 'shared']);
    fixture.destroy();
  }));

  it('ignores a detached weapon load failure while a replacement is loading', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    flushMicrotasks();
    const weapon = {
      id: 'saved', entityId: weaponEntry.id, game: 'zzz' as const,
      currentLevel: 0, targetLevel: 1, currentPromoted: false, targetPromoted: false,
    };
    component.catalog.entities.set(new Map([[entity.id, entity]]));
    component.weaponCatalog.definitions.set(new Map());
    component.store.saveWeapon(weapon);
    component.store.addGoal(entity, undefined, weapon.id);
    let rejectOld!: (reason: Error) => void;
    let rejectNew!: (reason: Error) => void;
    spyOn(component.weaponCatalog, 'loadDefinition').and.returnValues(
      new Promise<WeaponDefinition>((_, reject) => { rejectOld = reject; }),
      new Promise<WeaponDefinition>((_, reject) => { rejectNew = reject; }),
    );
    component.openCharacterDialog(component.store.goals()[0]);
    tick(500);
    const modal = characterModal();
    void modal.showWeapon();
    modal.detachWeapon();
    expect(modal.weaponDefinitionLoading()).toBeFalse();
    modal.weaponDraft.set({ ...weapon, id: 'replacement' });
    void modal.showWeapon();
    rejectOld(new Error('old failure'));
    flushMicrotasks();
    expect(modal.weaponDefinitionLoading()).toBeTrue();
    expect(modal.weaponDefinitionError()).toBe('');
    rejectNew(new Error('new failure'));
    flushMicrotasks();
    expect(modal.weaponDefinitionLoading()).toBeFalse();
    expect(modal.weaponDefinitionError()).toContain('new failure');
    fixture.destroy();
  }));

  it('lets existing Endfield goals add matrix ranks without changing old costs', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const operator: PlannerEntity = { ...entity, id: 'endfield:unit', game: 'endfield', paths: [
      { id: 'promotion', label: 'Promotion', steps: [{ label: 'Promotion 1', cost: { 'endfield:gold': 5 } }] },
      { id: 'matrix:talent:0', label: 'Talent: Example', rankBased: true, initialRank: 1,
        steps: [{ label: 'Rank 2', cost: { 'endfield:gold': 12 } }] },
    ] };
    component.catalog.entities.set(new Map([[operator.id, operator]]));
    component.store.addGoal(operator, { promotion: { current: 0, target: 1 } });
    component.openCharacterDialog(component.store.goals()[0]);
    tick(500);
    fixture.detectChanges();
    const modal = characterModal();
    expect(modal.draftRanges()['matrix:talent:0']).toEqual({ current: 0, target: 0 });
    clickText(overlay, 'Ability Matrix');
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Current Talent: Example"]')?.value).toBe('1');
    const target = overlay.querySelector<HTMLInputElement>('[aria-label="Target Talent: Example"]')!;
    expect(target.value).toBe('1');
    target.value = '2';
    target.dispatchEvent(new Event('input'));
    modal.saveCharacter();
    tick(500);
    expect(component.store.goals()[0].ranges).toEqual({
      promotion: { current: 0, target: 1 }, 'matrix:talent:0': { current: 0, target: 1 },
    });
    fixture.destroy();
  }));

  it('preserves inconsistent saved progression until it is corrected', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const leveledEntity: PlannerEntity = { ...entity, paths: [
      characterLevelPath('zzz', Array(59).fill(100)),
      { id: 'promotion', label: 'Promotion', steps: Array.from({ length: 5 }, (_, i) =>
        ({ label: `Promotion ${i + 1}`, cost: { 'zzz:1': i + 1 } })) },
    ] };
    const ranges = {
      'character-level': { current: 10, target: 18 },
      promotion: { current: 0, target: 1 },
    };
    component.catalog.entities.set(new Map([[entity.id, leveledEntity]]));
    component.store.addGoal(leveledEntity, ranges);
    fixture.detectChanges();
    component.openCharacterDialog(component.store.goals()[0]);
    tick(500);
    fixture.detectChanges();
    const modal = characterModal();
    expect(modal.draftRanges()).toEqual(ranges);
    modal.saveCharacter();
    expect(modal.characterError()).toContain('Current level');
    expect(component.store.goals()[0].ranges).toEqual(ranges);
    modal.setDraftRange('promotion', 'current', 1, 5);
    modal.saveCharacter();
    tick(500);
    expect(component.store.goals()[0].ranges['promotion']).toEqual({ current: 1, target: 1 });
    fixture.destroy();
  }));

  it('plans levels in separate EXP item cards and preserves old goals when editing', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const leveledEntity = { ...entity, paths: [characterLevelPath('zzz', [50, 150]), ...entity.paths] };
    spyOn(component.catalog, 'loadEntity').and.resolveTo(leveledEntity);
    component.catalog.entities.set(new Map([[entity.id, leveledEntity]]));
    component.catalog.materials.set(new Map([
      ['zzz:300001', { id: 'zzz:300001', game: 'zzz', name: 'Trainee Investigator Log' }],
      ['zzz:300002', { id: 'zzz:300002', game: 'zzz', name: 'Official Investigator Log' }],
      ['zzz:300003', { id: 'zzz:300003', game: 'zzz', name: 'Senior Investigator Log' }],
      ['zzz:1', { id: 'zzz:1', game: 'zzz', name: 'Material' }],
    ]));
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    tick(500);
    fixture.detectChanges();
    const levelInputs = overlay.querySelectorAll<HTMLInputElement>('.range-row input');
    expect(levelInputs[0].value).toBe('1');
    expect(levelInputs[1].value).toBe('3');
    levelInputs[0].value = '2';
    levelInputs[0].dispatchEvent(new Event('input'));
    expect(characterModal().draftRanges()['character-level'].current).toBe(1);
    levelInputs[0].value = '1';
    levelInputs[0].dispatchEvent(new Event('input'));
    clickText(overlay, 'Add goal');
    tick(500);
    fixture.detectChanges();
    expect(component.store.goals()[0].ranges['character-level']).toEqual({ current: 0, target: 2 });
    (fixture.nativeElement.querySelector('.material-filters mat-slide-toggle button[role="switch"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const cards = Array.from(fixture.nativeElement.querySelectorAll('.material-card')) as HTMLElement[];
    expect(cards.filter((card) => card.textContent?.includes('Investigator Log')).length).toBe(3);
    const card = cards.find((item) => item.textContent?.includes('Trainee Investigator Log'))!;
    expect(card.textContent).toContain('Suggested 2');
    expect(card.textContent).toContain('Missing 2');
    const owned = card.querySelector<HTMLInputElement>('[aria-label="Owned Trainee Investigator Log"]')!;
    owned.value = '1';
    owned.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(card.textContent).toContain('Missing 1');
    expect(card.textContent).toContain('Suggested 2');
    expect(component.store.inventory()['zzz:300001']).toBe(1);

    component.store.addGoal(leveledEntity, { promotion: { current: 0, target: 1 } });
    fixture.detectChanges();
    expect(component.store.requirementsFor('zzz').find((row) => row.materialId === 'zzz:1')?.required).toBe(7);
    const editButtons = fixture.nativeElement.querySelectorAll('.compact-entry-actions button:first-child') as NodeListOf<HTMLButtonElement>;
    editButtons[1].click();
    tick(500);
    fixture.detectChanges();
    expect(characterModal().draftRanges()['character-level']).toEqual({ current: 0, target: 0 });
    clickText(overlay, 'Save build');
    tick(500);
    expect(component.store.goals()[1].ranges['character-level']).toEqual({ current: 0, target: 0 });
    fixture.destroy();
  }));

  it('displays and saves skill levels while preserving promotion positions and costs', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const leveledEntity: PlannerEntity = {
      ...entity,
      paths: [...entity.paths, {
        id: 'skill:basic', label: 'Basic skill', levelBased: true,
        steps: Array.from({ length: 11 }, (_, i) => ({ label: `Level ${i + 2}`, cost: { 'zzz:1': i + 1 } })),
      }],
    };
    spyOn(component.catalog, 'loadEntity').and.resolveTo(leveledEntity);
    component.catalog.entities.set(new Map([[entity.id, leveledEntity]]));
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    tick(500);
    fixture.detectChanges();

    const rows = overlay.querySelectorAll<HTMLElement>('.range-row');
    const promotion = rows[0].querySelectorAll<HTMLInputElement>('input');
    const skill = rows[1].querySelectorAll<HTMLInputElement>('input');
    expect([promotion[0].min, promotion[0].value, promotion[1].max]).toEqual(['0', '0', '2']);
    expect([skill[0].min, skill[0].value, skill[1].max, skill[1].value]).toEqual(['1', '1', '12', '12']);
    skill[0].value = '0';
    skill[0].dispatchEvent(new Event('input'));
    skill[1].value = '13';
    skill[1].dispatchEvent(new Event('input'));
    expect(characterModal().draftRanges()['skill:basic']).toEqual({ current: 0, target: 11 });
    skill[0].value = '2';
    skill[0].dispatchEvent(new Event('input'));
    skill[1].value = '4';
    skill[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect([skill[0].value, skill[1].value]).toEqual(['2', '4']);
    expect(characterModal().draftRanges()['skill:basic']).toEqual({ current: 1, target: 3 });
    clickText(overlay, 'Add goal');
    tick(500);
    fixture.detectChanges();
    expect(component.store.goals()[0].ranges['skill:basic']).toEqual({ current: 1, target: 3 });
    expect(component.store.requirementsFor('zzz')[0].required).toBe(10);
    expect(fixture.nativeElement.textContent).toContain('Basic skill: Level 2 → Level 4');

    clickText(fixture.nativeElement, 'Edit build');
    tick(500);
    fixture.detectChanges();
    const editedSkill = overlay.querySelectorAll<HTMLElement>('.range-row')[1].querySelectorAll<HTMLInputElement>('input');
    expect([editedSkill[0].value, editedSkill[1].value]).toEqual(['2', '4']);
    clickText(overlay, 'Save build');
    tick(500);
    expect(component.store.goals()[0].ranges['skill:basic']).toEqual({ current: 1, target: 3 });
    fixture.destroy();
  }));

  it('displays separate Endfield EXP item cards across the level 60 boundary', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const levels = Object.fromEntries(Array.from({ length: 89 }, (_, i) =>
      [String(i + 1), { exp: i === 58 ? 35340 : i === 59 ? 14510 : 100, gold: 10 }]));
    const operator: PlannerEntity = {
      id: 'endfield:chr_0004_pelica', name: 'Perlica', game: 'endfield', kind: 'character',
      paths: [parseEndfieldLevelPath(levels), { id: 'promotion', label: 'Promotion', steps: [] }],
    };
    const itemNames = [
      ['item_expcard_stage1_high', 'Advanced Combat Record'], ['item_expcard_stage1_mid', 'Intermediate Combat Record'],
      ['item_expcard_stage1_low', 'Elementary Combat Record'], ['item_expcard_stage2_high', 'Advanced Cognitive Carrier'],
      ['item_expcard_stage2_low', 'Elementary Cognitive Carrier'], ['item_gold', 'T-Creds'],
    ];
    component.catalog.materials.set(new Map(itemNames.map(([id, name]) =>
      [`endfield:${id}`, { id: `endfield:${id}`, name, game: 'endfield' as const }])));
    component.catalog.entities.set(new Map([[operator.id, operator]]));
    component.store.addGoal(operator, {
      'character-level': { current: 58, target: 60 }, promotion: { current: 0, target: 0 },
    });
    component.filter.set('endfield');
    fixture.detectChanges();
    const cards = Array.from(fixture.nativeElement.querySelectorAll('.material-card')) as HTMLElement[];
    expect(cards.length).toBe(6);
    const combat = cards.find((card) => card.textContent?.includes('Advanced Combat Record'))!;
    const carrier = cards.find((card) => card.textContent?.includes('Advanced Cognitive Carrier'))!;
    expect(combat.textContent).toContain('Missing 3');
    expect(carrier.textContent).toContain('Missing 1');
    const owned = combat.querySelector<HTMLInputElement>('[aria-label="Owned Advanced Combat Record"]')!;
    owned.value = '2';
    owned.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(combat.textContent).toContain('Missing 1');
    expect(carrier.textContent).toContain('Missing 1');
    clickText(fixture.nativeElement, 'Edit build');
    tick(500);
    fixture.detectChanges();
    const inputs = overlay.querySelectorAll<HTMLInputElement>('.range-row input');
    expect(inputs[0].value).toBe('59');
    expect(inputs[1].value).toBe('61');
    clickText(overlay, 'Cancel');
    tick(500);
    fixture.destroy();
  }));

  it('does not apply an unfinished character load to a newly opened modal', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    let finishLoad!: (loaded: PlannerEntity) => void;
    spyOn(TestBed.inject(CatalogService), 'loadEntity').and.returnValue(new Promise((resolve) => {
      finishLoad = resolve;
    }));
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    clickText(overlay, 'Cancel');
    tick(500);
    clickText(fixture.nativeElement, 'Add character');
    flushMicrotasks();
    finishLoad(entity);
    tick(500);
    fixture.detectChanges();
    expect(characterModal().selectedEntity()).toBeNull();
    expect(overlay.querySelector('.catalog-entry')).toBeTruthy();
    expect(fixture.componentInstance.store.goals()).toEqual([]);
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('saves server times and displays filtered events with edit and delete controls', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-07-19T00:00:00Z'));
    component.filter.set('wuwa');
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Add custom event');
    expect(eventsModal().eventGame()).toBe('wuwa');
    expectDialogActions(['Close', 'Add event']);
    checkKeepOpen();
    eventsModal().eventDraft = {
      id: '', game: 'wuwa', name: ' Event ', description: ' Details ',
      startsAt: '2026-07-19T10:00', endsAt: '2026-07-19T10:00',
    };
    eventsModal().saveEvent();
    expect(eventsModal().eventError()).toBeTruthy();
    expect(component.store.events()).toEqual([]);
    eventsModal().eventDraft.endsAt = '2026-07-20T10:00';
    fixture.detectChanges();
    tick();
    clickText(overlay, 'Add event');
    const event = component.store.events()[0];
    expect(event.name).toBe('Event');
    expect(event.startsAt).toBe('2026-07-19T02:00:00.000Z');
    expect(event.endsAt).toBe('2026-07-20T02:00:00.000Z');
    fixture.detectChanges();
    expect(overlay.querySelector('.event-card')).toBeNull();
    expect(overlay.textContent).toContain('Event saved.');
    clickText(overlay, 'Close');
    tick(500);
    fixture.detectChanges();
    const eventCard: HTMLElement = fixture.nativeElement.querySelector('.event-card');
    expect(eventCard.textContent).toContain('Event');
    eventCard.querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    expect(eventCard.textContent).toContain(serverEventDate(event.startsAt, 8));
    eventCard.querySelector<HTMLButtonElement>('[aria-label="Edit event"]')!.click();
    tick(500);
    fixture.detectChanges();
    checkKeepOpen();
    expect(eventsModal().eventDraft.startsAt).toBe('2026-07-19T10:00:00.000');
    expectDialogActions(['Close', 'Cancel edit', 'Save changes']);
    eventsModal().eventDraft.name = 'Changed';
    selectEventGame('Zenless Zone Zero');
    fixture.detectChanges();
    expect(component.visibleEvents().length).toBe(1);
    expect(eventsModal().eventDraft.game).toBe('zzz');
    eventsModal().eventDraft.name = 'Unfinished ZZZ event';
    selectEventGame('Wuthering Waves');
    fixture.detectChanges();
    expect(eventsModal().eventDraft.name).toBe('Changed');
    expect(eventsModal().eventDraft.id).toBe(event.id);
    eventsModal().saveEvent();
    expect(component.store.events().length).toBe(1);
    expect(component.store.events()[0].name).toBe('Changed');
    fixture.detectChanges();
    clickText(overlay, 'Close');
    tick(500);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.event-card [aria-label="Delete event"]')!.click();
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'Delete');
    tick(500);
    fixture.detectChanges();
    expect(component.store.events()).toEqual([]);
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    checkKeepOpen();
    selectEventGame('Zenless Zone Zero');
    eventsModal().eventDraft.name = 'ZZZ event';
    eventsModal().eventDraft.startsAt = '2026-07-19T10:00';
    eventsModal().eventDraft.endsAt = '2026-07-20T10:00';
    eventsModal().saveEvent();
    expect(component.store.events()[0].game).toBe('zzz');
    expect(eventsModal().eventMessage()).toContain('change the planner game filter');
    eventsModal().eventDraft.name = 'Unsaved';
    clickText(overlay, 'Close');
    tick(500);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.event-card')).toBeNull();
    component.filter.set('all');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.event-card')?.textContent).toContain('ZZZ event');
    component.filter.set('wuwa');
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    expect(eventsModal().eventGame()).toBe('wuwa');
    selectEventGame('Zenless Zone Zero');
    expect(eventsModal().eventDraft.name).toBe('');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('closes the event dialog after a successful save by default, but not on validation errors', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-07-19T00:00:00Z'));
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLInputElement>('mat-checkbox input')?.checked).toBeFalse();
    eventsModal().saveEvent();
    expect(eventsModal().eventError()).toBeTruthy();
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    eventsModal().eventDraft = {
      id: '', game: 'zzz', name: 'New event', description: '',
      startsAt: '2026-07-19T10:00', endsAt: '2026-07-20T10:00',
    };
    eventsModal().saveEvent();
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.event-card')?.textContent).toContain('New event');
    expect(fixture.nativeElement.textContent).toContain('Event saved.');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.event-card [aria-label="Edit event"]')!.click();
    tick(500);
    fixture.detectChanges();
    eventsModal().eventDraft.name = 'Updated event';
    eventsModal().saveEvent();
    tick(500);
    expect(overlay.querySelector('[role="dialog"]')).toBeNull();
    expect(component.store.events()[0].name).toBe('Updated event');
    fixture.destroy();
  }));

  it('does not restore a previous save notice after reopening the event modal', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.openEventsDialog();
    const modal = eventsModal();
    modal.eventDraft = {
      id: '', game: 'zzz', name: 'New event', description: '',
      startsAt: '2026-07-19T10:00', endsAt: '2026-07-20T10:00',
    };
    modal.saveEvent();
    component.openEventsDialog();
    tick(500);
    expect(component.eventNotice()).toBe('');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('keeps the character dialog open when requested and allows adding another goal', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add character');
    tick(500);
    fixture.detectChanges();
    checkKeepOpen();
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'Add goal');
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    expect(component.store.goals().length).toBe(1);
    expect(characterModal().selectedEntity()).toBeNull();
    expect(overlay.textContent).toContain('Goal added.');
    overlay.querySelector<HTMLButtonElement>('.catalog-entry')?.click();
    tick(500);
    fixture.detectChanges();
    clickText(overlay, 'Add goal');
    tick(500);
    fixture.detectChanges();
    expect(component.store.goals().length).toBe(2);
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    clickText(overlay, 'Cancel');
    tick(500);
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Edit build');
    tick(500);
    fixture.detectChanges();
    expect(overlay.querySelector<HTMLInputElement>('mat-checkbox input')?.checked).toBeFalse();
    checkKeepOpen();
    characterModal().setDraftRange('promotion', 'target', 1, 2);
    clickText(overlay, 'Save build');
    tick(500);
    fixture.detectChanges();
    expect(component.store.goals().length).toBe(2);
    expect(component.store.goals()[0].ranges['promotion'].target).toBe(1);
    expect(overlay.querySelector('[role="dialog"]')).toBeTruthy();
    expect(overlay.textContent).toContain('Build saved.');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('preserves existing event instants and displays them in server time when editing', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-07-19T00:00:00Z'));
    component.store.saveEvent({
      id: 'existing', game: 'zzz', name: 'Existing', description: '',
      startsAt: '2026-07-19T12:15:01.250+02:00', endsAt: '2026-07-19T13:15:01.250+02:00',
      source: 'manual',
    });
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.event-card [aria-label="Edit event"]')!.click();
    tick(500);
    fixture.detectChanges();
    expect(eventsModal().eventDraft.startsAt).toBe(serverEventInput('2026-07-19T10:15:01.250Z', 8));
    expect(eventsModal().eventDraft.endsAt).toBe(serverEventInput('2026-07-19T11:15:01.250Z', 8));
    expect(overlay.textContent).toContain('server time');
    eventsModal().saveEvent();
    expect(component.store.events()[0].startsAt).toBe('2026-07-19T10:15:01.250Z');
    expect(component.store.events()[0].endsAt).toBe('2026-07-19T11:15:01.250Z');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('creates a recurring custom event using the Material controls and daily reset shortcut', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-01T00:00:00Z'));
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    const modal = eventsModal();
    const nameField = overlay.querySelector<HTMLElement>('[name="eventName"]')!.closest('mat-form-field')!;
    const startField = overlay.querySelector<HTMLElement>('[name="eventStartDate"]')!.closest('mat-form-field')!;
    const endField = overlay.querySelector<HTMLElement>('[name="eventEndDate"]')!.closest('mat-form-field')!;
    expect(nameField.getBoundingClientRect().bottom).toBeLessThanOrEqual(startField.getBoundingClientRect().top);
    expect(startField.getBoundingClientRect().bottom).toBeLessThanOrEqual(endField.getBoundingClientRect().top);
    expect(overlay.querySelector('[aria-label="About server time"]')).not.toBeNull();
    clickText(overlay, 'Set end to daily reset');
    expect(modal.eventError()).toContain('valid start');
    const startDate = overlay.querySelector<HTMLInputElement>('[name="eventStartDate"]')!;
    const startTime = overlay.querySelector<HTMLInputElement>('[name="eventStartTime"]')!;
    startDate.value = '12/5/2026';
    startDate.dispatchEvent(new Event('input'));
    startDate.dispatchEvent(new Event('change'));
    startTime.value = '3:00 AM';
    startTime.dispatchEvent(new Event('input'));
    startTime.dispatchEvent(new Event('change'));
    flushMicrotasks();
    fixture.detectChanges();
    expect(modal.eventDraft.startsAt).toContain('2026-12-05T03:00');
    clickText(overlay, 'Set end to daily reset');
    expect(modal.eventDraft.endsAt).toBe('2026-12-05T04:00:00.000');
    const name = overlay.querySelector<HTMLInputElement>('[name="eventName"]')!;
    name.value = 'Daily event';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const choose = (selector: string, label: string) => {
      overlay.querySelector<HTMLElement>(selector)!.click();
      flushMicrotasks();
      tick(500);
      const option = Array.from(overlay.querySelectorAll<HTMLElement>('mat-option'))
        .find((item) => item.textContent?.trim() === label);
      if (!option) throw new Error(`Repeat option not found: ${label}`);
      option.click();
      flushMicrotasks();
      tick(500);
      fixture.detectChanges();
    };
    choose('[name="frequency"]', 'Daily');
    choose('[name="repeatEnd"]', 'After occurrences');
    const count = overlay.querySelector<HTMLInputElement>('[name="repeatCount"]')!;
    count.value = '2';
    count.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    clickText(overlay, 'Add event');
    tick(500);
    fixture.detectChanges();
    const saved = component.store.events()[0];
    expect(saved.timeBasis).toBe('server');
    expect(saved.startsAt).toBe('2026-12-04T19:00:00.000Z');
    expect(saved.endsAt).toBe('2026-12-04T20:00:00.000Z');
    expect(saved.recurrence).toEqual({ frequency: 'daily', end: { type: 'count', count: 2 } });
    component.now.set(new Date('2026-12-05T19:30:00Z'));
    expect(component.filteredEvents()[0].startsAt).toBe('2026-12-05T19:00:00.000Z');
    component.openEventsDialog(component.filteredEvents()[0]);
    tick(500);
    fixture.detectChanges();
    expect(eventsModal().eventDraft.startsAt).toBe('2026-12-05T03:00:00.000');
    eventsModal().eventDraft.endsAt = '2026-12-05T08:00:00.000';
    clickText(overlay, 'Set end to daily reset');
    expect(eventsModal().eventDraft.endsAt).toBe('2026-12-05T04:00:00.000');
    eventsModal().eventDraft.name = 'Renamed series';
    eventsModal().saveEvent();
    expect(component.store.events()[0].startsAt).toBe(saved.startsAt);
    expect(component.store.events()[0].name).toBe('Renamed series');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('opens the date calendars and applies selected dates', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    fixture.detectChanges();
    clickText(fixture.nativeElement, 'Add custom event');
    tick(500);
    fixture.detectChanges();
    const modal = eventsModal();
    modal.eventDraft.frequency = 'weekly';
    modal.eventDraft.repeatEnd = 'date';
    fixture.detectChanges();
    for (const name of ['eventStartDate', 'eventEndDate', 'repeatUntil']) {
      const field = overlay.querySelector<HTMLInputElement>(`[name="${name}"]`)!.closest('mat-form-field')!;
      field.querySelector<HTMLButtonElement>('mat-datepicker-toggle button')!.click();
      tick(500);
      fixture.detectChanges();
      expect(overlay.querySelector('mat-calendar')).not.toBeNull();
      const day = Array.from(overlay.querySelectorAll<HTMLButtonElement>('mat-calendar button.mat-calendar-body-cell'))
        .find((button) => button.textContent?.trim() === '15');
      expect(day).toBeDefined();
      day!.click();
      tick(500);
      fixture.detectChanges();
      const selected = name === 'eventStartDate' ? modal.eventDraft.startsAt :
        name === 'eventEndDate' ? modal.eventDraft.endsAt : modal.eventDraft.repeatUntil;
      expect(selected).toMatch(/-15(?:T)?$/);
    }
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('sets the end to the next server reset when editing manual and automatic events', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.store.setServer('zzz', 'europe');
    const dates = { startsAt: '2026-12-01T14:00:00.000Z', endsAt: '2026-12-01T22:00:00.000Z' };
    component.store.saveEvent({
      id: 'manual-reset', game: 'zzz', name: 'Manual', description: '', source: 'manual', timeBasis: 'server', ...dates,
    });
    component.eventFeed.state.update((state) => ({ ...state, zzz: { ...state.zzz, events: [
      { id: 'feed-reset', game: 'zzz', name: 'Feed', description: '', source: 'starrailassistant', category: 'activity', ...dates },
    ] } }));
    fixture.detectChanges();
    component.openEventsDialog(component.filteredEvents().find((event) => event.id === 'manual-reset'));
    tick(500);
    fixture.detectChanges();
    const modal = eventsModal();
    expect(modal.eventDraft.startsAt).toBe('2026-12-01T22:00:00.000');
    const originalEnd = modal.eventDraft.endsAt;
    modal.eventDraft.startsAt = '';
    clickText(overlay, 'Set end to daily reset');
    expect(modal.eventError()).toContain('valid start');
    expect(modal.eventDraft.endsAt).toBe(originalEnd);
    modal.eventDraft.startsAt = '2026-12-01T22:00:00.000';
    clickText(overlay, 'Set end to daily reset');
    expect(modal.eventDraft.endsAt).toBe('2026-12-02T04:00:00.000');
    modal.saveEvent();
    tick(500);
    expect(component.store.events()[0].endsAt).toBe('2026-12-01T20:00:00.000Z');
    expect(component.filteredEvents().find((event) => event.id === 'manual-reset')?.endsAt)
      .toBe('2026-12-02T03:00:00.000Z');

    component.openEventsDialog(component.filteredEvents().find((event) => event.id === 'feed-reset'));
    tick(500);
    fixture.detectChanges();
    expect(eventsModal().eventDraft.startsAt).toBe('2026-12-01T22:00:00.000');
    clickText(overlay, 'Set end to daily reset');
    expect(eventsModal().eventDraft.endsAt).toBe('2026-12-02T04:00:00.000');
    eventsModal().saveEvent();
    tick(500);
    expect(component.store.eventOverrides()['feed-reset']).toEqual({ endsAt: '2026-12-02T03:00:00.000Z' });
    fixture.destroy();
  }));

  it('persists the selected first weekday and applies it to every event calendar', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.activeTab.set('settings');
    fixture.detectChanges();
    flushMicrotasks();
    tick(500);
    fixture.detectChanges();
    const selectWeekStart = (root: HTMLElement, label: string) => {
      root.querySelector<HTMLElement>('#calendar-week-start')!.click();
      flushMicrotasks();
      tick(500);
      const option = Array.from(root.querySelectorAll<HTMLElement>('mat-option'))
        .find((item) => item.textContent?.trim() === label);
      if (!option) throw new Error(`Week start option not found: ${label}`);
      option.click();
      flushMicrotasks();
      tick(500);
    };
    expect(component.calendarWeekStart()).toBeNull();
    expect(fixture.nativeElement.querySelector('#calendar-week-start').textContent).toContain('Locale default');
    const firstCalendarDay = () =>
      overlay.querySelector<HTMLElement>('mat-calendar th[scope="col"] .cdk-visually-hidden')?.textContent?.trim();
    const openStartCalendar = () => {
      overlay.querySelector<HTMLInputElement>('[name="eventStartDate"]')!.closest('mat-form-field')!
        .querySelector<HTMLButtonElement>('mat-datepicker-toggle button')!.click();
      tick(500);
    };
    component.openEventsDialog();
    tick(500);
    openStartCalendar();
    const defaultDay = firstCalendarDay();
    expect(defaultDay).toBeTruthy();
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    selectWeekStart(fixture.nativeElement, 'Monday');
    fixture.detectChanges();
    TestBed.tick();
    expect(component.calendarWeekStart()).toBe(1);
    expect(JSON.parse(localStorage.getItem('planner-view-v1')!).calendarWeekStart).toBe(1);
    expect(component.store.exportJson()).not.toContain('calendarWeekStart');
    component.openEventsDialog();
    tick(500);
    fixture.detectChanges();
    const modal = eventsModal();
    modal.eventDraft.frequency = 'weekly';
    modal.eventDraft.repeatEnd = 'date';
    fixture.detectChanges();
    for (const name of ['eventStartDate', 'eventEndDate', 'repeatUntil']) {
      const field = overlay.querySelector<HTMLInputElement>(`[name="${name}"]`)!.closest('mat-form-field')!;
      field.querySelector<HTMLButtonElement>('mat-datepicker-toggle button')!.click();
      tick(500);
      fixture.detectChanges();
      const headers = Array.from(overlay.querySelectorAll<HTMLElement>('mat-calendar th[scope="col"] .cdk-visually-hidden'))
        .map((header) => header.textContent?.trim());
      expect(headers).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
      const day = Array.from(overlay.querySelectorAll<HTMLButtonElement>('mat-calendar button.mat-calendar-body-cell'))
        .find((button) => button.textContent?.trim() === '15');
      day!.click();
      tick(500);
      fixture.detectChanges();
    }
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
    const reopened = TestBed.createComponent(PlannerComponent);
    reopened.detectChanges();
    flushMicrotasks();
    tick(500);
    reopened.detectChanges();
    expect(reopened.componentInstance.calendarWeekStart()).toBe(1);
    expect(reopened.nativeElement.querySelector('#calendar-week-start').textContent).toContain('Monday');
    selectWeekStart(reopened.nativeElement, 'Sunday');
    reopened.detectChanges();
    expect(reopened.componentInstance.calendarWeekStart()).toBe(0);
    reopened.componentInstance.openEventsDialog();
    tick(500);
    openStartCalendar();
    expect(firstCalendarDay()).toBe('Sunday');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    selectWeekStart(reopened.nativeElement, 'Locale default');
    reopened.detectChanges();
    TestBed.tick();
    expect(reopened.componentInstance.calendarWeekStart()).toBeNull();
    expect(JSON.parse(localStorage.getItem('planner-view-v1')!).calendarWeekStart).toBeNull();
    expect(reopened.nativeElement.querySelector('#calendar-week-start').textContent).toContain('Locale default');
    reopened.componentInstance.openEventsDialog();
    tick(500);
    openStartCalendar();
    expect(firstCalendarDay()).toBe(defaultDay);
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    reopened.destroy();
  }));

  it('ignores an invalid saved calendar first day', () => {
    localStorage.setItem('planner-view-v1', JSON.stringify({ calendarWeekStart: 7 }));
    const fixture = TestBed.createComponent(PlannerComponent);
    expect(fixture.componentInstance.calendarWeekStart()).toBeNull();
    fixture.destroy();
  });

  it('shows and selects times in 24-hour format', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.store.saveEvent({
      id: 'time-test', game: 'zzz', name: 'Time test', description: '', source: 'manual', timeBasis: 'server',
      startsAt: '2026-12-04T16:15:00.000Z', endsAt: '2026-12-05T15:45:00.000Z',
    });
    fixture.detectChanges();
    component.openEventsDialog(component.store.events()[0]);
    tick(500);
    fixture.detectChanges();
    flushMicrotasks();
    const modal = eventsModal();
    const start = overlay.querySelector<HTMLInputElement>('[name="eventStartTime"]')!;
    const end = overlay.querySelector<HTMLInputElement>('[name="eventEndTime"]')!;
    expect(start.value).toBe('00:15');
    expect(end.value).toBe('23:45');
    start.closest('mat-form-field')!.querySelector<HTMLButtonElement>('mat-timepicker-toggle button')!.click();
    tick(500);
    fixture.detectChanges();
    const options = Array.from(overlay.querySelectorAll<HTMLElement>('mat-option'));
    const labels = options.map((option) => option.textContent?.trim());
    expect(labels).toContain('00:00');
    expect(labels).toContain('13:00');
    expect(labels).toContain('23:30');
    expect(labels.some((label) => /\b(?:AM|PM)\b/i.test(label ?? ''))).toBeFalse();
    options.find((option) => option.textContent?.trim() === '13:00')!.click();
    tick(500);
    fixture.detectChanges();
    expect(modal.eventDraft.startsAt).toBe('2026-12-05T13:00:00.000');
    expect(start.value).toBe('13:00');
    end.value = '21:45';
    end.dispatchEvent(new Event('input'));
    end.dispatchEvent(new Event('change'));
    flushMicrotasks();
    fixture.detectChanges();
    expect(modal.eventDraft.endsAt).toBe('2026-12-05T21:45:00.000');
    TestBed.inject(MatDialog).closeAll();
    tick(500);
    fixture.destroy();
  }));

  it('shifts custom and feed events with the selected server while preserving legacy instants', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-01T00:00:00Z'));
    const base = { game: 'zzz' as const, description: '', startsAt: '2026-12-02T12:00:00.000Z',
      endsAt: '2026-12-02T13:00:00.000Z' };
    component.store.saveEvent({ ...base, id: 'custom', name: 'Custom', source: 'manual', timeBasis: 'server' });
    component.store.saveEvent({ ...base, id: 'legacy', name: 'Legacy', source: 'manual' });
    component.eventFeed.state.update((state) => ({ ...state, zzz: { ...state.zzz, events: [
      { ...base, id: 'feed', name: 'Feed', source: 'starrailassistant', category: 'activity' },
    ] } }));
    fixture.detectChanges();
    component.store.setServer('zzz', 'europe');
    fixture.detectChanges();
    const events = component.filteredEvents();
    expect(events.find((item) => item.id === 'custom')?.startsAt).toBe('2026-12-02T19:00:00.000Z');
    expect(events.find((item) => item.id === 'feed')?.startsAt).toBe('2026-12-02T19:00:00.000Z');
    expect(events.find((item) => item.id === 'legacy')?.startsAt).toBe(base.startsAt);
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.event-toggle')!.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.event-countdown')?.textContent)
      .toContain('Europe (UTC+1)');
    fixture.destroy();
  });

  it('completes only the displayed occurrence and advances after it ends', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.now.set(new Date('2026-12-01T01:00:00Z'));
    component.store.saveEvent({
      id: 'series', game: 'zzz', name: 'Daily', description: '', source: 'manual', timeBasis: 'server',
      startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-01T02:00:00Z',
      recurrence: { frequency: 'daily', end: { type: 'count', count: 2 } },
    });
    component.showHiddenEvents.set(false);
    fixture.detectChanges();
    const occurrence = component.filteredEvents()[0];
    const key = eventStateKey(occurrence);
    component.snoozeEvent(occurrence, '2026-12-01T01:30:00Z');
    expect(component.visibleEvents()).toEqual([]);
    component.showHiddenEvents.set(true);
    expect(component.visibleEvents().length).toBe(1);
    component.unhideEvent(occurrence);
    component.showHiddenEvents.set(false);
    expect(component.visibleEvents().length).toBe(1);
    component.store.completeOccurrence(key);
    fixture.detectChanges();
    expect(component.visibleEvents()).toEqual([]);
    component.uncompleteEvent(occurrence);
    expect(component.visibleEvents().length).toBe(1);
    component.store.completeOccurrence(key);
    component.now.set(new Date('2026-12-01T02:00:00Z'));
    fixture.detectChanges();
    expect(component.visibleEvents()).toEqual([]);
    component.showHiddenEvents.set(true);
    expect(component.visibleEvents().length).toBe(1);
    expect(eventStateKey(component.visibleEvents()[0])).not.toBe(key);
    expect(component.visibleEvents()[0].startsAt).toBe('2026-12-02T00:00:00.000Z');
    fixture.destroy();
  });

  it('limits game controls and goal groups to the chosen game', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(component.goalsByGame().map((group) => group.game.id)).toEqual(['wuwa']);
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('.planner-actions button'))
      .map((button) => (button as HTMLButtonElement).textContent?.trim());
    expect(buttons).toEqual(['Add character', 'Add weapon', 'Add custom event']);
    fixture.destroy();
  });

  it('updates current stamina through the panel and shows one estimate to full capacity', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.filter.set('zzz');
    fixture.detectChanges();
    const inputs = fixture.nativeElement.querySelectorAll('.stamina-item input') as NodeListOf<HTMLInputElement>;
    expect(inputs.length).toBe(1);
    inputs[0].value = '12';
    inputs[0].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.store.stamina().zzz?.current).toBe(12);
    expect(fixture.nativeElement.querySelector('.stamina-item').textContent).toContain('Battery Charge full capacity in');
    expect(fixture.nativeElement.querySelector('.stamina-item').textContent).not.toContain('Need');
    component.filter.set('endfield');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.stamina-item').textContent).toContain('of 125');
    expect(fixture.nativeElement.querySelector('.stamina-item input')).toBeTruthy();
    fixture.destroy();
  });

  it('shows remaining time until Endfield Sanity regenerates', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.store.setStamina('endfield', 0);
    const snapshot = component.store.stamina().endfield!;
    component.now.set(new Date(Date.parse(snapshot.updatedAt) + 360000));
    expect(component.timeToReady('endfield')).toBe('14h 54m');
    component.store.setStamina('endfield', 125);
    component.now.set(new Date(component.store.stamina().endfield!.updatedAt));
    expect(component.timeToReady('endfield')).toBe('now');
    fixture.destroy();
  });

  it('edits stamina settings for all games, preserves cancelled drafts, and applies Endfield overrides', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    component.filter.set('endfield');
    fixture.detectChanges();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('[aria-label="Stamina settings"]');
    expect(button).toBeTruthy();
    button.click();
    tick(500);
    fixture.detectChanges();
    expectDialogActions(['Cancel', 'Save settings']);
    expect(overlay.querySelectorAll('input').length).toBe(6);
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Zenless Zone Zero maximum Battery Charge"]')?.value).toBe('240');
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Wuthering Waves maximum Waveplate"]')?.value).toBe('240');
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Arknights: Endfield maximum Sanity"]')?.value).toBe('125');
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Zenless Zone Zero account level"]')?.value).toBe('1');
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Wuthering Waves account level"]')?.value).toBe('1');
    expect(staminaModal().defaultMax('endfield')).toBe(125);
    staminaModal().draft.endfield.level = 60;
    clickText(overlay, 'Cancel');
    tick(500);
    expect(component.staminaMax('endfield')).toBe(125);

    button.click();
    tick(500);
    fixture.detectChanges();
    const level = overlay.querySelector<HTMLInputElement>('[aria-label="Arknights: Endfield Authority Level"]');
    if (!level) throw new Error('Authority Level input not found');
    level.value = '60';
    level.dispatchEvent(new Event('input'));
    flushMicrotasks();
    tick();
    fixture.detectChanges();
    expect(staminaModal().defaultMax('endfield')).toBe(360);
    expect(overlay.querySelector<HTMLInputElement>('[aria-label="Arknights: Endfield maximum Sanity"]')?.value).toBe('360');
    staminaModal().draft.zzz = { level: 32, max: 300 };
    clickText(overlay, 'Save settings');
    tick(500);
    fixture.detectChanges();
    expect(component.staminaMax('endfield')).toBe(360);
    expect(component.staminaMax('zzz')).toBe(300);
    expect(component.store.staminaConfig().zzz?.level).toBe(32);
    expect(fixture.nativeElement.querySelector('.stamina-item').textContent).toContain('of 360');
    expect(fixture.nativeElement.querySelector('.stamina-item').textContent).toContain('Sanity full capacity in');
    expect(component.timeToReady('endfield')).toBe('1d 19h 12m');
    expect(component.timeToReady('zzz')).toBe('1d 6h');
    expect(component.timeToReady('wuwa')).toBe('1d');

    button.click();
    tick(500);
    fixture.detectChanges();
    staminaModal().draft.endfield.max = 400;
    clickText(overlay, 'Save settings');
    tick(500);
    expect(component.staminaMax('endfield')).toBe(400);
    expect(component.timeToReady('endfield')).toBe('2d');

    button.click();
    tick(500);
    fixture.detectChanges();
    staminaModal().draft.endfield.level = 61;
    staminaModal().save();
    expect(staminaModal().error()).toContain('1 to 60');
    expect(component.staminaMax('endfield')).toBe(400);
    staminaModal().draft.endfield.level = 50;
    staminaModal().draft.endfield.max = null;
    staminaModal().save();
    tick(500);
    expect(component.staminaMax('endfield')).toBe(340);
    expect(component.timeToReady('endfield')).toBe('1d 16h 48m');
    fixture.destroy();
  }));

  it('groups shared material requirements by character and updates them with goals and inventory', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const other: PlannerEntity = {
      ...entity, id: 'zzz:2', name: 'Other character',
      paths: [{ id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { 'zzz:1': 4 } }] }],
    };
    const wuwa: PlannerEntity = {
      ...other, id: 'wuwa:2', game: 'wuwa', name: 'WuWa character',
      paths: [{ id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { 'wuwa:1': 7 } }] }],
    };
    component.catalog.entities.set(new Map([[entity.id, entity], [other.id, other], [wuwa.id, wuwa]]));
    component.store.addGoal(entity, { promotion: { current: 0, target: 1 } });
    component.store.addGoal(entity, { promotion: { current: 1, target: 2 } });
    component.store.addGoal(other);
    component.store.addGoal(wuwa);
    component.store.addGoal(other, { promotion: { current: 1, target: 0 } });
    component.store.addGoal({ ...other, id: 'zzz:missing' });
    fixture.detectChanges();

    let rows = component.totalsByGame()[0].sections[0].rows;
    expect(rows.length).toBe(1);
    expect(rows[0].required).toBe(9);
    expect(rows[0].characters).toEqual([
      { id: entity.id, name: entity.name, required: 5 },
      { id: other.id, name: other.name, required: 4 },
    ]);
    const card: HTMLElement = fixture.nativeElement.querySelector('.material-card');
    expect(card.textContent).toContain('Test character');
    expect(card.textContent).toContain('Other character');
    const icon = card.querySelector<HTMLImageElement>('img');
    expect(icon?.src).toBe('https://static.nanoka.cc/assets/zzz/IconCoin.webp');
    icon?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(card.querySelector('img')).toBeNull();
    expect(card.textContent).toContain('No icon');
    expect(card.textContent).toContain('Material');
    const input = card.querySelector<HTMLInputElement>('input');
    expect(input?.getAttribute('aria-label')).toBe('Owned Material');
    if (!input) throw new Error('Inventory input not found');
    input.value = '6';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.store.inventory()['zzz:1']).toBe(6);
    expect(component.totalsByGame()[0].sections[0].rows[0].missing).toBe(3);

    component.store.removeGoal(component.store.goals()[1].id);
    rows = component.totalsByGame()[0].sections[0].rows;
    expect(rows[0].required).toBe(6);
    expect(rows[0].missing).toBe(0);
    expect(rows[0].characters[0].required).toBe(2);
    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(component.totalsByGame().map((group) => group.game.id)).toEqual(['wuwa']);
    expect(fixture.nativeElement.querySelector('.material-card').textContent).toContain('WuWa character');
    expect(fixture.nativeElement.querySelector('.material-card').textContent).not.toContain('Test character');
    expect(fixture.nativeElement.querySelector('.material-card').textContent).toContain('No icon');
    component.filter.set('zzz');
    fixture.detectChanges();
    component.store.removeGoal(component.store.goals().find((goal) => goal.game === 'zzz')!.id);
    fixture.detectChanges();
    expect(component.totalsByGame()[0].sections[0].rows[0].required).toBe(4);
    fixture.destroy();
  });

  it('applies conversion steps individually and blocks dependent steps until prerequisites are done', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    flushMicrotasks();
    const ids = ['zzz:100211', 'zzz:100221', 'zzz:100231'];
    const names = ['Basic Seal', 'Advanced Seal', 'Specialty Seal'];
    const alpha: PlannerEntity = { ...entity, paths: [{
      id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { [ids[2]]: 1 } }],
    }] };
    component.catalog.entities.set(new Map([[alpha.id, alpha]]));
    component.catalog.materials.set(new Map(ids.map((id, index) => [id, {
      id, game: 'zzz', name: names[index], tier: index + 1,
      ...(index < 2 ? { iconUrl: `https://static.nanoka.cc/assets/zzz/seal${index}.webp` } : {}),
    }])));
    component.store.addGoal(alpha, { promotion: { current: 0, target: 1 } });
    component.store.setInventory(ids[0], 9);
    component.activeTab.set('materials');
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>(
      '[aria-label="Review conversions for Specialty Seal"]')!;
    button.click();
    fixture.detectChanges();
    flushMicrotasks();
    tick(500);
    fixture.detectChanges();
    const modal = overlay.querySelector<HTMLElement>('app-conversion-modal')!;
    const steps = modal.querySelectorAll<HTMLElement>('.conversion-step');
    expect(steps[0].textContent).toContain('9 Basic Seal');
    expect(steps[0].textContent).toContain('3 Advanced Seal');
    expect(steps[1].textContent).toContain('1 Specialty Seal');
    const icons = steps[0].querySelectorAll<HTMLElement>('.conversion-icon');
    expect(icons[0].querySelector('img')?.getAttribute('src')).toContain('seal0.webp');
    expect(icons[1].querySelector('img')?.getAttribute('src')).toContain('seal1.webp');
    expect(icons[0].style.borderColor).toBe('rgb(174, 182, 194)');
    expect(icons[1].style.borderColor).toBe('rgb(104, 174, 240)');
    expect(steps[1].querySelectorAll('.conversion-icon')[1].textContent).toContain('No icon');
    icons[0].querySelector('img')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(icons[0].textContent).toContain('No icon');
    const applyButtons = () => Array.from(modal.querySelectorAll<HTMLButtonElement>('button'))
      .filter((item) => item.textContent?.trim() === 'Apply');
    expect(applyButtons().length).toBe(2);
    const firstButton = applyButtons()[0].getBoundingClientRect();
    const secondButton = applyButtons()[1].getBoundingClientRect();
    const firstMaterials = steps[0].querySelector<HTMLElement>('.conversion-materials')!.getBoundingClientRect();
    expect(firstButton.left).toBe(secondButton.left);
    expect(firstButton.top + firstButton.height / 2)
      .toBeCloseTo(firstMaterials.top + firstMaterials.height / 2, 1);
    expect(applyButtons()[0].disabled).toBeFalse();
    expect(applyButtons()[1].disabled).toBeTrue();
    expect(modal.querySelector('[aria-label="Apply prerequisite step 1 first."]')).not.toBeNull();
    component.store.setInventory(ids[0], 0);
    TestBed.tick();
    fixture.detectChanges();
    expect(applyButtons()[0].disabled).toBeTrue();
    expect(modal.querySelector('[aria-label="Not enough Basic Seal in owned inventory."]')).not.toBeNull();
    component.store.setInventory(ids[0], 9);
    TestBed.tick();
    fixture.detectChanges();
    applyButtons()[0].click();
    TestBed.tick();
    fixture.detectChanges();
    expect(component.store.inventory()[ids[0]]).toBe(0);
    expect(component.store.inventory()[ids[1]]).toBe(3);
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    expect(applyButtons()[0].disabled).toBeFalse();
    applyButtons()[0].click();
    TestBed.tick();
    fixture.detectChanges();
    expect(component.store.inventory()[ids[1]]).toBe(0);
    expect(component.store.inventory()[ids[2]]).toBe(1);
    expect(modal.textContent).toContain('Applied');
    clickText(modal, 'Close');
    tick(500);
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Review conversions for Specialty Seal"]')).toBeNull();
    expect(root.querySelectorAll('.material-card').length).toBe(0);
    root.querySelector<HTMLButtonElement>('.material-filters mat-slide-toggle button[role="switch"]')!.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('.material-card').length).toBe(3);
    fixture.destroy();
  }));

  it('recalculates tier conversions for the selected character using shared inventory', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    flushMicrotasks();
    const ids = ['zzz:100211', 'zzz:100221', 'zzz:100231'];
    const alpha: PlannerEntity = { ...entity, paths: [{
      id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { [ids[2]]: 1 } }],
    }] };
    const beta = { ...alpha, id: 'zzz:beta', name: 'Beta' };
    component.catalog.entities.set(new Map([[alpha.id, alpha], [beta.id, beta]]));
    component.catalog.materials.set(new Map(ids.map((id) => [id, { id, game: 'zzz', name: id }])));
    component.store.addGoal(alpha, { promotion: { current: 0, target: 1 } });
    component.store.addGoal(beta, { promotion: { current: 0, target: 1 } });
    component.store.setInventory(ids[0], 9);
    fixture.detectChanges();
    const high = () => component.selectedMaterialTotals()[0].sections.flatMap((section) => section.rows)
      .find((row) => row.materialId === ids[2])!;
    expect([high().required, high().missing]).toEqual([2, 1]);
    component.materialSelection.set(`character:${alpha.id}`);
    fixture.detectChanges();
    expect([high().required, high().missing]).toEqual([1, 0]);
    expect(high().conversionSteps?.length).toBe(2);
    fixture.destroy();
  }));

  it('filters requirements to a character and its attached weapons or one weapon instance', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    flushMicrotasks();
    const alpha: PlannerEntity = {
      ...entity, paths: [
        { id: 'promotion', label: 'Promotion', steps: [{ label: 'First', cost: { 'zzz:1': 2 } }] },
        { id: 'character-level', label: 'Level', steps: [{ label: 'Level 2', cost: { 'zzz:character-exp': 1000 } }] },
      ],
    };
    const beta = { ...alpha, id: 'zzz:beta', name: 'Beta' };
    component.catalog.entities.set(new Map([[alpha.id, alpha], [beta.id, beta]]));
    const baseWeapon = {
      entityId: weaponDefinition.id, game: 'zzz' as const, currentLevel: 0, targetLevel: 1,
      currentPromoted: false, targetPromoted: false,
    };
    component.store.saveWeapon({ ...baseWeapon, id: 'weapon-a' });
    component.store.saveWeapon({ ...baseWeapon, id: 'weapon-b' });
    component.store.saveWeapon({ ...baseWeapon, id: 'weapon-c', currentLevel: 1 });
    const uniqueDefinition = { ...weaponDefinition, id: 'zzz:weapon:unique', name: 'Unique engine' };
    component.weaponCatalog.definitions.set(new Map([
      [weaponDefinition.id, weaponDefinition], [uniqueDefinition.id, uniqueDefinition],
    ]));
    component.store.saveWeapon({ ...baseWeapon, id: 'weapon-unique', entityId: uniqueDefinition.id });
    const ranges = { promotion: { current: 0, target: 1 }, 'character-level': { current: 0, target: 1 } };
    component.store.addGoal(alpha, ranges, 'weapon-a');
    component.store.addGoal(alpha, ranges, 'weapon-a');
    component.store.addGoal(beta, ranges, 'weapon-b');
    component.store.setInventory('zzz:1', 5);
    component.activeTab.set('materials');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const selectElement = root.querySelector<HTMLElement>('.material-filters mat-select')!;
    const select = fixture.debugElement.query(By.directive(MatSelect)).componentInstance as MatSelect;
    const openSelect = () => {
      selectElement.click();
      flushMicrotasks();
      tick(500);
      fixture.detectChanges();
    };
    openSelect();
    const panel = () => select.panel.nativeElement as HTMLElement;
    const groups = Array.from(panel().querySelectorAll('mat-optgroup'));
    expect(select.triggerValue).toBe('All characters and weapons');
    expect(groups.length).toBe(2);
    expect(groups[0].textContent).toContain('Characters');
    expect(groups[0].textContent).toContain('Test character');
    expect(groups[0].textContent).not.toContain('Test engine');
    expect(groups[1].textContent).toContain('Weapons');
    expect(groups[1].textContent).toContain('Test engine');
    expect(groups[1].textContent).not.toContain('Test character');
    const options = Array.from(panel().querySelectorAll('mat-option'), (option) => option.textContent?.trim());
    expect(options[0]).toBe('All characters and weapons');
    expect(options).toContain('Test engine (lvl 0 → lvl 1) #1');
    expect(options).toContain('Test engine (lvl 0 → lvl 1) #2');
    expect(options).not.toContain('Test engine (lvl 1 → lvl 1)');
    expect(options).toContain('Unique engine');
    expect(options).not.toContain('Unique engine (lvl 0 → lvl 1)');

    const chooseOpenOption = (name: string) => {
      const option = Array.from(panel().querySelectorAll<HTMLElement>('mat-option'))
        .find((item) => item.textContent?.trim() === name);
      if (!option) throw new Error(`Material option not found: ${name}`);
      option.click();
      flushMicrotasks();
      tick(500);
      fixture.detectChanges();
    };
    const choose = (name: string) => {
      openSelect();
      chooseOpenOption(name);
    };
    const row = () => component.selectedMaterialTotals()[0]?.sections
      .flatMap((section) => section.rows).find((item) => item.materialId === 'zzz:1');
    expect(row()?.required).toBe(36);
    chooseOpenOption('Test character');
    expect(row()).toEqual(jasmine.objectContaining({
      required: 14, owned: 5, missing: 9,
      breakdown: [
        { sectionId: 'promotion', sectionLabel: 'Promotion', required: 4 },
        { sectionId: 'weapon-progression', sectionLabel: 'Weapon Progression', required: 10 },
      ],
    }));
    expect(row()?.characters.map((item) => item.id)).toEqual([alpha.id, 'weapon-a']);
    expect(root.textContent).toContain('Character EXP needed: 2,000');
    expect(root.querySelector('[aria-label="Owned zzz:300002"]')?.closest('.material-card')?.textContent)
      .toContain('Suggested 3');
    expect(root.querySelector('[aria-label="Owned zzz:300001"]')?.closest('.material-card')?.textContent)
      .toContain('Suggested 2');
    expect(Array.from(root.querySelectorAll('.material-card')).every((card) =>
      !card.textContent?.includes('Beta'))).toBeTrue();

    component.filter.set('wuwa');
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(component.selectedMaterialTotals()).toEqual([]);
    openSelect();
    expect(panel().querySelectorAll('mat-optgroup').length).toBe(0);
    expect(panel().querySelectorAll('mat-option').length).toBe(1);
    select.close();
    tick(500);
    fixture.detectChanges();
    component.filter.set('all');
    fixture.detectChanges();
    flushMicrotasks();
    fixture.detectChanges();
    expect(select.value).toBe(`character:${alpha.id}`);

    choose('Test engine (lvl 0 → lvl 1) #2');
    expect(row()).toEqual(jasmine.objectContaining({ required: 10, owned: 5, missing: 5 }));
    expect(row()?.breakdown).toBeUndefined();
    expect(root.textContent).not.toContain('Character EXP needed');
    expect(root.textContent).toContain('Weapon EXP needed: 100');
    component.store.setInventory('zzz:1', 10);
    fixture.detectChanges();
    expect(root.querySelector('[aria-label="Owned Material"]')).toBeNull();
    root.querySelector<HTMLButtonElement>('.material-filters mat-slide-toggle button[role="switch"]')!.click();
    fixture.detectChanges();
    flushMicrotasks();
    expect(root.querySelector<HTMLInputElement>('[aria-label="Owned Material"]')?.value).toBe('10');
    root.querySelector<HTMLButtonElement>('.material-filters mat-slide-toggle button[role="switch"]')!.click();
    component.store.setInventory('zzz:1', 5);
    fixture.detectChanges();

    choose('All characters and weapons');
    expect(row()?.required).toBe(36);
    choose('Test engine (lvl 0 → lvl 1) #2');
    component.store.removeWeapon('weapon-b');
    fixture.detectChanges();
    expect(select.value).toBe('');
    expect(row()?.required).toBe(26);
    expect(Array.from(root.querySelectorAll('.material-card')).some((card) =>
      card.textContent?.includes('Beta'))).toBeTrue();
    fixture.destroy();
  }));

  it('hides built filter options while keeping characters with attached upgrades and covered costs', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    flushMicrotasks();
    const built = { ...entity, id: 'zzz:built', name: 'Built' };
    const attached = { ...entity, id: 'zzz:attached', name: 'Attached' };
    const active = { ...entity, id: 'zzz:active', name: 'Active' };
    component.catalog.entities.set(new Map([[built.id, built], [attached.id, attached], [active.id, active]]));
    component.weaponCatalog.definitions.set(new Map([[weaponDefinition.id, {
      ...weaponDefinition, promotions: [{ level: 1, cost: { 'zzz:1': 3 } }],
    }]]));
    const weapon = {
      id: 'pending', entityId: weaponDefinition.id, game: 'zzz' as const, currentLevel: 0, targetLevel: 1,
      currentPromoted: false, targetPromoted: false,
    };
    component.store.saveWeapon(weapon);
    component.store.saveWeapon({ ...weapon, id: 'built-weapon', currentLevel: 1 });
    component.store.saveWeapon({ ...weapon, id: 'unknown-weapon', entityId: 'zzz:unknown' });
    component.store.saveWeapon({ ...weapon, id: 'unknown-built', entityId: 'zzz:unknown', currentLevel: 1 });
    component.store.addGoal(built, { promotion: { current: 0, target: 0 } });
    component.store.addGoal(attached, { promotion: { current: 0, target: 0 } }, weapon.id);
    component.store.addGoal(active, { promotion: { current: 0, target: 1 } });
    component.store.setInventory('zzz:1', 100);
    fixture.detectChanges();

    const values = () => component.materialOptions().map((option) => option.value);
    expect(values()).not.toContain(`character:${built.id}`);
    expect(values()).toContain(`character:${attached.id}`);
    expect(values()).toContain(`character:${active.id}`);
    expect(values()).toContain('weapon:pending');
    expect(values()).not.toContain('weapon:built-weapon');
    expect(values()).toContain('weapon:unknown-weapon');
    expect(values()).not.toContain('weapon:unknown-built');
    expect(component.materialOptions().find((option) => option.value === 'weapon:pending')?.name).toBe('Test engine');

    component.materialSelection.set(`character:${attached.id}`);
    component.store.saveWeapon({ ...weapon, currentLevel: 1 });
    fixture.detectChanges();
    expect(values()).not.toContain('weapon:pending');
    expect(values()).not.toContain(`character:${attached.id}`);
    expect(component.activeMaterialOption()).toBeUndefined();
    expect(component.selectedMaterialTotals()).toEqual(component.totalsByGame());

    component.store.saveWeapon({ ...weapon, currentLevel: 1, targetPromoted: true });
    fixture.detectChanges();
    expect(values()).toContain('weapon:pending');
    expect(values()).toContain(`character:${attached.id}`);
    expect(component.selectedMaterialTotals()[0].sections[0].rows[0].required).toBe(3);

    component.store.setGoalRanges(component.store.goals().find((goal) => goal.entityId === active.id)!.id,
      { promotion: { current: 1, target: 1 } });
    expect(values()).not.toContain(`character:${active.id}`);
    fixture.destroy();
  }));

  it('groups materials by progression and family, keeps tier order stable, and counts shared inventory once', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const root = fixture.nativeElement as HTMLElement;
    const tiered: PlannerEntity = {
      id: 'zzz:tiered', game: 'zzz', name: 'Tiered character', kind: 'character',
      paths: [
        { id: 'character-level', label: 'Character level', steps: [{ label: 'Level 2', cost: {
          'zzz:101': 3, 'zzz:102': 2, 'zzz:103': 1, 'zzz:201': 4, 'zzz:50': 100,
        } }] },
        { id: 'promotion', label: 'Promotion', steps: [{ label: 'Promotion 1', cost: { 'zzz:50': 200, 'zzz:301': 1 } }] },
        { id: 'core', label: 'Core skill', steps: [{ label: 'Core 1', cost: { 'zzz:501': 1 } }] },
        { id: 'skill:basic', label: 'Basic skill', steps: [{ label: 'Skill level 1', cost: { 'zzz:50': 300, 'zzz:401': 1 } }] },
      ],
    };
    const materials = [
      ['zzz:101', { id: 'zzz:101', game: 'zzz', name: 'Material A low', family: 'material a', tier: 2 }],
      ['zzz:102', { id: 'zzz:102', game: 'zzz', name: 'Material A medium', family: 'material a', tier: 3 }],
      ['zzz:103', {
        id: 'zzz:103', game: 'zzz', name: 'Material A high', family: 'material a', tier: 4,
        iconUrl: 'https://example.test/material-a-high.png',
      }],
      ['zzz:201', { id: 'zzz:201', game: 'zzz', name: 'Material B high', family: 'material b', tier: 4 }],
      ['zzz:50', { id: 'zzz:50', game: 'zzz', name: 'Denny', family: 'denny', tier: 2 }],
      ['zzz:301', {
        id: 'zzz:301', game: 'zzz', name: 'Promotion Material',
        iconUrl: 'https://example.test/promotion-material.png',
      }],
      ['zzz:501', { id: 'zzz:501', game: 'zzz', name: 'Core Material' }],
      ['zzz:401', { id: 'zzz:401', game: 'zzz', name: 'Skill Material' }],
    ] as const;
    component.catalog.entities.set(new Map([[tiered.id, tiered]]));
    component.catalog.materials.set(new Map<string, Material>(materials));
    component.store.addGoal(tiered, {
      'character-level': { current: 0, target: 1 },
      promotion: { current: 0, target: 1 },
      core: { current: 0, target: 1 },
      'skill:basic': { current: 0, target: 1 },
    });
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.material-filters mat-slide-toggle button[role="switch"]')!.click();
    fixture.detectChanges();

    const group = component.totalsByGame()[0];
    expect(group.sections.map((section) => section.label)).toEqual([
      'Character Leveling', 'Promotion', 'Core Skill', 'Skill Leveling', 'Shared Materials',
    ]);
    const shared = group.sections.find((section) => section.id === 'shared-materials')!.rows[0];
    expect(shared).toEqual(jasmine.objectContaining({
      materialId: 'zzz:50', required: 600, owned: 0, missing: 600,
      breakdown: [
        { sectionId: 'character-leveling', sectionLabel: 'Character Leveling', required: 100 },
        { sectionId: 'promotion', sectionLabel: 'Promotion', required: 200 },
        { sectionId: 'skill-leveling', sectionLabel: 'Skill Leveling', required: 300 },
      ],
    }));

    const levelSection = Array.from(root.querySelectorAll<HTMLElement>('.material-section'))
      .find((section) => section.querySelector('.material-section-heading')?.textContent?.trim() === 'Character Leveling')!;
    const cardNames = () => Array.from(levelSection.querySelectorAll<HTMLElement>('.material-card h4'))
      .map((heading) => heading.textContent?.trim());
    const originalOrder = ['Material A high', 'Material A medium', 'Material A low', 'Material B high'];
    expect(cardNames()).toEqual(originalOrder);

    const highCard = Array.from(levelSection.querySelectorAll<HTMLElement>('.material-card'))
      .find((card) => card.textContent?.includes('Material A high'))!;
    const highIcon = highCard.querySelector<HTMLImageElement>('.material-icon');
    expect(highIcon?.style.borderColor).toBe('rgb(232, 184, 91)');
    expect(highCard.style.borderColor).toBe('');
    const unrankedIcon = root.querySelector<HTMLImageElement>('[src="https://example.test/promotion-material.png"]');
    expect(unrankedIcon?.classList.contains('tier-border')).toBeFalse();
    expect(unrankedIcon?.style.borderColor).toBe('');

    const lowCard = Array.from(levelSection.querySelectorAll<HTMLElement>('.material-card'))
      .find((card) => card.textContent?.includes('Material A low'))!;
    const lowInput = lowCard.querySelector<HTMLInputElement>('input')!;
    lowInput.value = '10';
    lowInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(cardNames()).toEqual(originalOrder);

    const dennyInputs = root.querySelectorAll<HTMLInputElement>('[aria-label="Owned Denny"]');
    expect(dennyInputs.length).toBe(1);
    const dennyCard = dennyInputs[0].closest('.material-card') as HTMLElement;
    expect(dennyCard.textContent).toContain('Missing 600');
    expect(dennyCard.textContent).toContain('Character Leveling 100');
    dennyInputs[0].value = '250';
    dennyInputs[0].dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(dennyCard.textContent).toContain('Missing 350');
    expect(root.querySelectorAll('[aria-label="Owned Denny"]').length).toBe(1);
    fixture.destroy();
  });

  it('shows a countdown for upcoming and active events and marks ended events', () => {
    const fixture = TestBed.createComponent(PlannerComponent);
    const component = fixture.componentInstance;
    const event = {
      id: 'event-1', game: 'zzz' as const, name: 'Event', description: '',
      startsAt: '2026-11-19T11:00:00.000Z', endsAt: '2026-11-19T12:00:00.000Z', source: 'manual' as const,
    };
    component.now.set(new Date('2026-11-19T10:00:00.000Z'));
    expect(component.eventCountdown(event)).toBe('Starts in 1h');
    component.now.set(new Date('2026-11-19T11:30:00.000Z'));
    expect(component.eventCountdown(event)).toBe('Ends in 30m');
    component.now.set(new Date('2026-11-19T12:00:00.000Z'));
    expect(component.eventCountdown(event)).toBe('Ended');
    fixture.destroy();
  });
});

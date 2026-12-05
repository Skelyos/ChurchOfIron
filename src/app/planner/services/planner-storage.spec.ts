import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { PlannerEvent } from '../models/planner.model';
import { EMPTY_STATE, isPlannerEvent, PlannerStorage } from './planner-storage';
import { PlannerStore } from './planner-store';

const event: PlannerEvent = {
  id: 'event-1',
  game: 'wuwa',
  name: 'Test event',
  description: 'Test',
  startsAt: '2026-11-19T10:00:00.000Z',
  endsAt: '2026-11-20T10:00:00.000Z',
  source: 'manual',
};

describe('planner persistence and events', () => {
  let storage: PlannerStorage;

  beforeEach(() => {
    storage = new PlannerStorage();
  });

  it('persists each completed conversion and leaves inventory unchanged when a step fails', () => {
    const saved = { ...structuredClone(EMPTY_STATE), inventory: { low: 9, mid: 0 } };
    const save = jasmine.createSpy('save');
    TestBed.configureTestingModule({
      providers: [{ provide: PlannerStorage, useValue: { load: () => saved, save } }],
    });
    const store = TestBed.inject(PlannerStore);
    const step = { fromId: 'low', fromAmount: 9, toId: 'mid', toAmount: 3 };
    store.applyMaterialConversion(step);
    TestBed.tick();
    expect(store.inventory()).toEqual({ low: 0, mid: 3 });
    expect(save).toHaveBeenCalledWith(jasmine.objectContaining({ inventory: { low: 0, mid: 3 } }));
    expect(() => store.applyMaterialConversion(step)).toThrowError(/current inventory/);
    expect(store.inventory()).toEqual({ low: 0, mid: 3 });
  });

  it('preserves legacy goals and inventory while adding an empty event list', () => {
    const old = {
      goals: [{ id: 'g', entityId: 'zzz:ellen', game: 'zzz' as const, ranges: { skills: { current: 1, target: 4 } } }],
      inventory: { 'zzz:basic-chip': 7 },
      stamina: {},
    };
    expect(storage.parse(JSON.stringify(old))).toEqual({ ...old, staminaConfig: {}, events: [] });
  });

  it('round-trips stamina settings and rejects invalid caps and levels', () => {
    const state = {
      ...structuredClone(EMPTY_STATE),
      staminaConfig: { endfield: { level: 60, max: null }, zzz: { level: 30, max: 300 } },
    };
    expect(storage.parse(JSON.stringify(state))).toEqual(state);
    for (const config of [{ level: 61, max: null }, { level: 1, max: 0 }, { level: 1.5, max: 125 }]) {
      expect(() => storage.parse(JSON.stringify({ ...state, staminaConfig: { endfield: config } }))).toThrow();
    }
  });

  it('does not retroactively regenerate above an old cap when settings change', fakeAsync(() => {
    const saved = {
      ...structuredClone(EMPTY_STATE),
      stamina: { zzz: { current: 230, updatedAt: new Date(Date.now() - 3 * 3600000).toISOString() } },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlannerStorage, useValue: { load: () => saved, save: () => {} } }],
    });
    const store = TestBed.inject(PlannerStore);
    store.setStaminaConfig({ zzz: { level: null, max: 300 } });
    expect(store.stamina().zzz?.current).toBe(240);
    tick(6 * 60000);
    store.setStaminaConfig({ zzz: { level: null, max: 100 } });
    expect(store.stamina().zzz?.current).toBe(100);
    tick(120 * 60000);
    store.setStaminaConfig({ zzz: { level: null, max: 300 } });
    expect(store.stamina().zzz?.current).toBe(100);
  }));

  it('round-trips manual events and rejects malformed events', () => {
    const state = { ...structuredClone(EMPTY_STATE), events: [event] };
    expect(storage.parse(JSON.stringify(state))).toEqual(state);
    expect(isPlannerEvent({ ...event, endsAt: event.startsAt })).toBeFalse();
    expect(() => storage.parse(JSON.stringify({ ...state, events: [{ ...event, startsAt: 'invalid' }] }))).toThrow();
  });

  it('round-trips event overrides, snoozes and completions and rejects malformed ones', () => {
    const state = {
      ...structuredClone(EMPTY_STATE),
      eventOverrides: { feed: { name: 'Fixed', endsAt: '2026-12-25T00:00:00Z' } },
      eventHidden: { feed: '2026-12-12T00:00:00Z' },
      eventCompleted: { other: '2026-12-11T00:00:00Z' },
    };
    expect(storage.parse(JSON.stringify(state))).toEqual(state);
    expect(() => storage.parse(JSON.stringify({ ...state, eventOverrides: { feed: { name: ' ' } } }))).toThrow();
    expect(() => storage.parse(JSON.stringify({ ...state, eventOverrides: { feed: { id: 'x' } } }))).toThrow();
    expect(() => storage.parse(JSON.stringify({ ...state, eventHidden: { feed: 'soon' } }))).toThrow();
    expect(() => storage.parse(JSON.stringify({ ...state, eventCompleted: [] }))).toThrow();
  });

  it('round-trips shared weapon instances and rejects duplicate or malformed instances', () => {
    const weapon = {
      id: 'weapon-1', entityId: 'zzz:weapon:1', game: 'zzz' as const,
      currentLevel: 10, targetLevel: 20, currentPromoted: true, targetPromoted: false,
    };
    const state = { ...structuredClone(EMPTY_STATE), weapons: [weapon], goals: [
      { id: 'a', entityId: 'zzz:a', game: 'zzz' as const, ranges: {}, weaponId: weapon.id },
      { id: 'b', entityId: 'zzz:b', game: 'zzz' as const, ranges: {}, weaponId: weapon.id },
    ] };
    expect(storage.parse(JSON.stringify(state))).toEqual(state);
    expect(() => storage.parse(JSON.stringify({ ...state, weapons: [weapon, weapon] }))).toThrow();
    expect(() => storage.parse(JSON.stringify({ ...state, weapons: [{ ...weapon, targetLevel: -1 }] }))).toThrow();
  });

  it('retains shared weapons on character removal and detaches all references on weapon removal', () => {
    const weapon = {
      id: 'weapon-1', entityId: 'zzz:weapon:1', game: 'zzz' as const,
      currentLevel: 10, targetLevel: 20, currentPromoted: true, targetPromoted: false,
    };
    const saved = { ...structuredClone(EMPTY_STATE), weapons: [weapon], goals: [
      { id: 'a', entityId: 'zzz:a', game: 'zzz' as const, ranges: {}, weaponId: weapon.id },
      { id: 'b', entityId: 'zzz:b', game: 'zzz' as const, ranges: {}, weaponId: weapon.id },
    ] };
    TestBed.configureTestingModule({
      providers: [{ provide: PlannerStorage, useValue: { load: () => saved, save: () => {} } }],
    });
    const store = TestBed.inject(PlannerStore);
    store.removeGoal('a');
    expect(store.weapons()).toEqual([weapon]);
    store.removeWeapon(weapon.id);
    expect(store.weapons()).toEqual([]);
    expect(store.goals()[0].weaponId).toBeUndefined();
  });

  it('creates, edits, deletes, and exports events without affecting saved legacy data', () => {
    const saved = {
      ...structuredClone(EMPTY_STATE),
      goals: [{ id: 'g', entityId: 'zzz:ellen', game: 'zzz' as const, ranges: {} }],
      inventory: { 'zzz:basic-chip': 3 },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PlannerStorage, useValue: { load: () => saved, save: () => {}, parse: storage.parse } }],
    });
    const store = TestBed.inject(PlannerStore);
    store.saveEvent(event);
    store.saveEvent({ ...event, name: 'Updated' });
    expect(store.events().length).toBe(1);
    expect(store.events()[0].name).toBe('Updated');
    expect(JSON.parse(store.exportJson()).inventory).toEqual(saved.inventory);
    expect(store.goals()).toEqual(saved.goals);
    store.removeEvent(event.id);
    expect(store.events()).toEqual([]);
  });
});

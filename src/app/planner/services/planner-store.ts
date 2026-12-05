import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { EventOverride, GAMES, GameId, Goal, PathRange, PlannerEntity, PlannerEvent, PlannerState, StaminaConfig, StaminaSettings, WeaponInstance } from '../models/planner.model';
import { isGoalCompatible, requirements, totalCost } from './calc';
import { isEventOverride, isPlannerEvent, isWeaponInstance, PlannerStorage } from './planner-storage';
import { CatalogService } from './catalog-service';
import { currentStamina, isStaminaConfig, staminaRules } from './stamina';
import { isGameServer } from './game-server';
import { WeaponCatalog } from './weapon-catalog';
import { isWeaponCompatible, weaponCost } from '../data/weapon-progression';
import { applyConversionStep, ConversionStep } from './material-conversion';
import { occurrenceStatePrefix } from './event-recurrence';

function omitKey<T>(record: Record<string, T> | undefined, key: string): Record<string, T> {
  const rest = { ...record };
  delete rest[key];
  return rest;
}

function omitEventState<T>(record: Record<string, T> | undefined, id: string): Record<string, T> {
  const prefix = occurrenceStatePrefix(id);
  return Object.fromEntries(Object.entries(record ?? {}).filter(([key]) => !key.startsWith(prefix)));
}

@Injectable({ providedIn: 'root' })
export class PlannerStore {
  private readonly storage = inject(PlannerStorage);
  private readonly catalog = inject(CatalogService);
  private readonly weaponCatalog = inject(WeaponCatalog);
  private readonly state = signal<PlannerState>(this.storage.load());

  readonly goals = computed(() => this.state().goals);
  readonly weapons = computed(() => this.state().weapons ?? []);
  readonly inventory = computed(() => this.state().inventory);
  readonly stamina = computed(() => this.state().stamina);
  readonly staminaConfig = computed(() => this.state().staminaConfig);
  readonly staminaChips = computed(() => this.state().staminaChips ?? {});
  readonly events = computed(() => this.state().events);
  readonly eventOverrides = computed(() => this.state().eventOverrides ?? {});
  readonly eventHidden = computed(() => this.state().eventHidden ?? {});
  readonly eventCompleted = computed(() => this.state().eventCompleted ?? {});
  readonly eventOccurrenceHidden = computed(() => this.state().eventOccurrenceHidden ?? {});
  readonly eventOccurrenceCompleted = computed(() => this.state().eventOccurrenceCompleted ?? {});
  readonly servers = computed(() => this.state().servers ?? {});

  constructor() {
    effect(() => this.storage.save(this.state()));
  }

  addGoal(entity: PlannerEntity, ranges?: Record<string, PathRange>, weaponId?: string): void {
    ranges = ranges ?? Object.fromEntries(entity.paths.map((path) =>
      [path.id, { current: 0, target: path.steps.length }]));
    const goal: Goal = { id: crypto.randomUUID(), entityId: entity.id, game: entity.game, ranges, ...(weaponId ? { weaponId } : {}) };
    this.state.update((s) => ({ ...s, goals: [...s.goals, goal] }));
  }

  setGoalRanges(id: string, ranges: Record<string, PathRange>): void {
    this.state.update((s) => ({
      ...s,
      goals: s.goals.map((goal) => goal.id === id ? { ...goal, ranges } : goal),
    }));
  }

  setGoalWeapon(id: string, weaponId?: string): void {
    this.state.update((state) => ({
      ...state,
      goals: state.goals.map((goal) => goal.id === id ? { ...goal, weaponId } : goal),
    }));
  }

  saveWeapon(weapon: WeaponInstance): void {
    if (!isWeaponInstance(weapon)) throw new Error('Invalid saved weapon');
    this.state.update((state) => {
      const weapons = state.weapons ?? [];
      return {
        ...state,
        weapons: weapons.some((item) => item.id === weapon.id)
          ? weapons.map((item) => item.id === weapon.id ? structuredClone(weapon) : item)
          : [...weapons, structuredClone(weapon)],
      };
    });
  }

  removeWeapon(id: string): void {
    this.state.update((state) => ({
      ...state,
      weapons: (state.weapons ?? []).filter((weapon) => weapon.id !== id),
      goals: state.goals.map((goal) => {
        if (goal.weaponId !== id) return goal;
        const remaining = { ...goal };
        delete remaining.weaponId;
        return remaining;
      }),
    }));
  }

  removeGoal(id: string): void {
    this.state.update((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) }));
  }

  saveEvent(event: PlannerEvent): void {
    if (!isPlannerEvent(event)) throw new Error('Invalid event');
    this.state.update((s) => {
      const original = s.events.find((existing) => existing.id === event.id);
      const scheduleChanged = original && (original.game !== event.game || Date.parse(original.startsAt) !== Date.parse(event.startsAt) ||
        Date.parse(original.endsAt) !== Date.parse(event.endsAt) || original.timeBasis !== event.timeBasis ||
        JSON.stringify(original.recurrence) !== JSON.stringify(event.recurrence));
      return {
        ...s,
        events: original ? s.events.map((existing) => existing.id === event.id ? event : existing) : [...s.events, event],
        ...(scheduleChanged ? {
          eventHidden: omitKey(s.eventHidden, event.id),
          eventCompleted: omitKey(s.eventCompleted, event.id),
          eventOccurrenceHidden: omitEventState(s.eventOccurrenceHidden, event.id),
          eventOccurrenceCompleted: omitEventState(s.eventOccurrenceCompleted, event.id),
        } : {}),
      };
    });
  }

  removeEvent(id: string): void {
    this.state.update((s) => ({
      ...s,
      events: s.events.filter((event) => event.id !== id),
      eventHidden: omitKey(s.eventHidden, id),
      eventCompleted: omitKey(s.eventCompleted, id),
      eventOccurrenceHidden: omitEventState(s.eventOccurrenceHidden, id),
      eventOccurrenceCompleted: omitEventState(s.eventOccurrenceCompleted, id),
    }));
  }

  setEventOverride(id: string, override: EventOverride): void {
    if (!isEventOverride(override)) throw new Error('Invalid event');
    this.state.update((s) => ({ ...s, eventOverrides: { ...s.eventOverrides, [id]: override } }));
  }

  resetEventOverride(id: string): void {
    this.state.update((s) => ({ ...s, eventOverrides: omitKey(s.eventOverrides, id) }));
  }

  hideEvent(id: string, until: string): void {
    this.state.update((s) => ({ ...s, eventHidden: { ...s.eventHidden, [id]: until } }));
  }

  unhideEvent(id: string): void {
    this.state.update((s) => ({ ...s, eventHidden: omitKey(s.eventHidden, id) }));
  }

  completeEvent(id: string): void {
    this.state.update((s) => ({ ...s, eventCompleted: { ...s.eventCompleted, [id]: new Date().toISOString() } }));
  }

  uncompleteEvent(id: string): void {
    this.state.update((s) => ({ ...s, eventCompleted: omitKey(s.eventCompleted, id) }));
  }

  hideOccurrence(key: string, until: string): void {
    this.state.update((s) => ({ ...s, eventOccurrenceHidden: { ...s.eventOccurrenceHidden, [key]: until } }));
  }

  unhideOccurrence(key: string): void {
    this.state.update((s) => ({ ...s, eventOccurrenceHidden: omitKey(s.eventOccurrenceHidden, key) }));
  }

  completeOccurrence(key: string): void {
    this.state.update((s) => ({
      ...s, eventOccurrenceCompleted: { ...s.eventOccurrenceCompleted, [key]: new Date().toISOString() },
    }));
  }

  uncompleteOccurrence(key: string): void {
    this.state.update((s) => ({ ...s, eventOccurrenceCompleted: omitKey(s.eventOccurrenceCompleted, key) }));
  }

  setRange(goalId: string, pathId: string, range: PathRange): void {
    this.state.update((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === goalId ? { ...g, ranges: { ...g.ranges, [pathId]: range } } : g)),
    }));
  }

  setInventory(materialId: string, amount: number): void {
    this.state.update((s) => ({ ...s, inventory: { ...s.inventory, [materialId]: Math.max(0, amount || 0) } }));
  }

  applyMaterialConversion(step: ConversionStep): void {
    this.state.update((state) => ({ ...state, inventory: applyConversionStep(state.inventory, step) }));
  }

  setStamina(game: GameId, current: number): void {
    const value: StaminaSettings = { current: Math.max(0, current || 0), updatedAt: new Date().toISOString() };
    this.state.update((s) => ({ ...s, stamina: { ...s.stamina, [game]: value } }));
  }

  setServer(game: GameId, server: string): void {
    if (!isGameServer(game, server)) throw new Error('Invalid game server');
    this.state.update((s) => ({ ...s, servers: { ...s.servers, [game]: server } }));
  }

  setStaminaChips(game: GameId, chips: number[]): void {
    const unique = [...new Set(chips.filter((n) => Number.isInteger(n) && n !== 0))].sort((a, b) => a - b);
    this.state.update((s) => ({ ...s, staminaChips: { ...s.staminaChips, [game]: unique } }));
  }

  setStaminaConfig(config: Partial<Record<GameId, StaminaConfig>>): void {
    for (const [id, value] of Object.entries(config)) {
      const game = GAMES.find((item) => item.id === id);
      if (!game || !isStaminaConfig(game.id, value)) throw new Error('Invalid stamina settings');
    }
    const now = new Date();
    this.state.update((state) => {
      const stamina = { ...state.stamina };
      for (const game of GAMES) {
        const snapshot = stamina[game.id];
        if (!snapshot) continue;
        const oldRules = staminaRules(game.id, state.staminaConfig[game.id]);
        const newRules = staminaRules(game.id, config[game.id]);
        if (oldRules.max === newRules.max) continue;
        const current = currentStamina(oldRules, snapshot, now);
        if (current >= oldRules.max || current >= newRules.max) {
          stamina[game.id] = { current: Math.min(current, newRules.max), updatedAt: now.toISOString() };
        }
      }
      return { ...state, stamina, staminaConfig: structuredClone(config) };
    });
  }

  /** Material requirements across all goals (optionally filtered to one game). */
  requirementsFor(game: GameId | 'all') {
    const entities = this.catalog.entities();
    const goals = this.goals().filter((goal) => {
      const entity = entities.get(goal.entityId);
      return (game === 'all' || goal.game === game) && entity && isGoalCompatible(goal, entity);
    });
    const cost = totalCost(goals, entities);
    for (const weapon of this.weapons()) {
      const definition = this.weaponCatalog.definitions().get(weapon.entityId);
      if ((game !== 'all' && weapon.game !== game) || !definition || definition.costsUnavailable ||
          !isWeaponCompatible(weapon, definition)) continue;
      for (const [id, amount] of Object.entries(weaponCost(weapon, definition))) {
        cost[id] = (cost[id] ?? 0) + amount;
      }
    }
    return requirements(cost, this.inventory());
  }

  exportJson(): string {
    return JSON.stringify(this.state(), null, 2);
  }

  importJson(raw: string): void {
    this.state.set(this.storage.parse(raw));
  }
}

import { Injectable } from '@angular/core';
import { EventOverride, GAMES, PlannerEvent, PlannerState, WeaponInstance } from '../models/planner.model';
import { isStaminaConfig } from './stamina';
import { isGameServer } from './game-server';
import { parseServerEventInput, serverEventInput } from './event-time';

export const EMPTY_STATE: PlannerState = { goals: [], inventory: {}, stamina: {}, staminaConfig: {}, events: [] };

export function isWeaponInstance(value: unknown): value is WeaponInstance {
  if (!value || typeof value !== 'object') return false;
  const weapon = value as Record<string, unknown>;
  return typeof weapon['id'] === 'string' && !!weapon['id'] &&
    typeof weapon['entityId'] === 'string' && !!weapon['entityId'] &&
    GAMES.some((game) => game.id === weapon['game']) &&
    Number.isInteger(weapon['currentLevel']) && Number.isInteger(weapon['targetLevel']) &&
    typeof weapon['currentLevel'] === 'number' && weapon['currentLevel'] >= 0 &&
    typeof weapon['targetLevel'] === 'number' && weapon['targetLevel'] >= weapon['currentLevel'] &&
    typeof weapon['currentPromoted'] === 'boolean' && typeof weapon['targetPromoted'] === 'boolean';
}

export function isPlannerEvent(value: unknown): value is PlannerEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as Record<string, unknown>;
  if (typeof event.id !== 'string' || !event.id ||
      !GAMES.some((game) => game.id === event.game) ||
      typeof event.name !== 'string' || !event.name.trim() ||
      typeof event.description !== 'string' || event.source !== 'manual' ||
      typeof event.startsAt !== 'string' || typeof event.endsAt !== 'string') return false;
  const start = Date.parse(event.startsAt);
  const end = Date.parse(event.endsAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start ||
      (event.timeBasis !== undefined && event.timeBasis !== 'server')) return false;
  if (event.timeBasis === 'server' && [start, end].some((time) => {
    const year = new Date(time + 8 * 3600000).getUTCFullYear();
    return !Number.isFinite(year) || year < 0 || year > 9999;
  })) return false;
  if (event.recurrence === undefined) return true;
  if (event.timeBasis !== 'server' || !event.recurrence || typeof event.recurrence !== 'object' ||
      Array.isArray(event.recurrence)) return false;
  const recurrence = event.recurrence as Record<string, unknown>;
  if (Object.keys(recurrence).length !== 2 || typeof recurrence.frequency !== 'string' ||
      !['daily', 'weekly', 'monthly', 'yearly'].includes(recurrence.frequency) ||
      !recurrence.end || typeof recurrence.end !== 'object' || Array.isArray(recurrence.end)) return false;
  const limit = recurrence.end as Record<string, unknown>;
  if (limit.type === 'never') return Object.keys(limit).length === 1;
  if (limit.type === 'count') return Object.keys(limit).length === 2 &&
    typeof limit.count === 'number' && Number.isSafeInteger(limit.count) && limit.count > 0;
  return limit.type === 'date' && Object.keys(limit).length === 2 &&
    typeof limit.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(limit.date) &&
    !!parseServerEventInput(`${limit.date}T00:00`, 0) &&
    limit.date >= serverEventInput(event.startsAt, 8).slice(0, 10);
}

const isIso = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

function isRecordOf<T>(value: unknown, check: (item: unknown) => item is T): value is Record<string, T> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(check);
}

export function isEventOverride(value: unknown): value is EventOverride {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if ((item['name'] !== undefined && (typeof item['name'] !== 'string' || !item['name'].trim())) ||
      (item['description'] !== undefined && typeof item['description'] !== 'string') ||
      (item['startsAt'] !== undefined && !isIso(item['startsAt'])) ||
      (item['endsAt'] !== undefined && !isIso(item['endsAt']))) return false;
  return Object.keys(item).every((key) => ['name', 'description', 'startsAt', 'endsAt'].includes(key));
}

/** Swap this implementation for a remote one (e.g. Amplify/DynamoDB) later. */
@Injectable({ providedIn: 'root' })
export class PlannerStorage {
  private readonly key = 'planner-state-v1';

  load(): PlannerState {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? this.parse(raw) : structuredClone(EMPTY_STATE);
    } catch (error) {
      console.error('Unable to load planner data. The saved data has not been overwritten.', error);
      throw error;
    }
  }

  save(state: PlannerState): void {
    localStorage.setItem(this.key, JSON.stringify(state));
  }

  parse(raw: string): PlannerState {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || (data.events !== undefined &&
        (!Array.isArray(data.events) || !data.events.every(isPlannerEvent)))) {
      throw new Error('Invalid planner data');
    }
    if (data.staminaConfig !== undefined && (!data.staminaConfig || typeof data.staminaConfig !== 'object' ||
        Array.isArray(data.staminaConfig) || Object.entries(data.staminaConfig).some(([id, value]) => {
          const game = GAMES.find((item) => item.id === id);
          return !game || !isStaminaConfig(game.id, value);
        }))) throw new Error('Invalid stamina settings');
    if (data.staminaChips !== undefined && (!data.staminaChips || typeof data.staminaChips !== 'object' ||
        Array.isArray(data.staminaChips) || Object.entries(data.staminaChips).some(([id, value]) =>
          !GAMES.some((item) => item.id === id) || !Array.isArray(value) ||
          !value.every((n) => Number.isInteger(n) && n !== 0)))) throw new Error('Invalid stamina chips');
    if (data.servers !== undefined && (!data.servers || typeof data.servers !== 'object' ||
        Array.isArray(data.servers) || Object.entries(data.servers).some(([id, value]) => {
          const game = GAMES.find((item) => item.id === id);
          return !game || !isGameServer(game.id, value);
        }))) throw new Error('Invalid game servers');
    if (data.weapons !== undefined && (!Array.isArray(data.weapons) ||
        !data.weapons.every(isWeaponInstance) ||
        new Set(data.weapons.map((weapon: WeaponInstance) => weapon.id)).size !== data.weapons.length)) {
      throw new Error('Invalid saved weapons');
    }
    if ((data.eventOverrides !== undefined && !isRecordOf(data.eventOverrides, isEventOverride)) ||
        (data.eventHidden !== undefined && !isRecordOf(data.eventHidden, isIso)) ||
          (data.eventCompleted !== undefined && !isRecordOf(data.eventCompleted, isIso)) ||
          (data.eventOccurrenceHidden !== undefined && !isRecordOf(data.eventOccurrenceHidden, isIso)) ||
          (data.eventOccurrenceCompleted !== undefined && !isRecordOf(data.eventOccurrenceCompleted, isIso))) {
      throw new Error('Invalid event state');
    }
    return {
      goals: Array.isArray(data.goals) ? data.goals : [],
      ...(data.eventOverrides === undefined ? {} : { eventOverrides: data.eventOverrides }),
      ...(data.eventHidden === undefined ? {} : { eventHidden: data.eventHidden }),
      ...(data.eventCompleted === undefined ? {} : { eventCompleted: data.eventCompleted }),
      ...(data.eventOccurrenceHidden === undefined ? {} : { eventOccurrenceHidden: data.eventOccurrenceHidden }),
      ...(data.eventOccurrenceCompleted === undefined ? {} : { eventOccurrenceCompleted: data.eventOccurrenceCompleted }),
      ...(data.weapons === undefined ? {} : { weapons: data.weapons }),
      inventory: data.inventory && typeof data.inventory === 'object' ? data.inventory : {},
      stamina: data.stamina && typeof data.stamina === 'object' ? data.stamina : {},
      staminaConfig: data.staminaConfig ?? {},
      ...(data.staminaChips === undefined ? {} : { staminaChips: data.staminaChips }),
      ...(data.servers === undefined ? {} : { servers: data.servers }),
      events: data.events ?? [],
    };
  }
}

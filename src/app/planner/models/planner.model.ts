export type GameId = 'zzz' | 'wuwa' | 'endfield';

export const GAMES: { id: GameId; name: string; staminaName: string }[] = [
  { id: 'zzz', name: 'Zenless Zone Zero', staminaName: 'Battery Charge' },
  { id: 'wuwa', name: 'Wuthering Waves', staminaName: 'Waveplate' },
  { id: 'endfield', name: 'Arknights: Endfield', staminaName: 'Sanity' },
];

export type MaterialCost = Record<string, number>;

export interface Material {
  id: string;
  name: string;
  game: GameId;
  iconUrl?: string;
  iconSprite?: true;
  family?: string;
  tier?: number;
}

/** One upgrade step, e.g. "Ascension 1 -> 2" or "Skill Lv 3 -> 4". */
export interface UpgradeStep {
  label: string;
  cost: MaterialCost;
}

/** An ordered track (level/ascension, a skill, ...). Position N means N steps completed. */
export interface UpgradePath {
  id: string;
  label: string;
  levelBased?: true;
  rankBased?: true;
  initialRank?: 1;
  unlockOnly?: true;
  steps: UpgradeStep[];
}

export interface PlannerEntity {
  id: string;
  game: GameId;
  name: string;
  kind: 'character' | 'weapon';
  paths: UpgradePath[];
  attributes?: string[];
  weaponType?: string;
  beta?: boolean;
  coverage?: string;
}

export interface PathRange {
  current: number;
  target: number;
}

export interface Goal {
  id: string;
  entityId: string;
  game: GameId;
  ranges: Record<string, PathRange>;
  weaponId?: string;
}

export interface WeaponInstance {
  id: string;
  entityId: string;
  game: GameId;
  currentLevel: number;
  targetLevel: number;
  currentPromoted: boolean;
  targetPromoted: boolean;
}

export type Inventory = Record<string, number>;

export interface StaminaSettings {
  current: number;
  /** ISO timestamp at which `current` was recorded. */
  updatedAt: string;
}

export interface StaminaConfig {
  level: number | null;
  max: number | null;
}

export type EventFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface EventRecurrence {
  frequency: EventFrequency;
  end: { type: 'never' } | { type: 'date'; date: string } | { type: 'count'; count: number };
}

export interface PlannerEvent {
  id: string;
  game: GameId;
  name: string;
  description: string;
  startsAt: string;
  endsAt: string;
  source: 'manual';
  /** Server-clock events are stored as Asia-server instants, like the event feed. */
  timeBasis?: 'server';
  recurrence?: EventRecurrence;
}

export interface AutomaticPlannerEvent extends Omit<PlannerEvent, 'source' | 'timeBasis' | 'recurrence'> {
  source: 'starrailassistant';
  category: 'activity' | 'banner';
  coverUrl?: string;
}

/** Local corrections applied over an automatic (feed) event. */
export interface EventOverride {
  name?: string;
  description?: string;
  startsAt?: string;
  endsAt?: string;
}

export interface PlannerState {
  /** Local edits to feed events, keyed by feed event id. */
  eventOverrides?: Record<string, EventOverride>;
  /** ISO time until which an event is snoozed, keyed by event id. */
  eventHidden?: Record<string, string>;
  /** ISO completion time, keyed by event id. */
  eventCompleted?: Record<string, string>;
  /** Per-occurrence state for recurring manual events. */
  eventOccurrenceHidden?: Record<string, string>;
  eventOccurrenceCompleted?: Record<string, string>;
  goals: Goal[];
  weapons?: WeaponInstance[];
  inventory: Inventory;
  stamina: Partial<Record<GameId, StaminaSettings>>;
  staminaConfig: Partial<Record<GameId, StaminaConfig>>;
  /** Quick-adjust chip amounts per game; negative values subtract energy. */
  staminaChips?: Partial<Record<GameId, number[]>>;
  /** Selected game server id per game (see GAME_SERVERS); the first server of each game is the default. */
  servers?: Partial<Record<GameId, string>>;
  events: PlannerEvent[];
}

export interface MaterialRequirement {
  materialId: string;
  required: number;
  owned: number;
  missing: number;
}

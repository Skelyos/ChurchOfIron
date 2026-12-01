import { Injectable, signal } from '@angular/core';
import { object } from '../data/catalog-common';
import { AutomaticPlannerEvent, GameId } from '../models/planner.model';

interface EventFeedState {
  events: AutomaticPlannerEvent[];
  version: string | null;
  loading: boolean;
  error: string | null;
  refreshedAt: string | null;
}

const FEED_NAMES: Record<GameId, string> = { zzz: 'zzz', wuwa: 'ww', endfield: 'end' };

function feedTime(value: unknown): string {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value)) {
    throw new Error('Invalid event timestamp');
  }
  const date = new Date(`${value}+08:00`);
  if (!Number.isFinite(date.getTime()) ||
      new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 19) !== value) {
    throw new Error('Invalid event timestamp');
  }
  return date.toISOString();
}

function coverUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function parseEventFeed(game: GameId, value: unknown): { events: AutomaticPlannerEvent[]; version: string | null } {
  const data = object(value);
  const version = data['version'];
  if (version !== undefined && version !== null && (typeof version !== 'string' || !version.trim())) {
    throw new Error('Invalid event feed version');
  }
  if (!Array.isArray(data['activities'])) throw new Error('Missing event activities');
  if (game === 'endfield' && data['pools'] !== undefined && !Array.isArray(data['pools'])) {
    throw new Error('Invalid event banners');
  }
  const rows: { category: 'activity' | 'banner'; value: unknown }[] = [
    ...data['activities'].map((row: unknown) => ({ category: 'activity' as const, value: row })),
    ...(game === 'endfield' && Array.isArray(data['pools'])
      ? data['pools'].map((row: unknown) => ({ category: 'banner' as const, value: row })) : []),
  ];
  const ids = new Set<string>();
  const events = rows.map(({ category, value: raw }): AutomaticPlannerEvent => {
    const row = object(raw);
    const description = row['description'];
    if (typeof row['name'] !== 'string' || !row['name'].trim() ||
        (description !== undefined && typeof description !== 'string')) {
      throw new Error('Invalid event details');
    }
    const startsAt = feedTime(row['startTime']);
    const endsAt = feedTime(row['endTime']);
    if (Date.parse(endsAt) <= Date.parse(startsAt)) throw new Error('Invalid event date range');
    const name = row['name'].trim();
    const id = JSON.stringify([game, category, name, startsAt, endsAt]);
    if (ids.has(id)) throw new Error(`Duplicate event: ${name}`);
    ids.add(id);
    const cover = coverUrl(row['cover']);
    return {
      id, game, name, startsAt, endsAt, source: 'starrailassistant',
      description: typeof description === 'string' ? description : '', category,
      ...(cover ? { coverUrl: cover } : {}),
    };
  });
  return { events, version: typeof version === 'string' ? version.trim() : null };
}

function initialState(): EventFeedState {
  return { events: [], version: null, loading: false, error: null, refreshedAt: null };
}

@Injectable({ providedIn: 'root' })
export class EventFeed {
  readonly state = signal<Record<GameId, EventFeedState>>({
    zzz: initialState(), wuwa: initialState(), endfield: initialState(),
  });
  private readonly generation: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };

  async load(game: GameId): Promise<void> {
    const generation = ++this.generation[game];
    this.state.update((state) => ({ ...state, [game]: { ...state[game], loading: true, error: null } }));
    try {
      const response = await fetch(`https://starrailassistant.top/api/v1/activity/${FEED_NAMES[game]}-en-US.json`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { events, version } = parseEventFeed(game, await response.json());
      if (generation !== this.generation[game]) return;
      this.state.update((state) => ({
        ...state, [game]: { events, version, loading: false, error: null, refreshedAt: new Date().toISOString() },
      }));
    } catch (error) {
      if (generation !== this.generation[game]) return;
      const message = error instanceof Error ? error.message : String(error);
      this.state.update((state) => ({
        ...state, [game]: { ...state[game], loading: false, error: message },
      }));
    }
  }
}

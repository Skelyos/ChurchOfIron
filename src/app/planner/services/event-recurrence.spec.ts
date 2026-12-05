import { PlannerEvent } from '../models/planner.model';
import { displayManualEvent, eventStateKey } from './event-recurrence';

const series: PlannerEvent = {
  id: 'series', game: 'zzz', name: 'Repeat', description: '', source: 'manual', timeBasis: 'server',
  startsAt: '2024-01-31T12:00:00.000Z', endsAt: '2024-01-31T14:00:00.000Z',
  recurrence: { frequency: 'monthly', end: { type: 'never' } },
};

describe('recurring events', () => {
  it('clamps short months and returns to the original day, including leap years', () => {
    const feb = displayManualEvent(series, 8, Date.parse('2024-02-01T00:00:00Z'));
    expect(feb.startsAt).toBe('2024-02-29T12:00:00.000Z');
    const mar = displayManualEvent(series, 8, Date.parse('2024-03-01T00:00:00Z'));
    expect(mar.startsAt).toBe('2024-03-31T12:00:00.000Z');
    const yearly = { ...series, startsAt: '2024-02-29T12:00:00.000Z', endsAt: '2024-02-29T14:00:00.000Z',
      recurrence: { frequency: 'yearly' as const, end: { type: 'never' as const } } };
    expect(displayManualEvent(yearly, 8, Date.parse('2025-01-01T00:00:00Z')).startsAt)
      .toBe('2025-02-28T12:00:00.000Z');
    expect(displayManualEvent(yearly, 8, Date.parse('2028-01-01T00:00:00Z')).startsAt)
      .toBe('2028-02-29T12:00:00.000Z');
  });

  it('honors inclusive server dates and counts including the first occurrence', () => {
    const byDate: PlannerEvent = { ...series, recurrence: {
      frequency: 'monthly', end: { type: 'date', date: '2024-02-29' },
    } };
    expect(displayManualEvent(byDate, 8, Date.parse('2030-01-01T00:00:00Z')).startsAt)
      .toBe('2024-02-29T12:00:00.000Z');
    const byCount: PlannerEvent = { ...series, recurrence: { frequency: 'monthly', end: { type: 'count', count: 1 } } };
    expect(displayManualEvent(byCount, 8, Date.parse('2030-01-01T00:00:00Z')).startsAt).toBe(series.startsAt);
  });

  it('selects the earliest overlapping occurrence and advances only after it ends', () => {
    const daily: PlannerEvent = { ...series, startsAt: '2026-01-01T12:00:00.000Z',
      endsAt: '2026-01-03T12:00:00.000Z', recurrence: { frequency: 'daily', end: { type: 'never' } } };
    expect(displayManualEvent(daily, 8, Date.parse('2026-01-02T18:00:00Z')).startsAt).toBe(daily.startsAt);
    expect(displayManualEvent(daily, 8, Date.parse('2026-01-03T12:00:00Z')).startsAt).toBe('2026-01-02T12:00:00.000Z');
  });

  it('shifts instants, but not occurrence identity or wall-clock schedule, when switching servers', () => {
    const asia = displayManualEvent(series, 8, Date.parse('2024-02-01T00:00:00Z'));
    const europe = displayManualEvent(series, 1, Date.parse('2024-02-01T00:00:00Z'));
    expect(europe.startsAt).toBe('2024-02-29T19:00:00.000Z');
    expect(europe.endsAt).toBe('2024-02-29T21:00:00.000Z');
    expect(eventStateKey(europe)).toBe(eventStateKey(asia));
    const legacy = { ...series, timeBasis: undefined, recurrence: undefined };
    expect(displayManualEvent(legacy, 1, 0).startsAt).toBe(legacy.startsAt);
  });

  it('efficiently finds an occurrence of an old indefinite series', () => {
    const daily: PlannerEvent = { ...series, startsAt: '1900-01-01T00:00:00.000Z',
      endsAt: '1900-01-01T01:00:00.000Z', recurrence: { frequency: 'daily', end: { type: 'never' } } };
    expect(displayManualEvent(daily, 8, Date.parse('2026-12-05T00:30:00Z')).startsAt)
      .toBe('2026-12-05T00:00:00.000Z');
  });
});

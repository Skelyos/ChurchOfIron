import { AutomaticPlannerEvent, PlannerEvent } from '../models/planner.model';
import { FEED_OFFSET_HOURS, shiftFeedTime } from './game-server';
import { serverEventInput } from './event-time';

export type DisplayEvent = (PlannerEvent | AutomaticPlannerEvent) & { occurrenceKey?: string };

export function occurrenceStatePrefix(id: string): string {
  return `recurrence:${JSON.stringify(id)}:`;
}

export function eventStateKey(event: DisplayEvent): string {
  return event.occurrenceKey ?? event.id;
}

/** Returns the earliest occurrence not yet ended, or the last occurrence after a series ends. */
export function displayManualEvent(event: PlannerEvent, offsetHours: number, now: number): DisplayEvent {
  if (!event.recurrence) {
    return event.timeBasis === 'server' ? {
      ...event, startsAt: shiftFeedTime(event.startsAt, offsetHours), endsAt: shiftFeedTime(event.endsAt, offsetHours),
    } : event;
  }
  const recurrence = event.recurrence;
  const wallStart = Date.parse(event.startsAt) + FEED_OFFSET_HOURS * 3600000;
  const initial = new Date(wallStart);
  const duration = Date.parse(event.endsAt) - Date.parse(event.startsAt);
  const maximum = recurrence.frequency === 'daily' ? 3660000 : recurrence.frequency === 'weekly' ? 523000 :
    recurrence.frequency === 'monthly' ? 120000 : 10000;

  const wallAt = (index: number): number => {
    if (recurrence.frequency === 'daily' || recurrence.frequency === 'weekly') {
      return wallStart + index * (recurrence.frequency === 'daily' ? 1 : 7) * 86400000;
    }
    const date = new Date(wallStart);
    date.setUTCDate(1);
    if (recurrence.frequency === 'monthly') date.setUTCMonth(initial.getUTCMonth() + index);
    else date.setUTCFullYear(initial.getUTCFullYear() + index);
    const last = new Date(date);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    date.setUTCDate(Math.min(initial.getUTCDate(), last.getUTCDate()));
    return date.getTime();
  };
  const valid = (index: number): boolean => {
    if (recurrence.end.type === 'count' && index >= recurrence.end.count) return false;
    const wall = wallAt(index);
    if (new Date(wall).getUTCFullYear() > 9999) return false;
    return recurrence.end.type !== 'date' || new Date(wall).toISOString().slice(0, 10) <= recurrence.end.date;
  };
  let low = 0;
  let high = maximum;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (valid(middle)) low = middle;
    else high = middle - 1;
  }
  const last = low;
  const instantAt = (index: number) => wallAt(index) - offsetHours * 3600000;
  low = 0;
  high = last;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (instantAt(middle) + duration > now) high = middle;
    else low = middle + 1;
  }
  const start = instantAt(low);
  return {
    ...event,
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + duration).toISOString(),
    occurrenceKey: `${occurrenceStatePrefix(event.id)}${low}`,
  };
}

export function serverEventDate(value: string, offsetHours: number): string {
  const wall = serverEventInput(value, offsetHours);
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })
    .format(new Date(`${wall}Z`));
}

import { Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { formatDuration } from '../../services/stamina';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** End of the server day (server clock at `offsetHours` from UTC) containing `now`. */
export function endOfServerDay(now: number, offsetHours: number): number {
  const offset = offsetHours * HOUR_MS;
  return (Math.floor((now + offset) / DAY_MS) + 1) * DAY_MS - offset;
}

/** Number of server-day steps available before the snooze would pass the event end (at least 1). */
export function maxSnoozeDays(now: number, endsAt: number, offsetHours: number): number {
  return Math.max(1, Math.ceil((endsAt - endOfServerDay(now, offsetHours)) / DAY_MS) + 1);
}

/** Snooze until the end of the server day `days` steps from today (1 = today), never later than the event end. */
export function snoozeTarget(now: number, endsAt: number, days: number, offsetHours: number): number {
  return Math.min(endOfServerDay(now, offsetHours) + (days - 1) * DAY_MS, endsAt);
}

@Component({
  selector: 'app-event-actions',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './event-actions.component.html',
  styleUrl: './event-actions.component.scss',
})
export class EventActionsComponent {
  readonly endsAt = input.required<string>();
  readonly now = input.required<Date>();
  /** UTC offset of the game server whose day end the snooze targets. */
  readonly offsetHours = input(8);
  readonly active = input(true);
  readonly hidden = input(false);
  readonly completed = input(false);
  readonly ended = input(false);
  readonly canDelete = input(false);
  readonly snooze = output<string>();
  readonly complete = output<void>();
  readonly unhide = output<void>();
  readonly restore = output<void>();
  readonly edit = output<void>();
  readonly remove = output<void>();
  readonly expanded = signal(false);
  private readonly requestedDays = signal(1);

  readonly maxDays = computed(() => maxSnoozeDays(this.now().getTime(), Date.parse(this.endsAt()), this.offsetHours()));
  readonly days = computed(() => Math.min(this.requestedDays(), this.maxDays()));
  private readonly target = computed(() =>
    snoozeTarget(this.now().getTime(), Date.parse(this.endsAt()), this.days(), this.offsetHours()));
  readonly remaining = computed(() => formatDuration(Math.ceil((this.target() - this.now().getTime()) / 60000)));
  readonly weekday = computed(() =>
    new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' })
      .format(new Date(this.target() - 1 + this.offsetHours() * HOUR_MS)).toLowerCase());

  step(delta: number): void {
    this.requestedDays.set(Math.min(this.maxDays(), Math.max(1, this.days() + delta)));
  }

  toMin(): void {
    this.requestedDays.set(1);
  }

  toMax(): void {
    this.requestedDays.set(this.maxDays());
  }

  confirm(): void {
    this.snooze.emit(new Date(this.target()).toISOString());
    this.expanded.set(false);
  }
}

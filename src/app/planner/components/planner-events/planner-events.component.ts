import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AutomaticPlannerEvent, GAMES, GameId, PlannerEvent } from '../../models/planner.model';
import { EventSnoozeComponent } from '../event-snooze/event-snooze.component';
import { DisplayEvent } from '../../services/event-recurrence';

export interface EventDisplay {
  event: DisplayEvent;
  countdown: string;
  start: string;
  end: string;
  ended: boolean;
  edited: boolean;
  completed: boolean;
  /** UTC offset (hours) of the game's selected server, used for snooze day ends. */
  serverOffset: number;
  serverLabel: string;
  /** Formatted snooze end while the event is snoozed. */
  hiddenUntil?: string;
}

export interface EventGroup {
  game: (typeof GAMES)[number];
  events: EventDisplay[];
}

@Component({
  selector: 'app-planner-events',
  imports: [MatButtonModule, MatCardModule, EventSnoozeComponent],
  templateUrl: './planner-events.component.html',
  styleUrls: ['../../planner-common.scss', './planner-events.component.scss'],
})
export class PlannerEventsComponent {
  readonly groups = input.required<EventGroup[]>();
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly now = input<Date>(new Date());
  readonly edit = output<DisplayEvent>();
  readonly remove = output<string>();
  readonly snooze = output<{ event: DisplayEvent; until: string }>();
  readonly unhide = output<DisplayEvent>();
  readonly complete = output<DisplayEvent>();
  readonly uncomplete = output<DisplayEvent>();
  private readonly unavailableCovers = signal(new Set<string>());

  coverFor(event: PlannerEvent | AutomaticPlannerEvent): string | undefined {
    const cover = event.source === 'starrailassistant' ? event.coverUrl : undefined;
    return cover && !this.unavailableCovers().has(cover) ? cover : undefined;
  }

  markCoverUnavailable(cover: string): void {
    this.unavailableCovers.update((covers) => new Set(covers).add(cover));
  }
}

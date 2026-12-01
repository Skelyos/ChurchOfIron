import { Component, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { AutomaticPlannerEvent, GAMES, GameId, PlannerEvent } from '../../models/planner.model';

export interface EventDisplay {
  event: PlannerEvent | AutomaticPlannerEvent;
  countdown: string;
  start: string;
  end: string;
}

export interface EventGroup {
  game: (typeof GAMES)[number];
  events: EventDisplay[];
}

@Component({
  selector: 'app-planner-events',
  imports: [MatButtonModule, MatCardModule],
  templateUrl: './planner-events.component.html',
  styleUrls: ['../../planner-common.scss', './planner-events.component.scss'],
})
export class PlannerEventsComponent {
  readonly groups = input.required<EventGroup[]>();
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly edit = output<PlannerEvent>();
  readonly remove = output<string>();
  private readonly unavailableCovers = signal(new Set<string>());

  coverFor(event: PlannerEvent | AutomaticPlannerEvent): string | undefined {
    const cover = event.source === 'starrailassistant' ? event.coverUrl : undefined;
    return cover && !this.unavailableCovers().has(cover) ? cover : undefined;
  }

  markCoverUnavailable(cover: string): void {
    this.unavailableCovers.update((covers) => new Set(covers).add(cover));
  }
}

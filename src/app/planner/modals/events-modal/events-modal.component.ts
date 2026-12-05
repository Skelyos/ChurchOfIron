import { Component, inject, signal, Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { AutomaticPlannerEvent, EventOverride, GAMES, GameId, PlannerEvent } from '../../models/planner.model';
import { localEventInput, parseLocalEventInput } from '../../services/event-time';

export interface EventsModalData {
  filter: Signal<GameId | 'all'>;
  event?: PlannerEvent | AutomaticPlannerEvent;
  /** Unedited feed event; present when editing an automatic event locally. */
  original?: AutomaticPlannerEvent;
  save: (event: PlannerEvent) => void;
  /** An empty override resets the event to its original details. */
  saveOverride?: (id: string, override: EventOverride) => void;
}

interface EventDraft {
  id: string;
  game: GameId;
  name: string;
  description: string;
  startsAt: string;
  endsAt: string;
}

@Component({
  selector: 'app-events-modal',
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './events-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss', './events-modal.component.scss'],
})
export class EventsModalComponent {
  readonly data = inject<EventsModalData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<EventsModalComponent, string>);
  private readonly initialFilter = this.data.filter();
  readonly games = GAMES;
  readonly eventGame = signal<GameId>(this.data.event?.game ?? (this.initialFilter === 'all' ? 'zzz' : this.initialFilter));
  readonly eventError = signal('');
  readonly eventMessage = signal('');
  readonly keepEventOpen = signal(false);
  private readonly eventDrafts: Partial<Record<GameId, EventDraft>> = {};
  eventDraft: EventDraft = this.data.event ? {
    ...this.data.event,
    startsAt: localEventInput(this.data.event.startsAt),
    endsAt: localEventInput(this.data.event.endsAt),
  } : this.emptyEventDraft();

  selectEventGame(game: GameId): void {
    this.eventDrafts[this.eventGame()] = this.eventDraft;
    this.eventGame.set(game);
    this.eventDraft = this.eventDrafts[game] ?? this.emptyEventDraft();
    this.eventError.set('');
    this.eventMessage.set('');
  }

  private emptyEventDraft(): EventDraft {
    return { id: '', game: this.eventGame(), name: '', description: '', startsAt: '', endsAt: '' };
  }

  resetToOriginal(): void {
    if (!this.data.original || !this.data.saveOverride) return;
    this.data.saveOverride(this.data.original.id, {});
    this.ref.close('Event reset to the original details.');
  }

  cancelEvent(): void {
    this.eventDraft = this.emptyEventDraft();
    this.eventError.set('');
    this.eventMessage.set('');
  }

  saveEvent(): void {
    const draft = this.eventDraft;
    const original = this.data.event?.id === draft.id ? this.data.event : undefined;
    const start = original && draft.startsAt === localEventInput(original.startsAt)
      ? new Date(original.startsAt) : parseLocalEventInput(draft.startsAt);
    const end = original && draft.endsAt === localEventInput(original.endsAt)
      ? new Date(original.endsAt) : parseLocalEventInput(draft.endsAt);
    this.eventMessage.set('');
    if (!draft.name.trim() || !start || !end || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) ||
        end.getTime() <= start.getTime()) {
      this.eventError.set('Enter a name and valid dates; the end must be after the start.');
      return;
    }
    const feedOriginal = this.data.original;
    if (feedOriginal && this.data.saveOverride) {
      const override: EventOverride = {
        ...(draft.name.trim() !== feedOriginal.name ? { name: draft.name.trim() } : {}),
        ...(draft.description.trim() !== feedOriginal.description ? { description: draft.description.trim() } : {}),
        ...(start.toISOString() !== feedOriginal.startsAt ? { startsAt: start.toISOString() } : {}),
        ...(end.toISOString() !== feedOriginal.endsAt ? { endsAt: end.toISOString() } : {}),
      };
      this.data.saveOverride(feedOriginal.id, override);
      this.ref.close('Event updated locally.');
      return;
    }
    this.data.save({
      id: draft.id || crypto.randomUUID(),
      game: draft.game,
      name: draft.name.trim(),
      description: draft.description.trim(),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      source: 'manual',
    });
    this.cancelEvent();
    const filter = this.data.filter();
    const visible = filter === 'all' || filter === draft.game;
    if (this.keepEventOpen()) {
      this.eventMessage.set(visible
        ? 'Event saved. Close this dialog and open the Events tab to view it.'
        : 'Event saved. Close this dialog, open the Events tab and change the planner game filter to view it.');
    } else {
      this.ref.close(visible ? 'Event saved. View it on the Events tab.'
        : 'Event saved. Open the Events tab and change the planner game filter to view it.');
    }
  }
}

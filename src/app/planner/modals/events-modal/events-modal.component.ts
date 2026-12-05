import { Component, inject, Injectable, signal, Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { DateAdapter, MAT_DATE_FORMATS, MAT_NATIVE_DATE_FORMATS, MatNativeDateModule, NativeDateAdapter } from '@angular/material/core';
import { MatTimepickerModule } from '@angular/material/timepicker';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AutomaticPlannerEvent, EventFrequency, EventOverride, EventRecurrence, GAMES, GameId, PlannerEvent } from '../../models/planner.model';
import { nextServerReset, parseServerEventInput, serverEventInput } from '../../services/event-time';
import { GameServer } from '../../services/game-server';
import { isPlannerEvent } from '../../services/planner-storage';

export interface EventsModalData {
  filter: Signal<GameId | 'all'>;
  event?: PlannerEvent | AutomaticPlannerEvent;
  /** Unedited feed event; present when editing an automatic event locally. */
  original?: AutomaticPlannerEvent;
  server: (game: GameId) => GameServer;
  weekStart: Signal<number | null>;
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
  frequency?: EventFrequency | 'none';
  repeatEnd?: 'never' | 'date' | 'count';
  repeatUntil?: string;
  repeatCount?: number | null;
}

@Injectable()
class ServerTimeDateAdapter extends NativeDateAdapter {
  private readonly weekStart = inject<EventsModalData>(MAT_DIALOG_DATA).weekStart;
  // Timepicker parsing uses today; a stable anchor avoids browser DST gaps.
  private readonly timeAnchor = this.findTimeAnchor();

  private findTimeAnchor(): Date {
    for (let day = 1; day <= 366; day++) {
      const anchor = new Date(2000, 0, day, 0, 0, 0, 0);
      const offset = anchor.getTimezoneOffset();
      const stable = Array.from({ length: 48 }, (_, index) => {
        const time = new Date(2000, 0, day, Math.floor(index / 2), (index % 2) * 30);
        return time.getDate() === anchor.getDate() && time.getHours() === Math.floor(index / 2) &&
          time.getMinutes() === (index % 2) * 30 && time.getTimezoneOffset() === offset;
      }).every(Boolean);
      if (stable) return anchor;
    }
    throw new Error('Unable to find a stable date for the time picker');
  }

  override setTime(target: Date, hours: number, minutes: number, seconds: number): Date {
    const anchor = this.clone(target);
    anchor.setTime(this.timeAnchor.getTime());
    return super.setTime(anchor, hours, minutes, seconds);
  }

  override getFirstDayOfWeek(): number {
    return this.weekStart() ?? super.getFirstDayOfWeek();
  }
}

@Component({
  selector: 'app-events-modal',
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule,
    MatSelectModule, MatDatepickerModule, MatNativeDateModule, MatTimepickerModule, MatIconModule, MatTooltipModule],
  providers: [
    { provide: DateAdapter, useClass: ServerTimeDateAdapter },
    { provide: MAT_DATE_FORMATS, useValue: {
      ...MAT_NATIVE_DATE_FORMATS,
      display: {
        ...MAT_NATIVE_DATE_FORMATS.display,
        timeInput: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
        timeOptionLabel: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
      },
    } },
  ],
  templateUrl: './events-modal.component.html',
  styleUrls: ['../../planner-common.scss', '../modal-common.scss', './events-modal.component.scss'],
})
export class EventsModalComponent {
  readonly data = inject<EventsModalData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<EventsModalComponent, string>);
  private readonly dateAdapter = inject<DateAdapter<Date>>(DateAdapter);
  private readonly initialFilter = this.data.filter();
  readonly games = GAMES;
  readonly eventGame = signal<GameId>(this.data.event?.game ?? (this.initialFilter === 'all' ? 'zzz' : this.initialFilter));
  readonly eventError = signal('');
  readonly eventMessage = signal('');
  readonly keepEventOpen = signal(false);
  private readonly eventDrafts: Partial<Record<GameId, EventDraft>> = {};
  private readonly dateValues = new Map<string, Date>();
  private readonly timeValues = new Map<string, Date>();
  eventDraft: EventDraft = this.data.event ? {
    ...this.data.event,
    startsAt: this.eventInput(this.data.event, 'startsAt'),
    endsAt: this.eventInput(this.data.event, 'endsAt'),
    ...this.recurrenceDraft(this.data.event.source === 'manual' ? this.data.event.recurrence : undefined),
  } : this.emptyEventDraft();

  get title(): string {
    return this.data.original ? 'Edit automatic event' : this.eventDraft.id ? 'Edit custom event' : 'Add custom event';
  }

  private eventInput(event: PlannerEvent | AutomaticPlannerEvent, field: 'startsAt' | 'endsAt'): string {
    const offset = event.source === 'manual' && event.timeBasis === 'server' ? 8 : this.data.server(event.game).offsetHours;
    return serverEventInput(event[field], offset);
  }

  private recurrenceDraft(recurrence?: EventRecurrence): Pick<EventDraft, 'frequency' | 'repeatEnd' | 'repeatUntil' | 'repeatCount'> {
    return {
      frequency: recurrence?.frequency ?? 'none',
      repeatEnd: recurrence?.end.type ?? 'never',
      repeatUntil: recurrence?.end.type === 'date' ? recurrence.end.date : '',
      repeatCount: recurrence?.end.type === 'count' ? recurrence.end.count : null,
    };
  }

  selectEventGame(game: GameId): void {
    this.eventDrafts[this.eventGame()] = this.eventDraft;
    this.eventGame.set(game);
    this.eventDraft = this.eventDrafts[game] ?? this.emptyEventDraft();
    this.eventError.set('');
    this.eventMessage.set('');
  }

  private emptyEventDraft(): EventDraft {
    return { id: '', game: this.eventGame(), name: '', description: '', startsAt: '', endsAt: '',
      ...this.recurrenceDraft() };
  }

  dateValue(value: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return null;
    const key = match[0];
    const cached = this.dateValues.get(key);
    if (cached) return cached;
    const date = new Date(2000, 0, 1, 12);
    date.setFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    this.dateValues.set(key, date);
    return date;
  }

  timeValue(value: string): Date | null {
    const match = /T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
    if (!match) return null;
    const cached = this.timeValues.get(match[0]);
    if (cached) return cached;
    const date = this.dateAdapter.setTime(new Date(), Number(match[1]), Number(match[2]), Number(match[3] ?? 0));
    date.setMilliseconds(Number((match[4] ?? '').padEnd(3, '0')));
    this.timeValues.set(match[0], date);
    return date;
  }

  setDate(field: 'startsAt' | 'endsAt', date: Date | null): void {
    const time = this.eventDraft[field].split('T')[1] ?? '';
    const value = date && Number.isFinite(date.getTime())
      ? `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
    this.eventDraft[field] = `${value}T${time}`;
  }

  setTime(field: 'startsAt' | 'endsAt', date: Date | null): void {
    const day = this.eventDraft[field].split('T')[0];
    const time = date && Number.isFinite(date.getTime())
      ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}.${String(date.getMilliseconds()).padStart(3, '0')}` : '';
    this.eventDraft[field] = `${day}T${time}`;
  }

  setRepeatDate(date: Date | null): void {
    this.eventDraft.repeatUntil = date && Number.isFinite(date.getTime())
      ? `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
  }

  setEndToReset(): void {
    const reset = nextServerReset(this.eventDraft.startsAt, this.data.server(this.eventGame()).resetHour);
    if (!reset) {
      this.eventError.set('Enter a valid start date and time before setting the end to daily reset.');
      return;
    }
    this.eventDraft.endsAt = reset;
    this.eventError.set('');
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
    const unchangedDates = !!original && draft.startsAt === this.eventInput(original, 'startsAt') &&
      draft.endsAt === this.eventInput(original, 'endsAt');
    const recurrence: EventRecurrence | undefined = draft.frequency && draft.frequency !== 'none' ? {
      frequency: draft.frequency,
      end: draft.repeatEnd === 'date' ? { type: 'date', date: draft.repeatUntil ?? '' } :
        draft.repeatEnd === 'count' ? { type: 'count', count: draft.repeatCount ?? 0 } : { type: 'never' },
    } : undefined;
    const originalManual = original?.source === 'manual' ? original : undefined;
    const unchangedRecurrence = JSON.stringify(recurrence) === JSON.stringify(originalManual?.recurrence);
    const keepLegacy = !!originalManual && !originalManual.timeBasis && unchangedDates && unchangedRecurrence;
    const offset = this.data.original ? this.data.server(draft.game).offsetHours : 8;
    const start = unchangedDates && (keepLegacy || !!this.data.original)
      ? new Date(original!.startsAt) : parseServerEventInput(draft.startsAt, offset);
    const end = unchangedDates && (keepLegacy || !!this.data.original)
      ? new Date(original!.endsAt) : parseServerEventInput(draft.endsAt, offset);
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
    const saved: PlannerEvent = {
      id: draft.id || crypto.randomUUID(),
      game: draft.game,
      name: draft.name.trim(),
      description: draft.description.trim(),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      source: 'manual',
      ...(keepLegacy ? {} : { timeBasis: 'server' }),
      ...(recurrence ? { recurrence } : {}),
    };
    if (!isPlannerEvent(saved)) {
      this.eventError.set('Enter a valid repeat end date or a positive whole number of occurrences.');
      return;
    }
    this.data.save(saved);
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

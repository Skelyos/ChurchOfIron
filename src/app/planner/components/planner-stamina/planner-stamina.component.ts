import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { GAMES, GameId } from '../../models/planner.model';

export interface StaminaDisplay {
  game: (typeof GAMES)[number];
  current: number;
  max: number;
  timeToReady: string;
  chips: number[];
}

@Component({
  selector: 'app-planner-stamina',
  imports: [FormsModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  templateUrl: './planner-stamina.component.html',
  styleUrls: ['../../planner-common.scss', './planner-stamina.component.scss'],
})
export class PlannerStaminaComponent {
  readonly rows = input.required<StaminaDisplay[]>();
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly currentChange = output<{ game: GameId; value: number }>();
  readonly chipsChange = output<{ game: GameId; chips: number[] }>();
  readonly editing = signal<GameId | null>(null);

  toggleEditing(game: GameId): void {
    this.editing.update((current) => (current === game ? null : game));
  }

  applyChip(row: StaminaDisplay, amount: number): void {
    this.currentChange.emit({ game: row.game.id, value: Math.max(0, row.current + amount) });
  }

  addChip(row: StaminaDisplay, input: HTMLInputElement): void {
    const amount = Math.trunc(Number(input.value));
    if (!amount) return;
    this.chipsChange.emit({ game: row.game.id, chips: [...row.chips, amount] });
    input.value = '';
  }

  removeChip(row: StaminaDisplay, amount: number): void {
    this.chipsChange.emit({ game: row.game.id, chips: row.chips.filter((chip) => chip !== amount) });
  }
}

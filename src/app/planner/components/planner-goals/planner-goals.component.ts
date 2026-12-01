import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { GAMES, GameId, Goal, PlannerEntity, WeaponInstance } from '../../models/planner.model';
import { WeaponEntry } from '../../data/weapon-progression';
import { isGoalCompatible, pathPosition } from '../../services/calc';

export interface GoalGroup {
  game: (typeof GAMES)[number];
  goals: Goal[];
}

@Component({
  selector: 'app-planner-goals',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './planner-goals.component.html',
  styleUrls: ['../../planner-common.scss', './planner-goals.component.scss'],
})
export class PlannerGoalsComponent {
  readonly groups = input.required<GoalGroup[]>();
  readonly gameTitles = input<ReadonlyMap<GameId, string>>(new Map());
  readonly entities = input.required<Map<string, PlannerEntity>>();
  readonly weapons = input<WeaponInstance[]>([]);
  readonly weaponEntries = input<WeaponEntry[]>([]);
  readonly edit = output<Goal>();
  readonly remove = output<string>();
  readonly isGoalCompatible = isGoalCompatible;
  readonly pathPosition = pathPosition;

  weaponName(id: string): string {
    const weapon = this.weapons().find((item) => item.id === id);
    if (!weapon) return `Unresolved weapon: ${id}`;
    return this.weaponEntries().find((entry) => entry.id === weapon.entityId)?.name ?? weapon.entityId;
  }
}

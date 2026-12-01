import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { isWeaponCompatible, WeaponDefinition, WeaponEntry } from '../../data/weapon-progression';
import { GAMES, Goal, PlannerEntity, WeaponInstance } from '../../models/planner.model';

@Component({
  selector: 'app-planner-weapons',
  imports: [MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './planner-weapons.component.html',
  styleUrls: ['../../planner-common.scss'],
})
export class PlannerWeaponsComponent {
  readonly weapons = input.required<WeaponInstance[]>();
  readonly entries = input.required<WeaponEntry[]>();
  readonly definitions = input.required<Map<string, WeaponDefinition>>();
  readonly goals = input.required<Goal[]>();
  readonly entities = input.required<Map<string, PlannerEntity>>();
  readonly edit = output<WeaponInstance>();
  readonly remove = output<WeaponInstance>();

  name(weapon: WeaponInstance): string {
    return this.entries().find((entry) => entry.id === weapon.entityId)?.name ?? weapon.entityId;
  }

  gameName(weapon: WeaponInstance): string {
    return GAMES.find((game) => game.id === weapon.game)?.name ?? weapon.game;
  }

  attachments(weapon: WeaponInstance): string[] {
    return this.goals().filter((goal) => goal.weaponId === weapon.id)
      .map((goal) => this.entities().get(goal.entityId)?.name ?? goal.entityId);
  }

  available(weapon: WeaponInstance): boolean {
    const definition = this.definitions().get(weapon.entityId);
    return !!definition && !definition.costsUnavailable && isWeaponCompatible(weapon, definition);
  }

  unavailableReason(weapon: WeaponInstance): string {
    return this.definitions().get(weapon.entityId)?.costsUnavailable ??
      'Weapon data is unavailable or progression has changed. Its costs are omitted.';
  }
}

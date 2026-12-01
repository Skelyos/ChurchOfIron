import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { AutomaticPlannerEvent, GAMES, GameId, Goal, PlannerEvent, StaminaConfig, WeaponInstance } from './models/planner.model';
import { PlannerStore } from './services/planner-store';
import { CatalogService } from './services/catalog-service';
import { aggregateMaterialGroups } from './services/material-aggregation';
import { currentStamina, formatDuration, formatStaminaDuration, minutesUntil, staminaRules } from './services/stamina';
import { PlannerPanelComponent } from './components/planner-panel/planner-panel.component';
import { PlannerGoalsComponent } from './components/planner-goals/planner-goals.component';
import { PlannerEventsComponent } from './components/planner-events/planner-events.component';
import { PlannerEventSummaryComponent } from './components/planner-event-summary/planner-event-summary.component';
import { PlannerMaterialsComponent } from './components/planner-materials/planner-materials.component';
import { MaterialGroup } from './components/planner-materials/planner-materials.model';
import { PlannerStaminaComponent, StaminaDisplay } from './components/planner-stamina/planner-stamina.component';
import { CharacterModalComponent, CharacterModalData } from './modals/character-modal/character-modal.component';
import { EventsModalComponent, EventsModalData } from './modals/events-modal/events-modal.component';
import { StaminaSettingsModalComponent, StaminaSettingsModalData } from './modals/stamina-settings-modal/stamina-settings-modal.component';
import { MatIconModule } from '@angular/material/icon';
import { WeaponCatalog } from './services/weapon-catalog';
import { WeaponModalComponent, WeaponModalData } from './modals/weapon-modal/weapon-modal.component';
import { ConfirmModalComponent, ConfirmModalData, ConfirmModalResult } from './modals/confirm-modal/confirm-modal.component';
import { PlannerWeaponsComponent } from './components/planner-weapons/planner-weapons.component';
import { ZzzDataMode } from './services/catalog-providers/catalog-provider';
import { EventFeed } from './services/event-feed';

const VIEW_KEY = 'planner-view-v1';
const TABS = ['materials', 'events', 'goals', 'weapons', 'settings'] as const;
type PlannerTab = (typeof TABS)[number];

interface PlannerView {
  filter: GameId | 'all';
  tab: PlannerTab;
  overviewOpen: boolean;
  zzzDataMode: ZzzDataMode;
  showEndedEvents: boolean;
}

function loadView(): PlannerView {
  const view: PlannerView = { filter: 'all', tab: 'goals', overviewOpen: false, zzzDataMode: 'live',
    showEndedEvents: true };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}');
    if (saved.filter === 'all' || GAMES.some((game) => game.id === saved.filter)) view.filter = saved.filter;
    if (TABS.includes(saved.tab)) view.tab = saved.tab;
    if (typeof saved.overviewOpen === 'boolean') view.overviewOpen = saved.overviewOpen;
    if (saved.zzzDataMode === 'live' || saved.zzzDataMode === 'beta') view.zzzDataMode = saved.zzzDataMode;
    if (typeof saved.showEndedEvents === 'boolean') view.showEndedEvents = saved.showEndedEvents;
  } catch { /* ignore unreadable preferences */ }
  return view;
}

@Component({
  selector: 'app-planner',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    PlannerPanelComponent,
    PlannerGoalsComponent,
    PlannerEventsComponent,
    PlannerEventSummaryComponent,
    PlannerMaterialsComponent,
    PlannerStaminaComponent,
    PlannerWeaponsComponent,
    MatIconModule,
  ],
  templateUrl: './planner.component.html',
  styleUrls: ['./planner-common.scss', './planner.component.scss'],
})
export class PlannerComponent {
  readonly store = inject(PlannerStore);
  readonly catalog = inject(CatalogService);
  readonly weaponCatalog = inject(WeaponCatalog);
  readonly eventFeed = inject(EventFeed);
  private readonly dialog = inject(MatDialog);
  readonly games = GAMES;
  readonly entities = this.catalog.entities;
  readonly catalogError = signal('');
  private readonly savedView = loadView();
  readonly filter = signal<GameId | 'all'>(this.savedView.filter);
  readonly activeTab = signal<PlannerTab>(this.savedView.tab);
  readonly overviewOpen = signal(this.savedView.overviewOpen);
  readonly zzzDataMode = signal<ZzzDataMode>(this.savedView.zzzDataMode);
  readonly showEndedEvents = signal(this.savedView.showEndedEvents);
  readonly now = signal(new Date());
  readonly eventNotice = signal('');
  readonly weaponError = signal('');
  private eventDialogVersion = 0;
  private readonly catalogGeneration: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };

  readonly visibleGoals = computed(() =>
    this.store.goals().filter((g) => this.filter() === 'all' || g.game === this.filter()),
  );
  readonly visibleWeapons = computed(() =>
    this.store.weapons().filter((weapon) => this.filter() === 'all' || weapon.game === this.filter()));

  readonly visibleGames = computed(() =>
    this.games.filter((game) => this.filter() === 'all' || game.id === this.filter()));

  readonly gameTitles = computed(() => {
    const state = this.eventFeed.state();
    const beta = this.zzzDataMode() === 'beta';
    const source = this.catalog.zzzSource();
    return new Map(this.games.map((game) => {
      const version = game.id === 'zzz' && beta
        ? source?.mode === 'beta' ? `${source.version} Beta` : 'Beta'
        : state[game.id].version;
      return [game.id, version ? `${game.name} (${version})` : game.name] as const;
    }));
  });

  readonly goalsByGame = computed(() => this.visibleGames().map((game) => ({
    game, goals: this.visibleGoals().filter((goal) => goal.game === game.id),
  })));

  readonly weaponsByGame = computed(() => this.visibleGames().map((game) => ({
    game, weapons: this.visibleWeapons().filter((weapon) => weapon.game === game.id),
  })));

  readonly materialCharacters = computed(() => {
    const characters = new Map<string, string>();
    for (const goal of this.visibleGoals()) {
      const entity = this.entities().get(goal.entityId);
      if (entity) characters.set(entity.id, entity.name);
    }
    return [...characters].map(([id, name]) => ({ id, name }));
  });

  readonly totals = computed(() => this.store.requirementsFor(this.filter()));

  readonly filteredEvents = computed(() => [
    ...this.store.events(),
    ...this.games.flatMap((game) => this.eventFeed.state()[game.id].events),
  ].filter((event) => this.filter() === 'all' || event.game === this.filter()));

  readonly eventSummary = computed(() => {
    const summary = { current: 0, upcoming: 0, ended: 0 };
    for (const event of this.filteredEvents()) {
      const order = this.eventOrder(event);
      summary[order === 0 ? 'current' : order === 1 ? 'upcoming' : 'ended']++;
    }
    return summary;
  });

  readonly visibleEvents = computed(() => this.filteredEvents()
    .filter((event) => this.showEndedEvents() || Date.parse(event.endsAt) > this.now().getTime())
    .sort((a, b) => this.eventOrder(a) - this.eventOrder(b) || this.eventSortTime(a) - this.eventSortTime(b)));

  readonly eventFeedError = computed(() => this.games.some((game) => this.eventFeed.state()[game.id].error));

  readonly eventsByGame = computed(() => this.visibleGames().map((game) => ({
    game,
    events: this.visibleEvents().filter((event) => event.game === game.id).map((event) => ({
      event,
      countdown: this.eventCountdown(event),
      start: this.eventDate(event.startsAt),
      end: this.eventDate(event.endsAt),
    })),
  })));

  readonly staminaDisplays = computed<StaminaDisplay[]>(() => this.visibleGames().map((game) => ({
      game,
      current: this.stamina(game.id), max: this.staminaMax(game.id),
      timeToReady: this.timeToReady(game.id),
      chips: [...(this.store.staminaChips()[game.id] ?? [])].sort((a, b) => a - b),
    })));

  readonly unresolvedInventory = computed(() => Object.entries(this.store.inventory())
    .filter(([id]) => !this.catalog.materials().has(id)));

  readonly totalsByGame = computed<MaterialGroup[]>(() => aggregateMaterialGroups(
    this.visibleGames(), this.visibleGoals(), this.entities(), this.store.inventory(),
    this.visibleWeapons(), this.weaponCatalog.definitions(),
  ));

  /** Running events first, then upcoming, then ended. */
  private eventOrder(event: PlannerEvent | AutomaticPlannerEvent): number {
    const now = this.now().getTime();
    if (Date.parse(event.endsAt) <= now) return 2;
    return Date.parse(event.startsAt) <= now ? 0 : 1;
  }

  private eventSortTime(event: PlannerEvent | AutomaticPlannerEvent): number {
    const order = this.eventOrder(event);
    if (order === 0) return Date.parse(event.endsAt);
    return order === 1 ? Date.parse(event.startsAt) : -Date.parse(event.endsAt);
  }

  onTabKeydown(event: KeyboardEvent): void {
    const tabs = TABS;
    const current = tabs.indexOf(this.activeTab());
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (current + 1) % tabs.length; break;
      case 'ArrowLeft': next = (current + tabs.length - 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.activeTab.set(tabs[next]);
    const tabList = (event.currentTarget as HTMLElement).parentElement;
    tabList?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  constructor() {
    effect(() => {
      const view: PlannerView = { filter: this.filter(), tab: this.activeTab(), overviewOpen: this.overviewOpen(),
        zzzDataMode: this.zzzDataMode(), showEndedEvents: this.showEndedEvents() };
      try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { /* storage unavailable */ }
    });
    const timer = setInterval(() => this.now.set(new Date()), 30000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    void this.loadCatalog();
    for (const game of this.games) void this.eventFeed.load(game.id);
  }

  async loadCatalog(): Promise<void> {
    this.weaponError.set('');
    await Promise.all(this.games.map((game) => this.loadGame(game.id)));
  }

  setZzzDataMode(mode: ZzzDataMode): void {
    if (mode === this.zzzDataMode()) return;
    this.zzzDataMode.set(mode);
    this.catalog.invalidate('zzz');
    this.weaponCatalog.invalidate('zzz');
    this.catalogError.set('');
    this.weaponError.set('');
    void this.loadGame('zzz');
  }

  private async loadGame(game: GameId): Promise<void> {
    const generation = ++this.catalogGeneration[game];
    if (game === 'zzz') this.weaponCatalog.invalidate(game);
    await this.catalog.load(game, this.zzzDataMode());
    if (generation !== this.catalogGeneration[game]) return;
    const restoreGoals = this.store.goals().filter((item) => item.game === game).map(async (goal) => {
      const entry = this.catalog.entries().find((item) => item.id === goal.entityId);
      if (entry) {
        try {
          await this.catalog.loadEntity(entry);
        } catch (error) {
          if (generation === this.catalogGeneration[game]) {
            this.catalogError.set(`Could not restore ${entry.name}: ${error instanceof Error ? error.message : String(error)}`);
          }
        }
      }
    });
    await this.weaponCatalog.load(game);
    if (generation !== this.catalogGeneration[game]) return;
    for (const weapon of this.store.weapons().filter((item) => item.game === game)) {
      const entry = this.weaponCatalog.entries().find((item) => item.id === weapon.entityId && item.game === weapon.game);
      if (!entry) continue;
      try {
        await this.weaponCatalog.loadDefinition(entry);
      } catch (error) {
        if (generation === this.catalogGeneration[game]) {
          this.weaponError.set(`Some weapon costs are unavailable: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    await Promise.all(restoreGoals);
  }

  openCharacterDialog(goal?: Goal): void {
    const data: CharacterModalData = {
      filter: this.filter,
      goal,
      entity: goal ? this.entities().get(goal.entityId) : undefined,
      save: (id, entity, ranges, weapon, weaponId) => {
        if (weapon) this.store.saveWeapon(weapon);
        if (id) {
          this.store.setGoalRanges(id, ranges);
          this.store.setGoalWeapon(id, weaponId);
        } else this.store.addGoal(entity, ranges, weaponId);
      },
    };
    this.dialog.open(CharacterModalComponent, {
      data, width: '760px', maxWidth: '95vw', maxHeight: '90vh',
      ariaLabel: goal ? 'Edit character build' : 'Add character',
    });
  }

  openWeaponDialog(instance?: WeaponInstance): void {
    const filter = this.filter();
    const data: WeaponModalData = {
      ...(instance ? { instance, game: instance.game } : filter === 'all' ? {} : { game: filter }),
      restrictCompatibility: false, allowSaved: false,
    };
    this.dialog.open<WeaponModalComponent, WeaponModalData, WeaponInstance>(WeaponModalComponent, {
      data, width: '760px', maxWidth: '95vw', maxHeight: '90vh',
      ariaLabel: instance ? 'Edit weapon' : 'Add weapon',
    }).afterClosed().subscribe((weapon) => {
      if (weapon) this.store.saveWeapon(weapon);
    });
  }

  deleteWeapon(weapon: WeaponInstance): void {
    const names = this.store.goals().filter((goal) => goal.weaponId === weapon.id)
      .map((goal) => this.entities().get(goal.entityId)?.name ?? goal.entityId);
    const message = names.length
      ? `Delete this weapon and detach it from: ${names.join(', ')}?`
      : 'Delete this weapon?';
    this.dialog.open<ConfirmModalComponent, ConfirmModalData, ConfirmModalResult>(ConfirmModalComponent, {
      data: { title: 'Delete weapon', message, confirmLabel: 'Delete' },
      width: '420px', maxWidth: '95vw', ariaLabel: 'Confirm weapon deletion',
    }).afterClosed().subscribe((result) => {
      if (result?.confirmed) this.store.removeWeapon(weapon.id);
    });
  }

  deleteGoal(id: string): void {
    const goal = this.store.goals().find((item) => item.id === id);
    if (!goal) return;
    const name = this.entities().get(goal.entityId)?.name ?? goal.entityId;
    const weapon = goal.weaponId ? this.store.weapons().find((item) => item.id === goal.weaponId) : undefined;
    const sharedWith = weapon ? this.store.goals().filter((item) => item.id !== id && item.weaponId === weapon.id).length : 0;
    this.dialog.open<ConfirmModalComponent, ConfirmModalData, ConfirmModalResult>(ConfirmModalComponent, {
      data: {
        title: 'Delete character',
        message: `Delete ${name} and its material goals?`,
        confirmLabel: 'Delete',
        ...(weapon ? {
          optionLabel: sharedWith
            ? `Also delete the equipped weapon (shared with ${sharedWith} other ${sharedWith === 1 ? 'character' : 'characters'})`
            : 'Also delete the equipped weapon',
        } : {}),
      },
      width: '420px', maxWidth: '95vw', ariaLabel: 'Confirm character deletion',
    }).afterClosed().subscribe((result) => {
      if (!result?.confirmed) return;
      this.store.removeGoal(id);
      if (weapon && result.option) this.store.removeWeapon(weapon.id);
    });
  }

  openEventsDialog(event?: PlannerEvent): void {
    const version = ++this.eventDialogVersion;
    this.eventNotice.set('');
    const data: EventsModalData = {
      filter: this.filter,
      event,
      save: (savedEvent) => this.store.saveEvent(savedEvent),
    };
    const ref = this.dialog.open<EventsModalComponent, EventsModalData, string>(EventsModalComponent, {
      data, width: '760px', maxWidth: '95vw', maxHeight: '90vh', ariaLabel: 'Manage events',
    });
    ref.afterClosed().subscribe((notice) => {
      if (notice && this.eventDialogVersion === version) this.eventNotice.set(notice);
    });
  }

  openStaminaSettings(): void {
    const data: StaminaSettingsModalData = { settings: structuredClone(this.store.staminaConfig()), gameTitles: this.gameTitles };
    const ref = this.dialog.open<StaminaSettingsModalComponent, StaminaSettingsModalData, Record<GameId, StaminaConfig>>(
      StaminaSettingsModalComponent, {
        data, width: '760px', maxWidth: '95vw', maxHeight: '90vh', ariaLabel: 'Stamina settings',
      });
    ref.afterClosed().subscribe((settings) => {
      if (settings) this.store.setStaminaConfig(settings);
    });
  }

  stamina(game: GameId): number {
    return currentStamina(staminaRules(game, this.store.staminaConfig()[game]), this.store.stamina()[game], this.now());
  }

  staminaMax(game: GameId): number {
    return staminaRules(game, this.store.staminaConfig()[game]).max;
  }

  timeToReady(game: GameId): string {
    const rules = staminaRules(game, this.store.staminaConfig()[game]);
    return formatStaminaDuration(minutesUntil(rules, this.store.stamina()[game], rules.max, this.now()) ?? 0);
  }

  eventDate(value: string): string {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium', timeStyle: 'short',
    }).format(new Date(value));
  }

  eventCountdown(event: PlannerEvent | AutomaticPlannerEvent): string {
    const now = this.now().getTime();
    const startsAt = Date.parse(event.startsAt);
    const endsAt = Date.parse(event.endsAt);
    if (endsAt <= now) return 'Ended';
    const isUpcoming = now < startsAt;
    const minutes = Math.ceil(((isUpcoming ? startsAt : endsAt) - now) / 60000);
    return `${isUpcoming ? 'Starts' : 'Ends'} in ${formatDuration(minutes)}`;
  }

  export(): void {
    const url = URL.createObjectURL(new Blob([this.store.exportJson()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'planner.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  async import(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      this.store.importJson(await file.text());
      await this.loadCatalog();
    } catch {
      alert('Invalid planner file.');
    }
    input.value = '';
  }
}

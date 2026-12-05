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
import { MaterialFilterOption, MaterialGroup } from './components/planner-materials/planner-materials.model';
import { PlannerStaminaComponent, StaminaDisplay } from './components/planner-stamina/planner-stamina.component';
import { CharacterModalComponent, CharacterModalData } from './modals/character-modal/character-modal.component';
import { EventsModalComponent, EventsModalData } from './modals/events-modal/events-modal.component';
import { StaminaSettingsModalComponent, StaminaSettingsModalData } from './modals/stamina-settings-modal/stamina-settings-modal.component';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { WeaponCatalog } from './services/weapon-catalog';
import { WeaponModalComponent, WeaponModalData } from './modals/weapon-modal/weapon-modal.component';
import { ConfirmModalComponent, ConfirmModalData, ConfirmModalResult } from './modals/confirm-modal/confirm-modal.component';
import { PlannerWeaponsComponent } from './components/planner-weapons/planner-weapons.component';
import { ZzzDataMode } from './services/catalog-providers/catalog-provider';
import { EventFeed } from './services/event-feed';
import { GAME_SERVERS, serverFor, shiftFeedTime } from './services/game-server';
import { AppUpdate } from './services/app-update';
import { GameCache, isGameCache, PlannerCache } from './services/planner-cache';
import { isGoalCompatible, pathCost } from './services/calc';
import { isWeaponCompatible, weaponCost } from './data/weapon-progression';
import { DisplayEvent, displayManualEvent, serverEventDate } from './services/event-recurrence';

const VIEW_KEY = 'planner-view-v1';
const TABS = ['materials', 'events', 'goals', 'weapons', 'settings'] as const;
type PlannerTab = (typeof TABS)[number];
const GAME_REFRESH_MS = 24 * 60 * 60 * 1000;
const EVENT_REFRESH_MS = 60 * 60 * 1000;
const WEEK_DAYS = [
  'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
] as const;

interface GameDataState {
  refreshedAt: string | null;
  cached: boolean;
  loading: boolean;
  error: string | null;
}

function initialGameDataState(): GameDataState {
  return { refreshedAt: null, cached: false, loading: false, error: null };
}

interface PlannerView {
  filter: GameId | 'all';
  tab: PlannerTab;
  overviewOpen: boolean;
  zzzDataMode: ZzzDataMode;
  showHiddenEvents: boolean;
  calendarWeekStart: number | null;
  expandedEvents: string[];
}

function loadView(): PlannerView {
  const view: PlannerView = { filter: 'all', tab: 'goals', overviewOpen: false, zzzDataMode: 'live',
    showHiddenEvents: false, calendarWeekStart: null, expandedEvents: [] };
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? '{}');
    if (saved.filter === 'all' || GAMES.some((game) => game.id === saved.filter)) view.filter = saved.filter;
    if (TABS.includes(saved.tab)) view.tab = saved.tab;
    if (typeof saved.overviewOpen === 'boolean') view.overviewOpen = saved.overviewOpen;
    if (saved.zzzDataMode === 'live' || saved.zzzDataMode === 'beta') view.zzzDataMode = saved.zzzDataMode;
    if (typeof saved.showHiddenEvents === 'boolean') view.showHiddenEvents = saved.showHiddenEvents;
    if (Array.isArray(saved.expandedEvents) && saved.expandedEvents.every((key: unknown) => typeof key === 'string')) {
      view.expandedEvents = saved.expandedEvents;
    } else if (saved.expandedEvents !== undefined) {
      console.error('Invalid saved event expansion preferences.');
    }
    if (Number.isInteger(saved.calendarWeekStart) && saved.calendarWeekStart >= 0 && saved.calendarWeekStart <= 6) {
      view.calendarWeekStart = saved.calendarWeekStart;
    }
  } catch (error) { console.error('Unable to load planner view preferences.', error); }
  return view;
}

@Component({
  selector: 'app-planner',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatSelectModule,
    PlannerPanelComponent,
    PlannerGoalsComponent,
    PlannerEventsComponent,
    PlannerEventSummaryComponent,
    PlannerMaterialsComponent,
    PlannerStaminaComponent,
    PlannerWeaponsComponent,
    MatIconModule,
    MatTooltipModule,
  ],
  templateUrl: './planner.component.html',
  styleUrls: ['./planner-common.scss', './planner.component.scss'],
})
export class PlannerComponent {
  readonly store = inject(PlannerStore);
  readonly catalog = inject(CatalogService);
  readonly weaponCatalog = inject(WeaponCatalog);
  readonly eventFeed = inject(EventFeed);
  readonly appUpdate = inject(AppUpdate);
  readonly cache = inject(PlannerCache);
  private readonly dialog = inject(MatDialog);
  readonly games = GAMES;
  readonly entities = this.catalog.entities;
  readonly catalogError = signal('');
  private readonly savedView = loadView();
  readonly filter = signal<GameId | 'all'>(this.savedView.filter);
  readonly materialSelection = signal('');
  readonly activeTab = signal<PlannerTab>(this.savedView.tab);
  readonly overviewOpen = signal(this.savedView.overviewOpen);
  readonly zzzDataMode = signal<ZzzDataMode>(this.savedView.zzzDataMode);
  readonly showHiddenEvents = signal(this.savedView.showHiddenEvents);
  readonly calendarWeekStart = signal(this.savedView.calendarWeekStart);
  readonly expandedEvents = signal<ReadonlySet<string>>(new Set(this.savedView.expandedEvents));
  readonly weekDays = WEEK_DAYS;
  readonly now = signal(new Date());
  readonly eventNotice = signal('');
  readonly weaponError = signal('');
  readonly online = signal(navigator.onLine);
  readonly refreshing = signal(false);
  readonly gameData = signal<Record<GameId, GameDataState>>({
    zzz: initialGameDataState(), wuwa: initialGameDataState(), endfield: initialGameDataState(),
  });
  private readonly lastGameAttempt: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };
  private readonly lastEventAttempt: Record<GameId, number> = { zzz: 0, wuwa: 0, endfield: 0 };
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

  readonly materialOptions = computed<MaterialFilterOption[]>(() => {
    const weapons = this.visibleWeapons().filter((weapon) => {
      if (weapon.currentLevel === weapon.targetLevel && weapon.currentPromoted === weapon.targetPromoted) return false;
      const definition = this.weaponCatalog.definitions().get(weapon.entityId);
      return !definition || !!definition.costsUnavailable || !isWeaponCompatible(weapon, definition) ||
        Object.values(weaponCost(weapon, definition)).some((amount) => amount > 0);
    });
    const weaponIds = new Set(weapons.map((weapon) => weapon.id));
    const characters = new Map<string, string>();
    for (const goal of this.visibleGoals()) {
      const entity = this.entities().get(goal.entityId);
      if (entity && (!isGoalCompatible(goal, entity) ||
        entity.paths.some((path) => Object.values(pathCost(goal, path)).some((amount) => amount > 0)) ||
        (goal.weaponId && weaponIds.has(goal.weaponId)))) {
        characters.set(entity.id, entity.name);
      }
    }
    const options: MaterialFilterOption[] = [...characters].map(([id, name]) =>
      ({ value: `character:${id}`, name, kind: 'character', id }));
    const counts = new Map<string, number>();
    for (const weapon of weapons) counts.set(weapon.entityId, (counts.get(weapon.entityId) ?? 0) + 1);
    const labels = new Map<string, number>();
    const namedWeapons = weapons.map((weapon) => {
      const definition = this.weaponCatalog.definitions().get(weapon.entityId);
      const entry = this.weaponCatalog.entries().find((item) => item.id === weapon.entityId && item.game === weapon.game);
      const name = definition?.name ?? entry?.name ?? weapon.entityId;
      const label = (counts.get(weapon.entityId) ?? 0) > 1
        ? `${name} (lvl ${weapon.currentLevel} → lvl ${weapon.targetLevel})` : name;
      labels.set(label, (labels.get(label) ?? 0) + 1);
      return { weapon, label };
    });
    const occurrences = new Map<string, number>();
    for (const { weapon, label } of namedWeapons) {
      const occurrence = (occurrences.get(label) ?? 0) + 1;
      occurrences.set(label, occurrence);
      options.push({
        value: `weapon:${weapon.id}`, id: weapon.id, kind: 'weapon',
        name: (labels.get(label) ?? 0) > 1 ? `${label} #${occurrence}` : label,
      });
    }
    return options;
  });
  readonly activeMaterialOption = computed(() =>
    this.materialOptions().find((option) => option.value === this.materialSelection()));

  readonly totals = computed(() => this.store.requirementsFor(this.filter()));

  readonly gameServers = GAME_SERVERS;

  serverOffset(game: GameId): number {
    return this.serverFor(game).offsetHours;
  }

  serverFor(game: GameId) {
    return serverFor(game, this.store.servers()[game]);
  }

  /** Feed times are Asia-server wall-clock; re-read them on the selected server. */
  private readonly feedEvents = computed(() => this.games.flatMap((game) => {
    const offset = this.serverOffset(game.id);
    return this.eventFeed.state()[game.id].events.map((event) => offset === 8 ? event : {
      ...event, startsAt: shiftFeedTime(event.startsAt, offset), endsAt: shiftFeedTime(event.endsAt, offset),
    });
  }));

  readonly filteredEvents = computed(() => [
    ...this.store.events().map((event) => displayManualEvent(event, this.serverOffset(event.game), this.now().getTime())),
    ...this.feedEvents(),
  ].filter((event) => this.filter() === 'all' || event.game === this.filter())
    .map((event) => this.withOverride(event)));

  private withOverride(event: PlannerEvent | AutomaticPlannerEvent): PlannerEvent | AutomaticPlannerEvent {
    const override = event.source === 'starrailassistant' ? this.store.eventOverrides()[event.id] : undefined;
    return override ? { ...event, ...override } : event;
  }

  private isCompleted(event: DisplayEvent): boolean {
    return event.occurrenceKey ? event.occurrenceKey in this.store.eventOccurrenceCompleted()
      : event.id in this.store.eventCompleted();
  }

  private hiddenUntil(event: DisplayEvent): string | undefined {
    const until = event.occurrenceKey ? this.store.eventOccurrenceHidden()[event.occurrenceKey]
      : this.store.eventHidden()[event.id];
    return until && Date.parse(until) > this.now().getTime() ? until : undefined;
  }

  readonly eventSummary = computed(() => {
    const summary = { current: 0, upcoming: 0, ended: 0, completed: 0 };
    for (const event of this.filteredEvents()) {
      if (this.isCompleted(event)) {
        summary.completed++;
        continue;
      }
      const order = this.eventOrder(event);
      summary[order === 0 ? 'current' : order === 1 ? 'upcoming' : 'ended']++;
    }
    return summary;
  });

  readonly visibleEvents = computed(() => this.filteredEvents()
    .filter((event) => this.showHiddenEvents() || (Date.parse(event.startsAt) <= this.now().getTime() &&
      Date.parse(event.endsAt) > this.now().getTime() &&
      !this.isCompleted(event) && !this.hiddenUntil(event)))
    .sort((a, b) => this.eventOrder(a) - this.eventOrder(b) || this.eventSortTime(a) - this.eventSortTime(b)));

  readonly eventFeedError = computed(() => this.games.some((game) => {
    const state = this.eventFeed.state()[game.id];
    return state.error && !state.refreshedAt;
  }));

  isGameStale(game: GameId): boolean {
    const state = this.gameData()[game];
    return !!state.refreshedAt && (!this.online() || !!state.error ||
      this.now().getTime() - Date.parse(state.refreshedAt) >= GAME_REFRESH_MS);
  }

  isEventStale(game: GameId): boolean {
    const state = this.eventFeed.state()[game];
    return !!state.refreshedAt && (!this.online() || !!state.error ||
      this.now().getTime() - Date.parse(state.refreshedAt) >= EVENT_REFRESH_MS);
  }

  readonly staleGames = computed(() => this.visibleGames().some((game) => this.isGameStale(game.id)));
  readonly staleEvents = computed(() => this.visibleGames().some((game) => this.isEventStale(game.id)));
  readonly dataBusy = computed(() => this.refreshing() || this.games.some((game) =>
    this.gameData()[game.id].loading || this.eventFeed.state()[game.id].loading));

  readonly eventsByGame = computed(() => this.visibleGames().map((game) => ({
    game,
    events: this.visibleEvents().filter((event) => event.game === game.id).map((event) => {
      const hiddenUntil = this.hiddenUntil(event);
      return {
        event,
        countdown: this.eventCountdown(event),
        start: serverEventDate(event.startsAt, this.serverOffset(event.game)),
        end: serverEventDate(event.endsAt, this.serverOffset(event.game)),
        ended: Date.parse(event.endsAt) <= this.now().getTime(),
        edited: event.id in this.store.eventOverrides() && event.source === 'starrailassistant',
        completed: this.isCompleted(event),
        serverOffset: this.serverOffset(event.game),
        serverLabel: this.serverFor(event.game).label,
        ...(hiddenUntil ? { hiddenUntil: serverEventDate(hiddenUntil, this.serverOffset(event.game)) } : {}),
      };
    }),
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
    this.visibleWeapons(), this.weaponCatalog.definitions(), this.catalog.materials(),
  ));
  readonly selectedMaterialTotals = computed<MaterialGroup[]>(() => {
    const selection = this.activeMaterialOption();
    if (!selection) return this.totalsByGame();
    const goals = selection.kind === 'character'
      ? this.visibleGoals().filter((goal) => goal.entityId === selection.id) : [];
    const weaponIds = new Set(goals.filter((goal) => {
      const entity = this.entities().get(goal.entityId);
      return entity && isGoalCompatible(goal, entity);
    }).map((goal) => goal.weaponId));
    const weapons = this.visibleWeapons().filter((weapon) =>
      selection.kind === 'weapon' ? weapon.id === selection.id : weaponIds.has(weapon.id));
    return aggregateMaterialGroups(
      this.visibleGames(), goals, this.entities(), this.store.inventory(), weapons, this.weaponCatalog.definitions(),
      this.catalog.materials(),
    );
  });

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

  toggleEventExpansion(key: string): void {
    this.expandedEvents.update((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  constructor() {
    effect(() => {
      const view: PlannerView = { filter: this.filter(), tab: this.activeTab(), overviewOpen: this.overviewOpen(),
        zzzDataMode: this.zzzDataMode(), showHiddenEvents: this.showHiddenEvents(),
        calendarWeekStart: this.calendarWeekStart(), expandedEvents: [...this.expandedEvents()] };
      try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); }
      catch (error) { console.error('Unable to save planner view preferences.', error); }
    });
    effect(() => {
      const state = this.gameData();
      const mode = this.zzzDataMode();
      this.catalog.entities();
      this.weaponCatalog.definitions();
      for (const game of this.games) {
        const current = state[game.id];
        if (current.refreshedAt && !current.loading && !current.error) {
          const record = this.gameSnapshot(game.id, mode, current.refreshedAt);
          if (isGameCache(record, game.id, record.mode)) {
            void this.cache.write(this.gameCacheKey(game.id, record.mode), record).catch((error: unknown) => this.cache.report(error));
          }
        }
      }
    });
    const timer = setInterval(() => {
      this.now.set(new Date());
      this.refreshDue();
    }, 30000);
    const connectivity = () => {
      this.online.set(navigator.onLine);
      if (navigator.onLine) this.refreshDue();
    };
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
    });
    for (const game of this.games) {
      void this.initializeGame(game.id);
      void this.initializeEvents(game.id);
    }
  }

  private gameCacheKey(game: GameId, mode: ZzzDataMode): string {
    return `game:${game}:${game === 'zzz' ? mode : 'live'}`;
  }

  private gameSnapshot(game: GameId, mode: ZzzDataMode, refreshedAt: string): GameCache {
    return {
      schema: 1, game, mode: game === 'zzz' ? mode : 'live', refreshedAt,
      catalog: this.catalog.snapshot(game), weapons: this.weaponCatalog.snapshot(game),
    };
  }

  private async initializeGame(game: GameId): Promise<void> {
    const mode = game === 'zzz' ? this.zzzDataMode() : 'live';
    const generation = this.catalogGeneration[game];
    try {
      const cached = await this.cache.read(this.gameCacheKey(game, mode));
      if (generation !== this.catalogGeneration[game] || (game === 'zzz' && mode !== this.zzzDataMode())) return;
      if (cached !== undefined) {
        if (!isGameCache(cached, game, mode)) throw new Error(`Invalid ${game} game cache`);
        this.catalog.restore(game, cached.catalog);
        this.weaponCatalog.restore(game, cached.weapons);
        this.gameData.update((state) => ({
          ...state, [game]: { refreshedAt: cached.refreshedAt, cached: true, loading: false, error: null },
        }));
      }
    } catch (error) {
      this.cache.report(error);
    }
    if (generation !== this.catalogGeneration[game] || (game === 'zzz' && mode !== this.zzzDataMode())) return;
    const refreshedAt = this.gameData()[game].refreshedAt;
    if (!refreshedAt || (this.online() && Date.now() - Date.parse(refreshedAt) >= GAME_REFRESH_MS)) {
      await this.loadGame(game);
    } else if (this.online()) {
      await this.restoreMissingDetails(game);
    }
  }

  private async restoreMissingDetails(game: GameId): Promise<void> {
    const generation = this.catalogGeneration[game];
    for (const goal of this.store.goals().filter((item) => item.game === game && !this.catalog.entities().has(item.entityId))) {
      if (generation !== this.catalogGeneration[game]) return;
      const entry = this.catalog.entries().find((item) => item.id === goal.entityId);
      if (!entry) continue;
      try {
        await this.catalog.loadEntity(entry);
      } catch (error) {
        if (generation === this.catalogGeneration[game]) {
          this.catalogError.set(`Could not restore ${entry.name}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    for (const weapon of this.store.weapons().filter((item) =>
      item.game === game && !this.weaponCatalog.definitions().has(item.entityId))) {
      if (generation !== this.catalogGeneration[game]) return;
      const entry = this.weaponCatalog.entries().find((item) => item.id === weapon.entityId && item.game === game);
      if (!entry) continue;
      try {
        await this.weaponCatalog.loadDefinition(entry);
      } catch (error) {
        if (generation === this.catalogGeneration[game]) {
          this.weaponError.set(`Some weapon costs are unavailable: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  }

  private async initializeEvents(game: GameId): Promise<void> {
    await this.eventFeed.restore(game);
    const refreshedAt = this.eventFeed.state()[game].refreshedAt;
    if (!refreshedAt || (this.online() && Date.now() - Date.parse(refreshedAt) >= EVENT_REFRESH_MS)) {
      await this.refreshEvents(game);
    }
  }

  private async refreshEvents(game: GameId): Promise<void> {
    this.lastEventAttempt[game] = Date.now();
    await this.eventFeed.load(game);
  }

  private refreshDue(): void {
    if (!this.online()) return;
    const now = Date.now();
    for (const game of this.games) {
      const gameState = this.gameData()[game.id];
      if (!gameState.loading && (!gameState.refreshedAt || gameState.error ||
          now - Date.parse(gameState.refreshedAt) >= GAME_REFRESH_MS) &&
          now - this.lastGameAttempt[game.id] >= EVENT_REFRESH_MS) {
        void this.loadGame(game.id);
      }
      const event = this.eventFeed.state()[game.id];
      if (!event.loading && (!event.refreshedAt || event.error ||
          now - Date.parse(event.refreshedAt) >= EVENT_REFRESH_MS) &&
          now - this.lastEventAttempt[game.id] >= EVENT_REFRESH_MS) {
        void this.refreshEvents(game.id);
      }
    }
  }

  async refreshData(): Promise<void> {
    if (this.dataBusy()) return;
    this.refreshing.set(true);
    try {
      await Promise.all([this.loadCatalog(), ...this.games.map((game) => this.refreshEvents(game.id))]);
    } finally {
      this.refreshing.set(false);
    }
  }

  async loadCatalog(): Promise<void> {
    this.catalogError.set('');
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
    this.catalogGeneration.zzz++;
    this.gameData.update((state) => ({ ...state, zzz: initialGameDataState() }));
    void this.initializeGame('zzz');
  }

  private async loadGame(game: GameId): Promise<void> {
    const generation = ++this.catalogGeneration[game];
    this.lastGameAttempt[game] = Date.now();
    const previousState = this.gameData()[game];
    const previous = previousState.refreshedAt
      ? this.gameSnapshot(game, this.zzzDataMode(), previousState.refreshedAt) : null;
    this.gameData.update((state) => ({ ...state, [game]: { ...state[game], loading: true, error: null } }));
    if (game === 'zzz') this.weaponCatalog.invalidate(game);
    await this.catalog.load(game, this.zzzDataMode());
    if (generation !== this.catalogGeneration[game]) return;
    if (!this.catalog.status()[game].startsWith('Loaded')) {
      this.restoreFailedGame(game, previous, this.catalog.status()[game]);
      return;
    }
    let detailError: string | null = null;
    const restoreGoals = this.store.goals().filter((item) => item.game === game).map(async (goal) => {
      const entry = this.catalog.entries().find((item) => item.id === goal.entityId);
      if (entry) {
        try {
          await this.catalog.loadEntity(entry);
        } catch (error) {
          if (generation === this.catalogGeneration[game]) {
            this.catalogError.set(`Could not restore ${entry.name}: ${error instanceof Error ? error.message : String(error)}`);
            detailError = this.catalogError();
          }
        }
      }
    });
    await this.weaponCatalog.load(game);
    if (generation !== this.catalogGeneration[game]) return;
    if (!this.weaponCatalog.status()[game].startsWith('Loaded')) {
      await Promise.all(restoreGoals);
      if (generation === this.catalogGeneration[game]) this.restoreFailedGame(game, previous, this.weaponCatalog.status()[game]);
      return;
    }
    for (const weapon of this.store.weapons().filter((item) => item.game === game)) {
      const entry = this.weaponCatalog.entries().find((item) => item.id === weapon.entityId && item.game === weapon.game);
      if (!entry) continue;
      try {
        await this.weaponCatalog.loadDefinition(entry);
      } catch (error) {
        if (generation === this.catalogGeneration[game]) {
          this.weaponError.set(`Some weapon costs are unavailable: ${error instanceof Error ? error.message : String(error)}`);
          detailError = this.weaponError();
        }
      }
    }
    await Promise.all(restoreGoals);
    if (generation !== this.catalogGeneration[game]) return;
    if (detailError) {
      this.restoreFailedGame(game, previous, detailError);
      return;
    }
    this.gameData.update((state) => ({
      ...state, [game]: { refreshedAt: new Date().toISOString(), cached: false, loading: false, error: null },
    }));
  }

  private restoreFailedGame(game: GameId, previous: GameCache | null, error: string): void {
    if (previous && isGameCache(previous, game, previous.mode)) {
      this.catalog.restore(game, previous.catalog);
      this.weaponCatalog.restore(game, previous.weapons);
    }
    this.gameData.update((state) => ({
      ...state, [game]: { ...state[game], loading: false, cached: !!previous, error },
    }));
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

  confirmUpdate(): void {
    this.dialog.open<ConfirmModalComponent, ConfirmModalData, ConfirmModalResult>(ConfirmModalComponent, {
      data: {
        title: 'Update available',
        message: 'Reload to use the update? Unsaved dialog edits will be lost.',
        confirmLabel: 'Reload',
      },
      width: '420px', maxWidth: '95vw', ariaLabel: 'Confirm app update',
    }).afterClosed().subscribe((result) => {
      if (result?.confirmed) window.location.reload();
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

  openEventsDialog(event?: DisplayEvent): void {
    const version = ++this.eventDialogVersion;
    this.eventNotice.set('');
    const series = event?.source === 'manual' ? this.store.events().find((item) => item.id === event.id) : event;
    const original = event?.source === 'starrailassistant'
      ? this.feedEvents().find((item) => item.id === event.id) : undefined;
    const data: EventsModalData = {
      filter: this.filter,
      event: series,
      server: (game) => this.serverFor(game),
      weekStart: this.calendarWeekStart,
      ...(original ? { original } : {}),
      save: (savedEvent) => this.store.saveEvent(savedEvent),
      saveOverride: (id, override) => Object.keys(override).length
        ? this.store.setEventOverride(id, override) : this.store.resetEventOverride(id),
    };
    const ref = this.dialog.open<EventsModalComponent, EventsModalData, string>(EventsModalComponent, {
      data, width: '760px', maxWidth: '95vw', maxHeight: '90vh',
      ariaLabel: original ? 'Edit automatic event' : event ? 'Edit custom event' : 'Add custom event',
    });
    ref.afterClosed().subscribe((notice) => {
      if (notice && this.eventDialogVersion === version) this.eventNotice.set(notice);
    });
  }

  deleteEvent(id: string): void {
    const event = this.store.events().find((item) => item.id === id);
    if (!event) return;
    this.dialog.open<ConfirmModalComponent, ConfirmModalData, ConfirmModalResult>(ConfirmModalComponent, {
      data: {
        title: 'Delete event',
        message: event.recurrence
          ? `Delete "${event.name}"? This will delete the entire repeating series.`
          : `Delete "${event.name}"?`,
        confirmLabel: 'Delete',
      },
      width: '420px', maxWidth: '95vw', ariaLabel: 'Confirm event deletion',
    }).afterClosed().subscribe((result) => {
      if (result?.confirmed) this.store.removeEvent(event.id);
    });
  }

  completeEvent(event: DisplayEvent): void {
    this.dialog.open<ConfirmModalComponent, ConfirmModalData, ConfirmModalResult>(ConfirmModalComponent, {
      data: {
        title: 'Complete event',
        message: event.occurrenceKey
          ? `Mark this occurrence of "${event.name}" as completed? It will remain hidden until it ends.`
          : `Mark "${event.name}" as completed? It will be hidden until you show hidden events and restore it.`,
        confirmLabel: 'Complete',
      },
      width: '420px', maxWidth: '95vw', ariaLabel: 'Confirm event completion',
    }).afterClosed().subscribe((result) => {
      if (result?.confirmed) {
        if (event.occurrenceKey) this.store.completeOccurrence(event.occurrenceKey);
        else this.store.completeEvent(event.id);
      }
    });
  }

  snoozeEvent(event: DisplayEvent, until: string): void {
    if (event.occurrenceKey) this.store.hideOccurrence(event.occurrenceKey, until);
    else this.store.hideEvent(event.id, until);
  }

  unhideEvent(event: DisplayEvent): void {
    if (event.occurrenceKey) this.store.unhideOccurrence(event.occurrenceKey);
    else this.store.unhideEvent(event.id);
  }

  uncompleteEvent(event: DisplayEvent): void {
    if (event.occurrenceKey) this.store.uncompleteOccurrence(event.occurrenceKey);
    else this.store.uncompleteEvent(event.id);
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

# ChurchOfIron

This project uses Angular 22 and [Angular CLI](https://angular.dev/tools/cli).

Use Node.js 22.22.3+, 24.15.0+, or 26.0.0+ (within the matching supported major release) with npm 10 or later.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The app will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `npm run build` to create a production build in the `dist/` directory.

## Running unit tests

Run `npm test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Linting

Run `npm run lint` to lint TypeScript and Angular templates with ESLint.

## Planner data and events

The planner fetches WuWa characters and material names from [Encore.moe](https://encore.moe/), ZZZ data from [Nanoka](https://zzz.nanoka.cc/), and Endfield data from [Endfield Assets](https://endfield-assets.fffdan.com/scalar/). No account connection is needed. Selecting a character loads its progression costs. WuWa totals cover character EXP, ascension, combat and inherent skills, and stat nodes; ZZZ covers EXP, promotion, combat skills and core. Endfield covers EXP, promotion, combat skills, talents, attributes and base skills. Legacy placeholder goals and inventory remain visible as unresolved; export a backup before removing them.

The **Manage settings** tab shows character, weapon and event source statuses for each game. Its **Planner** group has one **Refresh data** button for all sources and displays the running app version and build ID. It also selects the ZZZ dataset: Live (default) or Beta. The planner resolves Nanoka's `live` or `latest` version from its manifest and uses the same revision for characters, materials and W-Engines. Beta marks all entries and costs as provisional, including released characters. Presence in either dataset does not establish whether an individual character or weapon is obtainable in-game. Switching datasets restores that mode's cached data if available, or loads it from the network; saved goals and weapons unavailable in the selected dataset remain saved but are excluded from totals. The choice is saved in browser view preferences, not planner exports. WuWa and Endfield use live data, which may change without notice. Endfield's source revision is displayed but is not a game release number; it may include unavailable characters, and release status is unverified.

The planner loads English events for each game from [StarRailAssistant](https://starrailassistant.top/en/reference/public-api/), including Endfield banners when available. Automatic events are read-only, cached separately from user data, and not included in planner exports. The feed is community maintained and incomplete, and names may differ from the game. Feed timestamps are assumed to be UTC+8; actual event times can differ on other game servers.

### Offline use and app updates

After an online visit completes, the production app can be installed from a supported browser and opens on the planner. Previously loaded catalogs, character and weapon details, and automatic events are stored in browser cache for offline use. A character or weapon whose details have never been loaded cannot be resolved offline; missing costs are excluded rather than guessed. Remote material and event images may be unavailable offline. Browser storage can be evicted or cleared, so export planner data regularly; source caches are not backups and are not included in exports.

While the planner is open, it refreshes game data after 24 hours and automatic events after one hour when online. **Refresh data** checks all sources immediately. When a refresh fails, the last coherent cached game snapshot or event feed remains available and its last successful refresh time is retained. A warning icon on affected tabs indicates data may be stale; hover or focus the tab for details, and use Manage settings for source status and errors. Cached data is marked potentially stale when offline, after a failed refresh, or when its refresh interval expires. Browser connectivity indicators may not detect every network outage until a refresh fails.

Production builds use Angular's service worker and hashed assets. When an update is ready, a warning icon appears beside **Planner**; select it and confirm the reload to update. Unsaved dialog edits will be lost on reload, but saved planner data is preserved. `npm run build` embeds the package version and a unique build ID; use this command for releases. Service workers require HTTPS or localhost. Deploy the entire `dist/browser` output together, serve `ngsw.json` and the worker scripts without stale intermediary caching, and configure navigation fallback to `index.html`. The service worker's scope covers the whole site, though game data is cached separately. The bundled Google Material Icons font uses the Apache 2.0 license in `src/assets/LICENSE.material-icons.txt`.

Game section headings show the version from the event feed when available; these versions may become stale after a failed refresh. When ZZZ Beta is selected, headings instead show the selected Nanoka Beta dataset version, or just Beta while that version is unavailable.

Manual events can be created, edited, and deleted, with countdowns based on their saved dates. Events are ordered within each game as running (ending soonest), upcoming (starting soonest), then ended (most recently ended first). Enter and view times in the browser's local time zone; manual events are saved as UTC instants. During daylight-saving transitions, skipped local times are rejected and repeated times use the earlier occurrence. Existing saved events keep their instants when unchanged. The Events card's visibility button shows or hides ended automatic and manual events; this choice is saved in browser view preferences. Manual events, goals, weapons, and inventory are stored in the browser and included in planner exports. Seelie personal planner data is not imported. See [Seelie's privacy policy](https://zzz.seelie.me/policy).

Use **Add character** to select a character and set its current and target progression before saving a goal. Existing builds can be edited from their goal cards. Material cards show icons when available, total requirements and the characters that need each material; character amounts are before subtracting shared inventory. **Manage events** opens an event editor with a game selector; saved events appear on the planner with edit and delete controls. Both dialogs close after a successful save unless **Keep open** is checked. The planner game filter controls which events, goals, stamina, and material totals are shown and selects the initial game in the event editor. Unsaved event drafts are retained when switching games within the dialog, but discarded when it is closed.

Materials, Events, Goals and Weapons have separate views; events are grouped by game. Expand **Stamina** to manage stamina. Expand a character row to edit or remove it; weapon controls are always visible. Warning icons explain data problems on hover or keyboard focus. Materials show missing items by default; enable **Show completed materials** to view and edit owned quantities for completed items. Select a game heading to collapse or expand its materials. EXP item inputs remain visible even when not suggested, so their owned quantities can be entered. The character filter selects relevant materials, but the displayed totals and inventory still cover all visible goals and weapons. Material cards show their contributing characters, weapons and progression sections.

Character and combat skill levels start at 1. WuWa inherent skills and stat nodes use unlock checkboxes; Endfield talent, attribute and base-skill tracks show ranks, including innate rank 1 where applicable. Existing saved goals retain their stored positions and costs; newly added Endfield tracks default to no planned upgrades until edited.

Endfield outfitting costs are excluded: Endfield Assets lists 1,600 T-Creds for the first node, while [Endfield Talos Wiki](https://endfield.wiki.gg/wiki/Operator) lists 1,800. Outfitting can be required for later promotions, so totals may be incomplete. ZZZ additional abilities are team-conditional and cannot be leveled; WuWa outro and utility skills have no material upgrade track in the source.

The character editor groups Level, skills, and Weapon into separate sections, with current and target values side by side. Choose or replace a weapon in the Weapon section and edit its level there; shared weapon changes take effect for all attached characters when the build is saved. For complete character promotion tracks, changing the level updates the promotion stage, and at a cap the promoted state can be selected explicitly. Existing inconsistent level/promotion combinations must be corrected before saving. ZZZ core-skill levels are checked against agent level; other skill and node prerequisites are not yet fully verified and should be checked in-game. Promotion thresholds were checked against [ZZZ](https://zenlesstools.online/guides/zzz-ascension-planner), [WuWa](https://gamemarket.gg/news/wuthering-waves/wuthering-waves-resonator-ascension-guide-level-caps-materials), and [Endfield](https://gamerant.com/arknights-endfield-how-level-up-promote-operator-guide/) references; the ZZZ core-level thresholds were checked against [this guide](https://wikiwiki.jp/zenless/%E3%82%A8%E3%83%BC%E3%82%B8%E3%82%A7%E3%83%B3%E3%83%88%E8%82%B2%E6%88%90).

### Weapon planning

Use **Add weapon** to create an independent instance, or choose a saved instance or a new copy while editing a character. The picker shows same-game weapons, distinguishes unknown and mismatched compatibility, and does not block mismatches. A character can reference one instance; several characters can share it. Editing the shared instance affects all attachments. Detaching or removing a character keeps the weapon. Deleting a referenced weapon requires confirmation and detaches every character. Each saved instance, including unattached ones, contributes once to filtered totals; separate copies contribute separately. Character and weapon costs share inventory, with a breakdown for shared materials.

Weapon level and promotion costs are included only when complete source data is available. ZZZ weapon data follows the selected Live or Beta dataset. W-Engine totals follow Nanoka's displayed EXP and modification costs, with no separate leveling Denny charge; another guide claims leveling also consumes Dennies, so this assumption still needs in-game verification. WuWa 1- and 2-star weapons are capped at level 70; higher-rarity weapons are capped at 90. Missing or changed records are preserved with a warning and excluded from totals, without affecting character totals. Use **Refresh data** in Manage settings to retry the sources. Compatibility is unknown when type data is absent.

Weapon levels start at 0 for ZZZ and 1 for WuWa and Endfield. At promotion caps, select whether the current or target weapon has already been promoted; stages between levels are inferred. Starting partial EXP is assumed to be zero. Refinement, duplicates and weapon-as-EXP are excluded. EXP-item suggestions allocate existing items once across saved instances, then round the shortfall per instance. The displayed EXP and currency assume exact level costs; rounding, overfeeding and intermediate caps can increase actual costs.

The WuWa weapon EXP table is pinned to [WutheringData](https://github.com/Dimbreath/WutheringData/blob/4bd1594354e73542371415addd81f2b80f278d3a/ConfigDB/WeaponLevel.json); weapon details are live from Encore.moe. Endfield's level and tuning templates are live and must match the loaded character source revision. On 1 December 2026, [Autumntrace's](https://pity.gg/wuthering-waves/weapons/autumntrace) level 1–90 total was cross-checked at 2,289,200 EXP and 1,179,680 Shell Credits including ascensions. Endfield's level 1–20 cost of 8,890 EXP and 640 T-Creds and later level totals were checked against [Endfield Talos Wiki](https://endfield.wiki.gg/wiki/Weapon). Nanoka's B-rank first modification of 7,200 Dennies and two components matches [an independent reference](https://zenless-zone-zero.fandom.com/wiki/(Lunar)_Pleniluna). The [Ode of Resurrected Wings record](https://static.nanoka.cc/zzz/3.4.4+20539349/en/weapon/14158.json) supplies 600,000 EXP and 400,000 modification Dennies through level 60; Nanoka's weapon-page code adds EXP items and modifications but no additional leveling currency. These samples do not verify every weapon or source record. Weapon source rights, update cadence and completeness remain unverified; the previously denied terms-page check was not repeated.

ZZZ level EXP comes from Nanoka; WuWa level EXP uses the [RoleLevelConsume game-data table](https://github.com/Dimbreath/WutheringData/blob/master/ConfigDB/RoleLevelConsume.json), with 0.35 Shell Credits per EXP; Endfield level EXP and T-Creds come from Endfield Assets. The planner assumes zero partial EXP at the current level. EXP item cards show a suggested mix: existing items are allocated highest-tier first, then any shortfall is filled from the highest tier downward, rounding up the smallest tier. Endfield Combat Records cover levels 1–60; Cognitive Carriers cover 60–90 and cannot substitute for them. The plan rounds per character, but does not account for EXP lost at intermediate promotion caps; actual item and currency costs may be higher. Existing goals omit level costs until edited.

Use the settings button on the Stamina card to set each game's account level and maximum stamina. The ready estimate shows when stamina will reach that maximum. Empty maximum fields use the game default; Endfield's default follows its [Authority Level table](https://endfield.wiki.gg/wiki/Authority_Level), and Sanity regenerates once every 7 minutes and 12 seconds. A manual maximum overrides the calculated cap until cleared. Account levels and maximums are saved locally and included in planner exports.

Planner display components live in individual folders under `src/app/planner/components`; the character and event dialogs live under `src/app/planner/modals` and receive their opening data through Angular Material.

Source research on 19 November 2026:

- [Encore.moe API](https://api-v2.encore.moe/_docs/scalar) returns a WuWa character list including Lily from version 3.8, and character details include promotion and skill-tree data. The Yangyang first promotion and full skill/ascension currency total were checked against [an independent guide](https://gachaflex.com/wuwa/blog/yangyang-ascension-materials); not all characters or tracks have been independently verified. Its [terms](https://encore.moe/terms) state that data and availability can change without notice.
- [zzz-api](https://github.com/Syqhu/zzz-api) describes a version 3.0 character catalog, behind the then-current 3.3 release, and is not used. Nanoka's 3.4.4 dataset is used as beta: 3.4 was not yet released according to the [official special-program announcement](https://zenless.hoyoverse.com/en-us/news/167352?af_id=hub). Anby's first promotion and skill costs were checked against [an independent guide](https://www.oneesports.gg/zenless-zone-zero/all-anby-materials-promotion/), but not all characters or tracks have been independently verified.
- Endfield Assets provides English localization and character growth and item tables. All four promotion costs for Perlica and Si were checked against [Endfield Talos Wiki](https://endfield.wiki.gg/wiki/Operator/List); other characters have not been independently verified. The source's rights, update cadence and revision semantics remain unverified. The wiki is not used as a runtime dependency.

The application requests third-party game data and event feeds directly from the user's browser; the services can see the requester's IP address. Data belongs to the respective game owners and is provided by independent community sources. No API credentials are used; the WuWa level EXP table and EXP item conversion rates are bundled. Source availability, terms and freshness should be rechecked when updating an integration.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI README](https://github.com/angular/angular-cli/blob/master/README.md).

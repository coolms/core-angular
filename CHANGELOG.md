# Changelog

All notable changes to `@coolms/core-angular` are recorded here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

This file starts at the version named below, which is what the registry
currently serves. Earlier alphas are deliberately not reconstructed: entries are written
in the same commit as the work they describe, and inventing the ones that
predate this file would be a worse record than not having them.

## 2.0.0-alpha.17 - 2027-01-01

- **The context menu of the lists lives here**: `ContextMenuComponent` and `ContextMenuService`, with `EscCoordinatorService`,
  `KeyboardScopeService` and what says whether an item may be pressed (`capabilityStateOf`, `nodeAvailability`, `firstDisabling`,
  `cardinalityRefusal` and their types). They come from `@coolms/ui-angular` as they were, so that an editor can open the same
  menu and there is one of it.

## 2.0.0-alpha.16 - 2026-12-31

- **View settings belong to the person, not to the browser**: columns, widths and the page opened last. On a browser that two
  people use, the second one saw what the first had left, and it was saved to the second one's account. After a sign-out or a
  sign-in nothing is sent until the server has named the person; what waited is dropped when it is another.
- **The tools of an editor as tabs** (`cms-toolbar-tabs` with `cms-toolbar-tab`): a thin row of names and under it one row
  with the tools of the tab in use. The editor declares its tabs and what stands on them. A `contextual` tab comes and goes
  with what is selected, is marked by its colour, and leaves the tab in use where it is, unless it was itself the one chosen
  last. The tools can be hidden. On a phone the names stand at the bottom of the editor and the tools are drawn sideways.
- **A toolbar row lets its tools go in the order it is told** (`leaves`), the rare ones first, wherever they stand; without
  it they go from the end, as before. The "..." is as high as a tool, so a full row is no higher than another; in a row as
  narrow as a phone it keeps a finger's size. The room of a separator is no longer kept free before it, so a row holds a
  little more. A row that `scrolls` keeps them all. Needs the `@coolms/ui-client` that has `stayingEntries`.
- **The notice that the elevation ends stands above every open window** (`cms-elevation-ending-bar`), where it can be read and its
  "Extend" pressed. It lay under the window and its overlay before.

## 2.0.0-alpha.15 - 2026-12-27

- **One side panel for every editor** (`cms-side-panel` with `cmsSidePanelPicture`): the editor puts its page inside, says what
  stands in the panel (the styles of a text, the functions of a spreadsheet) and answers a press. Tiles, a list or icons only,
  by the switch at its top; a search; an edge to drag; a sheet under the page where there is no room beside it, as on a phone.
  `SidePanelKeeper` keeps for each person and editor how it was left.
- **The tools of a toolbar row look alike in every editor** (`cms-tool`, `cms-tool--words`, `cms-tool-field`,
  `cms-tool-colour`): a flat button without a frame, a pressed one by its `aria-pressed` or `aria-expanded`, fields and colours
  of the same height, and a finger's size in a narrow row and in the "..." menu. The editor puts the class on; `cms-toolbar-row`
  draws it. The row's own styles are not scoped to it any more, under the same names.

## 2.0.0-alpha.14 - 2026-12-26

- **The toolbar row and the bottom bar every editor draws** (`cms-toolbar-row` with `cmsToolbarEntry`, `cms-editor-statusbar`)
  and the places a floating element opens at (`FLOATING_BELOW_THEN_ABOVE`, `FLOATING_BELOW_THEN_ABOVE_END`) come here from
  `@coolms/ui-angular`, which passes them on: that kit uses the text editor in its forms, so the editor cannot take them from it.
  `@angular/cdk` is a peer now.
- **A menu entry that opens in a new tab opens only where a link may lead**: `http`, `https`, `mailto`, `tel`, or an
  address with no scheme, by the rule every client shares (`linkMayLead`). `@coolms/ui-client` is a peer now.

- **The auth interceptor adds the access token to this API's requests only**: those to the page's own origin, or
  to the origin of the manifest's `apiBase`. Any other request goes out as its caller made it, and its 401
  neither refreshes nor ends the session.

- **The bar that says an elevation ends has the warning colour also without a theme**: `#fffbeb`, the value of
  `--cms-warning-light` itself. It was `#fff4e5`.

## 2.0.0-alpha.13 - 2026-12-19

- **One rule for every elevated window when the elevation ends** (`ElevatedWindows`): a window holding no changes closes;
  one holding changes stays with them, and its Save reads "Elevate and save" (`saveLabel`), the refused save being
  prompted for and sent again as before. `cms-elevation-ending-bar` shows the last minute ("Elevation ends in 0:59")
  with Extend, which asks for elevation again in place.

- **A link leads on after the sign-in**: somebody not signed in, or whose sign-in ended, who opens an address of the
  console is asked to sign in and then taken to that address, its query and how a file is open included. Only a path of
  the console's own is followed.

- **A page opened in an elevated session is not loaded twice**: the first answer that says so is `observed`, not
  `granted`, after which the admin makes the page anew.

## 2.0.0-alpha.12 - 2026-12-14

- **A layout action can be a split button** (`LayoutHeaderAction.split`, `entries`): the action on its face and its
  further actions behind the arrow, each with its own conditions. Without `split`, an action with entries is a menu
  button.

## 2.0.0-alpha.11 - 2026-12-14

### Added

- A form action's menu, as the server renders it: `FormAction.menu` (absent when none), a list of
  `FormActionMenuItem` (`id`, `label`), only the further actions the person may run. A kit draws an action with a menu
  as a split button.
- The Dual Listbox field: `FieldType` gains `'dualListbox'` and `DataSourceWidget` gains `'dual-listbox'`, for a field
  that chooses many values from its data source in two lists.

## 2.0.0-alpha.10 - 2026-12-05

### Added

- A grid's column layout kept as shares of its width: `UserPreferencesService.setColumnFractions(gridId, fractions)`
  stores each column's share of the grid's width (`columnFractions`, the visible columns' shares summing to 1), so
  another window size keeps the proportions. It replaces the older pixel widths (`columnWidths`, sent empty, as a reset
  does); a reset clears the shares too.

### Fixed

- A preference change survives a reload within the send delay: each entry carries when it changed, kept locally and
  sent with the change. Pending changes also go when the page is hidden or left (fetch with keepalive and the sign-in
  token). On load, an entry changed here after the server's copy keeps its local value and is sent; otherwise the
  server's value wins.
- A change made while a retry waits no longer replaces the change times already pending, and a failed send puts its
  times back with its entries.

### Security

- cross-spawn 7.1.2 in the lockfile (a development dependency), clearing a new critical advisory.
- minimatch 11.0.10 in the lockfile (a development dependency), clearing a new low advisory.

## 2.0.0-alpha.9 - 2026-11-30

### Added

- `FloatingMenus`: one floating menu open in the whole app at a time. A floating element (a dropdown, a picker's
  results, a menu) claims it while open, and opening another closes it without moving the focus. `track(open, close)`
  follows an open state from an injection context and releases on destroy; `claim(close)` and `release(close)` serve
  code without one.

### Changed

- The elevation state's ended reasons include `factor_reset`: the person's second factor was reset on the server, which ends every live elevation they hold (`ElevationEndedReason`).
- `NaviGraphService` runs the shared condition cases (design tokens' `contract/conditions.json` at v0.28.0, pinned beside its spec with its origin): every case through the evaluator, unchanged. The `cn` operator (a list holding the value, strictly equal, never a substring); an `and` or `or` whose value is not a list never holds, as an unknown operator does not.

## 2.0.0-alpha.8 - 2026-11-21

### Added

- `IdentityApiClient.getDeclaredSettings(host?)`: the person's settings as declared, each key with the value in force and
  the person's own (null when they set none), so a reader can tell a chosen value from the installation's.

## 2.0.0-alpha.7 - 2026-11-17

### Changed

- **A failure says the server's words only when the server declared the problem.** `ErrorHandlerService.humanize()`
  now follows the components contract's rule: a problem with a declared type (anything but `about:blank` or a
  framework's own `/errors/5NN`) says its `detail` as given, whatever the status, or "Not available right now" when it
  gives none; a validation refusal (422 with `violations`) says its first field message; anything else, an undeclared
  problem, a network failure or a thrown error, says "Something went wrong. Try again." It no longer words a status
  ("Resource not found.", "Session expired. Please sign in again." and the others are gone) and no longer reads
  `hydra:description` or `message`. A caller that showed those sentences now shows the server's or the generic one.
- **Interface preferences are saved one entry at a time.** `UserPreferencesService` sends each changed entry with all
  of its fields, as the server now keeps them, and reads the server's 422 (`/errors/identity/preferences-refused`)
  for an entry it cannot store. A save that failed for any other reason (offline, a 5xx, a timeout) is sent again,
  instead of waiting for the next change.

- **Only a refusal of entry signs out.** The server answers a token sent to the other interface with 403
  `/errors/identity/wrong-interface` (`WRONG_INTERFACE`), and keeps `/errors/identity/audience-not-granted` for an
  account that may no longer enter. `ConsoleAccessService` read every 403 on the admin manifest as a refusal, and the
  guard signed the person out; now only `audience-not-granted` is `refused` (`audience-required` still asks for a new
  sign-in), and a token for the other interface, or any other 403, is no answer: not kept, nobody signed out. The
  start-up session check (`AppInitService`) no longer refreshes and ends a session on such a 403 either:
  `sessionEndsOn(error)` says which refusals may. An older server's bare 403 at the legacy manifest address is no
  longer a refusal.

- **The theme and the accent are read from the person's `appearance` settings.** `ThemeService` reads
  `appearance.theme` and `appearance.accentColor` from `GET /auth/me/settings`, the section the server declares for
  them; it no longer reads them from `preferences`.
- **One settings read for the callers that ask together.** `IdentityApiClient.getSettings()` shares a read in flight with every caller that asks meanwhile: the services reading their own section of the person's settings at start-up (calendar, calls) made one request each. A call after the read has answered reads again, and a failed read is not kept.
- **`cms-loader` turns the state component's spinner** (design-tokens' `--cms-spinner-*`, each with its value as the
  fallback) in place of the drawn exclamation mark, so every wait shows the one spinner `cms-state` turns. Its inputs
  (`label`, `inline`, `overlay`) and `--cms-loader-size` are unchanged; under reduced motion it breathes. A spec now
  covers it.

- **A person's refused write opens the elevation prompt, and is sent again
  once they elevate.** A write refused for want of elevation (a stamped 403)
  holds the request and opens the prompt above whatever the person is in. An
  edit dialog stays open beneath it, with its input. On a grant, the write is
  sent once more and the caller receives that answer. If the session is
  already elevated, it is sent once more without asking. A decline tells
  `ELEVATION_NOTICE`, naming the action, and hands back the 403. The repeat
  passes no prompt a second time. Reads and background requests still open
  nothing.

### Added

- **The shared rule for a failure's words**, exported from `errors/problem-words`: `refusalWords(error)`,
  `declaredProblemOf`, `declaredTypeOf`, `problemOf`, `isRefusal`, `sentenceOf`, and the two sentences
  `SOMETHING_WENT_WRONG` and `NOT_AVAILABLE`, so a host reads the rule from one place. The elevation service names the
  refusal types a prompt acts on: `ELEVATION_CODE_REQUIRED_TYPE` and `ELEVATION_RETRY_TYPES`.
- **`ApiManifest.modules`**: the modules' own blocks of the manifest, by module name, each a record the client reads
  by the keys it knows; `{}` when no module has a block.
- **A sign-in can name its application's audience.** `AUTH_AUDIENCE` (default `null`) is the application a sign-in is
  for, typed `AuthAudience` (`'admin' | 'workspace'`); when provided, `IdentityApiClient.login()` sends it as
  `audience`. The admin reads the two refusals of entry by audience, `/errors/identity/audience-not-granted` and
  `/errors/identity/audience-required`.
- **The identity manifest names the signed-in sessions' addresses.**
  `sessionsUrl` lists the live sign-ins; `sessionUrl` (`{sessionId}`) ends
  one; `userSessionsUrl` (`{id}`) ends every sign-in of one account. All
  three are optional: a server that does not send them has no sessions page.

### Fixed

- **The store needs no `'unsafe-eval'`.** `provideConsole` sets up NGXS with `strictContentSecurityPolicy`, so a
  selector's path is read with its plain getter, not one built with `new Function`.

## 2.0.0-alpha.6 - 2026-10-22

### Changed

- **Breaking: `engines.node` names exactly the Node lines CI runs.** It moves from
  `^22.22.3 || ^24.15.0 || >=26` to `^22.22.3 || ^24.15.0 || ^26.0.0`: Node 27
  and later are not declared until CI runs them. Within each line the floor is
  the highest one any package in the lockfile declares. CI checks both, from
  the matrix and the lockfile. The published code does not change.

### Added

- **`ELEVATION_ACTION`, `ElevationService.canPrompt` and `apiBase`.** A caller
  can name a write in the person's words ("Saving the menu entry") for the
  elevation prompt and notice. `ElevationPromptRequest.action` and the notice's
  optional second argument carry it. Without it, the action is the method's
  verb and the resource the URL names ("Saving navi nodes").

- **Navigation nodes carry the server's access state.** `NaviGraphNodeFlat.access`
  is `'allowed'` or `'elevate'`. `'elevate'` marks a node that a member of admin
  can open once the session is elevated; the admin shows it with a lock instead
  of hiding it. A server that does not send the field is read as `'allowed'`
  (`naviAccessOf`), so nothing changes against it.
- `NaviGraphService.loadAdminNav(url, { fresh: true })` asks the server again
  instead of answering from the per-URL cache: the answer differs before and
  after a grant, so a change of elevation must re-ask.
- **`ElevationState.mayElevate`** and `ElevationService.mayElevate()`: whether
  this account may elevate at all, as the server answered it. Absent reads as
  false.

## 2.0.0-alpha.5 - 2026-10-09

### Changed

- **The elevation prompt opens only when a person asks for it.** A 403 that
  the server stamps `X-Elevation-Required` no longer opens the prompt by
  itself. `elevationInterceptor` now:
  - leaves a refused read (`GET`, `HEAD`, `OPTIONS`: a page loading, a poll)
    to its caller, which shows its own state;
  - leaves a refused background request alone (see `BACKGROUND_REQUEST`);
  - tells `ELEVATION_NOTICE` when a write a person made is refused, and hands
    the 403 back at once. The application shows the refusal with an Elevate
    button, and only that click opens the prompt (`ElevationService.offerFor`).
    The refused action is not repeated by itself.
- `ErrorHandlerService.humanize()` says "This needs an elevated session." for
  a stamped refusal, and "You don't have access to this." in place of the
  framework's bare "Access Denied." for any other 403. A sentence the server
  wrote for the refused action is kept.
- `ConfigService` no longer caches a failed read, so a page that was refused
  reads again after the person elevates.
- **The console opens for an account the server grants it to.** Once the
  session is settled, the auth guard asks for the admin's endpoint map: a 200
  merges it into the app config, and a 403 signs this sign-in out (on the
  server too) and returns to the sign-in page, which says the account has no
  access to the console. A failure to ask is not an answer: the console opens,
  and each of its requests is still decided by the server.
  - The map is read at `/api/v1/admin/manifest`, and at the older
    `/api/v1/console/manifest` only when the server answers 404 there.
  - An answer is kept only for the sign-in that asked. Nothing is asked while
    nobody is signed in.
  - A module route waits for the map when someone is signed in.
  - The realtime connection opens after this check, and a refused sign-in
    opens none.
- The sign-in page shows its answer (a wrong password, or the console's
  refusal) as soon as it arrives, without waiting for the person to type.

### Added

- `BACKGROUND_REQUEST`: an `HttpContextToken` marking a request no person
  made. The realtime connection and subscription tokens and the preferences
  sync carry it.
- `ELEVATION_NOTICE` and `ElevationNoticePort`: how an application is told
  that a person's write was refused for want of elevation.
- `isElevationRefusal(err)`: the one test for a stamped 403.
- `ConsoleAccessService` in the public API.

## 2.0.0-alpha.4 - 2026-09-27

### Changed

- `ElevationService`: an elevation whose `expiresAt` is already past is
  reported as expired **when its state is read** -- `state()` and
  `elevated()` are plain accessors that compare against the clock and demote
  the stored state on the spot -- rather than when a timer fires. A timer only
  reschedules the announcement; the read does the work, which is what a
  suspended tab, a moved clock or a missed tick could never defeat. The
  service also reconciles on `visibilitychange` and `focus`, coalesced to one
  refresh per two seconds.

### Added

- `ElevationService` and the rest of the elevation client in the public API:
  `elevationInterceptor`, `BYPASS_ELEVATION`, `ELEVATION_REQUIRED_HEADER`,
  `ELEVATION_PROMPT` and the three `ELEVATION_WARNING_*` reasons. 2.0.0-alpha.3
  did not export them, so a package importing `ElevationService` from the
  published build failed to compile (TS2305) -- the reason this release was cut.
  Measured on the bundles: 30 runtime exports in alpha.3, 51 here, none removed.
- `console@1`, the administration host contract (the platform rule: hosts implement contracts, modules offer entries):
  `ConsoleEntry` and the six lists a module contributes as data (`routes`,
  `bindings`, `topbar`, `overlays`, `panels`, `states`, `providers`),
  `consoleEntry()` for an entry file that exports one object and runs nothing,
  `assembleConsole()` which refuses a range this contract does not meet and
  every collision (a path, a binding name, a top-bar id, a port claimed by two
  modules) by name, and the host side a theme calls: `consoleChildren()` (one
  lazy child per mount, `canMatch` from the manifest), `provideConsole()` (the
  store with the host's and the modules' states, the registry bindings as an
  initializer, every provision), `ConsoleActivation` (what the backend's
  `ui.modules` says is installed: the tiles, overlays and panels to render,
  and the modules named but missing from the build), and `ConsolePanelHost`,
  the port a dock panel talks back through. `ApiManifest.ui` mirrors the
  backend's section. The mount's `canMatch` answers once `AppInitService`
  signals ready: the router recognises a pasted module URL while the
  initializer is still fetching the manifest, and a synchronous read there
  sent every cold deep link to the dashboard.
- Declares `bugs` so a page imported from this package, and the catalogue,
  know where a correction is filed. The registry filled the gap from GitHub when
  the manifest was silent; the declared field is the one that holds on any
  registry.

**`DocumentApiManifest` gained `spacesAvailableUrl` and `spaceEnablementUrl`.**
Optional, mirroring the backend manifest DTO. They let the Documents space
accordion offer an *Add space* control instead of only ever losing entries when
a site is not enabled for documents.

Both optional, so a client built against an older backend simply hides the
control rather than showing one that cannot work.

### Fixed

- The README named a package that does not exist (`@coolms/admin-ui-angular`),
  said the package installs no toolchain of its own (it does, from its lockfile,
  outside the workspace), said it was built against Angular 19 (it is built with
  22 and peers on ^22), listed `@angular/cdk` as a peer (it is not one), and said
  `latest` waits for a stable release (npm points it at the newest alpha).

## 2.0.0-alpha.3 -- 2026-09-03

**A pre-release, carrying no compatibility promise.** Published under the
`alpha` dist-tag.

The client runtime the other CoolMS Angular packages sit on: session and token
refresh with a single-flight coordinator, the boot manifest and application
config state, theme and user preferences, the error handler, the HTTP
interceptors, and the wire types the CoolMS API emits.

It is the bottom of the layer graph -- it has no `@coolms` peers of its own, and
no runtime dependencies at all. Angular, NGXS and RxJS are peers.

### Fixed

- The Status section told readers the package was not published to npm, which
  it served from its own npm page. It now states what does not change when a
  version is tagged.

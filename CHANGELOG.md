# Changelog

## 2.0.1

### Fixed

- Fixed **Save Draft as Template** failing with `prompt() is not supported` in Firebot, including configurations imported from older versions. Template naming, renaming, removal and confirmations now use Firebot's own dialogs.
- Cancelling a dialog leaves settings and records intact. Delayed responses after switching boxes or closing an editor are ignored.

## 2.0.0

### Custom fonts

- Choose **Custom Font…** to use Firebot's font picker for imported or system fonts in Create, Manager, the Loot Boxes page, and templates. The six bundled fonts and Montserrat default remain available.
- Custom fonts get up to two seconds to load before the reveal animation starts. Failed or slow loads use bundled Montserrat for that reveal without changing the saved selection.
- Keep custom-font selections in shared templates; font files are managed separately through Firebot. Bundled fonts no longer override a custom font with the same name.

### Highlights

- **Manage boxes inside Firebot:** Open **Loot Boxes** in the firebot sidebar to create boxes, edit rewards and stock, configure appearance, and open a box.
- **Reusable templates:** Save setups to a profile library, preview them, and copy them into new boxes, existing boxes, or Create effects.
- **Shareable files:** Export and import templates with their local reward images, with preview and conflict choices before importing.

### Management UI and templates

- Added a top box selector, **Inventory** and **Configuration** tabs, quick Open controls, and reset/removal actions under **More**.
- Share settings and reward fields with the effect editors, preserving the existing field groupings. Hidden sections load only when opened, and large inventories and libraries use paged searches.
- Remember the selected box per profile and retain configuration and reward drafts during refreshes and navigation. Conflicting saves keep the draft and ask you to reload stored values.
- UI Open uses the existing Manager draw and reveal path. Creating, saving, or importing never opens a box or resets its recorded wins.
- Added a template library with create, edit, duplicate, rename, delete, preview, and one-time **Load Template** copies in the Create effect.
- Applying a template adds or updates matching reward IDs and keeps other rewards. Existing box identity, overlay instance, and recorded wins remain intact.
- Added **Export Selected**, **Export Library**, and **Import Files**, with **Keep Both**, **Replace**, or **Skip** choices. Local images travel with files, URL images remain URLs.
- Kept existing reward-array JSON imports, with a preview on the management page. Templates contain configuration only and do not include remaining stock or draw history.

### Native plugin conversion

- Target Firebot 5.67+ using the stable native plugin SDK, declarative registration, supported resource tokens, plugin routes, and scoped storage.
- Import the complete current-profile legacy database before registering effects, preserving its original file and a raw backup. Existing plugin data takes precedence, malformed data prevents loading.
- Serialize inventory mutations and atomically replace the complete JSON database. Remove reliance on Firebot's internal database modules and injected script-directory globals.
- Drain accepted work, cancel script-owned acknowledgement waits, remove reveals, and clear transient selections on unload. Prevent duplicate enabled native copies.
- Replace webpack and obsolete dependencies with tsdown and current TypeScript/Jest tooling. Correct package display/version metadata and add CI, checksum/community-manifest generation, and a manual draft-release workflow.

### Inventory and draw correctness

- Prevent a malformed Edit Loot Box action from falling through into Remove Item.
- Allocate reward identities against the complete import, reject duplicate explicit IDs and ambiguous legacy matches before writing.
- Make Add create a distinct reward without overwriting an existing reward's history.
- Preserve recorded wins when changing caps, importing configuration, or renaming rewards. Explicit Reset retains its existing counter-reset behavior.
- Keep configuration and stock updates under concurrent operations, and retain each draw's own counters in events, outputs, and reveals.
- Commit before executing Firebot event effects, allowing those effects to reenter the Manager without holding the mutation lock.
- Give pending draws single-use identities so Create invoked from an Opened event cannot cause a second reveal. Expire pending selections after five minutes and invalidate stale unclaimed selections after relevant edits/removal/reset.
- Preserve shuffle-bag progress during cosmetic edits, rebuild only when inventory eligibility or weights change. Preserve all three draw algorithms and guard numeric overflow.
- Fail invalid file/variable imports before persistence. Validate stock counts and weights consistently, after Firebot resolves variables, and only for fields relevant to the action.

### Editors and presentation

- Preserve saved Manager action values when reopening, including explicit false, zero, blank, and unlimited-stock values. Database reads only prefill unset, untouched fields.
- Ignore stale/superseded form responses and cancel pending requests when editors close. Use correlated requests and the released Firebot communicator's async listener contract.
- Keep the existing compact editor layout and show errors conditionally rather than substituting empty data.
- Share isolated reveal rendering between effects, use explicit overlay-instance routing, and remove hardcoded ports.
- Render the committed backend winner, remove browser-side prize selection. Presentation failures do not silently reroll or refund a prize.
- Correct the Item Won description to match its existing selection-time emission, the event has not been moved.

### Verification

- Add inventory, migration, lifecycle, presentation, release-artifact, and reentrant-event regression tests.
- Add production-bundle browser checks for both Angular editors, saved values, delayed responses, registered overlay-event dispatch, simultaneous same-document reveals, visible reward popups, scoped styles, local images, embedded fonts, and cleanup.
- Live Firebot/OBS acceptance remains a separate manual check. No live installation, publishing, or catalog submission is performed by these changes.

### Fixed

- Added 50-item pages and searches to the Manager's inventory snapshot and reward selectors. Browsing keeps the configured reward and saved action values intact, including selections outside the current page.
- Avoid unnecessary full-inventory reads when Create already has reward IDs, and reduce work when resolving older reward definitions.
- Fixed the main loot box effect reporting failure after successfully creating or updating a box without a pending selection.
- Fixed the main loot box effect continuing after a failed database sync.
- Corrected creation and opening instructions to reflect that the Manager's Open action selects and displays the reward.

## 1.1.0

### Added

- Added display toggles for the built-in loot box visuals:
  - show or hide the gift box
  - show or hide the reward popup/card shell
  - show or hide the won-item content
- Added expanded popup color controls for background, border, glow, and shine.
- Added expanded gift box color controls for body, lid, border, band, icon, and shine.
- Added draw modes:
  - Random
  - Shuffle Bag
  - Anti-Streak
- Added persistent draw state for shuffle bag and anti-streak tracking.
- Added `exitDurationMs` as an explicit exit fade timing setting.
- Added subtitle support to the last loot box selection variable.
- Added `fulltitle` and `full_title` support to the last loot box selection variable, returning item label and subtitle joined with a space.
- Added manager edit/manual controls for the new display, color, timing, and draw mode settings.

### Changed

- Changed overlay lifetime handling so total overlay length is calculated automatically from build-up time, reward hold time, and exit fade time.
- Changed random selection to use cryptographically-backed randomness for weighted draws.
- Updated the overlay renderer so hidden visual pieces are skipped instead of animated invisibly.
- Updated the main loot box effect editor into lazy-rendered accordion sections.
- Updated list item editing in the main loot box effect so item rows are collapsed by default and multiple rows can be expanded at once.
- Updated default popup and gift box colors to preserve the previous visual appearance while exposing the new individual controls.
- Updated README documentation for draw modes, display toggles, color controls, timing behavior, and loot box variables.

### Fixed

- Fixed manager edit saving for `subtitleColor`.
- Fixed manager manual color updates so they save the selected setting key instead of always writing `fontFamily`.
- Fixed manual setting validation to include `subtitleColor`.
- Fixed manager draw mode UI loading by making draw mode normalization available inside the renderer-side options controller.
- Fixed all-hidden visual mode so the selected item is still returned immediately and effect outputs do not hang.
- Improved ARIA state metadata for the main effect editor accordion and collapsed item rows.

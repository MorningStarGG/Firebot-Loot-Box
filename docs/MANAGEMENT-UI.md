# Loot Box management and templates

Open **Extensions > Loot Boxes**. After adding or updating the plugin UI, reload Firebot's main window, refresh the OBS browser source to update the reveal renderer.

## Boxes, settings, and rewards

The selector at the top remembers your last box in the current profile. **New Loot Box** opens an unsaved draft with the normal visual defaults and an empty inventory. Empty boxes can be saved and filled later. **Create Loot Box** and **Save Configuration** save settings without drawing or replaying a prize.

**Inventory** provides search, paging, reward editing, and stock adjustments. New-box rewards stay in the draft until creation. For an existing box, each reward action saves immediately. Blank Max Wins means unlimited, zero means unavailable. Adjusting finite stock changes its limit while keeping recorded wins. Lowering Max Wins below existing wins leaves the wins unchanged and remaining stock at zero.

**Configuration** uses the same Basic, Style, and Overlay fields as the Create effect. Refresh and navigation keep configuration and reward drafts. **Reload Stored Configuration** deliberately discards that configuration draft. A conflicting edit elsewhere prevents a stale save, ordinary draws do not overwrite drafts or prevent unrelated configuration saves.

**Open Loot Box** is a real draw using the Manager's existing events and reveal. It consumes stock even if the overlay is unavailable. Firebot remains responsible for queues and scheduling. No preview draw, internal reveal queue, or iframe is added.

**Reset Wins & Stock** clears reward wins and recent selection state while retaining cumulative Total Opens. **Remove Loot Box** asks for the exact box ID in Firebot's text-entry dialog before removing the stored box and rewards. Cancel, closing the dialog, or pressing Escape leaves the box intact. The page reports per-reward wins and last-selection information, it does not invent a full winner-history log.

Saved Create effects keep their own configuration. Running one can reapply those settings and reward imports, page changes do not rewrite saved effects. File and variable source modes remain available in effects, where Firebot supplies their execution context. The page edits concrete stored settings and rewards.

The Manager effect editor also uses 50-item pages for its Inventory Snapshot and reward selectors. Each has its own search and page controls. Searches cover the whole stored inventory, the configured reward remains available in the selector even when outside the results. Duplicate names are distinguished by reward ID, and a missing configured reward is reported without silently selecting a replacement. Saved edit values remain separate from the current inventory values.

## Reusable templates

**Save Draft as Template** includes your settings draft and rewards. The Templates library supports creation, editing, duplication, renaming, deletion, and previews.

Saving a draft or renaming a template opens Firebot's native text-entry dialog. Names must be nonblank and at most 200 characters; leading and trailing spaces are trimmed when saved. This also works for boxes imported from previous versions. Confirmations use Firebot's dialogs throughout the page and Create editor. Switching boxes or closing an editor while a dialog is pending prevents its delayed response from applying to a different selection.

- **Preview for New Box** fills a new configuration draft after **Apply to Draft**. Choose a box ID and save when ready.
- **Preview for Selected Box** shows the incoming settings and reward additions/updates. Applying fills a draft, saving asks for confirmation. Existing title, ID, overlay instance, wins, total opens, and rewards absent from the template stay intact.
- Reward matching uses IDs. Templates change configured Max Wins, not recorded wins. A reduced limit can therefore leave an existing reward with zero remaining stock.
- **Load Template** in the Create effect copies settings and rewards once into list mode. It keeps the effect's box ID, display name, and overlay instance. Later library edits or deletion do not alter saved copies.

Templates do not contain recorded wins, remaining stock, timestamps, recent-draw state, pending reveals, resource tokens, or overlay-instance assignments. Loading one never creates or opens a box automatically.

## Importing and sharing

**Export Selected** supports selection across library pages. **Export Library** exports all templates, up to the per-file limit. **Import Files** previews each entry and offers **Keep Both**, **Replace** an explicitly selected library template, or **Skip**. Confirming changes only the library. Search/page the library to find replacement targets if necessary.

The JSON format is `msgg:lootbox-templates`, version 1. It is distinct from the existing reward-array format accepted by **Inventory > Import Rewards** and by Create effects. Reward-array imports also preview before filling a draft, they add/update matching rewards and keep omitted rewards.

Local images are copied into managed storage when saving templates. Export embeds their bytes, sharing identical assets between rewards. Import checks the assets and stores them locally instead of reading paths supplied by the imported file. Image URLs remain URLs. Supported embedded formats are PNG, JPEG, GIF, WebP, BMP, AVIF, and SVG.

Limits are 500 templates per file, 50 MiB per JSON file, and 20 MiB per embedded image. Use Export Selected to split larger libraries. Missing images and invalid files fail visibly, without partially updating the library.

## Storage and verification

For a live Firebot check, select an existing/imported box and use **Configuration > Save Draft as Template**. Verify the prefilled name, reject a blank name, save a valid name, and check that the resulting template includes the settings draft and stored rewards. Repeat with Cancel, Escape, and the close button; none should create a template. In the library, rename a template and cancel a deletion. For a disposable test box, check that removal rejects an incorrect ID and accepts the exact ID. Loading a template into a Create effect should also use Firebot's confirmation dialog.

The optional `templates` section lives alongside boxes in the scoped `lootbox.db`. Selection preferences use `lootbox-ui.json`, managed images live in `template-assets`. Include the whole plugin storage directory when backing up. Deleting a library entry retains its images because stored boxes and saved effects can still refer to them.

The inventory service caches committed state. Page Refresh reads that state and does not reload manual database-file edits. Disable/reload the plugin around manual file changes. Existing database records and unknown root fields are retained when adding the library.

Automated checks cover configuration/reward conflicts, concurrent draws, stock preservation, template portability, file validation, and atomic failures. Browser checks exercise the production bundle with Firebot 5.67's UI loader and controls, native page actions, shared editors, real file-input handling, downloads, draft retention, and subscription cleanup. Existing overlay checks cover same-document simultaneous reveals, explicit instances, embedded fonts, and resource images. Live Firebot/OBS acceptance remains separate.

Synthetic bounds checks use a 1,000-reward stored inventory and a 5,000-reward effect draft. Table requests return at most 100 rows, and the shared reward editor mounts 50 summaries per page. The browser scenario reopens the selected box with four requests. These check loading bounds rather than claiming live Firebot or OBS frame-rate improvements.

Manager browser checks use 1,505 rewards, verify 50 snapshot rows and a bounded selector, exercise real page/selection clicks, and cover off-page targets, duplicate labels, empty results, delayed searches, and saved manual edits. Page controls are clicked through Angular's actual child scopes, including More, Cancel, and Clear Selection.

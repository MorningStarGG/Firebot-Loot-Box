# Native plugin migration and acceptance

Version 1.2.0 targets Firebot 5.67.0+ using the stable native SDK. The entry point follows the [official plugin template](https://github.com/crowbartools/firebot-plugin-template). Effects, variables, event identifiers, Manager outputs, and existing lowercase/hyphen IDs remain compatible.

## Installation and data

Disable the old startup script or legacy plugin entry before enabling this build. The native duplicate guard prevents a second native copy from registering over it, it cannot stop a separately enabled old script. Update the same installed Plugin Manager entry on later upgrades to retain Firebot's installed storage identifier.

When `<profile>/script-data/<installed-plugin-id>/lootbox.db` does not exist, preflight imports the entire current-profile `<profile>/db/lootbox.db`. It retains a hash-named raw backup beside the new database and leaves the source untouched. Unknown root properties, items, counts, settings, timestamps, and draw state are preserved. The checkout's root `lootbox.db` and `commands.json` are not migration sources and are not bundled.

An existing native database always wins. Malformed JSON, invalid record structure, invalid counts/weights, and unsupported schemas prevent registration, they are never treated as an empty inventory. New writes replace the complete database atomically through a staging file. No host database module or separately installed runtime package is required.

Legacy win history already erased by previous code cannot be reconstructed. The migration preserves the data actually stored. Explicit Reset still resets item wins and recent draw state, ordinary cap/configuration edits preserve recorded wins. A win count above a newly lowered cap is valid and yields zero remaining stock.

For rollback, keep both databases. Disabling the native plugin and re-enabling the old script uses the original legacy snapshot, native changes are not copied back automatically. Keep the raw backup when investigating damaged data.

## Management page and templates

Reload Firebot's main window after adding or updating the UI, then open **Extensions > Loot Boxes**. Existing boxes appear without re-running Create. The page and effects share the same inventory service, page saves do not open boxes or reset wins. Saved effects retain their own reusable settings.

The template library is an optional section of `lootbox.db`. Selection preferences are stored in `lootbox-ui.json`, and captured local images are stored in `template-assets`. Back up the entire installed plugin directory. Database state is cached after loading, disable/reload the plugin around manual file edits. See [management and sharing](MANAGEMENT-UI.md) for templates, imports, stock rules, and draft behavior.

## Behavior and bug fixes

- Each Manager action validates and dispatches independently, preventing Edit Loot Box from falling through into Remove Item.
- Reward allocation checks the entire incoming batch. Explicit IDs are authoritative, conflicting normalized IDs and ambiguous legacy label/value matches reject the operation before writing. Legacy editor rows resolve existing IDs so subsequent label/value edits retain identity. Add creates a distinct entry rather than resetting a matching reward.
- All inventory mutations are serialized, including configuration, draws, stock edits, resets, and removals. Persistence completes before event effects execute, the mutation lock is released before those effects run. Each invocation retains its own immutable winner and counters.
- Manager Open retains its existing return behavior after draw/event work and overlay dispatch. Firebot owns queueing/scheduling. This build adds no internal animation queue or wait setting.
- Create succeeds without a pending draw. The legacy pending-reveal path is retained, but each draw can be claimed for presentation only once. Draw metadata includes an additive `drawId` for exact selection when Create is invoked from a prize event. Pending selections expire after five minutes and are transient across reloads, relevant edits, removal, and reset invalidate unclaimed selections.
- The legacy Create acknowledgement wait still ends at reveal, not at the end of the fade. Its private plugin route accepts only active UUID/generation acknowledgements, it cannot choose a winner or mutate stock. The wait is bounded by reveal delay plus ten seconds and is released on abort/unload.
- Cosmetic edits retain shuffle tickets. Random, Shuffle Bag, and Anti-Streak retain their existing selection rules. No renderer fallback selects or accounts for prizes.
- Saved Manager action values take precedence over database prefills, including false, zero, blank strings, and unlimited stock. Unset draft values can initialize from the selected box only while untouched. Old/superseded responses cannot populate a new selection. Requests time out and are disposed when editors close.
- Each reveal renders in a separate container inside Firebot's existing overlay document. A shadow root scopes its styles without creating a child document. The shared renderer and bundled fonts load with the overlay, drawing does not create an iframe, wait for a document load/visibility event, or pass data between windows. Native instance routing, literal prize text, per-reveal timer cleanup, and duplicate-packet protection remain in place.
- The Item Won description now states its existing selection-time behavior, the event was not moved to a different stage.

## Automated verification

Run `npm run typecheck`, `npm test -- --runInBand`, and `npm run test:browser`. Tests build and load the production artifact through a native API host fixture that rejects unexpected runtime externals. Unit/integration coverage includes the audited regressions, finite stock under concurrency, event reentry, failed writes, all draw modes, pending claims, migration failures, restart, duplicate copies, unload in flight, acknowledgement timeout/abort, and release checksum agreement.

Browser checks use Angular 1.8.3 and pinned Firebot 5.67 input/communicator/overlay-event fixtures, evaluate serialized production callbacks, and compile both editors. They load the production renderer dependency and dispatch through both registered overlay event names. Checks cover saved action values, user edits during delayed reads, stale selections, action forms, variable inputs, request disposal, simultaneous same-document reveals, actual popup visibility, style isolation from other overlay elements, literal prize text, local images, all six font families, duplicate packets, targeted removal, video-wrapper cleanup, automatic disposal, and refresh. These browser checks do not substitute for live OBS acceptance.

The existing checkout database schema was also imported successfully into an isolated temporary profile with zero overlay messages and zero award events. No live Firebot/OBS installation or external account was used.

## Manual acceptance before release

1. Back up the Firebot profile, disable the old script, and install/update the native file through Plugin Manager.
2. Open and save representative existing Create and Manager effects. Verify saved blue/false/zero/blank values remain unchanged and the field layout is intact.
3. Use disposable boxes to test JSON/variable imports, Add/Edit/Remove, cap changes, stock adjustment, reset, all three draw modes, and prize-event effect lists.
4. Open boxes on the intended OBS overlay instances. Verify colors, all used fonts, local/URL images, hidden visuals, reveal/hold/fade timing, and cleanup. Use Firebot's own scheduling as usual.
5. If using Create inside an Opened event, confirm one draw produces one reveal. Confirm a missing overlay does not reroll or refund a prize.
6. Restart and disable/re-enable the same plugin entry. Check retained stock/draw state, no automatic prize replay, and no duplicate registrations, listeners, or widgets.
7. Open Extensions > Loot Boxes. Create an empty test box, add/edit rewards, adjust stock, and verify drafts survive refresh/navigation. Save a template, export and re-import it with images, apply it to an existing box, and verify matching wins and omitted rewards remain intact. UI Open should produce one draw and one reveal, including Opened-event/Create setups.
8. Generate local release metadata with `npm run release:prepare -- --tag v1.2.0`, review the draft artifacts, then separately decide whether to publish or submit to the catalog.

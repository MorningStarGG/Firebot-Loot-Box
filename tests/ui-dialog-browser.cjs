module.exports = async function ({ scope, openPage, open, definitions, root, delay, dialogs }) {
    const check = (value, message) => { if (!value) throw Error(message); };
    const choose = async id => { scope.selectedId = id; await scope.selectBox(); scope.selectTab('Configuration'); root.$digest(); };
    const writes = () => window.requests.filter(p => ['ui:saveTemplate', 'ui:templateAction', 'ui:remove', 'ui:reset', 'ui:reward', 'ui:save', 'ui:importTemplates'].includes(p.action)).length;
    await choose('legacy-imported');
    check(scope.selected.totalOpens === 4 && scope.draft.EventData.props.fontFamily === '"Legacy Font"', 'legacy import is present');
    const beforeCancel = writes();
    for (const method of ['cancel', 'close', 'escape']) {
        const task = scope.saveAsTemplate(); await dialogs.dismiss('input', method); await task;
        check(writes() === beforeCancel && !scope.notice && !scope.lootError, 'cancelled naming has no writes or success');
    }
    scope.draft.EventData.props.accentColor = '#abc123';
    scope.draft.EventData.props.items.push({ id: 'staged-reward', label: 'Unsaved Prize', value: 'staged', weight: 1, maxWins: null });
    const originalDraft = scope.draft, task = scope.saveAsTemplate();
    const naming = await dialogs.wait('input'), opened = window.dialogHost.opened;
    check(naming.resolved.model === 'Imported Loot Box', 'name defaults to the imported box title');
    check(!naming.element.querySelector('.variables-btn'), 'template names are literal input');
    await scope.saveAsTemplate(); check(window.dialogHost.opened === opened, 'repeated clicks open one dialog');
    const beforeValidation = writes();
    for (const invalid of ['', '   ', 'x'.repeat(201)]) {
        await dialogs.input(invalid);
        check(window.dialogHost.current === naming && naming.element.querySelector('.has-error') && writes() === beforeValidation, 'name validation prevents requests');
    }
    // Capture the draft when the action starts, not a later background edit.
    scope.draft.EventData.props.accentColor = '#def456';
    await dialogs.input('  Audited <Template>  ', true); await task; root.$digest();
    check(writes() === beforeValidation + 1, 'one accepted name submits one template save');
    check(!scope.lootError && scope.notice === 'Template saved.' && scope.draft === originalDraft, 'imported draft saves as a template');
    scope.selectTab('Templates'); await scope.loadRows('templates'); root.$digest();
    let row = scope.panes.templates.rows.find(r => r.name === 'Audited <Template>'); check(row, 'template name is trimmed');
    await scope.editTemplate(row);
    const config = scope.libraryDraft.configuration;
    check(config.EventData.props.accentColor === '#abc123' && config.EventData.props.fontFamily === '"Legacy Font"', 'snapshot and custom font preserved');
    check(config.EventData.props.items.some(i => i.id === 'legacy-reward') && config.EventData.props.items.some(i => i.id === 'staged-reward'), 'stored and staged rewards are merged');
    scope.closePanel('libraryDraft');
    const cancelledRename = scope.templateAction(row, 'rename'); await dialogs.dismiss('input'); await cancelledRename;
    await dialogs.answer(() => scope.templateAction(row, 'rename'), 'input', 'x'.repeat(200));
    row = scope.panes.templates.rows.find(r => r.id === row.id); check(row.name.length === 200, '200-character name accepted');
    const staleRow = { ...row }, rename = scope.templateAction(staleRow, 'rename'); await dialogs.wait('input');
    const external = await fetch('/test/ipc', { method: 'POST', body: JSON.stringify({ requestId: 'dialog-external-rename', action: 'ui:templateAction', payload: { id: row.id, revision: row.revision, action: 'rename', name: 'Updated elsewhere' } }) });
    check(!(await external.json()).error, 'concurrent rename setup');
    await dialogs.input('Stale name'); await rename;
    check(scope.lootError.includes('Stored settings changed'), 'stale rename reports revision conflict');
    await scope.loadRows('templates'); row = scope.panes.templates.rows.find(r => r.id === row.id);
    check(row.name === 'Updated elsewhere', 'stale rename does not overwrite');
    await dialogs.answer(() => scope.templateAction(row, 'delete'), 'confirm', false);
    check(scope.panes.templates.rows.some(r => r.id === row.id), 'declined template removal preserves entry');
    await dialogs.answer(() => scope.templateAction(row, 'delete'), 'confirm', true);
    await choose('legacy-imported');
    const beforeStale = writes(), pendingName = scope.saveAsTemplate(); await dialogs.wait('input');
    await choose('alpha'); await choose('legacy-imported');
    await dialogs.input('Stale after A B A'); await pendingName;
    check(writes() === beforeStale && !scope.notice, 'selection generation invalidates stale naming');
    const removal = scope.removeBox(); await dialogs.input('LEGACY-IMPORTED');
    check(window.dialogHost.current?.kind === 'input', 'removal requires exact ID');
    await dialogs.dismiss('input', 'escape'); await removal;
    check(writes() === beforeStale, 'incorrect removal ID and Escape do not mutate');
    await dialogs.answer(() => scope.resetBox(), 'confirm', false);
    scope.state.applied = true; const draftBefore = scope.draft;
    await dialogs.answer(() => scope.save(), 'confirm', false); delete scope.state.applied;
    check(scope.draft === draftBefore && writes() === beforeStale, 'declined configuration save preserves draft');
    await dialogs.answer(() => scope.reloadConfiguration(), 'confirm', false);
    await dialogs.answer(() => scope.reloadConfiguration(), 'confirm', true);
    check(scope.draft.EventData.props.accentColor === '#314159', 'confirmed reload restores stored settings');
    const importDraft = { text: '{}', choices: [] }; scope.importDraft = importDraft;
    await dialogs.answer(() => scope.commitImport(), 'confirm', false); check(scope.importDraft === importDraft, 'declined import retains preview'); scope.importDraft = undefined;
    scope.newBox(); scope.draft.EventData.props.items = [{ id: 'temporary', label: 'Draft Reward', value: 'draft', weight: 1 }];
    await dialogs.answer(() => scope.removeReward(scope.draft.EventData.props.items[0]), 'confirm', false);
    check(scope.draft.EventData.props.items.length === 1, 'declined reward deletion retains item');
    await dialogs.answer(() => scope.removeReward(scope.draft.EventData.props.items[0]), 'confirm', true);
    check(scope.draft.EventData.props.items.length === 0, 'confirmed reward deletion updates draft');
    const dying = openPage(); await delay(80); root.$digest(); dying.scope.selectedId = 'legacy-imported'; await dying.scope.selectBox();
    const beforeClose = writes(), late = dying.scope.saveAsTemplate(); await dialogs.wait('input'); dying.close(); await late;
    await dialogs.input('After closure'); check(writes() === beforeClose, 'closed page ignores late input');
    // Both effect-editor confirmation races use the real template lookup and native dialog.
    scope.selectTab('Templates'); await scope.loadRows('templates'); const source = scope.panes.templates.rows[0];
    for (const close of [false, true]) {
        const effect = open(definitions[0], { lootBoxId: 'guarded-effect', overlayInstance: 'Elsewhere', EventData: { props: {} } });
        const before = JSON.stringify(effect.scope.effect), copy = effect.scope.copyTemplate(source.id); await dialogs.wait('confirm');
        if (close) effect.close(); else { effect.scope.effect.lootBoxId = 'other'; root.$digest(); effect.scope.effect.lootBoxId = 'guarded-effect'; root.$digest(); }
        await dialogs.confirm(true); await copy;
        check(JSON.stringify(effect.scope.effect) === before, 'stale or closed effect does not apply template'); if (!close) effect.close();
    }
    await choose('legacy-imported'); scope.selectTab('Inventory'); await scope.loadRows('inventory');
    check(scope.selected.totalOpens === 4 && scope.panes.inventory.rows[0].wins === 2, 'dialog tests preserve imported draw counts');
    await choose('browser-ui-box');
    check(!window.dialogHost.current, 'all native dialogs closed');
    window.dialogRegressionPassed = true;
    console.log('Native dialog regressions passed: imported draft, validation, cancellation, revision conflicts, stale selection, effect closure and exact-ID protection.');
};

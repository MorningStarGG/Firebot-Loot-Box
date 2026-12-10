module.exports = async function ({ open, root, delay }) {
    const check = (value, message) => { if (!value) throw Error(message); };
    const editor = open(0, { lootBoxId: 'a' });
    editor.scope.setOpenSection('style'); root.$digest();
    const node = editor.element[0].querySelector('msgg-loot-font-select');
    const ctrl = angular.element(node).controller('msggLootFontSelect');
    check(ctrl.model === "'Montserrat', sans-serif", 'Bundled default retained');
    check(!node.querySelector('firebot-font-select'), 'Native picker is lazy');
    const select = node.querySelector('select'); select.value = 'custom'; select.dispatchEvent(new Event('change', { bubbles: true })); root.$digest();
    await delay(40); root.$digest();
    const native = angular.element(node.querySelector('firebot-font-select')).controller('firebotFontSelect');
    check(native.fontNames.includes('Test Imported') && native.fontNames.includes('Test System'), 'Released picker offers imported and system fonts');
    const picker = angular.element(node.querySelector('.ui-select-container')).controller('uiSelect');
    picker.activate(); root.$digest(); await delay(30); root.$digest();
    picker.search = 'Quoted'; root.$digest(); await delay(30); root.$digest();
    const row = node.querySelector('.ui-select-choices-row-inner');
    check(row && row.textContent.includes('Name "Quoted" Face'), 'Native picker searches names');
    row.click(); root.$digest(); await delay(30); root.$digest();
    check(editor.scope.effect.EventData.props.fontFamily === JSON.stringify('Name "Quoted" Face'), 'Native selection quotes family safely: ' + editor.scope.effect.EventData.props.fontFamily);
    const saved = JSON.parse(JSON.stringify(editor.scope.effect)); editor.close();
    const reopened = open(0, saved); reopened.scope.setOpenSection('style'); root.$digest(); await delay(30); root.$digest();
    const restored = angular.element(reopened.element[0].querySelector('msgg-loot-font-select')).controller('msggLootFontSelect');
    check(restored.customFamily === 'Name "Quoted" Face' && restored.model === saved.EventData.props.fontFamily, 'Saved custom font survives reopening');
    reopened.scope.effect.EventData.props.fontFamily = ''; root.$digest();
    check(restored.model === '' && restored.choice === "'Montserrat', sans-serif" && !reopened.element[0].querySelector('firebot-font-select'), 'Unset fonts show the fallback without mounting the custom picker or rewriting the value');
    reopened.scope.effect.EventData.props.fontFamily = '"Missing Font", serif'; root.$digest();
    check(restored.model === '"Missing Font", serif', 'Legacy and unavailable fonts are not overwritten');
    reopened.scope.effect.EventData.props.fontFamily = "'Orbitron', sans-serif"; root.$digest();
    check(restored.choice === "'Orbitron', sans-serif" && !reopened.element[0].querySelector('firebot-font-select'), 'External changes switch back to bundled font');
    reopened.close();
    for (const effect of [
        { lootBoxId: 'a', action: 'editLootBox', selectionMode: 'list', boxFontFamily: '"Saved Custom"' },
        { lootBoxId: 'a', action: 'editLootBox', selectionMode: 'manual', setting: { type: 'fontFamily', value: '"Saved Custom"' } },
    ]) {
        const manager = open(1, effect); await delay(40); root.$digest();
        const selector = manager.element[0].querySelector('msgg-loot-font-select');
        check(selector && angular.element(selector).controller('msggLootFontSelect').model === '"Saved Custom"', 'Manager font controls preserve saved actions');
        manager.close();
    }
};

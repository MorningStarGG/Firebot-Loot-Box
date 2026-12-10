module.exports = async function ({ open, root, delay }) {
    const check = (condition, message) => { if (!condition) throw new Error(message); };
    const ready = async (predicate, message) => {
        for (let i = 0; i < 120; i++) { root.$digest(); if (predicate()) return; await delay(10); }
        throw new Error('Timed out: ' + message);
    };
    window.inventoryFixtures = {
        large: Array.from({ length: 1505 }, (_, index) => ({
            id: 'reward-' + index, label: index < 2 ? 'Duplicate Name' : 'Reward ' + index,
            value: 'value-' + index, weight: 1, maxWins: 10, wins: 2, remaining: 8,
        }))
    };
    const marker = window.requests.length;
    const form = open(1, { lootBoxId: 'large', action: 'editItem', selectionMode: 'list', itemId: 'reward-1499', itemDisplay: 'Saved target', label: 'Configured Label', maxWins: 3 });
    const scope = form.scope, element = form.element[0];
    await ready(() => scope.selectedReward?.id === 'reward-1499' && scope.inventorySummary.length === 50 && !scope.itemPicker.loading, 'paged manager');
    check(element.querySelectorAll('.msgg-lootbox-inventory tbody tr').length === 50, 'Manager snapshot renders 50 rows');
    const select = () => element.querySelector('select[ng-model="effect.itemId"]');
    check(select().options.length <= 52, 'Manager picker includes only one page and pinned selection');
    check(scope.effect.itemId === 'reward-1499' && scope.effect.label === 'Configured Label' && scope.effect.maxWins === 3, 'off-page saved action remains intact');
    const next = [...element.querySelector('.msgg-lootbox-inventory').parentElement.querySelectorAll('button')].find(button => button.textContent.trim() === 'Next');
    angular.element(next).triggerHandler('click');
    await ready(() => scope.inventoryPager.page === 2 && !scope.inventoryPager.loading, 'snapshot next click');
    check(scope.inventorySummary[0].id === 'reward-50', 'snapshot pages distinct rows');
    scope.itemPicker.search = 'value-1504'; await scope.loadItemPage(true); root.$digest();
    check(scope.itemPicker.total === 1 && scope.itemPicker.rows[0].id === 'reward-1504', 'picker searches beyond the first page');
    check(scope.effect.itemId === 'reward-1499' && select().value === 'reward-1499', 'search keeps the configured selection visible');
    select().value = 'reward-1504'; select().dispatchEvent(new Event('change', { bubbles: true }));
    await ready(() => scope.selectedReward?.id === 'reward-1504', 'actual selector change');
    check(scope.effect.itemId === 'reward-1504' && scope.effect.label === 'Configured Label', 'explicit target change preserves configured edit values');
    scope.itemPicker.search = 'not-found'; await scope.loadItemPage(true); root.$digest();
    check(scope.itemPicker.total === 0 && select().value === 'reward-1504', 'empty search never clears selection');
    check(scope.effect.itemId === 'reward-1504', 'empty results preserve target ID');
    scope.inventoryPager.search = 'value-1500'; await scope.loadInventoryPage(true);
    check(scope.inventorySummary.length === 1 && scope.inventorySummary[0].id === 'reward-1500', 'snapshot search uses whole inventory');
    check(!window.requests.slice(marker).some(packet => packet.action.endsWith(':getItems')), 'Manager never requests full inventory');
    // Separate IDs disambiguate equal labels, and saved manual edits outside the page still work.
    scope.itemPicker.search = 'Duplicate Name'; await scope.loadItemPage(true); root.$digest();
    check(scope.itemPicker.rows.length === 2 && select().querySelectorAll('option[value="reward-0"],option[value="reward-1"]').length === 2, 'duplicate labels keep distinct reward IDs');
    form.close();
    const manual = open(1, { lootBoxId: 'large', action: 'editItem', selectionMode: 'manual', manualItemId: 'reward-1500', itemSetting: { type: 'subtitle', value: 'Saved Subtitle' } });
    await ready(() => manual.scope.selectedReward?.id === 'reward-1500', 'manual selected item lookup');
    check(manual.scope.effect.itemSetting.value === 'Saved Subtitle', 'manual saved setting is retained'); manual.close();
    const missing = open(1, { lootBoxId: 'large', action: 'removeItem', selectionMode: 'list', itemId: 'removed-item', itemDisplay: 'Old reward' });
    await ready(() => missing.scope.selectedRewardMissing && !missing.scope.itemPicker.loading, 'missing selected item');
    check(missing.scope.effect.itemId === 'removed-item', 'removed reward never falls back to another target'); missing.close();
    window.replyDelay = packet => packet.action.endsWith(':getItemsPage') && packet.payload?.search === 'value-1499' ? 100 : 10;
    const stale = open(1, { lootBoxId: 'large', action: 'adjustStock', selectionMode: 'list', itemId: 'reward-1499', stockAmount: 7 });
    await ready(() => !stale.scope.itemPicker.loading && stale.scope.itemPicker.rows.length, 'search race setup');
    stale.scope.itemPicker.search = 'value-1499'; const first = stale.scope.loadItemPage(true);
    stale.scope.itemPicker.search = 'value-1504'; const second = stale.scope.loadItemPage(true);
    await Promise.all([first, second]); root.$digest();
    check(stale.scope.itemPicker.rows.length === 1 && stale.scope.itemPicker.rows[0].id === 'reward-1504', 'latest search wins delayed replies');
    check(stale.scope.effect.itemId === 'reward-1499' && stale.scope.effect.stockAmount === 7, 'paging and search preserve stock action'); stale.close();
    window.replyDelay = 0;
};

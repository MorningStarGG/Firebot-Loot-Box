import type { LootBoxSummaryItem } from '../types/types';

/** Embedded into the serialized Manager controlle, keep runtime dependencies in its arguments. */
export function configureManagerInventory($scope: any, backend: any, editor: any, handlers: { syncEditFields(): void; syncItemSettingValue(): void }) {
    let closed = false, selectedSequence = 0, autoSelectedBox = '';
    let pinnedChoice: { id: string; label: string } | undefined;
    const pane = () => ({ rows: [] as LootBoxSummaryItem[], page: 1, pages: 1, total: 0, search: '', loading: false, again: false, pending: Promise.resolve() });
    $scope.inventoryPager = pane();
    $scope.itemPicker = pane();
    $scope.selectedReward = undefined;
    const targetId = () => $scope.effect.selectionMode === 'manual' ? $scope.effect.manualItemId : $scope.effect.itemId;
    const context = () => JSON.stringify([$scope.effect.lootBoxId, $scope.effect.action, $scope.effect.selectionMode]);
    const needsPicker = () => $scope.effect.selectionMode === 'list' && ['editItem', 'removeItem', 'adjustStock'].includes($scope.effect.action);
    const literal = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && !value.includes('$');
    const digest = () => { if (!closed) $scope.$evalAsync(); };
    const rebuildMap = () => {
        const map = Object.create(null);
        for (const item of [...$scope.inventoryPager.rows, ...$scope.itemPicker.rows]) map[item.id] = item;
        if ($scope.selectedReward) {
            map[$scope.selectedReward.id] = $scope.selectedReward;
            map[targetId()] = $scope.selectedReward;
        }
        $scope.lootBoxInventoryMap = map;
    };
    const syncSelected = () => {
        rebuildMap();
        if (!$scope.selectedReward) return;
        handlers.syncEditFields();
        handlers.syncItemSettingValue();
    };
    const loadSelected = async () => {
        const sequence = ++selectedSequence, original = context(), id = targetId();
        $scope.selectedReward = undefined;
        $scope.selectedRewardMissing = false;
        rebuildMap();
        if (!['editItem', 'removeItem', 'adjustStock'].includes($scope.effect.action) || !literal($scope.effect.lootBoxId) || !literal(id)) return;
        const cached = $scope.lootBoxInventoryMap[id];
        if (cached) { $scope.selectedReward = cached; syncSelected(); return; }
        try {
            const item = await backend.fireEventAsync('msgg-lootbox:getItem', { lootBoxId: $scope.effect.lootBoxId, itemId: id });
            if (closed || sequence !== selectedSequence || original !== context() || id !== targetId()) return;
            $scope.selectedReward = item || undefined;
            $scope.selectedRewardMissing = !item;
            syncSelected();
        } catch (error: any) { if (!closed && !error.cancelled && sequence === selectedSequence) $scope.lootError = error.message; }
        finally { digest(); }
    };
    const loadPage = (name: 'inventoryPager' | 'itemPicker', reset = false): Promise<void> => {
        const view = $scope[name];
        if (reset) view.page = 1;
        if (!literal($scope.effect.lootBoxId)) {
            Object.assign(view, { rows: [], page: 1, pages: 1, total: 0 });
            if (name === 'inventoryPager') $scope.inventorySummary = [];
            rebuildMap();
            return Promise.resolve();
        }
        if (view.loading) { view.again = true; return view.pending; }
        view.loading = true;
        view.pending = (async () => {
            try {
                do {
                    view.again = false;
                    if (!literal($scope.effect.lootBoxId) || (name === 'itemPicker' && !needsPicker())) break;
                    const original = context(), search = view.search, page = view.page;
                    try {
                        const result = await backend.fireEventAsync('msgg-lootbox:getItemsPage', { lootBoxId: $scope.effect.lootBoxId, search, page });
                        if (closed || original !== context() || search !== view.search || page !== view.page) continue;
                        Object.assign(view, { rows: Array.isArray(result?.rows) ? result.rows : [], page: result?.page || 1, pages: result?.pages || 1, total: result?.total || 0 });
                        if (name === 'inventoryPager') $scope.inventorySummary = view.rows;
                        const refreshed = view.rows.find((item: LootBoxSummaryItem) => item.id === $scope.selectedReward?.id || item.id === targetId());
                        if (refreshed) $scope.selectedReward = refreshed;
                        rebuildMap();
                        if (name === 'itemPicker' && !search && page === 1 && autoSelectedBox !== $scope.effect.lootBoxId) {
                            autoSelectedBox = $scope.effect.lootBoxId;
                            if (!targetId() && !$scope.effect.itemDisplay && view.rows[0]) {
                                editor.prefill('itemId', view.rows[0].id);
                                editor.prefill('itemDisplay', view.rows[0].label || view.rows[0].id);
                            }
                        }
                        if (targetId() && $scope.lootBoxInventoryMap[targetId()]) {
                            $scope.selectedReward = $scope.lootBoxInventoryMap[targetId()];
                            $scope.selectedRewardMissing = false;
                            syncSelected();
                        }
                    } catch (error: any) { if (!closed && !error.cancelled && original === context()) $scope.lootError = error.message; }
                } while (view.again && !closed);
            } finally { view.loading = false; digest(); }
        })();
        return view.pending;
    };
    $scope.loadInventoryPage = (reset = false) => loadPage('inventoryPager', reset);
    $scope.loadItemPage = (reset = false) => loadPage('itemPicker', reset);
    $scope.itemChoices = () => {
        const rows = $scope.itemPicker.rows, id = $scope.effect.itemId;
        if (!id || rows.some((item: LootBoxSummaryItem) => item.id === id)) return rows;
        const label = $scope.selectedReward?.label || $scope.effect.itemDisplay || id;
        if (pinnedChoice?.id !== id || pinnedChoice?.label !== label) pinnedChoice = { id, label };
        return [pinnedChoice, ...rows];
    };
    $scope.selectReward = () => {
        const selected = $scope.itemChoices().find((item: LootBoxSummaryItem) => item.id === $scope.effect.itemId);
        $scope.effect.itemDisplay = selected?.label || $scope.effect.itemId || '';
    };
    $scope.$watchGroup(['effect.lootBoxId', 'effect.action', 'effect.selectionMode'], (values: string[], previous: string[]) => {
        if (closed) return;
        if (values[0] !== previous[0]) {
            for (const name of ['inventoryPager', 'itemPicker']) Object.assign($scope[name], { rows: [], page: 1, pages: 1, total: 0, search: '' });
            $scope.inventorySummary = []; autoSelectedBox = '';
        }
        void $scope.loadInventoryPage();
        if (needsPicker()) void $scope.loadItemPage();
        else { $scope.itemPicker.rows = []; rebuildMap(); }
        void loadSelected();
    });
    $scope.$watchGroup(['effect.itemId', 'effect.manualItemId'], () => { void loadSelected(); });
    $scope.$on('$destroy', () => { closed = true; ++selectedSequence; });
}

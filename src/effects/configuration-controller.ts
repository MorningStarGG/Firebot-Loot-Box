import type { LootBoxItem } from '../types/types';
import { withEditor } from '../utility/renderer-callback';
import { settingDefaults } from '../shared/configuration';
export const configurationController = withEditor(["$scope", "backendCommunicator", "utilityService", "$q", "$rootScope", "modalFactory"], (editor: any, $scope: any, backendCommunicator: any, utilityService: any, $q: any, $rootScope: any, _modalFactory: any, defaults: any) => {
    const DEFAULT_LENGTH_SECONDS_LOCAL = 15;
    if (!$scope.effect) {
        $scope.effect = {};
    }
    if ($scope.effect.lootBoxId === undefined) {
        $scope.effect.lootBoxId = "";
    }
    if ($scope.effect.lootBoxDisplayName === undefined) {
        $scope.effect.lootBoxDisplayName = "";
    }
    $scope.ensureEventData = () => {
        if (!$scope.effect.EventData) {
            $scope.effect.EventData = { props: {} };
        }
        if (!$scope.effect.EventData.props) {
            $scope.effect.EventData.props = {};
        }
        if (!$scope.effect.EventData.props.items) $scope.effect.EventData.props.items = [];
    };
    $scope.resetDefaults = () => {
        $scope.effect.length = DEFAULT_LENGTH_SECONDS_LOCAL;
        $scope.effect.duration = 2200;
        $scope.effect.fileOrList = 'list';
        $scope.ensureEventData();
        $scope.effect.EventData.props = {
            ...JSON.parse(JSON.stringify(defaults)),
            items: [
                {
                    label: "Mythic Blade",
                    subtitle: "Legendary Drop",
                    value: "!give mythic_blade",
                    weight: 1,
                    imageMode: "url",
                    imageUrl: "https://placehold.co/256x256/ff4ecd/1f082a?text=Mythic",
                    accentColor: "#ff4ecd",
                },
                {
                    label: "Phoenix Wings",
                    subtitle: "Epic Cosmetic",
                    value: "!unlock phoenix_wings",
                    weight: 1,
                    imageMode: "url",
                    imageUrl: "https://placehold.co/256x256/ffa94d/1f082a?text=Phoenix",
                    accentColor: "#ffa94d",
                },
                {
                    label: "Credits",
                    subtitle: "Reward",
                    value: "500 credits",
                    weight: 1,
                    imageMode: "local",
                    imageFile: "",
                    accentColor: "#ffe8a3",
                },
            ],
        };
    };
    if (!$scope.effect.EventData || !$scope.effect.EventData.props) {
        $scope.resetDefaults();
    }
    else {
        $scope.ensureEventData();
    }
    $scope.ensureEventData();
    if (!$scope.effect.length) {
        $scope.effect.length = DEFAULT_LENGTH_SECONDS_LOCAL;
    }
    if (!$scope.effect.fileOrList) {
        $scope.effect.fileOrList = "list";
    }
    if ($scope.effect.duration == null) {
        $scope.effect.duration = 2200;
    }
    const props = $scope.effect.EventData.props;
    for (const key of ['popupBorderColor', 'popupGlowColor', 'boxBodyColor', 'boxLidColor', 'boxBorderColor']) if (props[key] == null) props[key] = props.accentColor || defaults.accentColor;
    for (const [key, value] of Object.entries(defaults)) if (props[key] == null) props[key] = JSON.parse(JSON.stringify(value));
    if (!props.fontFamily) props.fontFamily = defaults.fontFamily;
    if (!props.drawMode) props.drawMode = defaults.drawMode;
    $scope.showOverlayInfoModal = () => utilityService.showOverlayInfoModal();
    $scope.ensureItemDefaults = (item: LootBoxItem) => {
        if (!item) {
            return;
        }
        if (item.weight == null) {
            item.weight = 1;
        }
        if (!item.imageMode) {
            item.imageMode = "url";
        }
        if (item.maxWins === undefined) {
            item.maxWins = null;
        }
    };
    if (props.items && props.items.length) {
        props.items.forEach($scope.ensureItemDefaults);
    }
    $scope.editor = {
        openSection: "basic",
        expandedItems: {} as Record<number, boolean>,
        itemOffset: 0,
    };
    $scope.setOpenSection = (section: string) => {
        $scope.editor.openSection = section;
    };
    $scope.isSectionOpen = (section: string): boolean => $scope.editor.openSection === section;
    $scope.toggleItemAtIndex = (index: number) => {
        $scope.editor.expandedItems[index] = !$scope.editor.expandedItems[index];
    };
    $scope.isItemExpanded = (index: number): boolean => !!$scope.editor.expandedItems[index];
    $scope.addLootBoxItem = () => {
        $scope.effect.EventData.props.items.push({
            id: "item-" + window.crypto.randomUUID(),
            label: "",
            value: "",
            subtitle: "",
            weight: 1,
            maxWins: null,
            imageMode: "url",
            imageUrl: "",
            accentColor: "",
        });
        $scope.setOpenSection("items");
        $scope.editor.expandedItems[$scope.effect.EventData.props.items.length - 1] = true;
        $scope.editor.itemOffset = Math.floor(($scope.effect.EventData.props.items.length - 1) / 50) * 50;
    };
    $scope.removeLootBoxItemAtIndex = (index: number) => {
        if (index > -1) {
            const expandedItems = $scope.editor.expandedItems || {};
            $scope.effect.EventData.props.items.splice(index, 1);
            const nextExpandedItems: Record<number, boolean> = {};
            Object.keys(expandedItems).forEach((key) => {
                const currentIndex = Number(key);
                if (!Number.isFinite(currentIndex) || currentIndex === index || !expandedItems[currentIndex]) {
                    return;
                }
                nextExpandedItems[currentIndex > index ? currentIndex - 1 : currentIndex] = true;
            });
            $scope.editor.expandedItems = nextExpandedItems;
            $scope.editor.itemOffset = Math.min($scope.editor.itemOffset, Math.max(0, Math.floor(($scope.effect.EventData.props.items.length - 1) / 50) * 50));
        }
    };
    $scope.openLink = (url: string) => {
        $rootScope.openLinkExternally(url);
    };
    $scope.resetIfMissing = () => {
        if (!$scope.effect.EventData.props.items) {
            $scope.effect.EventData.props.items = [];
        }
    };
    $scope.templatePicker = { page: 1, search: '', rows: [], open: false };
    $scope.loadTemplateChoices = async () => {
        const page = $scope.templatePicker.page, search = $scope.templatePicker.search;
        try {
            const rows = await backendCommunicator.fireEventAsync('ui:query', { area: 'templates', page, search });
            if (page === $scope.templatePicker.page && search === $scope.templatePicker.search) Object.assign($scope.templatePicker, rows);
        }
        catch (error: any) { if (!error.cancelled) $scope.lootError = error.message; }
    };
    let copyingTemplate = false, selectionGeneration = 0;
    $scope.$watchGroup(['effect.lootBoxId', 'effect.lootBoxDisplayName', 'effect.overlayInstance', 'effect.fileOrList'], () => { ++selectionGeneration; });
    $scope.copyTemplate = async (id: string) => {
        if (copyingTemplate) return;
        copyingTemplate = true;
        const generation = selectionGeneration;
        const effect = $scope.effect, identity = JSON.stringify([effect.lootBoxId, effect.lootBoxDisplayName, effect.overlayInstance, effect.fileOrList]);
        let closed = false;
        const stop = $scope.$on('$destroy', () => { closed = true; });
        const current = () => !closed && generation === selectionGeneration && effect === $scope.effect && identity === JSON.stringify([effect.lootBoxId, effect.lootBoxDisplayName, effect.overlayInstance, effect.fileOrList]);
        try {
            const entry = await backendCommunicator.fireEventAsync('ui:getTemplate', { id });
            if (!current() || !await editor.dialogs.confirm({ title: 'Load Template', question: 'Replace this effect draft with the template settings and rewards?', confirmLabel: 'Load Template', confirmBtnType: 'btn-primary' }, current)) return;
            if (!current()) return;
            const { lootBoxId, lootBoxDisplayName, overlayInstance } = $scope.effect;
            Object.assign($scope.effect, entry.configuration, { lootBoxId, lootBoxDisplayName, overlayInstance, fileOrList: 'list' });
            delete $scope.effect.variable; delete $scope.effect.filePath;
            $scope.templatePicker.open = false; $scope.$evalAsync();
        } catch (error: any) { if (current() && !error.cancelled) $scope.lootError = error.message; }
        finally { stop(); copyingTemplate = false; }
    };
    // Resolve legacy editor rows before edits so future label/value changes retain identity.
    const rows = $scope.effect.EventData.props.items.filter((row: any) => !row.id).map((row: any) => ({ row, label: row.label, value: row.value }));
    if (rows.length && $scope.effect.lootBoxId && !$scope.effect.lootBoxId.includes('$'))
        backendCommunicator.fireEventAsync('msgg-lootbox:getItems', { lootBoxId: $scope.effect.lootBoxId }).then((items: any[]) => {
            const byIdentity = new Map<string, any[]>();
            for (const item of items) {
                const key = JSON.stringify([item.label, item.value]);
                const matches = byIdentity.get(key) || []; matches.push(item); byIdentity.set(key, matches);
            }
            for (const { row, label, value } of rows) {
                if (row.id)
                    continue;
                const matches = byIdentity.get(JSON.stringify([label, value])) || [];
                if (matches.length === 1)
                    row.id = matches[0].id;
                else if (!matches.length)
                    row.id = 'item-' + window.crypto.randomUUID();
            }
        }).catch(() => { });
}, settingDefaults);

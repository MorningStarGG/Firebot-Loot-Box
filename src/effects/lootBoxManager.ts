import type { EffectType } from '@crowbartools/firebot-types';
import type { LootBoxManagerEffectModel, DrawMode, LootBoxProps, LootBoxManagerAction, LootBoxSummaryItem, LootBoxInventoryItem, LootBoxItem } from '../types/types';
import template from '../templates/lootBox-manager-template.html';
import itemPickerTemplate from '../templates/manager-item-picker.html';
import { configureManagerInventory } from './manager-inventory-controller';
import { withEditor } from '../utility/renderer-callback';
import { runOperation, finishUiOpen } from '../plugin-runtime';
import { onLootOverlayEvent, lootOverlayDependencies } from '../overlay/transport';
import { manage } from './actions';
import { validateManager } from './validation';
import { logger } from '../logger';
export function lootBoxManagerEffectType(): EffectType<LootBoxManagerEffectModel> {
    return {
        definition: {
            id: "msgg:loot-box-manager",
            name: "Advanced Loot Box Manager",
            description: "Open loot boxes, adjust stock, and manage inventory entries.",
            icon: "fad fa-boxes",
            categories: ["overlay"],
            outputs: [
                {
                    label: "Winning Item",
                    description: "Label of the item selected when opening a loot box.",
                    defaultName: "winningItem",
                },
                {
                    label: "Remaining Stock",
                    description: "Remaining stock after opening the loot box (blank if unlimited).",
                    defaultName: "remainingStock",
                },
            ],
        }, optionsTemplate: template.split('<!-- ITEM_PICKER -->').join(itemPickerTemplate), optionsController: withEditor(["$scope", "backendCommunicator"], (editor: any, $scope: any, backendCommunicator: any, configureInventory: typeof configureManagerInventory) => {
            const normalizeDrawMode = (value: unknown): DrawMode => {
                if (value === "shuffleBag" || value === "antiStreak" || value === "random") {
                    return value;
                }
                return "random";
            };
            const actionLabels: Record<LootBoxManagerAction, string> = {
                open: "Open Loot Box",
                addItem: "Add Item",
                editItem: "Edit Item",
                removeItem: "Remove Item",
                removeLootBox: "Remove Loot Box",
                adjustStock: "Adjust Stock",
                editLootBox: "Edit Loot Box",
                reset: "Reset Loot Box",
            };
            const UI_OVERLAY_DEFAULTS = {
                lengthSeconds: 9,
                durationMs: 2200,
                overlayInstance: "",
            };
            const UI_BOX_PROP_DEFAULTS = {
                backgroundGradientStart: "#090e36",
                backgroundGradientEnd: "#2a0c41",
                hideBackground: false,
                showGiftBox: true,
                showRewardPopup: true,
                showItemContent: true,
                drawMode: "random" as DrawMode,
                glowColor: "#ff9f5a",
                accentColor: "#ff54d7",
                textColor: "#ffffff",
                subtitleColor: "#ffa94d",
                valueColor: "#ffe8a3",
                popupBackgroundColor: "#0c0a20",
                popupBorderColor: "#ff54d7",
                popupGlowColor: "#ff54d7",
                popupShineColor: "#ffffff",
                boxBodyColor: "#ff54d7",
                boxLidColor: "#ff54d7",
                boxBorderColor: "#ff54d7",
                boxBandColor: "#ffffff",
                boxIconColor: "#ffffff",
                boxShineColor: "#ffffff",
                fontFamily: "'Montserrat', sans-serif",
                revealDelayMs: 2200,
                revealHoldMs: 5200,
                exitDurationMs: 1200,
            };
            const defaults: LootBoxManagerEffectModel = {
                selectionMode: "list",
                lootBoxId: "",
                lootBoxDisplay: "",
                action: "open",
                itemDisplay: "",
                manualItemId: "",
                weight: 1,
                maxWins: null,
                stockOperation: "add",
                stockAmount: 1,
                imageMode: "url",
                timingField: "revealDelayMs",
                timingValue: "",
                confirmRemove: "",
                boxDisplayName: "",
                boxOverlayInstance: "",
                boxOverlayDurationMs: String(UI_OVERLAY_DEFAULTS.durationMs),
                boxLengthSeconds: String(UI_OVERLAY_DEFAULTS.lengthSeconds),
                boxRevealDelayMs: String(UI_BOX_PROP_DEFAULTS.revealDelayMs),
                boxRevealHoldMs: String(UI_BOX_PROP_DEFAULTS.revealHoldMs),
                boxExitDurationMs: String(UI_BOX_PROP_DEFAULTS.exitDurationMs),
                boxBackgroundGradientStart: UI_BOX_PROP_DEFAULTS.backgroundGradientStart,
                boxBackgroundGradientEnd: UI_BOX_PROP_DEFAULTS.backgroundGradientEnd,
                boxHideBackground: UI_BOX_PROP_DEFAULTS.hideBackground,
                boxShowGiftBox: UI_BOX_PROP_DEFAULTS.showGiftBox,
                boxShowRewardPopup: UI_BOX_PROP_DEFAULTS.showRewardPopup,
                boxShowItemContent: UI_BOX_PROP_DEFAULTS.showItemContent,
                boxDrawMode: UI_BOX_PROP_DEFAULTS.drawMode,
                boxGlowColor: UI_BOX_PROP_DEFAULTS.glowColor,
                boxAccentColor: UI_BOX_PROP_DEFAULTS.accentColor,
                boxTextColor: UI_BOX_PROP_DEFAULTS.textColor,
                boxSubtitleColor: UI_BOX_PROP_DEFAULTS.subtitleColor,
                boxValueColor: UI_BOX_PROP_DEFAULTS.valueColor,
                boxPopupBackgroundColor: UI_BOX_PROP_DEFAULTS.popupBackgroundColor,
                boxPopupBorderColor: UI_BOX_PROP_DEFAULTS.popupBorderColor,
                boxPopupGlowColor: UI_BOX_PROP_DEFAULTS.popupGlowColor,
                boxPopupShineColor: UI_BOX_PROP_DEFAULTS.popupShineColor,
                boxBodyColor: UI_BOX_PROP_DEFAULTS.boxBodyColor,
                boxLidColor: UI_BOX_PROP_DEFAULTS.boxLidColor,
                boxBorderColor: UI_BOX_PROP_DEFAULTS.boxBorderColor,
                boxBandColor: UI_BOX_PROP_DEFAULTS.boxBandColor,
                boxIconColor: UI_BOX_PROP_DEFAULTS.boxIconColor,
                boxShineColor: UI_BOX_PROP_DEFAULTS.boxShineColor,
                boxFontFamily: UI_BOX_PROP_DEFAULTS.fontFamily,
            };
            $scope.effect = {
                ...defaults,
                ...($scope.effect || {}),
            };
            if (!$scope.effect.setting) {
                $scope.effect.setting = {
                    type: 'accentColor',
                    value: '#ff54d7'
                };
            }
            if (!$scope.effect.itemSetting) {
                $scope.effect.itemSetting = {
                    type: 'label',
                    value: ''
                };
            }
            editor.captureDefaults();
            $scope.actionOptions = Object.entries(actionLabels).map(([value, label]) => ({
                value,
                label
            }));
            $scope.knownLootBoxes = [] as Array<{
                id: string;
                displayName: string;
            }>;
            $scope.inventorySummary = [] as LootBoxSummaryItem[];
            $scope.lootBoxInventoryMap = {} as Record<string, LootBoxSummaryItem>;
            $scope.timingSnapshot = {
                revealDelayMs: undefined as number | undefined,
                revealHoldMs: undefined as number | undefined,
                exitDurationMs: undefined as number | undefined,
            };
            const defaultBoxProps = () => ({
                backgroundGradientStart: UI_BOX_PROP_DEFAULTS.backgroundGradientStart,
                backgroundGradientEnd: UI_BOX_PROP_DEFAULTS.backgroundGradientEnd,
                hideBackground: UI_BOX_PROP_DEFAULTS.hideBackground,
                showGiftBox: UI_BOX_PROP_DEFAULTS.showGiftBox,
                showRewardPopup: UI_BOX_PROP_DEFAULTS.showRewardPopup,
                showItemContent: UI_BOX_PROP_DEFAULTS.showItemContent,
                drawMode: UI_BOX_PROP_DEFAULTS.drawMode,
                glowColor: UI_BOX_PROP_DEFAULTS.glowColor,
                accentColor: UI_BOX_PROP_DEFAULTS.accentColor,
                textColor: UI_BOX_PROP_DEFAULTS.textColor,
                subtitleColor: UI_BOX_PROP_DEFAULTS.subtitleColor,
                valueColor: UI_BOX_PROP_DEFAULTS.valueColor,
                popupBackgroundColor: UI_BOX_PROP_DEFAULTS.popupBackgroundColor,
                popupBorderColor: UI_BOX_PROP_DEFAULTS.popupBorderColor,
                popupGlowColor: UI_BOX_PROP_DEFAULTS.popupGlowColor,
                popupShineColor: UI_BOX_PROP_DEFAULTS.popupShineColor,
                boxBodyColor: UI_BOX_PROP_DEFAULTS.boxBodyColor,
                boxLidColor: UI_BOX_PROP_DEFAULTS.boxLidColor,
                boxBorderColor: UI_BOX_PROP_DEFAULTS.boxBorderColor,
                boxBandColor: UI_BOX_PROP_DEFAULTS.boxBandColor,
                boxIconColor: UI_BOX_PROP_DEFAULTS.boxIconColor,
                boxShineColor: UI_BOX_PROP_DEFAULTS.boxShineColor,
                fontFamily: UI_BOX_PROP_DEFAULTS.fontFamily,
                revealDelayMs: UI_BOX_PROP_DEFAULTS.revealDelayMs,
                revealHoldMs: UI_BOX_PROP_DEFAULTS.revealHoldMs,
                exitDurationMs: UI_BOX_PROP_DEFAULTS.exitDurationMs,
            });
            const defaultOverlaySnapshot = () => ({
                lengthSeconds: UI_OVERLAY_DEFAULTS.lengthSeconds,
                durationMs: UI_OVERLAY_DEFAULTS.durationMs,
                overlayInstance: UI_OVERLAY_DEFAULTS.overlayInstance,
            });
            const defaultBoxDetails = () => ({
                displayName: "",
                overlaySettings: defaultOverlaySnapshot(),
                props: defaultBoxProps(),
            });
            $scope.lootBoxDetails = defaultBoxDetails();
            const safeApply = (fn: () => void) => {
                if (!$scope.$$phase && !$scope.$root.$$phase) {
                    $scope.$apply(fn);
                }
                else {
                    fn();
                }
            };
            const toStringValue = (value: number | null | undefined): string => value === undefined || value === null || Number.isNaN(value) ? "" : String(value);
            let isApplyingBoxDetails = false;
            const resetBoxFieldsToDefaults = (forceDefaults = false) => {
                const props = defaultBoxProps();
                const overlay = defaultOverlaySnapshot();
                isApplyingBoxDetails = true;
                editor.prefill("boxDisplayName", "", forceDefaults);
                editor.prefill("boxOverlayInstance", "", forceDefaults);
                editor.prefill("boxOverlayDurationMs", toStringValue(overlay.durationMs), forceDefaults);
                editor.prefill("boxLengthSeconds", toStringValue(overlay.lengthSeconds), forceDefaults);
                editor.prefill("boxRevealDelayMs", toStringValue(props.revealDelayMs), forceDefaults);
                editor.prefill("boxRevealHoldMs", toStringValue(props.revealHoldMs), forceDefaults);
                editor.prefill("boxExitDurationMs", toStringValue(props.exitDurationMs), forceDefaults);
                editor.prefill("boxBackgroundGradientStart", props.backgroundGradientStart || "", forceDefaults);
                editor.prefill("boxBackgroundGradientEnd", props.backgroundGradientEnd || "", forceDefaults);
                editor.prefill("boxHideBackground", !!props.hideBackground, forceDefaults);
                editor.prefill("boxShowGiftBox", props.showGiftBox !== false, forceDefaults);
                editor.prefill("boxShowRewardPopup", props.showRewardPopup !== false, forceDefaults);
                editor.prefill("boxShowItemContent", props.showItemContent !== false, forceDefaults);
                editor.prefill("boxDrawMode", normalizeDrawMode(props.drawMode), forceDefaults);
                editor.prefill("boxGlowColor", props.glowColor || "", forceDefaults);
                editor.prefill("boxAccentColor", props.accentColor || "", forceDefaults);
                editor.prefill("boxTextColor", props.textColor || "", forceDefaults);
                editor.prefill("boxSubtitleColor", props.subtitleColor || "", forceDefaults);
                editor.prefill("boxValueColor", props.valueColor || "", forceDefaults);
                editor.prefill("boxPopupBackgroundColor", props.popupBackgroundColor || "", forceDefaults);
                editor.prefill("boxPopupBorderColor", props.popupBorderColor || "", forceDefaults);
                editor.prefill("boxPopupGlowColor", props.popupGlowColor || "", forceDefaults);
                editor.prefill("boxPopupShineColor", props.popupShineColor || "", forceDefaults);
                editor.prefill("boxBodyColor", props.boxBodyColor || "", forceDefaults);
                editor.prefill("boxLidColor", props.boxLidColor || "", forceDefaults);
                editor.prefill("boxBorderColor", props.boxBorderColor || "", forceDefaults);
                editor.prefill("boxBandColor", props.boxBandColor || "", forceDefaults);
                editor.prefill("boxIconColor", props.boxIconColor || "", forceDefaults);
                editor.prefill("boxShineColor", props.boxShineColor || "", forceDefaults);
                editor.prefill("boxFontFamily", props.fontFamily || "", forceDefaults);
                isApplyingBoxDetails = false;
            };
            const applyBoxDetails = () => {
                const forceDefaults = false;
                if ($scope.effect.action !== "editLootBox" || isApplyingBoxDetails) {
                    return;
                }
                const details = $scope.lootBoxDetails || defaultBoxDetails();
                const overlay = {
                    ...defaultOverlaySnapshot(),
                    ...(details.overlaySettings || {}),
                };
                const props = {
                    ...defaultBoxProps(),
                    ...(details.props || {}),
                };
                isApplyingBoxDetails = true;
                editor.prefill("boxDisplayName", details.displayName || "", forceDefaults);
                editor.prefill("boxOverlayInstance", overlay.overlayInstance || "", forceDefaults);
                editor.prefill("boxOverlayDurationMs", toStringValue(overlay.durationMs), forceDefaults);
                editor.prefill("boxLengthSeconds", toStringValue(overlay.lengthSeconds), forceDefaults);
                editor.prefill("boxRevealDelayMs", toStringValue(props.revealDelayMs), forceDefaults);
                editor.prefill("boxRevealHoldMs", toStringValue(props.revealHoldMs), forceDefaults);
                editor.prefill("boxExitDurationMs", toStringValue(props.exitDurationMs), forceDefaults);
                editor.prefill("boxBackgroundGradientStart", props.backgroundGradientStart || "", forceDefaults);
                editor.prefill("boxBackgroundGradientEnd", props.backgroundGradientEnd || "", forceDefaults);
                editor.prefill("boxHideBackground", !!props.hideBackground, forceDefaults);
                editor.prefill("boxShowGiftBox", props.showGiftBox !== false, forceDefaults);
                editor.prefill("boxShowRewardPopup", props.showRewardPopup !== false, forceDefaults);
                editor.prefill("boxShowItemContent", props.showItemContent !== false, forceDefaults);
                editor.prefill("boxDrawMode", normalizeDrawMode(props.drawMode), forceDefaults);
                editor.prefill("boxGlowColor", props.glowColor || "", forceDefaults);
                editor.prefill("boxAccentColor", props.accentColor || "", forceDefaults);
                editor.prefill("boxTextColor", props.textColor || "", forceDefaults);
                editor.prefill("boxSubtitleColor", props.subtitleColor || "", forceDefaults);
                editor.prefill("boxValueColor", props.valueColor || "", forceDefaults);
                editor.prefill("boxPopupBackgroundColor", props.popupBackgroundColor || "", forceDefaults);
                editor.prefill("boxPopupBorderColor", props.popupBorderColor || "", forceDefaults);
                editor.prefill("boxPopupGlowColor", props.popupGlowColor || "", forceDefaults);
                editor.prefill("boxPopupShineColor", props.popupShineColor || "", forceDefaults);
                editor.prefill("boxBodyColor", props.boxBodyColor || "", forceDefaults);
                editor.prefill("boxLidColor", props.boxLidColor || "", forceDefaults);
                editor.prefill("boxBorderColor", props.boxBorderColor || "", forceDefaults);
                editor.prefill("boxBandColor", props.boxBandColor || "", forceDefaults);
                editor.prefill("boxIconColor", props.boxIconColor || "", forceDefaults);
                editor.prefill("boxShineColor", props.boxShineColor || "", forceDefaults);
                editor.prefill("boxFontFamily", props.fontFamily || "", forceDefaults);
                isApplyingBoxDetails = false;
            };
            const loadLootBoxDetails = () => {
                const lootBoxId: string = $scope.effect.lootBoxId;
                if (!lootBoxId) {
                    safeApply(() => {
                        $scope.lootBoxDetails = defaultBoxDetails();
                        resetBoxFieldsToDefaults();
                    });
                    return;
                }
                safeApply(() => {
                    $scope.lootBoxDetails = defaultBoxDetails();
                    if ($scope.effect.action === "editLootBox") {
                        resetBoxFieldsToDefaults();
                    }
                });
                backendCommunicator
                    .fireEventAsync("msgg-lootbox:getDetails", { lootBoxId })
                    .then((details: any) => {
                        safeApply(() => {
                            const overlay = {
                                ...defaultOverlaySnapshot(),
                                ...(details?.overlaySettings || {}),
                            };
                            const props = {
                                ...defaultBoxProps(),
                                ...(details?.props || {}),
                            };
                            $scope.lootBoxDetails = {
                                displayName: details?.displayName || lootBoxId,
                                overlaySettings: overlay,
                                props,
                            };
                            if ($scope.effect.action === "editLootBox") {
                                applyBoxDetails();
                                if ($scope.effect.selectionMode === "manual") {
                                    syncBoxSettingValue();
                                }
                            }
                        });
                    })
                    .catch((error: any) => {
                        if (error.cancelled) return;
                        safeApply(() => {
                            $scope.lootBoxDetails = defaultBoxDetails();
                            resetBoxFieldsToDefaults();
                        });
                    });
            };
            $scope.resetBoxDefaults = () => {
                resetBoxFieldsToDefaults(true);
            };
            resetBoxFieldsToDefaults();
            $scope.refreshLootBoxes = () => {
                backendCommunicator
                    .fireEventAsync("msgg-lootbox:getLootBoxes")
                    .then((boxes: Array<{
                        id: string;
                        displayName: string;
                    }>) => {
                        safeApply(() => {
                            $scope.knownLootBoxes = Array.isArray(boxes) ? boxes : [];
                        });
                    })
                    .catch((error: any) => {
                        if (error.cancelled) return;
                        safeApply(() => {
                            $scope.knownLootBoxes = [];
                        });
                    });
            };
            $scope.selectLootBox = (box: {
                id: string;
            }) => {
                if (!box) {
                    return;
                }
                $scope.effect.lootBoxId = box.id;
            };
            let isSyncingSelection = false;
            let isApplyingEditDefaults = false;
            let isApplyingTimingDefaults = false;
            const clearEditFields = () => {
                isApplyingEditDefaults = true;
                $scope.effect.label = "";
                $scope.effect.value = "";
                $scope.effect.subtitle = "";
                $scope.effect.weight = defaults.weight;
                $scope.effect.maxWins = null;
                $scope.effect.imageMode = defaults.imageMode;
                $scope.effect.imageUrl = "";
                $scope.effect.imageFile = "";
                $scope.effect.accentColor = "";
                isApplyingEditDefaults = false;
            };
            const clearTimingValue = () => {
                isApplyingTimingDefaults = true;
                $scope.effect.timingValue = "";
                isApplyingTimingDefaults = false;
            };
            function syncEditFields(): void {
                if ($scope.effect.action !== "editItem" || isApplyingEditDefaults) {
                    return;
                }
                const itemId = $scope.effect.selectionMode === "manual"
                    ? $scope.effect.manualItemId
                    : $scope.effect.itemId;
                if (!itemId) {
                    clearEditFields();
                    return;
                }
                const selected = $scope.lootBoxInventoryMap[itemId];
                if (!selected) return;
                isApplyingEditDefaults = true;
                editor.prefill("label", selected.label || "");
                editor.prefill("value", selected.value || "");
                editor.prefill("subtitle", selected.subtitle || "");
                editor.prefill("weight", selected.weight ?? defaults.weight);
                editor.prefill("maxWins", selected.maxWins === null || selected.maxWins === undefined ? null : selected.maxWins);
                editor.prefill("accentColor", selected.accentColor || "");
                const imageMode = selected.imageMode === "local" ? "local" : "url";
                editor.prefill("imageMode", imageMode);
                if (imageMode === "local") {
                    editor.prefill("imageFile", selected.imageFile || "");
                    editor.prefill("imageUrl", "");
                }
                else {
                    editor.prefill("imageUrl", selected.imageUrl || "");
                    editor.prefill("imageFile", "");
                }
                isApplyingEditDefaults = false;
            }
            function syncItemSettingValue(): void {
                if ($scope.effect.action !== "editItem" || $scope.effect.selectionMode !== "manual") {
                    return;
                }
                const itemId = $scope.effect.manualItemId;
                const fieldType = $scope.effect.itemSetting?.type;
                if (!itemId || !fieldType) {
                    if ($scope.effect.itemSetting) {
                        editor.prefill("itemSetting.value", "");
                    }
                    return;
                }
                const selected = $scope.lootBoxInventoryMap[itemId];
                if (!selected) return;
                if ($scope.effect.itemSetting) {
                    switch (fieldType) {
                        case 'label':
                            editor.prefill("itemSetting.value", selected.label || "");
                            break;
                        case 'value':
                            editor.prefill("itemSetting.value", selected.value || "");
                            break;
                        case 'subtitle':
                            editor.prefill("itemSetting.value", selected.subtitle || "");
                            break;
                        case 'weight':
                            editor.prefill("itemSetting.value", selected.weight ?? defaults.weight);
                            break;
                        case 'maxWins':
                            editor.prefill("itemSetting.value", selected.maxWins ?? "");
                            break;
                        case 'accentColor':
                            editor.prefill("itemSetting.value", selected.accentColor || "");
                            break;
                        case 'imageUrl':
                            editor.prefill("itemSetting.value", selected.imageUrl || "");
                            break;
                        case 'imageFile':
                            editor.prefill("itemSetting.value", selected.imageFile || "");
                            break;
                        default:
                            editor.prefill("itemSetting.value", "");
                    }
                }
            }
            function syncBoxSettingValue(): void {
                if ($scope.effect.action !== "editLootBox" || $scope.effect.selectionMode !== "manual") {
                    return;
                }
                const settingType = $scope.effect.setting?.type;
                if (!settingType || !$scope.lootBoxDetails) {
                    if ($scope.effect.setting) {
                        editor.prefill("setting.value", "");
                    }
                    return;
                }
                const details = $scope.lootBoxDetails;
                const overlay = details.overlaySettings || {};
                const props = details.props || {};
                if ($scope.effect.setting) {
                    switch (settingType) {
                        case 'backgroundGradientStart':
                            editor.prefill("setting.value", props.backgroundGradientStart || "");
                            break;
                        case 'backgroundGradientEnd':
                            editor.prefill("setting.value", props.backgroundGradientEnd || "");
                            break;
                        case 'glowColor':
                            editor.prefill("setting.value", props.glowColor || "");
                            break;
                        case 'accentColor':
                            editor.prefill("setting.value", props.accentColor || "");
                            break;
                        case 'textColor':
                            editor.prefill("setting.value", props.textColor || "");
                            break;
                        case 'subtitleColor':
                            editor.prefill("setting.value", props.subtitleColor || "");
                            break;
                        case 'valueColor':
                            editor.prefill("setting.value", props.valueColor || "");
                            break;
                        case 'popupBackgroundColor':
                            editor.prefill("setting.value", props.popupBackgroundColor || "");
                            break;
                        case 'popupBorderColor':
                            editor.prefill("setting.value", props.popupBorderColor || "");
                            break;
                        case 'popupGlowColor':
                            editor.prefill("setting.value", props.popupGlowColor || "");
                            break;
                        case 'popupShineColor':
                            editor.prefill("setting.value", props.popupShineColor || "");
                            break;
                        case 'boxBodyColor':
                            editor.prefill("setting.value", props.boxBodyColor || "");
                            break;
                        case 'boxLidColor':
                            editor.prefill("setting.value", props.boxLidColor || "");
                            break;
                        case 'boxBorderColor':
                            editor.prefill("setting.value", props.boxBorderColor || "");
                            break;
                        case 'boxBandColor':
                            editor.prefill("setting.value", props.boxBandColor || "");
                            break;
                        case 'boxIconColor':
                            editor.prefill("setting.value", props.boxIconColor || "");
                            break;
                        case 'boxShineColor':
                            editor.prefill("setting.value", props.boxShineColor || "");
                            break;
                        case 'fontFamily':
                            editor.prefill("setting.value", props.fontFamily || "");
                            break;
                        case 'hideBackground':
                            editor.prefill("setting.value", !!props.hideBackground);
                            break;
                        case 'showGiftBox':
                            editor.prefill("setting.value", props.showGiftBox !== false);
                            break;
                        case 'showRewardPopup':
                            editor.prefill("setting.value", props.showRewardPopup !== false);
                            break;
                        case 'showItemContent':
                            editor.prefill("setting.value", props.showItemContent !== false);
                            break;
                        case 'drawMode':
                            editor.prefill("setting.value", normalizeDrawMode(props.drawMode));
                            break;
                        case 'revealDelayMs':
                            editor.prefill("setting.value", props.revealDelayMs ?? 0);
                            break;
                        case 'revealHoldMs':
                            editor.prefill("setting.value", props.revealHoldMs ?? 0);
                            break;
                        case 'exitDurationMs':
                            editor.prefill("setting.value", props.exitDurationMs ?? 0);
                            break;
                        case 'lengthSeconds':
                            editor.prefill("setting.value", overlay.lengthSeconds ?? 0);
                            break;
                        case 'durationMs':
                            editor.prefill("setting.value", overlay.durationMs ?? 0);
                            break;
                        case 'overlayInstance':
                            editor.prefill("setting.value", overlay.overlayInstance || "");
                            break;
                        case 'displayName':
                            editor.prefill("setting.value", details.displayName || "");
                            break;
                        default:
                            editor.prefill("setting.value", "");
                    }
                }
            }
            $scope.$watch(() => $scope.effect.itemSetting?.type, () => {
                if ($scope.effect.action === "editItem" && $scope.effect.selectionMode === "manual") {
                    syncItemSettingValue();
                }
            });
            $scope.$watch(() => $scope.effect.lootBoxDisplay, (newDisplay: string) => {
                if (isSyncingSelection) {
                    return;
                }
                if (newDisplay && newDisplay !== $scope.effect.lootBoxId) {
                    isSyncingSelection = true;
                    $scope.effect.lootBoxId = newDisplay;
                    isSyncingSelection = false;
                }
            });
            $scope.$watch(() => $scope.effect.lootBoxId, (newValue: string, oldValue: string) => {
                if (isSyncingSelection) {
                    return;
                }
                if (newValue !== oldValue) {
                    loadLootBoxDetails();
                    if ($scope.effect.action === "removeLootBox") {
                        $scope.effect.confirmRemove = "";
                    }
                }
                if (newValue && newValue !== $scope.effect.lootBoxDisplay) {
                    isSyncingSelection = true;
                    $scope.effect.lootBoxDisplay = newValue;
                    isSyncingSelection = false;
                }
                if ($scope.effect.action === "editLootBox" && $scope.effect.selectionMode === "manual") {
                    syncBoxSettingValue();
                }
            });
            $scope.$watch(() => $scope.effect.setting?.type, () => {
                if ($scope.effect.action === "editLootBox" && $scope.effect.selectionMode === "manual") {
                    syncBoxSettingValue();
                }
            });
            $scope.$watch(() => $scope.effect.action, (newAction: LootBoxManagerAction) => {
                if (newAction === "editLootBox") {
                    if ($scope.effect.lootBoxId) {
                        loadLootBoxDetails();
                    }
                }
                if ($scope.effect.confirmRemove !== undefined) {
                    $scope.effect.confirmRemove = "";
                }
            });
            $scope.refreshLootBoxes();
            configureInventory($scope, backendCommunicator, editor, { syncEditFields, syncItemSettingValue });
            loadLootBoxDetails();
        }, configureManagerInventory), optionsValidator: validateManager, onTriggerEvent: async (event) => {
            try {
                const result = await runOperation(async () => manage(event.effect, event.sendDataToOverlay, event.abortSignal));
                finishUiOpen((event.effect as any).uiRequestId, result);
                return result;
            }
            catch (error) {
                logger.error('Loot box effect failed', error);
                const result = { success: false, reason: error instanceof Error ? error.message : String(error) };
                finishUiOpen((event.effect as any).uiRequestId, result);
                return result;
            }
        }, overlayExtension: { dependencies: lootOverlayDependencies, event: { name: 'msgg-lootbox-manager', onOverlayEvent: onLootOverlayEvent } }
    };
}

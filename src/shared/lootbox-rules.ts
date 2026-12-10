import { randomInt } from 'node:crypto';
import type { LootBoxInventoryItem, LootBoxInventoryView, LootBoxOverlaySettings, LootBoxProps, DrawMode } from '../types/types';
const sanitizeIdentifier = (value: string): string => {
    const trimmed = (value ?? "").trim().toLowerCase();
    if (!trimmed) {
        return "";
    }
    return trimmed
        .replace(/\s+/g, "-")
        .replace(/[^a-z0-9_-]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");
};
export const sanitizeLootBoxId = (value: string): string => sanitizeIdentifier(value);
export const sanitizeItemId = (value: string): string => sanitizeIdentifier(value);
const cloneInventoryItem = (item: LootBoxInventoryItem): LootBoxInventoryItem => ({
    ...item,
});
export const toInventoryView = (item: LootBoxInventoryItem): LootBoxInventoryView => ({
    ...cloneInventoryItem(item),
    remaining: item.maxWins === null ? null : Math.max(0, item.maxWins - item.wins),
});
export const DEFAULT_LOOTBOX_PROPS: LootBoxProps = {
    backgroundGradientStart: "#090e36",
    backgroundGradientEnd: "#2a0c41",
    hideBackground: false,
    showGiftBox: true,
    showRewardPopup: true,
    showItemContent: true,
    drawMode: "random",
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
    items: [],
};
export const DEFAULT_OVERLAY_SETTINGS: LootBoxOverlaySettings = {
    lengthSeconds: 15,
    durationMs: 2200,
    overlayInstance: undefined,
};
export const getValidSelectableItems = (items: LootBoxInventoryItem[]): LootBoxInventoryItem[] => items.filter((item) => {
    if (!item) {
        return false;
    }
    const weight = Number(item.weight) || 0;
    if (weight <= 0) {
        return false;
    }
    if (item.maxWins === null) {
        return true;
    }
    return item.wins < item.maxWins;
});
const CRYPTO_RANDOM_SCALE = 0x100000000;
const randomUnit = (): number => randomInt(CRYPTO_RANDOM_SCALE) / CRYPTO_RANDOM_SCALE;
const gcd = (left: number, right: number): number => {
    let a = Math.abs(left);
    let b = Math.abs(right);
    while (b) {
        const next = a % b;
        a = b;
        b = next;
    }
    return a || 1;
};
export const normalizeTicketWeights = (items: LootBoxInventoryItem[], weightModifier: (item: LootBoxInventoryItem) => number = () => 1): Array<{
    item: LootBoxInventoryItem;
    tickets: number;
}> => {
    const largest = items.reduce((max, item) => Math.max(max, Number(item.weight)), 0);
    const scale = largest > 1e100 ? 1000 / largest : 1000;
    const raw = items
        .map((item) => {
            const weight = Number(item.weight) || 0;
            const modifier = weightModifier(item);
            if (weight <= 0 || modifier <= 0) {
                return { item, tickets: 0 };
            }
            return {
                item,
                tickets: Math.max(1, Math.round(weight * scale * modifier)),
            };
        })
        .filter((entry) => entry.tickets > 0);
    if (!raw.length) {
        return [];
    }
    const divisor = raw.reduce((current, entry) => gcd(current, entry.tickets), raw[0].tickets);
    const reduced = raw.map((entry) => ({
        item: entry.item,
        tickets: Math.max(1, Math.floor(entry.tickets / divisor)),
    }));
    const total = reduced.reduce((sum, entry) => sum + entry.tickets, 0);
    const maxTickets = 10000;
    if (total <= maxTickets) {
        return reduced;
    }
    return reduced.map((entry) => ({
        item: entry.item,
        tickets: Math.max(1, Math.round((entry.tickets / total) * maxTickets)),
    }));
};
export const weightedSelect = (items: LootBoxInventoryItem[], weightModifier?: (item: LootBoxInventoryItem) => number): LootBoxInventoryItem | undefined => {
    const valid = getValidSelectableItems(items);
    if (!valid.length) {
        return undefined;
    }
    const weighted = valid
        .map((item) => {
            const weight = Number(item.weight) || 0;
            const modifier = weightModifier?.(item) ?? 1;
            return {
                item,
                weight: weight > 0 && modifier > 0 ? weight * modifier : 0,
            };
        })
        .filter((entry) => entry.weight > 0);
    // Rescale only if summation would overflow, ordinary draw ratios stay unchanged.
    if (!Number.isFinite(weighted.reduce((sum, current) => sum + current.weight, 0))) {
        const largest = weighted.reduce((max, entry) => Math.max(max, entry.weight), 0);
        weighted.forEach(entry => { entry.weight /= largest; });
    }
    const total = weighted.reduce((sum, current) => sum + current.weight, 0);
    if (total <= 0) {
        return undefined;
    }
    let ticket = randomUnit() * total;
    for (const entry of weighted) {
        if (ticket < entry.weight) {
            return entry.item;
        }
        ticket -= entry.weight;
    }
    return weighted[weighted.length - 1]?.item;
};
export const normalizeDrawMode = (value: unknown): DrawMode => {
    if (value === "shuffleBag" || value === "antiStreak" || value === "random") {
        return value;
    }
    return "random";
};

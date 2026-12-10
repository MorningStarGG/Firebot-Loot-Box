import { randomInt, randomUUID } from 'node:crypto';
import type { DatabaseRoot, Repository } from './database';
import type { LootBoxInventoryItem, LootBoxInventoryView, LootBoxItem, LootBoxRecord, LootBoxOverlaySettings, LootBoxProps, LootBoxSelection, LootBoxSourceType } from '../types/types';
import { DEFAULT_LOOTBOX_PROPS, DEFAULT_OVERLAY_SETTINGS, sanitizeLootBoxId, sanitizeItemId, normalizeDrawMode, toInventoryView, getValidSelectableItems, weightedSelect, normalizeTicketWeights } from '../shared/lootbox-rules';
export interface InventoryHooks {
    event(name: string, data: Record<string, unknown>): Promise<void>;
    error(error: unknown): void;
    changed?(change: { generation: string; revision: number; ids: string[]; areas: string[] }): void;
}
const own = <T>(record: Record<string, T>, key: string) => Object.hasOwn(record, key) ? record[key] : undefined;
const put = <T>(record: Record<string, T>, key: string, value: T) => { Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true }); };
const now = () => new Date().toISOString();
export function stockCount(value: unknown): number {
    const number = Number(value);
    if (!['number', 'string'].includes(typeof value) || String(value).trim() === '' || !Number.isSafeInteger(number) || number < 0)
        throw new Error('Stock counts must be finite, nonnegative safe integers');
    return number;
}
function cap(value: unknown) { return value == null || value === '' ? null : stockCount(value); }
function weight(value: unknown, fallback = 1) {
    const number = value == null ? fallback : Number(value);
    if ((value != null && !['number', 'string'].includes(typeof value)) || !Number.isFinite(number) || number <= 0)
        throw new Error('Weight must be a positive finite number');
    return number;
}
function milliseconds(value: unknown) {
    const number = Number(value);
    if (value == null || value === '' || !Number.isFinite(number) || number < 0 || number > Number.MAX_SAFE_INTEGER)
        throw new Error('Timing must be a finite, nonnegative number');
    return Math.floor(number);
}
export function normalizeProps(input: Partial<LootBoxProps> = {}): LootBoxProps {
    const props = { ...structuredClone(DEFAULT_LOOTBOX_PROPS), ...input, items: [] };
    if (input.drawMode != null && !['random', 'shuffleBag', 'antiStreak'].includes(input.drawMode))
        throw new Error('Invalid draw mode');
    props.drawMode = normalizeDrawMode(props.drawMode);
    for (const key of ['revealDelayMs', 'revealHoldMs', 'exitDurationMs'] as const)
        props[key] = milliseconds(props[key]);
    for (const key of ['hideBackground', 'showGiftBox', 'showRewardPopup', 'showItemContent'] as const)
        if (typeof props[key] !== 'boolean')
            throw new Error(`Invalid ${key}`);
    for (const key of ['popupBorderColor', 'popupGlowColor', 'boxBodyColor', 'boxLidColor', 'boxBorderColor'] as const)
        if (input[key] === undefined)
            props[key] = props.accentColor;
    return props;
}
export function normalizeItem(input: Partial<LootBoxItem>, id: string, current?: LootBoxInventoryItem): LootBoxInventoryItem {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        throw new Error('Each reward must be an object');
    const item = { ...current, ...input };
    for (const key of ['label', 'value', 'subtitle', 'imageUrl', 'imageFile', 'accentColor'] as const)
        if (item[key] != null && typeof item[key] !== 'string')
            throw new Error(`Invalid reward ${key}`);
    if (!item.label?.trim() && !item.value && !item.imageUrl && !item.imageFile)
        throw new Error('Reward needs a label, value, or image');
    if (item.imageMode != null && !['local', 'url'].includes(item.imageMode))
        throw new Error('Invalid image mode');
    const stamp = now();
    return {
        ...item, id, label: item.label?.trim() || '', value: item.value || '', weight: weight(item.weight, current?.weight),
        maxWins: cap(item.maxWins), wins: input.wins !== undefined ? stockCount(input.wins) : current?.wins || 0,
        createdAt: current?.createdAt || stamp, updatedAt: stamp
    };
}
function sameReward(a: LootBoxInventoryItem, b: LootBoxInventoryItem) {
    return ['label', 'value', 'subtitle', 'weight', 'maxWins', 'wins', 'imageMode', 'imageUrl', 'imageFile', 'accentColor'].every(key => (a as any)[key] === (b as any)[key]);
}
function requireBox(root: DatabaseRoot, id: string) {
    const box = own(root.lootboxes, id);
    if (!box)
        throw new Error(`Loot box not found: ${id}`);
    return box;
}
function clearBag(box: LootBoxRecord) { box.drawState = { ...box.drawState, shuffleBagItemIds: [] }; }
/** Shared reward mutation rules for effect actions and page actions. */
export function changeReward(box: LootBoxRecord, id: string, action: 'add' | 'edit' | 'remove' | 'stock', updates: Partial<LootBoxItem> = {}, delta = 0) {
    const current = own(box.items, id);
    if (action !== 'add' && !current) return undefined;
    if (action === 'remove') {
        delete box.items[id];
        if (box.lastSelectedItemId === id) box.lastSelectedItemId = undefined;
        box.drawState = { shuffleBagItemIds: box.drawState?.shuffleBagItemIds?.filter(key => key !== id), recentItemIds: box.drawState?.recentItemIds?.filter(key => key !== id) };
        box.updatedAt = now();
        return current;
    }
    if (action === 'stock') {
        if (!Number.isSafeInteger(delta)) throw new Error('Stock adjustment must be an integer');
        if (current!.maxWins === null) throw new Error('Set a finite Max Wins before adjusting stock');
        updates = { maxWins: stockCount(current!.wins + Math.max(0, Math.max(0, current!.maxWins - current!.wins) + delta)) };
    }
    if (action === 'add' && current) throw new Error(`Reward ID already exists: ${id}`);
    const item = normalizeItem(action === 'add' ? { ...updates, wins: 0 } : updates, id, current);
    put(box.items, id, item);
    if (!current || current.weight !== item.weight || current.maxWins !== item.maxWins || current.wins !== item.wins) clearBag(box);
    box.updatedAt = now();
    return item;
}
export class LootBoxManager {
    private state?: DatabaseRoot;
    private loading?: Promise<DatabaseRoot>;
    private generation = randomUUID();
    private revision = 0;
    private tail: Promise<unknown> = Promise.resolve();
    private stopped = false;
    private notifications = new Set<Promise<unknown>>();
    private pending = new Map<string, LootBoxSelection>();
    constructor(private repository: Repository, private hooks: InventoryHooks = { event: async () => { }, error: () => { } }) { }
    private async transaction<T>(mutate: (root: DatabaseRoot) => T, afterCommit?: (result: T) => void): Promise<T> {
        if (this.stopped)
            throw new Error('Loot box plugin is unloading');
        const operation = this.tail.then(async () => {
            const previous = await this.load();
            const root = structuredClone(previous);
            const result = mutate(root);
            await this.repository.write(root);
            this.state = root;
            const snapshot = structuredClone(result);
            afterCommit?.(snapshot);
            const ids = [...new Set([...Object.keys(previous.lootboxes), ...Object.keys(root.lootboxes)])]
                .filter(id => JSON.stringify(previous.lootboxes[id]) !== JSON.stringify(root.lootboxes[id]));
            const areas = ids.length ? ['summary', 'configuration', 'inventory'] : [];
            if (JSON.stringify(previous.templates) !== JSON.stringify(root.templates)) areas.push('templates');
            if (areas.length) {
                try { this.hooks.changed?.({ generation: this.generation, revision: ++this.revision, ids, areas }); }
                catch (error) { this.hooks.error(error); }
            }
            return snapshot;
        });
        this.tail = operation.catch(() => { });
        return operation;
    }
    private load(): Promise<DatabaseRoot> { return this.state ? Promise.resolve(this.state) : this.loading ||= this.repository.read().then(root => this.state = root); }
    private async read() { await this.tail; return this.load(); }
    /** Internal UI projections and writes share the same committed state and transaction boundary. */
    async query<T>(project: (root: DatabaseRoot) => T): Promise<T> { return structuredClone(project(await this.read())); }
    async mutate<T>(mutate: (root: DatabaseRoot) => T): Promise<T> {
        return this.transaction(root => {
            const before = structuredClone(root.lootboxes);
            const result = mutate(root);
            const invalidated: [string, string?][] = [];
            for (const [id, box] of Object.entries(before)) {
                if (!Object.hasOwn(root.lootboxes, id)) invalidated.push([id]);
                else for (const [key, item] of Object.entries(box.items)) {
                    const current = root.lootboxes[id].items[key];
                    if (!current || !sameReward(item, current)) invalidated.push([id, key]);
                }
            }
            return { result, invalidated };
        }, value => value.invalidated.forEach(([id, key]) => this.invalidate(id, key))).then(value => value.result);
    }
    private id(raw: string) {
        const id = sanitizeLootBoxId(raw); if (!id)
            throw new Error('A valid loot box ID is required'); return id;
    }
    private invalidate(id: string, itemId?: string) {
        for (const [key, selection] of this.pending)
            if (selection.lootBoxId === id && (!itemId || selection.item.id === itemId))
                this.pending.delete(key);
    }
    async listLootBoxes() { return structuredClone(Object.values((await this.read()).lootboxes)); }
    async getLootBox(raw: string) { const id = sanitizeLootBoxId(raw); return id ? structuredClone(own((await this.read()).lootboxes, id)) : undefined; }
    async getInventory(raw: string): Promise<LootBoxInventoryView[] | undefined> { const box = await this.getLootBox(raw); return box ? Object.values(box.items).map(toInventoryView) : undefined; }
    private allocate(items: Record<string, LootBoxInventoryItem>, input: LootBoxItem) {
        const requested = input.id ? sanitizeItemId(input.id) : '';
        if (input.id && !requested)
            throw new Error('Invalid reward ID');
        const base = requested || sanitizeItemId(input.label || input.value || '') || `item-${randomUUID()}`;
        if (requested && own(items, requested))
            throw new Error(`Reward ID already exists: ${requested}`);
        let id = base, suffix = 1;
        while (Object.hasOwn(items, id))
            id = `${base}-${suffix++}`;
        return id;
    }
    private newBox(id: string): LootBoxRecord {
        const stamp = now();
        return {
            id, displayName: id, source: 'manager', props: normalizeProps(), items: {},
            createdAt: stamp, updatedAt: stamp, totalOpens: 0, overlaySettings: { ...DEFAULT_OVERLAY_SETTINGS }, drawState: {}
        };
    }
    async syncLootBox(options: {
        id: string;
        displayName?: string;
        source: LootBoxSourceType;
        props: LootBoxProps;
        items: LootBoxItem[];
        overlaySettings?: LootBoxOverlaySettings;
    }) {
        return this.mutate(root => this.configureRecord(root, options));
    }
    /** Configuration upserts preserve wins and omitted reward, no presentation side effects. */
    configureRecord(root: DatabaseRoot, options: Parameters<LootBoxManager['syncLootBox']>[0]): LootBoxRecord {
        const id = this.id(options.id);
        if (!Array.isArray(options.items))
            throw new Error('Loot import must be an array of rewards');
        const box = own(root.lootboxes, id) || this.newBox(id);
        const originalItems = structuredClone(box.items), seen = new Set<string>();
        let rebuild = box.props.drawMode !== options.props.drawMode;
        for (const input of options.items) {
            if (!input || typeof input !== 'object' || Array.isArray(input))
                throw new Error('Invalid reward in import');
            let key = input.id ? sanitizeItemId(input.id) : '';
            if (input.id && !key)
                throw new Error('Invalid reward ID');
            if (!input.id) {
                const matches = Object.values(originalItems).filter(old => old.label.trim().toLowerCase() === String(input.label || '').trim().toLowerCase() && old.value.trim().toLowerCase() === String(input.value || '').trim().toLowerCase());
                if (matches.length > 1)
                    throw new Error('Ambiguous legacy rewards: provide explicit item IDs');
                key = matches[0]?.id || this.allocate(box.items, input);
            }
            if (seen.has(key))
                throw new Error(`Duplicate reward ID in import: ${key}`);
            seen.add(key);
            const current = own(box.items, key);
            // Configuration imports never reset wins, even if a JSON payload contains a wins field.
            const updated = normalizeItem({ ...input, wins: current?.wins || 0 }, key, current);
            if (!current || current.weight !== updated.weight || current.maxWins !== updated.maxWins)
                rebuild = true;
            put(box.items, key, updated);
        }
        box.displayName = options.displayName || box.displayName;
        box.source = options.source;
        box.props = normalizeProps(options.props);
        box.overlaySettings = { ...DEFAULT_OVERLAY_SETTINGS, ...box.overlaySettings, ...options.overlaySettings };
        box.updatedAt = now();
        if (rebuild)
            clearBag(box);
        put(root.lootboxes, id, box);
        return box;
    }
    async addItem(raw: string, item: LootBoxItem) {
        const id = this.id(raw);
        return this.transaction(root => {
            const box = own(root.lootboxes, id) || this.newBox(id);
            const key = this.allocate(box.items, item), created = changeReward(box, key, 'add', item)!;
            put(root.lootboxes, id, box);
            return created;
        });
    }
    async updateItem(raw: string, itemId: string, updates: Partial<LootBoxItem>) {
        const id = this.id(raw), key = sanitizeItemId(itemId);
        return this.transaction(root => {
            const box = requireBox(root, id), current = own(box.items, key);
            if (!current)
                return undefined;
            return changeReward(box, key, 'edit', updates);
        }, updated => {
            if (updated)
                this.invalidate(id, key);
        });
    }
    async setItemMaxWins(raw: string, itemId: string, value: number | null) { return this.updateItem(raw, itemId, { maxWins: value }); }
    async adjustItemRemaining(raw: string, itemId: string, delta: number) {
        const id = this.id(raw), key = sanitizeItemId(itemId);
        if (!Number.isSafeInteger(delta))
            throw new Error('Stock adjustment must be an integer');
        return this.transaction(root => {
            const box = requireBox(root, id), item = own(box.items, key);
            if (!item)
                return undefined;
            return changeReward(box, key, 'stock', {}, delta);
        }, item => {
            if (item)
                this.invalidate(id, key);
        });
    }
    async removeItem(raw: string, itemId: string) {
        const id = this.id(raw), key = sanitizeItemId(itemId);
        return this.transaction(root => {
            const box = requireBox(root, id);
            if (!Object.hasOwn(box.items, key))
                return false;
            changeReward(box, key, 'remove');
            return true;
        }, removed => {
            if (removed)
                this.invalidate(id, key);
        });
    }
    async removeLootBox(raw: string) {
        const id = this.id(raw);
        return this.transaction(root => {
            if (!Object.hasOwn(root.lootboxes, id))
                return false; delete root.lootboxes[id]; return true;
        }, () => this.invalidate(id));
    }
    async resetLootBox(raw: string) {
        const id = this.id(raw);
        return this.transaction(root => {
            const box = requireBox(root, id);
            for (const item of Object.values(box.items)) {
                item.wins = 0;
                item.lastWonAt = undefined;
                item.updatedAt = now();
            }
            box.lastOpenedAt = undefined;
            box.lastSelectedItemId = undefined;
            box.drawState = {};
            box.updatedAt = now();
            return box;
        }, () => this.invalidate(id));
    }
    async updateLootBoxDetails(raw: string, updates: {
        displayName?: string;
        props?: Partial<LootBoxProps>;
        overlaySettings?: Partial<LootBoxOverlaySettings>;
    }) {
        const id = this.id(raw);
        return this.transaction(root => {
            const box = requireBox(root, id);
            const beforeMode = box.props.drawMode;
            if (updates.displayName !== undefined)
                box.displayName = String(updates.displayName).trim() || id;
            if (updates.props)
                box.props = normalizeProps({ ...box.props, ...updates.props });
            if (updates.overlaySettings) {
                const overlay = { ...DEFAULT_OVERLAY_SETTINGS, ...box.overlaySettings, ...updates.overlaySettings };
                for (const key of ['lengthSeconds', 'durationMs'] as const)
                    if (!Number.isFinite(overlay[key]) || overlay[key] < 0)
                        throw new Error('Invalid overlay timing');
                overlay.overlayInstance = overlay.overlayInstance?.trim() || undefined;
                box.overlaySettings = overlay;
            }
            if (updates.props && ['revealDelayMs', 'revealHoldMs', 'exitDurationMs'].some(key => (updates.props as any)[key] !== undefined)) {
                box.overlaySettings = {
                    ...DEFAULT_OVERLAY_SETTINGS, ...box.overlaySettings,
                    lengthSeconds: Math.max(1, Math.ceil((box.props.revealDelayMs + box.props.revealHoldMs + box.props.exitDurationMs) / 1000)), durationMs: box.props.exitDurationMs
                };
            }
            if (box.props.drawMode !== beforeMode)
                clearBag(box);
            box.updatedAt = now();
            return box;
        });
    }
    async updateTiming(raw: string, updates: {
        lengthSeconds?: number;
        revealDelayMs?: number;
        revealHoldMs?: number;
        exitDurationMs?: number;
    }) {
        const { lengthSeconds, ...props } = updates;
        return this.updateLootBoxDetails(raw, { props, overlaySettings: lengthSeconds !== undefined ? { lengthSeconds } : undefined });
    }
    private select(box: LootBoxRecord, items: LootBoxInventoryItem[]) {
        const mode = normalizeDrawMode(box.props.drawMode);
        if (mode === 'shuffleBag') {
            let bag = (box.drawState?.shuffleBagItemIds || []).filter(id => items.some(item => item.id === id));
            if (!bag.length)
                for (const { item, tickets } of normalizeTicketWeights(items))
                    for (let i = 0; i < tickets; i++)
                        bag.push(item.id);
            if (!bag.length)
                throw new Error('Unable to build shuffle bag');
            const [key] = bag.splice(randomInt(bag.length), 1);
            box.drawState = { ...box.drawState, shuffleBagItemIds: bag };
            return items.find(item => item.id === key)!;
        }
        const recent = box.drawState?.recentItemIds?.length ? box.drawState.recentItemIds : box.lastSelectedItemId ? [box.lastSelectedItemId] : [];
        return weightedSelect(items, mode === 'antiStreak' ? item => [0.25, 0.6, 0.85][recent.indexOf(item.id)] ?? 1 : undefined)!;
    }
    async openLootBox(raw: string): Promise<LootBoxSelection | undefined> {
        const id = this.id(raw);
        const result = await this.transaction(root => {
            const box = requireBox(root, id), available = getValidSelectableItems(Object.values(box.items));
            if (!available.length)
                return { box, selection: undefined };
            const item = this.select(box, available);
            if (!item)
                throw new Error('Unable to select a reward');
            item.wins = stockCount(item.wins + 1);
            item.lastWonAt = now();
            item.updatedAt = now();
            box.lastOpenedAt = now();
            box.lastSelectedItemId = item.id;
            box.updatedAt = now();
            box.totalOpens = stockCount(box.totalOpens + 1);
            box.drawState = { ...box.drawState, recentItemIds: [item.id, ...(box.drawState?.recentItemIds || []).filter(key => key !== item.id)].slice(0, 3) };
            return { box, selection: { drawId: randomUUID(), lootBoxId: id, item, timestamp: now(), record: box } as LootBoxSelection };
        }, result => {
            if (result.selection)
                this.pending.set(result.selection.drawId, structuredClone(result.selection));
        });
        const notify = this.notifyDraw(result.box, result.selection);
        this.notifications.add(notify);
        try {
            await notify;
        }
        finally {
            this.notifications.delete(notify);
        }
        return result.selection;
    }
    private async notifyDraw(box: LootBoxRecord, selection?: LootBoxSelection) {
        const base = { lootBoxId: box.id, lootBoxName: box.displayName, totalOpens: box.totalOpens, timestamp: Date.now() };
        const emit = async (name: string, data: Record<string, unknown>) => {
            try {
                await this.hooks.event(name, data);
            }
            catch (error) {
                this.hooks.error(error);
            }
        };
        if (!selection) {
            await emit('lootBoxEmpty', { ...base, totalItems: Object.keys(box.items).length, depletedItems: Object.values(box.items).filter(item => item.maxWins !== null && item.wins >= item.maxWins).length });
            return;
        }
        const item = selection.item;
        const metadata = {
            ...base, drawId: selection.drawId, itemId: item.id, itemLabel: item.label, itemValue: item.value, itemSubtitle: item.subtitle,
            wins: item.wins, remaining: item.maxWins === null ? null : Math.max(0, item.maxWins - item.wins), maxWins: item.maxWins, weight: item.weight
        };
        await emit('lootBoxOpened', metadata);
        await emit('lootBoxItemWon', { ...metadata, isFirstWin: item.wins === 1 });
        if (item.maxWins !== null && item.wins >= item.maxWins)
            await emit('lootBoxItemDepleted', { ...metadata, remainingItems: getValidSelectableItems(Object.values(box.items)).length });
    }
    getPendingSelection(raw: string, drawId?: string) {
        for (const [key, selection] of this.pending)
            if (Date.now() - Date.parse(selection.timestamp) >= 300000)
                this.pending.delete(key);
        const id = sanitizeLootBoxId(raw), selected = drawId ? this.pending.get(drawId) : [...this.pending.values()].reverse().find(selection => selection.lootBoxId === id);
        return selected?.lootBoxId === id ? structuredClone(selected) : undefined;
    }
    consumePendingSelection(raw: string, drawId?: string) {
        const selection = this.getPendingSelection(raw, drawId);
        if (selection)
            this.pending.delete(selection.drawId);
        return selection;
    }
    toClientItem(item: LootBoxInventoryItem): LootBoxItem { return toInventoryView(item); }
    async dispose() {
        this.stopped = true;
        await this.tail;
        while (this.notifications.size)
            await Promise.allSettled([...this.notifications]);
        this.pending.clear();
    }
}

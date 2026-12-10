import { promises as fs } from 'node:fs';
import type { EffectModel, LootBoxManagerEffectModel, LootBoxItem, LootBoxProps } from '../types/types';
import { lootBoxManager, sanitizeLootBoxId, sanitizeItemId } from '../utility/lootbox-manager';
import { normalizeProps, stockCount } from '../utility/inventory-service';
import { presentation } from '../plugin-runtime';
import type { OverlaySender } from '../overlay/transport';
export async function configure(effect: EffectModel, sender: OverlaySender, abort: AbortSignal, drawId?: string) {
    const id = sanitizeLootBoxId(effect.lootBoxId || '');
    if (!id)
        throw new Error('A valid loot box ID is required');
    const mode = effect.fileOrList || 'list';
    let items: unknown;
    if (mode === 'file') {
        if (!effect.filePath)
            throw new Error('Loot import file path is required');
        const contents = await fs.readFile(effect.filePath, 'utf8');
        try {
            items = JSON.parse(contents.replace(/^\uFEFF/, ''));
        }
        catch {
            throw new Error('Loot import file is not valid JSON');
        }
    }
    else if (mode === 'variable') {
        if (typeof effect.variable !== 'string')
            throw new Error('Loot import variable must contain a JSON array');
        try {
            items = JSON.parse(effect.variable);
        }
        catch {
            throw new Error('Loot import variable is not valid JSON');
        }
    }
    else if (mode === 'list')
        items = effect.EventData?.props?.items;
    else
        throw new Error('Invalid loot source mode');
    if (!Array.isArray(items))
        throw new Error('Loot import must be an array');
    if (abort.aborted)
        throw new Error('Loot box configuration was aborted');
    const props = normalizeProps(effect.EventData?.props);
    await lootBoxManager.syncLootBox({
        id, displayName: effect.lootBoxDisplayName || effect.lootBoxId, source: mode,
        props, items, overlaySettings: { lengthSeconds: Math.max(1, Math.ceil((props.revealDelayMs + props.revealHoldMs + props.exitDurationMs) / 1000)), durationMs: props.exitDurationMs, overlayInstance: effect.overlayInstance }
    });
    const selection = lootBoxManager.consumePendingSelection(id, drawId);
    if (selection)
        await presentation.show(selection, sender, abort, true);
    return { success: true };
}
const itemFromEffect = (effect: LootBoxManagerEffectModel): LootBoxItem => ({
    label: effect.label || '', value: effect.value || '', subtitle: effect.subtitle || '',
    weight: Number(effect.weight ?? 1), maxWins: effect.maxWins == null || effect.maxWins === '' ? null : Number(effect.maxWins),
    imageMode: effect.imageMode === 'local' ? 'local' : 'url', imageUrl: effect.imageMode === 'local' ? '' : effect.imageUrl || '',
    imageFile: effect.imageMode === 'local' ? effect.imageFile || '' : '', accentColor: effect.accentColor || ''
});
const boolean = (value: unknown) => {
    if (value === true || value === 'true')
        return true; if (value === false || value === 'false')
        return false; throw new Error('Invalid boolean setting');
};
export async function manage(effect: LootBoxManagerEffectModel, sender: OverlaySender, abort: AbortSignal) {
    const id = sanitizeLootBoxId(effect.lootBoxId || '');
    if (!id)
        throw new Error('A valid loot box ID is required');
    const mode = effect.selectionMode || 'list', action = effect.action || 'open';
    if (!['list', 'manual'].includes(mode))
        throw new Error('Invalid selection mode');
    const itemId = sanitizeItemId(mode === 'manual' ? effect.manualItemId || '' : effect.itemId || '');
    const requireItem = () => {
        if (!itemId)
            throw new Error('Select a reward to modify'); return itemId;
    };
    switch (action) {
        case 'open': {
            if (abort.aborted)
                throw new Error('Loot draw was aborted');
            const selection = await lootBoxManager.openLootBox(id);
            if (!selection)
                return { success: false, reason: 'No available rewards' };
            if (lootBoxManager.consumePendingSelection(id, selection.drawId))
                await presentation.show(selection, sender, abort, false);
            const item = lootBoxManager.toClientItem(selection.item);
            return { success: true, outputs: { winningItem: item.label, remainingStock: item.remaining === null ? '' : String(item.remaining) } };
        }
        case 'addItem':
            await lootBoxManager.addItem(id, itemFromEffect(effect));
            break;
        case 'editItem': {
            requireItem();
            let updates: Partial<LootBoxItem>;
            if (mode === 'manual') {
                if (!effect.itemSetting)
                    throw new Error('Select a reward setting');
                const { type, value } = effect.itemSetting;
                if (['label', 'value', 'subtitle', 'accentColor'].includes(type))
                    updates = { [type]: String(value ?? '') };
                else if (type === 'weight')
                    updates = { weight: Number(value) };
                else if (type === 'maxWins')
                    updates = { maxWins: value == null || String(value) === '' ? null : stockCount(value) };
                else if (type === 'imageUrl')
                    updates = { imageMode: 'url', imageFile: '', imageUrl: String(value ?? '') };
                else if (type === 'imageFile')
                    updates = { imageMode: 'local', imageUrl: '', imageFile: String(value ?? '') };
                else
                    throw new Error('Invalid reward setting');
            }
            else {
                if (!effect.label && !effect.value && !effect.imageUrl && !effect.imageFile)
                    throw new Error('Reward edit is missing its configuration');
                updates = itemFromEffect(effect);
            }
            if (!await lootBoxManager.updateItem(id, itemId, updates))
                throw new Error('Reward not found');
            break;
        }
        case 'removeItem':
            if (!await lootBoxManager.removeItem(id, requireItem()))
                throw new Error('Reward not found');
            break;
        case 'adjustStock': {
            const count = stockCount(effect.stockAmount);
            if (!count)
                throw new Error('Adjustment must be positive');
            if (!['add', 'subtract'].includes(effect.stockOperation || ''))
                throw new Error('Choose add or subtract');
            if (!await lootBoxManager.adjustItemRemaining(id, requireItem(), effect.stockOperation === 'add' ? count : -count))
                throw new Error('Reward not found');
            break;
        }
        case 'reset':
            await lootBoxManager.resetLootBox(id);
            break;
        case 'removeLootBox':
            if (sanitizeLootBoxId(effect.confirmRemove || '') !== id)
                throw new Error('Removal confirmation does not match the box ID');
            if (!await lootBoxManager.removeLootBox(id))
                throw new Error('Loot box not found');
            break;
        case 'editLootBox': {
            const props: Partial<LootBoxProps> = {};
            const overlay: {
                overlayInstance?: string;
                lengthSeconds?: number;
                durationMs?: number;
            } = {};
            let displayName: string | undefined;
            if (mode === 'manual') {
                if (!effect.setting)
                    throw new Error('Select a loot box setting');
                const { type, value } = effect.setting;
                if (type === 'displayName')
                    displayName = String(value ?? '');
                else if (type === 'overlayInstance')
                    overlay.overlayInstance = String(value ?? '');
                else if (type === 'lengthSeconds' || type === 'durationMs')
                    overlay[type] = Number(value);
                else if (['hideBackground', 'showGiftBox', 'showRewardPopup', 'showItemContent'].includes(type))
                    (props as any)[type] = boolean(value);
                else if (['revealDelayMs', 'revealHoldMs', 'exitDurationMs'].includes(type))
                    (props as any)[type] = Number(value);
                else if (Object.hasOwn(normalizeProps(), type) && type !== ('items' as string))
                    (props as any)[type] = String(value ?? '');
                else
                    throw new Error('Invalid box setting');
            }
            else {
                for (const key of Object.keys(normalizeProps()).filter(key => key !== 'items')) {
                    const field = key.startsWith('box') ? key : `box${key[0].toUpperCase()}${key.slice(1)}`;
                    const value = (effect as any)[field];
                    if (value === undefined)
                        continue;
                    (props as any)[key] = key.endsWith('Ms') ? Number(value) : ['hideBackground', 'showGiftBox', 'showRewardPopup', 'showItemContent'].includes(key) ? boolean(value) : value;
                }
                if (!Object.keys(props).length && effect.boxDisplayName === undefined && effect.boxOverlayInstance === undefined)
                    throw new Error('Loot box edit is missing its configuration');
                displayName = effect.boxDisplayName;
                overlay.overlayInstance = effect.boxOverlayInstance;
            }
            await lootBoxManager.updateLootBoxDetails(id, { props, overlaySettings: overlay, displayName });
            break;
        }
        default: throw new Error('Invalid Manager action');
    }
    return { success: true, outputs: { winningItem: '', remainingStock: '' } };
}

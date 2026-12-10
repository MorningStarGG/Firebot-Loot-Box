import firebot from '@crowbartools/firebot-types';
import { openDatabase } from './utility/database';
import { LootBoxManager, normalizeProps, normalizeItem } from './utility/inventory-service';
import { configurationOf, rewardDefinition } from './shared/configuration';
import { lootBoxManager, setLootBoxManager, DEFAULT_OVERLAY_SETTINGS, sanitizeLootBoxId } from './utility/lootbox-manager';
import { Presentation } from './overlay/transport';
import { LootBoxUiService } from './utility/ui-service';
import { randomUUID } from 'node:crypto';
export let presentation = new Presentation();
export let lootBoxUiService: LootBoxUiService;
const uiResults = new Map<string, { result?: unknown }>();
export function finishUiOpen(id: unknown, result: unknown) {
    if (typeof id === 'string' && uiResults.has(id)) uiResults.get(id)!.result = result;
}
let prepared: Promise<void> | undefined, loaded: Promise<void> | undefined;
let accepting = false, unloading = false;
const active = new Set<Promise<unknown>>(), token = {}, guard = Symbol.for('msgg:lootbox:native-runtime');
export function prepareRuntime() {
    if (!prepared)
        prepared = (async () => {
            const host = globalThis as any;
            if (host[guard] && host[guard] !== token)
                throw new Error('Advanced Loot Box is already enabled. Disable the duplicate copy.');
            host[guard] = token;
            try {
                const repository = await openDatabase(firebot.storage.path);
                setLootBoxManager(new LootBoxManager(repository, {
                    event: async (name, data) => { await firebot.events.trigger('msgg:lootbox-system', name, data); },
                    error: error => firebot.logger.error('Loot box event failed', error),
                    changed: change => firebot.frontendCommunicator.send('msgg:lootbox:changed', change),
                }));
                lootBoxUiService = new LootBoxUiService(lootBoxManager, firebot.storage.path);
                presentation = new Presentation();
            }
            catch (error) {
                if (host[guard] === token)
                    delete host[guard];
                prepared = undefined;
                throw error;
            }
        })();
    return prepared;
}
export function initializeRuntime() {
    if (!loaded)
        loaded = (async () => {
            await prepareRuntime(); if (unloading)
                throw new Error('Plugin is unloading'); accepting = true;
        })();
    return loaded;
}
export async function runOperation<T>(operation: () => Promise<T>) {
    if (!accepting || unloading)
        throw new Error('Advanced Loot Box is not running');
    const task = operation();
    active.add(task);
    try {
        return await task;
    }
    finally {
        active.delete(task);
    }
}
export async function unloadRuntime() {
    accepting = false;
    unloading = true;
    presentation.abortWaits();
    try {
        while (active.size)
            await Promise.allSettled([...active]);
        if (prepared) {
            await prepared.catch(() => { });
            if (lootBoxManager)
                await lootBoxManager.dispose();
        }
    }
    finally {
        presentation.dispose();
        uiResults.clear();
        const host = globalThis as any;
        if (host[guard] === token)
            delete host[guard];
        prepared = undefined;
        loaded = undefined;
        unloading = false;
    }
}
export async function handleEditorRequest(action: string, payload: any) {
    if (action.startsWith('ui:')) return handleUiRequest(action.slice(3), payload || {});
    switch (action.split(':').at(-1)) {
        case 'getLootBoxes': return lootBoxManager.query(root => Object.values(root.lootboxes).map(box => ({ id: box.id, displayName: box.displayName })));
        case 'getItems': return await lootBoxManager.getInventory(payload?.lootBoxId || '') || [];
        case 'getItemsPage': return lootBoxUiService.query({ area: 'inventory', id: payload?.lootBoxId || '', search: payload?.search, page: payload?.page, pageSize: payload?.pageSize, allowMissing: true });
        case 'getItem': return lootBoxUiService.item(payload?.lootBoxId || '', payload?.itemId || '');
        case 'getDetails': return lootBoxManager.query(root => {
            const id = sanitizeLootBoxId(payload?.lootBoxId || '');
            const box = Object.hasOwn(root.lootboxes, id) ? root.lootboxes[id] : undefined;
            return { displayName: box?.displayName || payload?.lootBoxId || '', props: normalizeProps(box?.props), overlaySettings: { ...DEFAULT_OVERLAY_SETTINGS, ...box?.overlaySettings } };
        });
        case 'getTiming': return lootBoxManager.query(root => {
            const id = sanitizeLootBoxId(payload?.lootBoxId || '');
            const props = normalizeProps(Object.hasOwn(root.lootboxes, id) ? root.lootboxes[id].props : undefined);
            return { revealDelayMs: props.revealDelayMs, revealHoldMs: props.revealHoldMs, exitDurationMs: props.exitDurationMs };
        });
        default: throw new Error('Unknown loot box editor request');
    }
}
async function handleUiRequest(action: string, payload: any): Promise<unknown> {
    switch (action) {
        case 'dashboard': return lootBoxUiService.dashboard();
        case 'remember': return lootBoxUiService.resources.preference(String(payload.id || ''));
        case 'configuration': return lootBoxUiService.configuration(payload.id);
        case 'previewTemplateSource': return lootBoxManager.query(root => {
            const box = Object.hasOwn(root.lootboxes, payload.id) ? root.lootboxes[payload.id] : undefined;
            if (!box) throw new Error('Loot box no longer exists');
            return configurationOf(box, true);
        });
        case 'validateReward': return rewardDefinition(normalizeItem(payload.reward, payload.reward?.id || randomUUID()));
        case 'query': return lootBoxUiService.query(payload);
        case 'save': return lootBoxUiService.save(payload);
        case 'reward': return lootBoxUiService.reward(payload);
        case 'previewRewards': return lootBoxUiService.previewRewards(payload);
        case 'previewTemplate': return lootBoxUiService.previewConfiguration(payload.id, (await lootBoxUiService.getTemplate(payload.templateId)).configuration);
        case 'getTemplate': return lootBoxUiService.getTemplate(payload.id);
        case 'saveTemplate': return lootBoxUiService.saveTemplate(payload);
        case 'templateAction': return lootBoxUiService.templateAction(payload);
        case 'exportTemplates': return lootBoxUiService.exportTemplates(payload.ids);
        case 'previewImport': return lootBoxUiService.previewImport(payload.text);
        case 'importTemplates': return lootBoxUiService.importTemplates(payload);
        case 'reset': return lootBoxManager.resetLootBox(payload.id);
        case 'remove': {
            if (payload.confirm !== payload.id) throw new Error('Type the box ID to confirm removal');
            return lootBoxManager.removeLootBox(payload.id);
        }
        case 'open': {
            const requestId = randomUUID(), slot: { result?: unknown } = {};
            uiResults.set(requestId, slot);
            try {
                await firebot.effects.processEffects({
                    trigger: { type: 'manual', metadata: { username: '' } }, effects: {
                        id: randomUUID(), runMode: 'all', list: [{
                            id: randomUUID(), type: 'msgg:loot-box-manager',
                            lootBoxId: payload.id, action: 'open', selectionMode: 'list', uiRequestId: requestId
                        }],
                    }
                });
                if (!slot.result) throw new Error('Firebot did not complete the Open action');
                return slot.result;
            } finally { uiResults.delete(requestId); }
        }
        default: throw new Error('Unknown loot box UI request');
    }
}

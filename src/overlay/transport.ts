import firebot from '@crowbartools/firebot-types';
import { randomUUID } from 'node:crypto';
import type { LootBoxSelection, EventData } from '../types/types';
import { lootBoxManager } from '../utility/lootbox-manager';
import { normalizeProps } from '../utility/inventory-service';
import { customFontWaitMs } from '../shared/fonts';
export type OverlaySender = (data: any, instance?: string) => void;
interface Active {
    sender: OverlaySender;
    instance?: string;
    data: EventData;
    timer: ReturnType<typeof setTimeout>;
}
export class Presentation {
    private generation = randomUUID();
    private active = new Map<string, Active>();
    private waits = new Map<
        string,
        {
            resolve(): void;
            reject(error: Error): void;
        }
    >();
    private stopped = false;
    private sequence = 0;
    acknowledge(uuid: string, generation: string) {
        if (generation !== this.generation || !this.active.has(uuid)) return false;
        this.waits.get(uuid)?.resolve();
        return true;
    }
    private remove(uuid: string) {
        const entry = this.active.get(uuid);
        if (!entry) return;
        this.active.delete(uuid);
        clearTimeout(entry.timer);
        try {
            entry.sender(
                { protocol: 1, type: 'remove', uuid, generation: this.generation, sequence: ++this.sequence },
                entry.instance,
            );
        } catch (error) {
            firebot.logger.warn('Unable to remove loot reveal', error);
        }
    }
    async show(selection: LootBoxSelection, sender: OverlaySender, abort: AbortSignal, wait: boolean) {
        if (this.stopped || abort.aborted) return;
        let record = selection.record;
        try {
            record = (await lootBoxManager.getLootBox(selection.lootBoxId)) || record;
        } catch (error) {
            firebot.logger.warn('Using committed draw configuration because current storage could not be read', error);
        }
        if (this.stopped || abort.aborted) return;
        const props = normalizeProps(record.props);
        if (!props.showGiftBox && !props.showRewardPopup && !props.showItemContent) return;
        const lifetime = props.revealDelayMs + props.revealHoldMs + props.exitDurationMs;
        const selectedItem = lootBoxManager.toClientItem(selection.item);
        if (selectedItem.imageMode === 'local' && selectedItem.imageFile) {
            try {
                selectedItem.imageToken = firebot.webServer.createResourceToken(
                    selectedItem.imageFile,
                    Math.max(1, Math.ceil((lifetime + customFontWaitMs) / 1000)),
                );
            } catch (error) {
                firebot.logger.warn('Unable to prepare loot reward image', error);
            }
        }
        props.items = [selectedItem];
        const data: EventData = {
            uuid: selection.drawId,
            lootBoxId: selection.lootBoxId,
            props,
            selectedItem,
            overlayInstance: record.overlaySettings?.overlayInstance,
            length: Math.max(1, Math.ceil(lifetime / 1000)),
            duration: props.exitDurationMs,
        };
        let cleanup = () => { };
        const acknowledged = wait
            ? new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(
                    () => reject(new Error('Loot reveal acknowledgement timed out')),
                    Math.min(2147483647, props.revealDelayMs + 10000),
                );
                const canceled = () => reject(new Error('Loot reveal was aborted'));
                abort.addEventListener('abort', canceled, { once: true });
                this.waits.set(data.uuid, { resolve, reject });
                cleanup = () => {
                    clearTimeout(timeout);
                    abort.removeEventListener('abort', canceled);
                    this.waits.delete(data.uuid);
                };
            })
            : Promise.resolve();
        this.active.set(data.uuid, {
            sender,
            instance: data.overlayInstance || undefined,
            data,
            timer: setTimeout(() => this.remove(data.uuid), Math.min(2147483647, lifetime + 10000)),
        });
        try {
            sender(
                { protocol: 1, type: 'show', generation: this.generation, sequence: ++this.sequence, ...data },
                data.overlayInstance || undefined,
            );
            await acknowledged;
        } catch (error) {
            if (!this.stopped && !abort.aborted)
                firebot.logger.warn('Loot reward was committed, but presentation did not complete', error);
            this.remove(data.uuid);
        } finally {
            cleanup();
        }
    }
    abortWaits() {
        this.stopped = true;
        for (const waiter of this.waits.values()) waiter.reject(new Error('Loot box plugin is unloading'));
    }
    dispose() {
        this.abortWaits();
        for (const uuid of this.active.keys()) this.remove(uuid);
    }
}
export const lootOverlayDependencies = {
    css: [],
    js: [{ url: '/plugins/lootbox-system/renderer.js', module: false }],
};

/** Serialized by Firebot, the dependency renders in the existing overlay document. */
export const onLootOverlayEvent = (data: any) => {
    if (data?.protocol !== 1 || typeof data.uuid !== 'string') return;
    const renderer = (window as any).__msggLootOverlay;
    if (!renderer) {
        console.error(
            'Advanced Loot Box renderer is unavailable. Refresh the Firebot overlay after updating the plugin.',
        );
        return;
    }
    renderer.apply(data);
};

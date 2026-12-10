import type { EffectModel, LootBoxItem, LootBoxRecord, LootBoxProps } from '../types/types';
import { DEFAULT_LOOTBOX_PROPS } from './lootbox-rules';

export const rewardKeys = ['id', 'label', 'value', 'subtitle', 'weight', 'maxWins', 'imageMode', 'imageUrl', 'imageFile', 'accentColor'] as const;
export function rewardDefinition(item: Partial<LootBoxItem>): LootBoxItem {
    return Object.fromEntries(rewardKeys.filter(key => item[key] !== undefined).map(key => [key, item[key]])) as unknown as LootBoxItem;
}
export function configurationOf(box?: LootBoxRecord, items = false): EffectModel {
    const props = structuredClone(box?.props || DEFAULT_LOOTBOX_PROPS);
    props.items = items && box ? Object.values(box.items).map(rewardDefinition) : [];
    return {
        lootBoxId: box?.id || '', lootBoxDisplayName: box?.displayName || '', fileOrList: 'list',
        overlayInstance: box?.overlaySettings?.overlayInstance || '',
        length: Math.max(1, Math.ceil((props.revealDelayMs + props.revealHoldMs + props.exitDurationMs) / 1000)),
        duration: props.exitDurationMs,
        EventData: { uuid: '', length: 0, duration: props.exitDurationMs, props },
    };
}
export const settingDefaults: LootBoxProps = structuredClone(DEFAULT_LOOTBOX_PROPS);

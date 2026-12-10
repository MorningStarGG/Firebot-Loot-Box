import type { EffectModel, LootBoxManagerEffectModel } from '../types/types';
/** Self-contained arrows: Firebot evaluates these serialized callbacks without module closures. */
export const validateCreate = (effect: EffectModel) => {
    const errors: string[] = [];
    const dynamic = (value: unknown) => typeof value === 'string' && value.includes('$');
    if (!effect.lootBoxId?.trim())
        errors.push('Enter a Loot Box ID');
    if (!effect.fileOrList || effect.fileOrList === 'list') {
        if (!effect.EventData?.props?.items?.length)
            errors.push('Add at least one reward');
        for (const item of effect.EventData?.props?.items || []) {
            if (!item.label && !item.value && !item.imageUrl && !item.imageFile)
                errors.push('Each reward needs a label, value, or image');
            if (item.weight != null && !dynamic(item.weight) && (!Number.isFinite(Number(item.weight)) || Number(item.weight) <= 0))
                errors.push('Reward weights must be positive finite numbers');
            if (item.maxWins != null && String(item.maxWins) !== '' && !dynamic(item.maxWins) && (!Number.isSafeInteger(Number(item.maxWins)) || Number(item.maxWins) < 0))
                errors.push('Max Wins must be a nonnegative integer or blank');
        }
    }
    else if (effect.fileOrList === 'file' && !effect.filePath)
        errors.push('Enter the loot import file path');
    else if (effect.fileOrList === 'variable' && !effect.variable)
        errors.push('Enter a loot import variable');
    for (const key of ['revealDelayMs', 'revealHoldMs', 'exitDurationMs'] as const) {
        const value = effect.EventData?.props?.[key];
        if (!dynamic(value) && (value == null || !Number.isFinite(Number(value)) || Number(value) < 0))
            errors.push('Reveal timing must be zero or greater');
    }
    return [...new Set(errors)];
};
export const validateManager = (effect: LootBoxManagerEffectModel) => {
    const errors: string[] = [], dynamic = (value: unknown) => typeof value === 'string' && value.includes('$');
    if (!effect.lootBoxId?.trim())
        errors.push('Select or enter a loot box ID');
    const action = effect.action || 'open', manual = effect.selectionMode === 'manual';
    if (['editItem', 'removeItem', 'adjustStock'].includes(action) && !(manual ? effect.manualItemId : effect.itemId))
        errors.push('Select or enter a reward ID');
    const numeric = (value: unknown, label: string, integer: boolean, positive: boolean, blank = false) => {
        if (dynamic(value) || (blank && (value == null || value === '')))
            return;
        const number = Number(value);
        if (value == null || value === '' || !Number.isFinite(number) || (integer && !Number.isSafeInteger(number)) || (positive ? number <= 0 : number < 0))
            errors.push(`${label} must be ${positive ? 'positive' : 'nonnegative'}${integer ? ' and an integer' : ''}`);
    };
    if (action === 'addItem' || (action === 'editItem' && !manual)) {
        if (!effect.label && !effect.value && !effect.imageUrl && !effect.imageFile)
            errors.push('Reward needs a label, value, or image');
        numeric(effect.weight, 'Weight', false, true);
        numeric(effect.maxWins, 'Max Wins', true, false, true);
    }
    if (action === 'editItem' && manual) {
        if (!effect.itemSetting)
            errors.push('Select a reward setting');
        else if (effect.itemSetting.type === 'weight')
            numeric(effect.itemSetting.value, 'Weight', false, true);
        else if (effect.itemSetting.type === 'maxWins')
            numeric(effect.itemSetting.value, 'Max Wins', true, false, true);
    }
    if (action === 'adjustStock') {
        numeric(effect.stockAmount, 'Stock adjustment', true, true);
        if (!effect.stockOperation)
            errors.push('Choose add or subtract');
    }
    if (action === 'editLootBox') {
        if (manual) {
            if (!effect.setting)
                errors.push('Select a box setting');
            else if (['revealDelayMs', 'revealHoldMs', 'exitDurationMs', 'lengthSeconds', 'durationMs'].includes(effect.setting.type))
                numeric(effect.setting.value, 'Timing', false, false);
        }
        else
            for (const key of ['boxRevealDelayMs', 'boxRevealHoldMs', 'boxExitDurationMs'] as const)
                if (effect[key] !== undefined)
                    numeric(effect[key], 'Timing', false, false);
    }
    if (action === 'removeLootBox' && !dynamic(effect.confirmRemove)) {
        const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
        if (!effect.confirmRemove || normalize(effect.confirmRemove) !== normalize(effect.lootBoxId || ''))
            errors.push('Type the loot box ID to confirm removal');
    }
    return errors;
};

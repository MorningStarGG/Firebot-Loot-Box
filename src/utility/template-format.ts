import { randomUUID } from 'node:crypto';
import type { EffectModel, LootBoxProps } from '../types/types';
import type { TemplateBundle } from '../types/ui';
import { configurationOf, rewardDefinition } from '../shared/configuration';
import { sanitizeItemId, DEFAULT_LOOTBOX_PROPS } from '../shared/lootbox-rules';
import { normalizeItem, normalizeProps } from './inventory-service';
import { bundleLimit, checkedImage, digest } from './template-resources';

export const object = (input: unknown): input is Record<string, any> => !!input && typeof input === 'object' && !Array.isArray(input);
export function templateName(input: unknown): string {
    if (typeof input !== 'string' || !input.trim() || input.length > 200) throw new Error('Template name must contain 1-200 characters');
    return input.trim();
}
export function templateConfiguration(input: unknown): EffectModel {
    if (!object(input) || !object(input.EventData?.props)) throw new Error('Loot box configuration is required');
    const raw = input.EventData.props, selected: Partial<LootBoxProps> = {};
    for (const key of Object.keys(DEFAULT_LOOTBOX_PROPS) as (keyof LootBoxProps)[]) {
        if (key === 'items' || raw[key] === undefined) continue;
        if (typeof DEFAULT_LOOTBOX_PROPS[key] === 'string' && typeof raw[key] !== 'string') throw new Error(`Invalid setting: ${key}`);
        (selected as any)[key] = raw[key];
    }
    if (!Array.isArray(raw.items)) throw new Error('Rewards must be an array');
    const seen = new Set<string>(), props = normalizeProps(selected);
    props.items = raw.items.map((input: unknown) => {
        if (!object(input)) throw new Error('Each reward must be an object');
        const id = input.id === undefined ? `item-${randomUUID()}` : sanitizeItemId(input.id);
        if (!id || (input.id !== undefined && input.id !== id) || seen.has(id)) throw new Error('Reward IDs must be unique valid identifiers');
        seen.add(id);
        return rewardDefinition(normalizeItem({ ...rewardDefinition(input), wins: 0 }, id));
    });
    const configuration = configurationOf();
    configuration.EventData.props = props;
    return configuration;
}
export function readBundle(text: string): TemplateBundle {
    if (typeof text !== 'string' || Buffer.byteLength(text) > bundleLimit) throw new Error('Template file exceeds 50 MiB');
    let input: any;
    try { input = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error('Template file is not valid JSON'); }
    if (!object(input) || input.format !== 'msgg:lootbox-templates' || input.version !== 1 || !Array.isArray(input.templates)
        || !input.templates.length || input.templates.length > 500 || !object(input.assets)) throw new Error('Unsupported or invalid template bundle');
    const assets: TemplateBundle['assets'] = {};
    for (const [hash, asset] of Object.entries(input.assets)) {
        if (!/^[a-f0-9]{64}$/.test(hash) || !object(asset) || typeof asset.data !== 'string') throw new Error('Invalid image asset');
        const bytes = Buffer.from(asset.data, 'base64');
        if (bytes.toString('base64') !== asset.data || digest(bytes) !== hash || checkedImage(bytes) !== asset.type) throw new Error('Invalid image asset');
        assets[hash] = { type: asset.type, data: asset.data };
    }
    const templates = input.templates.map((entry: unknown) => {
        if (!object(entry) || !object(entry.images) || !object(entry.configuration) || !Array.isArray(entry.configuration.EventData?.props?.items)) throw new Error('Invalid library entry');
        if (entry.description != null && typeof entry.description !== 'string') throw new Error('Invalid template description');
        const raw = structuredClone(entry.configuration), images: Record<string, string> = {};
        for (const item of raw.EventData.props.items) {
            if (!object(item) || typeof item.id !== 'string') throw new Error('Invalid reward');
            delete item.imageToken;
            delete item.imageFile;
            const hash = Object.hasOwn(entry.images, item.id) ? entry.images[item.id] : undefined;
            if (hash !== undefined) {
                if (typeof hash !== 'string' || !Object.hasOwn(assets, hash)) throw new Error('Missing image asset');
                Object.defineProperty(images, item.id, { value: hash, enumerable: true });
                item.imageMode = 'local'; item.imageFile = `asset:${hash}`; item.imageUrl = '';
            }
        }
        if (Object.keys(entry.images).some(id => !raw.EventData.props.items.some((item: any) => item.id === id))) throw new Error('Unknown reward image reference');
        return { name: templateName(entry.name), description: entry.description || '', configuration: templateConfiguration(raw), images };
    });
    return { format: 'msgg:lootbox-templates', version: 1, templates, assets };
}

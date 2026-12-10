import { randomUUID } from 'node:crypto';
import type { EffectModel, LootBoxRecord } from '../types/types';
import type { LootTemplate, TemplateBundle } from '../types/ui';
import type { DatabaseRoot } from './database';
import { LootBoxManager, stockCount, changeReward } from './inventory-service';
import { configurationOf, rewardDefinition } from '../shared/configuration';
import { sanitizeLootBoxId, sanitizeItemId, getValidSelectableItems, toInventoryView } from '../shared/lootbox-rules';
import { templateConfiguration, templateName, readBundle, object } from './template-format';
import { TemplateResources, digest, bundleLimit } from './template-resources';

const own = <T>(map: Record<string, T>, id: string) => Object.hasOwn(map, id) ? map[id] : undefined;
function boxOf(root: DatabaseRoot, id: string) {
    const box = own(root.lootboxes, sanitizeLootBoxId(id));
    if (!box) throw new Error('Loot box no longer exists');
    return box;
}
const revision = (value: unknown): string => digest(JSON.stringify(value, (_key, child) =>
    object(child) ? Object.fromEntries(Object.keys(child).sort().map(key => [key, child[key]])) : child));
const configRevision = (box: LootBoxRecord) => revision([box.createdAt, configurationOf(box)]);
const itemRevision = (item: any) => revision([item.createdAt, rewardDefinition(item)]);
function expected(actual: string, provided: unknown) {
    if (actual !== provided) throw new Error('Stored settings changed. Your draft was kept, reload stored values before saving.');
}
function page<T>(rows: T[], payload: any) {
    const size = Math.max(1, Math.min(100, Math.floor(Number(payload?.pageSize) || 50)));
    const pages = Math.max(1, Math.ceil(rows.length / size)), current = Math.max(1, Math.min(pages, Math.floor(Number(payload?.page) || 1)));
    return { rows: rows.slice((current - 1) * size, current * size), total: rows.length, pages, page: current };
}
export class LootBoxUiService {
    readonly resources: TemplateResources;
    constructor(private manager: LootBoxManager, directory: string) { this.resources = new TemplateResources(directory); }
    async dashboard() {
        const selectedId = await this.resources.preference();
        return this.manager.query(root => ({
            selectedId, boxes: Object.values(root.lootboxes).map(box => ({
                id: box.id, displayName: box.displayName, totalOpens: box.totalOpens, rewardCount: Object.keys(box.items).length,
                available: getValidSelectableItems(Object.values(box.items)).length, lastOpenedAt: box.lastOpenedAt,
                lastSelected: box.lastSelectedItemId ? box.items[box.lastSelectedItemId]?.label : '',
            }))
        }));
    }
    configuration(id: string) {
        return this.manager.query(root => { const box = boxOf(root, id); return { configuration: configurationOf(box), revision: configRevision(box) }; });
    }
    query(payload: any) {
        return this.manager.query(root => {
            const term = String(payload.search || '').toLowerCase();
            if (payload.area === 'templates') {
                const result = page(Object.values(root.templates || {}).filter(entry => `${entry.name} ${entry.description}`.toLowerCase().includes(term)), payload);
                return { ...result, rows: result.rows.map(({ configuration, ...entry }) => ({ ...entry, revision: revision({ ...entry, configuration }) })) };
            }
            if (payload.area !== 'inventory') throw new Error('Unknown table');
            const box = own(root.lootboxes, sanitizeLootBoxId(payload.id));
            if (!box && !payload.allowMissing) throw new Error('Loot box no longer exists');
            const result = page(Object.values(box?.items || {}).filter(item => `${item.id} ${item.label} ${item.value} ${item.subtitle || ''}`.toLowerCase().includes(term)), payload);
            return { ...result, rows: result.rows.map(item => ({ ...toInventoryView(item), revision: itemRevision(item) })) };
        });
    }
    item(id: string, itemId: string) {
        return this.manager.query(root => {
            const box = own(root.lootboxes, sanitizeLootBoxId(id)), item = box && own(box.items, sanitizeItemId(itemId));
            return item ? toInventoryView(item) : null;
        });
    }
    async save(payload: any) {
        const input = payload.configuration;
        if (!object(input) || typeof input.lootBoxId !== 'string') throw new Error('Enter a Loot Box ID');
        const id = sanitizeLootBoxId(input.lootBoxId);
        if (!id) throw new Error('Enter a valid Loot Box ID');
        const configuration = templateConfiguration(input);
        return this.manager.mutate(root => {
            const current = own(root.lootboxes, id);
            if (payload.createOnly) { if (current) throw new Error('A box with this ID already exists'); }
            else { if (!current) throw new Error('Loot box no longer exists'); expected(configRevision(current), payload.revision); }
            if (payload.inventoryRevision !== undefined && current) expected(this.inventoryRevision(current), payload.inventoryRevision);
            const props = configuration.EventData.props;
            const box = this.manager.configureRecord(root, {
                id, displayName: typeof input.lootBoxDisplayName === 'string' ? input.lootBoxDisplayName : id,
                source: current?.source || 'manager', props, items: props.items,
                overlaySettings: {
                    overlayInstance: typeof input.overlayInstance === 'string' ? input.overlayInstance : '',
                    lengthSeconds: Math.max(1, Math.ceil((props.revealDelayMs + props.revealHoldMs + props.exitDurationMs) / 1000)), durationMs: props.exitDurationMs
                }
            });
            return { id, revision: configRevision(box) };
        });
    }
    private inventoryRevision(box: LootBoxRecord) { return revision(Object.values(box.items).map(item => [item.id, itemRevision(item)])); }
    async reward(payload: any) {
        return this.manager.mutate(root => {
            const box = boxOf(root, payload.id), key = sanitizeItemId(payload.itemId || '');
            const current = own(box.items, key);
            if (payload.action !== 'add') {
                if (!current) throw new Error('Reward no longer exists');
                expected(itemRevision(current), payload.revision);
            }
            if (payload.action === 'remove') {
                changeReward(box, key, 'remove');
            } else if (payload.action === 'stock') {
                const amount = stockCount(payload.amount);
                if (!amount || !['add', 'subtract'].includes(payload.operation)) throw new Error('Choose an operation and a positive whole amount');
                changeReward(box, key, 'stock', {}, payload.operation === 'add' ? amount : -amount);
            } else if (payload.action === 'add' || payload.action === 'edit') {
                if (!object(payload.reward)) throw new Error('Reward is required');
                const id = payload.action === 'add' ? `item-${randomUUID()}` : key;
                changeReward(box, id, payload.action, { ...rewardDefinition(payload.reward), wins: current?.wins || 0 });
            } else throw new Error('Unknown reward action');
            return { success: true };
        });
    }
    async previewRewards(payload: any) {
        if (typeof payload.text !== 'string' || Buffer.byteLength(payload.text) > bundleLimit) throw new Error('Reward file exceeds 50 MiB');
        let items: any;
        try { items = JSON.parse(payload.text.replace(/^\uFEFF/, '')); } catch { throw new Error('Reward file is not valid JSON'); }
        if (!Array.isArray(items)) throw new Error('Reward file must contain an array');
        return this.previewConfiguration(payload.id, { ...configurationOf(), EventData: { ...configurationOf().EventData, props: { ...configurationOf().EventData.props, items } } }, true);
    }
    async previewConfiguration(id: string | undefined, input: EffectModel, rewardsOnly = false) {
        const current = id ? await this.manager.getLootBox(id) : undefined;
        if (id && !current) throw new Error('Loot box no longer exists');
        // Legacy reward arrays use the same matching rules as existing Create imports.
        if (rewardsOnly) input.EventData.props.items = input.EventData.props.items.map(item => {
            if (!object(item)) throw new Error('Each reward must be an object');
            if (item.id) return { ...item, id: sanitizeItemId(item.id) };
            const matches = Object.values(current?.items || {}).filter(old => old.label.trim().toLowerCase() === String(item.label || '').trim().toLowerCase() && old.value.trim().toLowerCase() === String(item.value || '').trim().toLowerCase());
            if (matches.length > 1) throw new Error('Ambiguous rewards: provide explicit reward IDs');
            return { ...item, id: matches[0]?.id || `item-${randomUUID()}` };
        });
        const configuration = templateConfiguration(input);
        if (current) {
            const props = rewardsOnly ? { ...configurationOf(current).EventData.props, items: configuration.EventData.props.items } : configuration.EventData.props;
            Object.assign(configuration, configurationOf(current)); configuration.EventData.props = props;
        }
        return {
            configuration, revision: current ? configRevision(current) : undefined, inventoryRevision: current ? this.inventoryRevision(current) : undefined,
            settings: Object.entries(configuration.EventData.props).filter(([key, value]) => key !== 'items' && value !== (current?.props as any)?.[key])
                .map(([name, after]) => ({ name, before: (current?.props as any)?.[name] ?? 'Default', after })),
            changes: configuration.EventData.props.items.map(item => ({ id: item.id, label: item.label, action: current && Object.hasOwn(current.items, item.id!) ? 'Update' : 'Add' })),
            kept: current ? Object.keys(current.items).filter(key => !configuration.EventData.props.items.some(item => item.id === key)).length : 0
        };
    }
    async getTemplate(id: string) {
        return this.manager.query(root => { const entry = own(root.templates || {}, id); if (!entry) throw new Error('Template no longer exists'); return { ...entry, revision: revision(entry) }; });
    }
    async saveTemplate(payload: any) {
        const name = templateName(payload.name), description = String(payload.description || '');
        let input = payload.configuration;
        if (payload.boxId) input = await this.manager.query(root => configurationOf(boxOf(root, payload.boxId), true));
        const configuration = templateConfiguration(input);
        for (const item of configuration.EventData.props.items) if (item.imageMode === 'local' && item.imageFile) item.imageFile = await this.resources.capture(item.imageFile);
        return this.manager.mutate(root => {
            const library = root.templates ||= {}, current = payload.id ? own(library, payload.id) : undefined;
            if (payload.id) { if (!current) throw new Error('Template no longer exists'); expected(revision(current), payload.revision); }
            const id = current?.id || randomUUID(), stamp = new Date().toISOString();
            library[id] = { id, name, description, configuration, createdAt: current?.createdAt || stamp, updatedAt: stamp };
            return { id };
        });
    }
    async templateAction(payload: any) {
        if (payload.action === 'duplicate') {
            const current = await this.getTemplate(payload.id);
            return this.saveTemplate({ ...current, id: undefined, name: `${current.name.slice(0, 195)} copy` });
        }
        return this.manager.mutate(root => {
            const library = root.templates ||= {}, current = own(library, payload.id);
            if (!current) throw new Error('Template no longer exists');
            expected(revision(current), payload.revision);
            if (payload.action === 'delete') delete library[payload.id];
            else if (payload.action === 'rename') { current.name = templateName(payload.name); current.updatedAt = new Date().toISOString(); }
            else throw new Error('Unknown template action');
            return { success: true };
        });
    }
    async exportTemplates(ids?: string[]) {
        const library = await this.manager.query(root => Object.values(root.templates || {}));
        const selected = ids ? library.filter(entry => ids.includes(entry.id)) : library;
        if (!selected.length || selected.length > 500 || (ids && selected.length !== new Set(ids).size)) throw new Error('Select 1-500 existing templates');
        const bundle: TemplateBundle = { format: 'msgg:lootbox-templates', version: 1, templates: [], assets: {} };
        for (const entry of selected) {
            const configuration = templateConfiguration(entry.configuration), images: Record<string, string> = {};
            for (const item of configuration.EventData.props.items) {
                if (item.imageMode === 'local' && item.imageFile) {
                    const { hash, asset } = await this.resources.export(item.imageFile);
                    Object.defineProperty(images, item.id!, { value: hash, enumerable: true }); bundle.assets[hash] = asset;
                }
                delete item.imageFile;
            }
            bundle.templates.push({ name: entry.name, description: entry.description, configuration, images });
            if (Buffer.byteLength(JSON.stringify(bundle)) > bundleLimit) throw new Error('Template file exceeds 50 MiB, use Export Selected');
        }
        return JSON.stringify(bundle, null, 2);
    }
    async previewImport(text: string) {
        const bundle = readBundle(text), library = await this.manager.query(root => Object.values(root.templates || {}));
        return bundle.templates.map((entry, index) => ({
            index, name: entry.name, rewards: entry.configuration.EventData.props.items.length,
            images: Object.keys(entry.images).length, action: 'keep', targetId: '',
            matches: library.filter(old => old.name.toLowerCase() === entry.name.toLowerCase()).map(old => ({ id: old.id, name: old.name, revision: revision(old) }))
        }));
    }
    async importTemplates(payload: any) {
        const bundle = readBundle(payload.text);
        if (!Array.isArray(payload.choices) || payload.choices.length !== bundle.templates.length) throw new Error('Review each template before importing');
        const replacements = new Set<string>(), entries: { configuration: EffectModel; name: string; description: string; choice: any }[] = [];
        for (let index = 0; index < bundle.templates.length; index++) {
            const entry = bundle.templates[index], choice = payload.choices[index];
            if (!object(choice) || !['keep', 'replace', 'skip'].includes(choice.action)) throw new Error('Invalid import choice');
            if (choice.action === 'skip') continue;
            if (choice.action === 'replace') {
                if (typeof choice.targetId !== 'string' || !choice.revision || replacements.has(choice.targetId)) throw new Error('Choose a different replacement target for each template');
                replacements.add(choice.targetId);
            }
            for (const item of entry.configuration.EventData.props.items) {
                const hash = Object.hasOwn(entry.images, item.id!) ? entry.images[item.id!] : undefined;
                if (hash) item.imageFile = await this.resources.store(Buffer.from(bundle.assets[hash].data, 'base64'));
                else delete item.imageFile;
            }
            entries.push({ ...entry, choice });
        }
        return this.manager.mutate(root => {
            const library = root.templates ||= {};
            for (const entry of entries) {
                const current = entry.choice.action === 'replace' ? own(library, entry.choice.targetId) : undefined;
                if (entry.choice.action === 'replace') { if (!current) throw new Error('Replacement template no longer exists'); expected(revision(current), entry.choice.revision); }
                const id = current?.id || randomUUID(), stamp = new Date().toISOString();
                let name = entry.name, suffix = 2;
                if (!current) while (Object.values(library).some(old => old.name.toLowerCase() === name.toLowerCase())) {
                    const ending = ` (${suffix++})`;
                    name = entry.name.slice(0, 200 - ending.length) + ending;
                }
                library[id] = { id, name, description: entry.description, configuration: entry.configuration, createdAt: current?.createdAt || stamp, updatedAt: stamp };
            }
            return { imported: entries.length };
        });
    }
}

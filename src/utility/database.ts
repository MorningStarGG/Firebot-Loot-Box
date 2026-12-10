import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { LootBoxRecord } from '../types/types';
import type { LootTemplate } from '../types/ui';
import { templateConfiguration, templateName, object } from './template-format';
export interface DatabaseRoot {
    lootboxes: Record<string, LootBoxRecord>;
    templates?: Record<string, LootTemplate>;
    schemaVersion?: number;
    [key: string]: unknown;
}
export interface Repository {
    read(): Promise<DatabaseRoot>;
    write(root: DatabaseRoot): Promise<void>;
}
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
export function validateDatabase(value: unknown): asserts value is DatabaseRoot {
    if (!object(value) || (value.schemaVersion != null && value.schemaVersion !== 1))
        throw new Error('Invalid or unsupported loot box database');
    if (value.lootboxes !== undefined && !object(value.lootboxes))
        throw new Error('Invalid lootboxes section');
    if (value.templates !== undefined && !object(value.templates)) throw new Error('Invalid template library');
    for (const [id, template] of Object.entries(value.templates || {})) {
        if (!object(template) || template.id !== id || typeof template.description !== 'string'
            || !Number.isFinite(Date.parse(template.createdAt)) || !Number.isFinite(Date.parse(template.updatedAt))) throw new Error('Invalid template record');
        templateName(template.name);
        templateConfiguration(template.configuration);
        if (template.configuration.EventData.props.items.some((item: any) => typeof item.id !== 'string')) throw new Error('Template rewards require stable IDs');
    }
    for (const [id, box] of Object.entries(value.lootboxes || {})) {
        if (!object(box) || box.id !== id || !object(box.items) || !count(box.totalOpens))
            throw new Error(`Invalid loot box record: ${id}`);
        if (!object(box.props) || (box.overlaySettings !== undefined && !object(box.overlaySettings)))
            throw new Error(`Invalid box configuration: ${id}`);
        for (const key of ['revealDelayMs', 'revealHoldMs', 'exitDurationMs'])
            if (box.props[key] !== undefined && (!Number.isFinite(box.props[key]) || box.props[key] < 0))
                throw new Error(`Invalid box timing: ${id}`);
        for (const key of ['hideBackground', 'showGiftBox', 'showRewardPopup', 'showItemContent'])
            if (box.props[key] !== undefined && typeof box.props[key] !== 'boolean')
                throw new Error(`Invalid box display setting: ${id}`);
        if (box.props.drawMode !== undefined && !['random', 'shuffleBag', 'antiStreak'].includes(box.props.drawMode))
            throw new Error(`Invalid box draw mode: ${id}`);
        for (const key of ['createdAt', 'updatedAt', 'lastOpenedAt'])
            if (box[key] !== undefined && (typeof box[key] !== 'string' || !Number.isFinite(Date.parse(box[key]))))
                throw new Error(`Invalid box timestamp: ${id}`);
        for (const [key, item] of Object.entries(box.items)) {
            if (!object(item) || item.id !== key || typeof item.label !== 'string' || typeof item.value !== 'string'
                || !count(item.wins) || (item.maxWins !== null && !count(item.maxWins))
                || !Number.isFinite(item.weight) || item.weight <= 0)
                throw new Error(`Invalid reward in loot box: ${id}`);
        }
        if (box.drawState != null && (!object(box.drawState) || ['shuffleBagItemIds', 'recentItemIds'].some(key => box.drawState[key] != null
            && (!Array.isArray(box.drawState[key]) || box.drawState[key].some((id: unknown) => typeof id !== 'string')))))
            throw new Error(`Invalid draw state: ${id}`);
    }
}
async function read(file: string): Promise<{
    text: string;
    data: DatabaseRoot;
} | undefined> {
    let text: string;
    try {
        text = await fs.readFile(file, 'utf8');
    }
    catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT')
            return;
        throw error;
    }
    let data: unknown;
    try {
        data = JSON.parse(text.replace(/^\uFEFF/, ''));
    }
    catch {
        throw new Error(`Loot box database is not valid JSON: ${file}`);
    }
    validateDatabase(data);
    return { text, data };
}
async function backup(directory: string, label: string, text: string) {
    const hash = createHash('sha256').update(text).digest('hex');
    await fs.writeFile(path.join(directory, `${label}-${hash}.db.backup`), text, { flag: 'wx' })
        .catch(error => {
            if (error.code !== 'EEXIST')
                throw error;
        });
}
export async function openDatabase(storagePath: string): Promise<Repository> {
    const directory = path.resolve(storagePath), target = path.join(directory, 'lootbox.db');
    await fs.mkdir(directory, { recursive: true });
    let existing = await read(target);
    if (!existing) {
        const legacyPath = path.basename(path.dirname(directory)) === 'script-data'
            ? path.join(path.dirname(path.dirname(directory)), 'db', 'lootbox.db') : undefined;
        const legacy = legacyPath ? await read(legacyPath) : undefined;
        if (legacy)
            await backup(directory, 'legacy-lootbox', legacy.text);
        const data = { ...legacy?.data, lootboxes: legacy?.data.lootboxes || {}, schemaVersion: 1 };
        const stage = path.join(directory, `.lootbox-${randomUUID()}.tmp`);
        try {
            await fs.writeFile(stage, JSON.stringify(data, null, 2), { flag: 'wx' });
            try {
                await fs.link(stage, target);
            }
            catch (error) {
                if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
                    throw error;
            }
        }
        finally {
            await fs.rm(stage, { force: true });
        }
        existing = await read(target);
    }
    if (!existing)
        throw new Error('Loot box database disappeared during initialization');
    if (existing.data.schemaVersion !== 1)
        await backup(directory, 'pre-migration-lootbox', existing.text);
    const repository: Repository = {
        read: async () => {
            const loaded = await read(target);
            if (!loaded)
                throw new Error('Loot box database is missing');
            return { ...loaded.data, lootboxes: loaded.data.lootboxes || {} };
        },
        write: async (data) => {
            validateDatabase(data);
            const stage = path.join(directory, `.lootbox-${randomUUID()}.tmp`);
            try {
                await fs.writeFile(stage, JSON.stringify(data, null, 2), { flag: 'wx' });
                await fs.rename(stage, target);
            }
            finally {
                await fs.rm(stage, { force: true });
            }
        },
    };
    if (existing.data.schemaVersion !== 1)
        await repository.write({ ...existing.data, lootboxes: existing.data.lootboxes || {}, schemaVersion: 1 });
    return repository;
}

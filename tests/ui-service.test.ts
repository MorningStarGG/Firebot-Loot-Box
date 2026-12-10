import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { openDatabase } from '../src/utility/database';
import { LootBoxManager } from '../src/utility/inventory-service';
import { LootBoxUiService } from '../src/utility/ui-service';
import { configurationOf } from '../src/shared/configuration';
import { readBundle } from '../src/utility/template-format';
import { removeTestDirectory } from './temp-files';

describe('management and portable templates', () => {
    let directory: string, manager: LootBoxManager, service: LootBoxUiService;
    const reward = (id: string, maxWins: number | null = 10) => ({ id, label: id, value: id + '-value', weight: 1, maxWins });
    const configuration = () => {
        const model = configurationOf(); model.lootBoxId = 'Box'; model.lootBoxDisplayName = 'Treasure'; model.overlayInstance = 'Rewards';
        model.EventData.props.items = [reward('first'), reward('other')]; return model;
    };
    beforeEach(async () => {
        directory = await fs.mkdtemp(path.join(os.tmpdir(), 'firebot-loot-ui-'));
        manager = new LootBoxManager(await openDatabase(directory)); service = new LootBoxUiService(manager, directory);
        await service.save({ configuration: configuration(), createOnly: true });
    });
    afterEach(async () => { await manager.dispose(); await removeTestDirectory(directory, 'firebot-loot-ui-'); });
    test('create saves without drawing, rejects collisions and supports empty inventory', async () => {
        expect((await manager.getLootBox('box'))).toMatchObject({ totalOpens: 0, displayName: 'Treasure' });
        await expect(service.save({ configuration: configuration(), createOnly: true })).rejects.toThrow('already exists');
        const empty = configurationOf(); empty.lootBoxId = 'empty';
        await service.save({ configuration: empty, createOnly: true });
        expect((await service.dashboard()).boxes.find(box => box.id === 'empty')?.available).toBe(0);
    });
    test('configuration and reward saves preserve concurrent draws; stale edits are rejected', async () => {
        const draft = await service.configuration('box'), row = (await service.query({ area: 'inventory', id: 'box' })).rows[0] as any;
        await manager.openLootBox('box'); draft.configuration.EventData.props.accentColor = '#123456';
        await service.save({ ...draft, configuration: draft.configuration });
        await service.reward({ id: 'box', itemId: row.id, revision: row.revision, action: 'edit', reward: { ...row, label: 'Renamed', wins: 0 } });
        expect((await manager.getInventory('box'))!.reduce((sum, item) => sum + item.wins, 0)).toBe(1);
        await expect(service.reward({ id: 'box', itemId: row.id, revision: row.revision, action: 'edit', reward: row })).rejects.toThrow('Stored settings changed');
        await expect(service.save({ ...draft, configuration: draft.configuration })).rejects.toThrow('Stored settings changed');
    });
    test('template application upserts by ID, keeps other rewards and protects pending selections on reads', async () => {
        const selection = await manager.openLootBox('box');
        const template = configuration(); template.EventData.props.items = [reward('first', 0), reward('new')];
        const saved = await service.saveTemplate({ name: 'Setup', configuration: template });
        const preview = await service.previewConfiguration('box', (await service.getTemplate(saved.id)).configuration);
        expect(manager.getPendingSelection('box', selection!.drawId)).toBeDefined();
        expect(preview.kept).toBe(1);
        await service.save(preview);
        expect((await manager.getInventory('box'))!.map(item => item.id)).toEqual(['first', 'other', 'new']);
        expect((await manager.getLootBox('box'))).toMatchObject({ displayName: 'Treasure', totalOpens: 1, overlaySettings: { overlayInstance: 'Rewards' } });
    });
    test('legacy arrays match IDs, preserve wins and omitted rewards, and reject ambiguous rows', async () => {
        await manager.openLootBox('box');
        const preview = await service.previewRewards({ id: 'box', text: JSON.stringify([{ label: 'first', value: 'first-value', weight: 3 }]) });
        expect(preview.changes).toEqual([{ id: 'first', label: 'first', action: 'Update' }]);
        const normalized = await service.previewRewards({ id: 'box', text: '[{"id":"New Reward","label":"New","weight":1}]' });
        expect(normalized.changes[0].id).toBe('new-reward');
        await service.save(preview);
        expect((await manager.getInventory('box'))).toHaveLength(2);
        await manager.addItem('box', reward('duplicate'));
        await manager.updateItem('box', 'duplicate', { label: 'first', value: 'first-value' });
        await expect(service.previewRewards({ id: 'box', text: '[{"label":"first","value":"first-value","weight":1}]' })).rejects.toThrow('Ambiguous');
    });
    test('configuration preview rejects stale inventory without rejecting ordinary draws', async () => {
        const preview = await service.previewConfiguration('box', configuration());
        await manager.openLootBox('box'); await service.save(preview);
        const stale = await service.previewConfiguration('box', configuration());
        await manager.addItem('box', reward('extra'));
        await expect(service.save(stale)).rejects.toThrow('Stored settings changed');
    });
    test('stock changes preserve wins and unlimited stock cannot be adjusted', async () => {
        await manager.openLootBox('box');
        const rows = (await service.query({ area: 'inventory', id: 'box' })).rows as any[];
        const row = rows[0];
        await service.reward({ id: 'box', itemId: row.id, revision: row.revision, action: 'stock', operation: 'add', amount: 5 });
        expect((await manager.getInventory('box'))![0]).toMatchObject({ wins: row.wins, remaining: row.remaining + 5 });
        await manager.setItemMaxWins('box', row.id, null);
        const fresh = (await service.query({ area: 'inventory', id: 'box' })).rows[0] as any;
        await expect(service.reward({ id: 'box', itemId: row.id, revision: fresh.revision, action: 'stock', operation: 'add', amount: 1 })).rejects.toThrow('finite');
        await manager.updateItem('box', row.id, { wins: 5, maxWins: 1 });
        const depleted = (await service.query({ area: 'inventory', id: 'box' })).rows[0] as any;
        await service.reward({ id: 'box', itemId: row.id, revision: depleted.revision, action: 'stock', operation: 'add', amount: 1 });
        expect((await manager.getInventory('box'))![0]).toMatchObject({ wins: 5, maxWins: 6, remaining: 1 });
    });
    test('summary and paged queries do not return full inventories; cached reads avoid disk reload', async () => {
        const model = configuration(); model.lootBoxId = 'large';
        model.EventData.props.items = Array.from({ length: 1000 }, (_, i) => reward('prize-' + i));
        await service.save({ configuration: model, createOnly: true });
        expect(JSON.stringify(await service.dashboard())).not.toContain('prize-999');
        expect((await service.query({ area: 'inventory', id: 'large', pageSize: 1000 })).rows).toHaveLength(100);
        expect((await service.query({ area: 'inventory', id: 'large', search: 'prize-999' })).total).toBe(1);
        await fs.writeFile(path.join(directory, 'lootbox.db'), 'external changes require reload');
        expect((await service.dashboard()).boxes).toHaveLength(2);
    });
    test('inventory search pages and single-item lookup are independent and bounded', async () => {
        const model = configuration(); model.lootBoxId = 'large';
        model.EventData.props.items = Array.from({ length: 1505 }, (_, i) => reward('prize-' + i));
        await service.save({ configuration: model, createOnly: true });
        const first = await service.query({ area: 'inventory', id: 'large' });
        const second = await service.query({ area: 'inventory', id: 'large', page: 2 });
        expect(first).toMatchObject({ total: 1505, pages: 31 }); expect(first.rows).toHaveLength(50);
        expect((second.rows[0] as any).id).toBe('prize-50');
        expect(await service.item('large', 'prize-1504')).toMatchObject({ id: 'prize-1504', wins: 0, remaining: 10 });
        expect(await service.item('large', 'missing')).toBeNull();
        expect(await service.query({ area: 'inventory', id: 'missing', allowMissing: true })).toMatchObject({ rows: [], total: 0 });
        const last = await service.query({ area: 'inventory', id: 'large', search: 'prize-1504-value' });
        expect(last.total).toBe(1); expect((last.rows[0] as any).id).toBe('prize-1504');
        expect((await manager.getLootBox('large'))!.totalOpens).toBe(0);
    });
    test('multi-image files round trip without local paths, runtime counts, or overlay assignments', async () => {
        const image = path.join(directory, 'source.png'); await fs.writeFile(image, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]));
        const model = configuration(); model.EventData.props.items = model.EventData.props.items.map(item => ({ ...item, wins: 999, imageMode: 'local', imageFile: image }));
        const { id } = await service.saveTemplate({ name: 'Portable', configuration: model });
        await fs.unlink(image);
        const text = await service.exportTemplates([id]), bundle = readBundle(text);
        expect(text).not.toContain(directory.replace(/\\/g, '\\\\')); expect(text).not.toContain('"wins"'); expect(text).not.toContain('Rewards');
        expect(Object.keys(bundle.assets)).toHaveLength(1); expect(Object.keys(bundle.templates[0].images)).toHaveLength(2);
        const tampered = JSON.parse(text); Object.values<any>(tampered.assets)[0].data = Buffer.from('tampered').toString('base64');
        expect(() => readBundle(JSON.stringify(tampered))).toThrow('Invalid image asset');
        const preview = await service.previewImport(text);
        await service.importTemplates({ text, choices: preview.map(row => ({ action: 'keep' })) });
        expect((await service.query({ area: 'templates' })).rows).toHaveLength(2);
        const rows = (await service.query({ area: 'templates' })).rows as any[];
        await service.templateAction({ ...rows[0], action: 'delete' });
        const retained = await service.getTemplate(rows[1].id);
        for (const item of retained.configuration.EventData.props.items) expect(await fs.stat(item.imageFile!)).toBeDefined();
    });
    test('template edits, rename, duplicate and import replacement use consistent revisions', async () => {
        await service.saveTemplate({ name: 'Setup', configuration: configuration() });
        const row = (await service.query({ area: 'templates' })).rows[0] as any;
        await service.templateAction({ ...row, action: 'rename', name: 'Renamed' });
        await expect(service.templateAction({ ...row, action: 'delete' })).rejects.toThrow('Stored settings changed');
        const current = await service.getTemplate(row.id), text = await service.exportTemplates([row.id]);
        await service.importTemplates({ text, choices: [{ action: 'replace', targetId: row.id, revision: current.revision }] });
        await service.templateAction({ id: row.id, action: 'duplicate' });
        expect((await service.query({ area: 'templates' })).total).toBe(2);
    });
    test('custom and legacy font selections survive saving and portable templates without font files', async () => {
        for (const family of [JSON.stringify('Name "Quoted" Face'), '"Unavailable Font", serif', "'Montserrat', sans-serif"]) {
            const current = await service.configuration('box');
            current.configuration.EventData.props.fontFamily = family;
            await service.save(current);
            expect((await service.configuration('box')).configuration.EventData.props.fontFamily).toBe(family);
            const { id } = await service.saveTemplate({ name: family, configuration: current.configuration });
            const text = await service.exportTemplates([id]), bundle = readBundle(text);
            expect(bundle.templates[0].configuration.EventData.props.fontFamily).toBe(family);
            expect(bundle.assets).toEqual({});
            const imported = await service.previewConfiguration('box', bundle.templates[0].configuration);
            await service.save(imported);
            expect((await manager.getLootBox('box'))!.props.fontFamily).toBe(family);
        }
    });
    test('selection writes remain ordered and long template names can be duplicated or kept on import', async () => {
        await Promise.all(['first', 'second', 'last'].map(id => service.resources.preference(id)));
        expect(await service.resources.preference()).toBe('last');
        expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox-ui.json'), 'utf8')).selectedId).toBe('last');
        const { id } = await service.saveTemplate({ name: 'N'.repeat(200), configuration: configuration() });
        await service.templateAction({ id, action: 'duplicate' });
        const text = await service.exportTemplates([id]);
        await service.importTemplates({ text, choices: [{ action: 'keep' }] });
        expect((await service.query({ area: 'templates' })).total).toBe(3);
    });
    test('invalid files and failed writes never change the committed library or inventory', async () => {
        await expect(service.previewImport('{broken')).rejects.toThrow();
        await expect(service.previewRewards({ id: 'box', text: '[{"id":"bad","label":"X","weight":0}]' })).rejects.toThrow();
        const original = await manager.getLootBox('box');
        const model = configuration(); model.EventData.props.items[0].weight = -1;
        await expect(service.saveTemplate({ name: 'Bad', configuration: model })).rejects.toThrow();
        expect(await manager.getLootBox('box')).toEqual(original); expect((await service.query({ area: 'templates' })).total).toBe(0);
        const bundle: any = { format: 'msgg:lootbox-templates', version: 1, templates: [], assets: {} };
        expect(() => readBundle(JSON.stringify(bundle))).toThrow();
    });
    test('failed commits preserve cached state and emit no change notification', async () => {
        const changes: unknown[] = [];
        let data: any = { schemaVersion: 1, lootboxes: {} }, fail = false;
        const isolated = new LootBoxManager({ read: async () => structuredClone(data), write: async root => { if (fail) throw new Error('disk full'); data = structuredClone(root); } },
            { event: async () => { }, error: () => { }, changed: change => changes.push(change) });
        try {
            const ui = new LootBoxUiService(isolated, directory);
            await ui.save({ configuration: configuration(), createOnly: true });
            const before = await ui.configuration('box'); changes.length = 0; fail = true;
            const edited = structuredClone(before); edited.configuration.EventData.props.accentColor = '#111111';
            await expect(ui.save(edited)).rejects.toThrow('disk full');
            expect(await ui.configuration('box')).toEqual(before); expect(changes).toEqual([]);
            await expect(ui.saveTemplate({ name: 'Not saved', configuration: configuration() })).rejects.toThrow('disk full');
            expect((await ui.query({ area: 'templates' })).total).toBe(0);
        } finally { await isolated.dispose(); }
    });
});

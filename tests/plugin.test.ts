import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { removeTestDirectory } from './temp-files';
const { createHost, loadBundle } = require('./plugin-host.cjs');
const configuration = (id = 'box', props = {}) => ({ lootBoxId: id, fileOrList: 'list', overlayInstance: 'Rewards', EventData: { props: { items: [{ label: 'Prize', value: 'reward', weight: 1, maxWins: 2 }], ...props } } });
const model = (action: string, extra = {}) => ({ lootBoxId: 'box', action, selectionMode: 'list', ...extra });
describe('native production artifact', () => {
    let directory: string, host: any;
    beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'firebot-loot-plugin-')); });
    afterEach(async () => { await host?.unload(); await removeTestDirectory(directory, 'firebot-loot-plugin-'); });
    const start = async () => { host = createHost(directory); await host.load(); return host; };
    test('inspection needs no API; runtime requires only SDK and Node builtins', () => {
        expect(loadBundle({}).manifest).toMatchObject({ name: 'Advanced Loot Box', version: require('../package.json').version, minimumFirebotVersion: { major: 5, minor: 67, patch: 0 } });
    });
    test('preserves effect, variable and event contracts without showing or opening boxes on load', async () => {
        await start(); expect(host.effects.map((e: any) => e.definition.id)).toEqual(['msgg:loot-box', 'msgg:loot-box-manager']);
        expect(host.variables.map((v: any) => v.definition.handle).sort()).toEqual(['lootBoxes', 'lootBoxInfo', 'lootBoxInventory', 'lootBoxItem', 'lootBoxFind', 'lootBoxLastSelection'].sort());
        expect(host.plugin.registers.eventSources[0].events.map((e: any) => e.id)).toEqual(['lootBoxOpened', 'lootBoxItemWon', 'lootBoxEmpty', 'lootBoxItemDepleted']);
        expect(host.events).toEqual([]); expect(host.backendEvents).toEqual([]);
        expect(host.routes.has('/plugins/lootbox-system/lootbox-system.html')).toBe(false);
        expect(host.routes.has('/plugins/lootbox-system/renderer.js')).toBe(true);
        for (const effect of host.effects)
            expect(effect.overlayExtension.dependencies.js).toEqual([{ url: '/plugins/lootbox-system/renderer.js', module: false }]);
    });
    test('Create succeeds without pending selection and failed imports preserve inventory', async () => {
        await start(); const create = host.effects[0]; expect(await create.onTriggerEvent({ effect: configuration() })).toMatchObject({ success: true }); expect(host.events).toEqual([]);
        const before = await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8');
        expect(await create.onTriggerEvent({ effect: { ...configuration(), fileOrList: 'file', filePath: path.join(directory, 'missing.json') } })).toMatchObject({ success: false });
        expect(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).toBe(before);
        expect(await create.onTriggerEvent({ effect: { ...configuration(), fileOrList: 'variable', variable: 'not json' } })).toMatchObject({ success: false });
        expect(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).toBe(before);
    });
    test('both Manager font edit modes preserve named fonts in storage and outgoing packets', async () => {
        await start(); await host.effects[0].onTriggerEvent({ effect: configuration() });
        for (const effect of [
            model('editLootBox', { boxFontFamily: '"Test Imported"' }),
            model('editLootBox', { selectionMode: 'manual', setting: { type: 'fontFamily', value: JSON.stringify('Name "Quoted" Face') } }),
        ]) {
            const family = (effect as any).boxFontFamily || (effect as any).setting.value;
            expect(await host.effects[1].onTriggerEvent({ effect })).toMatchObject({ success: true });
            expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box.props.fontFamily).toBe(family);
            expect(await host.effects[1].onTriggerEvent({ effect: model('open') })).toMatchObject({ success: true });
            expect(host.events.at(-1).data.props.fontFamily).toBe(family);
        }
    });
    test('malformed editLootBox never falls through into reward deletion', async () => {
        await start(); await host.effects[0].onTriggerEvent({ effect: configuration() });
        expect(await host.effects[1].onTriggerEvent({ effect: model('editLootBox', { itemId: 'prize' }) })).toMatchObject({ success: false });
        expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box.items.prize).toBeTruthy();
    });
    test('Open returns immediately after dispatch with immutable outputs and correct instance', async () => {
        await start(); await host.effects[0].onTriggerEvent({ effect: configuration() });
        const results = await Promise.all([host.effects[1].onTriggerEvent({ effect: model('open') }), host.effects[1].onTriggerEvent({ effect: model('open') })]);
        expect(results.map(result => result.outputs.remainingStock)).toEqual(['1', '0']);
        expect(host.events.filter((event: any) => event.data.type === 'show').map((event: any) => [event.overlay, event.data.selectedItem.wins])).toEqual([['Rewards', 1], ['Rewards', 2]]);
        expect(host.backendEvents.filter((event: any) => event.event === 'lootBoxOpened').map((event: any) => event.metadata.totalOpens)).toEqual([1, 2]);
    });
    test('Create invoked by Opened claims the exact draw; Manager does not show it twice', async () => {
        await start(); const [create, manager] = host.effects; await create.onTriggerEvent({ effect: configuration() });
        const original = host.api.events.trigger;
        host.api.events.trigger = async (source: string, event: string, metadata: any) => {
            await original(source, event, metadata);
            if (event === 'lootBoxOpened') {
                const operation = create.onTriggerEvent({ effect: configuration(), trigger: { metadata: { eventData: metadata } } });
                while (!host.events.some((event: any) => event.data.type === 'show')) await new Promise(resolve => setTimeout(resolve, 1));
                const packet = host.events.find((event: any) => event.data.type === 'show').data;
                const route = host.routes.get('/plugins/lootbox-system/reveals/:uuid/revealed'); let status = 0;
                route({ params: { uuid: packet.uuid }, query: { generation: packet.generation } }, { status(code: number) { status = code; return this }, end() { } });
                expect(status).toBe(204); expect(await operation).toMatchObject({ success: true });
            }
        };
        expect(await manager.onTriggerEvent({ effect: model('open') })).toMatchObject({ success: true, outputs: { winningItem: 'Prize', remainingStock: '1' } });
        expect(host.events.filter((event: any) => event.data.type === 'show')).toHaveLength(1);
        expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box.totalOpens).toBe(1);
    });
    test('all-hidden mode awards without waiting for or creating a widget', async () => {
        await start(); await host.effects[0].onTriggerEvent({ effect: configuration('box', { showGiftBox: false, showRewardPopup: false, showItemContent: false }) });
        expect(await host.effects[1].onTriggerEvent({ effect: model('open') })).toMatchObject({ success: true, outputs: { winningItem: 'Prize' } }); expect(host.events).toEqual([]);
    });
    test('Manager page and selected-item requests return bounded read-only data', async () => {
        await start();
        await host.effects[0].onTriggerEvent({ effect: configuration('large', { items: Array.from({ length: 1505 }, (_, index) => ({ id: 'reward-' + index, label: 'Reward ' + index, value: 'value-' + index, weight: 1 })) }) });
        const handler = host.frontendHandlers.get('msgg:lootbox:request');
        await handler({ requestId: 'page', action: 'msgg-lootbox:getItemsPage', payload: { lootBoxId: 'large', page: 2 } });
        const reply = host.frontendEvents.at(-1).data.result;
        expect(reply).toMatchObject({ page: 2, pages: 31, total: 1505 });
        expect(reply.rows).toHaveLength(50); expect(reply.rows[0].id).toBe('reward-50');
        await handler({ requestId: 'selected', action: 'msgg-lootbox:getItem', payload: { lootBoxId: 'large', itemId: 'reward-1504' } });
        expect(host.frontendEvents.at(-1).data.result).toMatchObject({ id: 'reward-1504', wins: 0 });
        expect(host.events).toEqual([]); expect(host.backendEvents).toEqual([]);
    });
    test('UI Open uses Manager and preserves single-reveal ownership with Opened/Create setups', async () => {
        await start();
        const [create] = host.effects;
        await create.onTriggerEvent({ effect: configuration() });
        const trigger = host.api.events.trigger;
        host.api.events.trigger = async (source: string, event: string, metadata: any) => {
            await trigger(source, event, metadata);
            if (event !== 'lootBoxOpened') return;
            const pending = create.onTriggerEvent({ effect: configuration(), trigger: { metadata: { eventData: metadata } } });
            while (!host.events.some((event: any) => event.data.type === 'show')) await new Promise(resolve => setTimeout(resolve, 1));
            const packet = host.events.find((event: any) => event.data.type === 'show').data;
            host.routes.get('/plugins/lootbox-system/reveals/:uuid/revealed')(
                { params: { uuid: packet.uuid }, query: { generation: packet.generation } },
                { status() { return this; }, end() { } });
            await pending;
        };
        await host.frontendHandlers.get('msgg:lootbox:request')({ requestId: 'ui-open', action: 'ui:open', payload: { id: 'box' } });
        expect(host.frontendEvents.find((event: any) => event.data?.requestId === 'ui-open').data.result).toMatchObject({ success: true, outputs: { winningItem: 'Prize', remainingStock: '1' } });
        expect(host.events.filter((event: any) => event.data.type === 'show')).toHaveLength(1);
        expect(host.backendEvents.filter((event: any) => event.event === 'lootBoxItemWon')).toHaveLength(1);
        expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box.totalOpens).toBe(1);
    });
    test('correlated frontend replies return errors rather than misleading empty data', async () => {
        await start(); const handler = host.frontendHandlers.get('msgg:lootbox:request');
        await handler({ requestId: 'one', action: 'msgg-lootbox:getLootBoxes' }); expect(host.frontendEvents.at(-1)).toMatchObject({ name: 'msgg:lootbox:reply', data: { requestId: 'one', result: [] } });
        await handler({ requestId: 'two', action: 'unknown' }); expect(host.frontendEvents.at(-1).data).toMatchObject({ requestId: 'two', error: 'Unknown loot box editor request' });
    });
    test('reload preserves stock and draw state without replaying rewards or events', async () => {
        await start(); await host.effects[0].onTriggerEvent({ effect: configuration('box', { drawMode: 'shuffleBag' }) }); await host.effects[1].onTriggerEvent({ effect: model('open') }); await host.unload(); host = undefined;
        await start(); expect(host.events).toEqual([]); expect(host.backendEvents).toEqual([]);
        const box = JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box; expect(box.totalOpens).toBe(1); expect(box.items.prize.wins).toBe(1); expect(box.drawState.recentItemIds).toEqual(['prize']);
    });
    test('duplicate native copy cannot register over the running plugin', async () => {
        await start(); const duplicate = createHost(path.join(directory, 'duplicate')); await expect(duplicate.load()).rejects.toThrow('already enabled'); expect(duplicate.effects).toHaveLength(0); await duplicate.unload();
        expect(await host.effects[0].onTriggerEvent({ effect: configuration() })).toMatchObject({ success: true });
    });
    test('unload drains an in-flight committed draw and rejects later operations', async () => {
        let release!: () => void, enter!: () => void; const gate = new Promise<void>(resolve => { release = resolve }), entered = new Promise<void>(resolve => { enter = resolve });
        host = createHost(directory, { events: { trigger: async () => { enter(); await gate } } }); await host.load(); await host.effects[0].onTriggerEvent({ effect: configuration() }); const manager = host.effects[1];
        const operation = manager.onTriggerEvent({ effect: model('open') }); await entered; const unloading = host.unload(); release(); await operation; await unloading;
        expect(host.events.filter((event: any) => event.data.type === 'show')).toEqual([]); expect(await manager.onTriggerEvent({ effect: model('open') })).toMatchObject({ success: false });
        expect(JSON.parse(await fs.readFile(path.join(directory, 'lootbox.db'), 'utf8')).lootboxes.box.totalOpens).toBe(1);
    });
});

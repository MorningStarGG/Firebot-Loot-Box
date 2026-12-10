jest.mock('@crowbartools/firebot-types', () => ({ __esModule: true, default: { logger: { warn: jest.fn(), error: jest.fn() }, webServer: { createResourceToken: jest.fn(() => 'image-token') } } }));
import firebot from '@crowbartools/firebot-types';
import { Presentation } from '../src/overlay/transport';
import { LootBoxManager, normalizeProps } from '../src/utility/inventory-service';
import { setLootBoxManager } from '../src/utility/lootbox-manager';
import type { DatabaseRoot } from '../src/utility/database';
describe('presentation ownership and cleanup', () => {
    let manager: LootBoxManager, presentation: Presentation;
    beforeEach(async () => {
        jest.useFakeTimers(); jest.clearAllMocks(); let data: DatabaseRoot = { lootboxes: {} };
        manager = new LootBoxManager({ read: async () => structuredClone(data), write: async root => { data = structuredClone(root) } }); setLootBoxManager(manager); presentation = new Presentation();
        await manager.syncLootBox({ id: 'box', source: 'list', props: normalizeProps(), items: [{ id: 'prize', label: 'Prize', value: 'r', weight: 1, maxWins: 5 }], overlaySettings: { lengthSeconds: 9, durationMs: 1200, overlayInstance: 'Rewards' } });
    });
    afterEach(async () => { presentation.dispose(); await manager.dispose(); jest.useRealTimers() });
    const dispatched = async (sender: jest.Mock) => { for (let n = 0; n < 20 && !sender.mock.calls.length; n++)await Promise.resolve(); expect(sender).toHaveBeenCalled() };
    test('legacy acknowledgement wait is UUID/generation bound and never changes awarded stock', async () => {
        const draw = (await manager.openLootBox('box'))!, sender = jest.fn(); const operation = presentation.show(draw, sender, new AbortController().signal, true); await dispatched(sender);
        const data = sender.mock.calls[0][0]; expect(sender.mock.calls[0][1]).toBe('Rewards'); expect(presentation.acknowledge('wrong', data.generation)).toBe(false); expect(presentation.acknowledge(data.uuid, 'wrong')).toBe(false);
        expect(presentation.acknowledge(data.uuid, data.generation)).toBe(true); await operation; expect((await manager.getInventory('box'))![0].wins).toBe(1);
    });
    test('missing acknowledgement times out and removes the widget without reroll/refund', async () => {
        const sender = jest.fn(), operation = presentation.show((await manager.openLootBox('box'))!, sender, new AbortController().signal, true); await dispatched(sender);
        await jest.advanceTimersByTimeAsync(12201); await operation; expect(sender.mock.calls.at(-1)![0].type).toBe('remove'); expect((await manager.getInventory('box'))![0].wins).toBe(1); expect(jest.getTimerCount()).toBe(0);
    });
    test('abort and unload release waiting effects and every timer', async () => {
        const controller = new AbortController(), sender = jest.fn(), operation = presentation.show((await manager.openLootBox('box'))!, sender, controller.signal, true); await dispatched(sender); controller.abort(); await operation; presentation.dispose(); expect(jest.getTimerCount()).toBe(0);
        presentation = new Presentation(); sender.mockClear(); const second = presentation.show((await manager.openLootBox('box'))!, sender, new AbortController().signal, true); await dispatched(sender); presentation.abortWaits(); await second; presentation.dispose(); expect(jest.getTimerCount()).toBe(0);
    });
    test('Manager dispatch does not wait for the reveal and sender failures retain the committed draw', async () => {
        const sender = jest.fn(() => { throw Error('offline overlay') }); await presentation.show((await manager.openLootBox('box'))!, sender, new AbortController().signal, false);
        expect((await manager.getInventory('box'))![0].wins).toBe(1); expect(jest.getTimerCount()).toBe(0); expect(firebot.logger.warn).toHaveBeenCalled();
    });
});

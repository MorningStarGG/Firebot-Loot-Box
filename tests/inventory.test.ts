import { LootBoxManager, normalizeProps } from '../src/utility/inventory-service';
import type { DatabaseRoot, Repository } from '../src/utility/database';
import type { LootBoxItem } from '../src/types/types';

function fixture() {
    let data: DatabaseRoot = { schemaVersion: 1, lootboxes: {} }, fail = false;
    const events: any[] = [], errors: unknown[] = [];
    let reenter: ((name: string, data: any) => Promise<void>) | undefined;
    const repository: Repository = { read: async () => structuredClone(data), write: async root => { if (fail) throw new Error('disk failure'); data = structuredClone(root); } };
    const manager = new LootBoxManager(repository, { event: async (name, data) => { events.push({ name, ...structuredClone(data) }); await reenter?.(name, data); }, error: e => errors.push(e) });
    const sync = (id = 'box', items: LootBoxItem[] = [{ label: 'Prize', value: 'reward', weight: 1, maxWins: 10 }], props = {}) => manager.syncLootBox({ id, source: 'list', props: normalizeProps(props), items });
    return { manager, events, errors, sync, fail: () => { fail = true; }, reenter: (fn: typeof reenter) => { reenter = fn; }, read: () => structuredClone(data) };
}
describe('transactional inventory', () => {
    const managers: LootBoxManager[] = [];
    const create = async () => { const f = fixture(); managers.push(f.manager); await f.sync(); return f; };
    afterEach(async () => { await Promise.all(managers.splice(0).map(manager => manager.dispose())); jest.useRealTimers(); });
    test('same-label imports allocate against the complete batch and explicit collisions reject atomically', async () => {
        const { manager, sync } = await create();
        await sync('duplicates', [{ label: 'Same', value: 'first', weight: 1 }, { label: 'Same', value: 'second', weight: 1 }]);
        expect((await manager.getInventory('duplicates'))!.map(item => item.value)).toEqual(['first', 'second']);
        await expect(sync('duplicates', [{ id: 'a b', label: 'A', value: '1', weight: 1 }, { id: 'a-b', label: 'B', value: '2', weight: 1 }])).rejects.toThrow('Duplicate');
        expect((await manager.getInventory('duplicates'))).toHaveLength(2);
    });
    test('Add never resets the matching reward and explicit existing IDs reject', async () => {
        const { manager } = await create(); await manager.openLootBox('box');
        await manager.addItem('box', { label: 'Prize', value: 'reward', weight: 1, maxWins: 10 });
        expect((await manager.getInventory('box'))!.map(item => item.wins)).toEqual([1, 0]);
        await expect(manager.addItem('box', { id: 'prize', label: 'Other', value: 'x', weight: 1 })).rejects.toThrow('already exists');
    });
    test('lowering caps and syncing configuration never rewrite historical wins', async () => {
        const { manager, sync } = await create(); for (let i = 0; i < 3; i++) await manager.openLootBox('box');
        await manager.setItemMaxWins('box', 'prize', 1);
        expect((await manager.getInventory('box'))![0]).toMatchObject({ wins: 3, maxWins: 1, remaining: 0 });
        await sync('box', [{ id: 'prize', label: 'Renamed', value: 'new', weight: 1, maxWins: 2, wins: 0 }]);
        expect((await manager.getInventory('box'))![0]).toMatchObject({ wins: 3, maxWins: 2, remaining: 0 });
        await manager.resetLootBox('box'); expect((await manager.getInventory('box'))![0]).toMatchObject({ wins: 0, remaining: 2 });
        expect((await manager.getLootBox('box'))!.totalOpens).toBe(3);
    });
    test('concurrent draws obey stock and retain their own immutable counters', async () => {
        const { manager, events } = await create(); await manager.setItemMaxWins('box', 'prize', 2);
        const draws = await Promise.all(Array.from({ length: 12 }, () => manager.openLootBox('box')));
        const awarded = draws.filter(draw => !!draw);
        expect(awarded.map(draw => draw!.item.wins)).toEqual([1, 2]);
        expect(events.filter(event => event.name === 'lootBoxOpened').map(event => event.totalOpens)).toEqual([1, 2]);
        expect((await manager.getLootBox('box'))!.totalOpens).toBe(2);
        await manager.resetLootBox('box'); expect(awarded[0]!.item.wins).toBe(1);
    });
    test('concurrent configuration and Open keep both changes', async () => {
        const { manager } = await create();
        await Promise.all([manager.updateLootBoxDetails('box', { displayName: 'Updated' }), manager.openLootBox('box')]);
        expect(await manager.getLootBox('box')).toMatchObject({ displayName: 'Updated', totalOpens: 1 });
    });
    test('events may reenter the same box after commit without deadlocking', async () => {
        const f = await create(); let nested = false;
        f.reenter(async name => { if (name === 'lootBoxOpened' && !nested) { nested = true; await f.manager.openLootBox('box'); } });
        const first = await f.manager.openLootBox('box');
        expect(first!.item.wins).toBe(1); expect((await f.manager.getLootBox('box'))!.totalOpens).toBe(2);
        expect(f.events.filter(e => e.name === 'lootBoxOpened').map(e => e.totalOpens)).toEqual([1, 2]);
    });
    test('failed persistence cannot consume stock, create pending selections, or emit events', async () => {
        const f = await create(); f.fail(); await expect(f.manager.openLootBox('box')).rejects.toThrow('disk failure');
        expect(f.read().lootboxes.box.totalOpens).toBe(0); expect(f.events).toEqual([]); expect(f.manager.getPendingSelection('box')).toBeUndefined();
    });
    test('event failure preserves the committed reward and subsequent event emission', async () => {
        const f = await create(); f.reenter(async name => { if (name === 'lootBoxOpened') throw new Error('event failure'); });
        expect((await f.manager.openLootBox('box'))!.item.wins).toBe(1); expect(f.errors).toHaveLength(1);
        expect(f.events.some(e => e.name === 'lootBoxItemWon')).toBe(true);
    });
    test('claiming a draw is single-use and scoped to the exact draw/box', async () => {
        const { manager } = await create(); const first = await manager.openLootBox('box'), second = await manager.openLootBox('box');
        expect(manager.consumePendingSelection('other', first!.drawId)).toBeUndefined();
        expect(manager.consumePendingSelection('box', first!.drawId)!.item.wins).toBe(1);
        expect(manager.consumePendingSelection('box', first!.drawId)).toBeUndefined();
        expect(manager.consumePendingSelection('box', second!.drawId)!.item.wins).toBe(2);
    });
    test('removed/edited/reset rewards cannot be replayed from stale pending selections', async () => {
        const { manager } = await create(); await manager.openLootBox('box'); await manager.updateItem('box', 'prize', { subtitle: 'updated' });
        expect(manager.getPendingSelection('box')).toBeUndefined(); await manager.openLootBox('box'); await manager.resetLootBox('box');
        expect(manager.getPendingSelection('box')).toBeUndefined(); await manager.openLootBox('box'); await manager.removeItem('box', 'prize');
        expect(manager.getPendingSelection('box')).toBeUndefined();
    });
    test('pending selections expire after five minutes and snapshots cannot mutate stored inventory', async () => {
        jest.useFakeTimers(); const { manager } = await create(); await manager.openLootBox('box');
        manager.getPendingSelection('box')!.item.wins = 999; expect((await manager.getInventory('box'))![0].wins).toBe(1);
        jest.setSystemTime(Date.now() + 300000); expect(manager.getPendingSelection('box')).toBeUndefined();
    });
    test('cosmetic edits preserve shuffle tickets; weight changes rebuild the bag', async () => {
        const { manager, sync } = await create(); await sync('bag', [{ label: 'A', value: 'a', weight: 2 }, { label: 'B', value: 'b', weight: 1 }], { drawMode: 'shuffleBag' });
        await manager.openLootBox('bag'); const tickets = (await manager.getLootBox('bag'))!.drawState!.shuffleBagItemIds;
        expect(tickets).toHaveLength(2); await manager.updateItem('bag', 'a', { subtitle: 'cosmetic' });
        expect((await manager.getLootBox('bag'))!.drawState!.shuffleBagItemIds).toEqual(tickets);
        await manager.updateItem('bag', 'a', { weight: 3 }); expect((await manager.getLootBox('bag'))!.drawState!.shuffleBagItemIds).toEqual([]);
    });
    test.each(['random', 'shuffleBag', 'antiStreak'] as const)('%s persists draw state and respects zero/unlimited stock', async drawMode => {
        const { manager, sync } = await create(); await sync(drawMode, [{ label: 'Zero', value: '0', weight: 100, maxWins: 0 }, { label: 'Unlimited', value: 'u', weight: 1, maxWins: null }], { drawMode });
        for (let i = 0; i < 5; i++) expect((await manager.openLootBox(drawMode))!.item.id).toBe('unlimited');
        expect((await manager.getLootBox(drawMode))!.drawState!.recentItemIds![0]).toBe('unlimited');
    });
    test.each([-1, 1.2, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1])('invalid stock cap %s is rejected without changing data', async value => {
        const { manager } = await create(); await expect(manager.setItemMaxWins('box', 'prize', value)).rejects.toThrow('Stock counts');
        expect((await manager.getInventory('box'))![0].maxWins).toBe(10);
    });
    test.each([0, -1, Infinity, NaN])('invalid weight %s is rejected', async value => {
        const { manager } = await create(); await expect(manager.updateItem('box', 'prize', { weight: value })).rejects.toThrow('Weight');
    });
    test('omitted rewards remain stored and explicit IDs keep their history across renames', async () => {
        const { manager, sync } = await create(); await manager.openLootBox('box');
        await sync('box', [{ id: 'prize', label: 'New Name', value: 'new', weight: 1, maxWins: 10 }, { label: 'Second', value: '2', weight: 1 }]);
        await sync('box', []); expect((await manager.getInventory('box'))).toHaveLength(2);
        expect((await manager.getInventory('box'))![0]).toMatchObject({ id: 'prize', label: 'New Name', wins: 1 });
    });
    test('dispose rejects new mutations and clears pending state', async () => {
        const { manager } = await create(); await manager.openLootBox('box'); await manager.dispose();
        expect(manager.getPendingSelection('box')).toBeUndefined(); await expect(manager.resetLootBox('box')).rejects.toThrow('unloading');
    });
    test('derived overlay metadata follows the effective reveal timings', async () => {
        const { manager } = await create(); await manager.updateLootBoxDetails('box', { props: { revealDelayMs: 100, revealHoldMs: 200, exitDurationMs: 50 } });
        expect((await manager.getLootBox('box'))!.overlaySettings).toMatchObject({ lengthSeconds: 1, durationMs: 50 });
    });
    test.each(['random', 'shuffleBag', 'antiStreak'] as const)('%s handles large finite weights without overflow', async drawMode => {
        const { manager, sync } = await create(); await sync('large', [{ label: 'A', value: 'a', weight: 1e308 }, { label: 'B', value: 'b', weight: 1e308 }], { drawMode });
        expect(await manager.openLootBox('large')).toBeTruthy(); expect((await manager.getLootBox('large'))!.totalOpens).toBe(1);
    });
});

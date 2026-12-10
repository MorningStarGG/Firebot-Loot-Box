import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { openDatabase } from '../src/utility/database';
import { removeTestDirectory } from './temp-files';
describe('scoped database import', () => {
    let directory: string;
    beforeEach(async () => { directory = await fs.mkdtemp(path.join(os.tmpdir(), 'firebot-loot-db-')); });
    afterEach(async () => removeTestDirectory(directory, 'firebot-loot-db-'));
    test('imports the full root, retains raw backup/source, and existing destination wins', async () => {
        const source = path.join(directory, 'db', 'lootbox.db'), storage = path.join(directory, 'script-data', 'plugin');
        await fs.mkdir(path.dirname(source)); const original = JSON.stringify({ lootboxes: {}, unknown: { preserved: true } }, null, 4); await fs.writeFile(source, original);
        const db = await openDatabase(storage); expect((await db.read()).unknown).toEqual({ preserved: true });
        const backup = (await fs.readdir(storage)).find(file => file.startsWith('legacy-'))!;
        expect(await fs.readFile(path.join(storage, backup), 'utf8')).toBe(original); expect(await fs.readFile(source, 'utf8')).toBe(original);
        await fs.writeFile(source, 'broken'); expect((await (await openDatabase(storage)).read()).unknown).toEqual({ preserved: true });
    });
    test.each(['broken', '{"lootboxes":[]}', '{"lootboxes":{"bad":{}}}', '{"schemaVersion":999}'])('malformed legacy data never publishes: %s', async text => {
        const source = path.join(directory, 'db', 'lootbox.db'), storage = path.join(directory, 'script-data', 'plugin'); await fs.mkdir(path.dirname(source)); await fs.writeFile(source, text);
        await expect(openDatabase(storage)).rejects.toThrow(); await expect(fs.stat(path.join(storage, 'lootbox.db'))).rejects.toMatchObject({ code: 'ENOENT' });
        expect(await fs.readFile(source, 'utf8')).toBe(text);
    });
    test('damaged destination fails visibly and is never replaced', async () => {
        const file = path.join(directory, 'lootbox.db'); await fs.writeFile(file, 'broken'); await expect(openDatabase(directory)).rejects.toThrow('not valid JSON'); expect(await fs.readFile(file, 'utf8')).toBe('broken');
    });
    test('writes preserve unknown keys and leave no staging files', async () => {
        const db = await openDatabase(directory), root = await db.read(); root.extra = 'value'; await db.write(root); expect((await db.read()).extra).toBe('value'); expect((await fs.readdir(directory)).filter(file => file.endsWith('.tmp'))).toEqual([]);
    });
});

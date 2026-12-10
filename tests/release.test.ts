import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { removeTestDirectory } from './temp-files';
const { prepareRelease } = require('../scripts/prepare-release.cjs');
test('community manifest and checksum match the native artifact and metadata', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'firebot-loot-release-'));
    try {
        const tag = `v${require('../package.json').version}`;
        const { manifest, filename } = prepareRelease({ tag, outputDirectory: directory });
        const { plugin } = require('./plugin-host.cjs').createHost(directory);
        expect(manifest).toMatchObject({ ...plugin.manifest, type: 'single-file', features: ['effects', 'variables', 'events', 'ui-extensions'] });
        expect(filename).toBe('MSGG-LootBox.js'); expect(manifest.sha256).toBe(createHash('sha256').update(fs.readFileSync(path.resolve(__dirname, '../dist', filename))).digest('hex'));
        expect(manifest.downloadUrl).toBe(`https://github.com/MorningStarGG/Firebot-Loot-Box/releases/download/${tag}/MSGG-LootBox.js`);
        expect(() => prepareRelease({ tag: 'v1.1.0', outputDirectory: directory })).toThrow('must match');
    } finally { await removeTestDirectory(directory, 'firebot-loot-release-') }
});

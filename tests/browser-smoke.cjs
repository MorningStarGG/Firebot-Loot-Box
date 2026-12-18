const assert = require('node:assert/strict'),
    fs = require('node:fs'),
    path = require('node:path'),
    os = require('node:os'),
    http = require('node:http');
const { spawn } = require('node:child_process'),
    WebSocket = require('ws'),
    settings = require('./renderer-settings-browser.cjs'),
    management = require('./ui-browser.cjs');
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, description) {
    for (let n = 0; n < 100; n++) {
        const result = await check();
        if (result) return result;
        await delay(100);
    }
    throw Error('Timed out: ' + description);
}
async function run() {
    const executable = [
        process.env.CHROME_PATH,
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((file) => file && fs.existsSync(file));
    assert(executable, 'Install Chromium/Chrome/Edge or set CHROME_PATH');
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'firebot-loot-browser-'));
    let browser, server, socket, host;
    const errors = [];
    try {
        const legacySource = path.join(profile, 'db', 'lootbox.db');
        fs.mkdirSync(path.dirname(legacySource));
        const legacyData = JSON.stringify({ lootboxes: { 'legacy-imported': {
            id: 'legacy-imported', displayName: 'Imported Loot Box', source: 'list', totalOpens: 4,
            props: { fontFamily: '"Legacy Font"', accentColor: '#314159' },
            items: { 'legacy-reward': { id: 'legacy-reward', label: 'Legacy Prize', value: 'legacy-value', weight: 1, maxWins: 10, wins: 2 } },
        } } });
        fs.writeFileSync(legacySource, legacyData);
        const storage = path.join(profile, 'script-data', 'plugin');
        host = require('./plugin-host.cjs').createHost(storage);
        await host.load();
        assert.equal(fs.readFileSync(legacySource, 'utf8'), legacyData, 'legacy source remains intact');
        assert(fs.readdirSync(storage).some(file => file.startsWith('legacy-')), 'import retains a raw backup');
        const [create, manager] = host.effects,
            { events, routes } = host;
        assert.equal(events.length, 0);
        const configuration = (id, color, font) => ({
            lootBoxId: id,
            fileOrList: 'list',
            overlayInstance: id,
            EventData: {
                props: {
                    accentColor: color,
                    fontFamily: font,
                    revealDelayMs: 100,
                    revealHoldMs: id === 'beta' ? 3000 : 8000,
                    exitDurationMs: 100,
                    items: [
                        {
                            id: 'prize',
                            label: `Prize $& $' </script><img src=x onerror="window.injected=true">`,
                            value: 'reward',
                            subtitle: 'Rare',
                            weight: 1,
                            maxWins: 10,
                            imageMode: 'local',
                            imageFile: 'test.png',
                        },
                    ],
                },
            },
        });
        await create.onTriggerEvent({ effect: configuration('alpha', '#ff0000', "'Montserrat', sans-serif") });
        await create.onTriggerEvent({ effect: configuration('beta', '#0000ff', "'Orbitron', sans-serif") });
        await Promise.all(
            ['alpha', 'beta'].map((id) => manager.onTriggerEvent({ effect: { lootBoxId: id, action: 'open' } })),
        );
        const fixtures = events
            .filter((event) => event.data.type === 'show')
            .map((event) => ({ ...event.data, __testEventName: event.event }));
        const registrations = host.effects
            .map(
                (effect) =>
                    `effectEvents.on(${JSON.stringify(effect.overlayExtension.event.name)},${effect.overlayExtension.event.onOverlayEvent.toString()});`,
            )
            .join('');
        const dependencies = [
            ...new Set(
                host.effects.flatMap((effect) =>
                    effect.overlayExtension.dependencies.js.map((dep) => (typeof dep === 'string' ? dep : dep.url)),
                ),
            ),
        ];
        server = http.createServer((request, response) => {
            const url = new URL(request.url, 'http://localhost');
            if (url.pathname === '/test/custom-font.woff2') {
                response.setHeader('content-type', 'font/woff2');
                return response.end(fs.readFileSync(require.resolve('@fontsource/orbitron/files/orbitron-latin-400-normal.woff2')));
            }
            if (url.pathname === '/test/ipc') {
                const parts = [];
                request.on('data', chunk => parts.push(chunk));
                request.on('end', async () => {
                    try {
                        const packet = JSON.parse(Buffer.concat(parts)), start = host.frontendEvents.length;
                        await host.frontendHandlers.get('msgg:lootbox:request')(packet);
                        const messages = host.frontendEvents.slice(start);
                        const reply = messages.find(entry => entry.name === 'msgg:lootbox:reply' && entry.data.requestId === packet.requestId)?.data;
                        response.setHeader('content-type', 'application/json');
                        response.end(JSON.stringify({ ...reply, notifications: messages.filter(entry => entry.name === 'msgg:lootbox:changed').map(entry => entry.data) }));
                    } catch (error) { response.statusCode = 500; response.end(String(error)); }
                });
                return;
            }
            if (url.pathname === '/test/export-template') {
                void (async () => {
                    const packet = { requestId: 'test-export', action: 'ui:exportTemplates', payload: {} };
                    await host.frontendHandlers.get('msgg:lootbox:request')(packet);
                    response.setHeader('content-type', 'application/json');
                    response.end(host.frontendEvents.findLast(entry => entry.data?.requestId === packet.requestId).data.result);
                })();
                return;
            }
            if (/^\/test\/[a-z0-9.-]+\.v5\.67\.0\.(js|css)$/.test(url.pathname)) {
                response.setHeader('content-type', url.pathname.endsWith('.css') ? 'text/css' : 'application/javascript');
                return response.end(fs.readFileSync(path.join(__dirname, 'fixtures', path.basename(url.pathname))));
            }
            if (url.pathname === '/test/management.html') {
                response.setHeader('content-type', 'text/html');
                return response.end(management.page(host.effects, host.plugin.registers.uiExtensions[0]));
            }
            if (routes.has(url.pathname)) {
                return routes.get(url.pathname)(request, response);
            }
            if (url.pathname === '/test/overlay-events.js') {
                response.setHeader('content-type', 'application/javascript');
                return response.end(
                    fs.readFileSync(path.join(__dirname, 'fixtures/overlay-events.v5.67.0.js'), 'utf8'),
                );
            }
            const ack = url.pathname.match(/^\/plugins\/lootbox-system\/reveals\/([^/]+)\/revealed$/);
            if (ack) {
                request.params = { uuid: decodeURIComponent(ack[1]) };
                request.query = Object.fromEntries(url.searchParams);
                response.status = (code) => {
                    response.statusCode = code;
                    return response;
                };
                return routes.get('/plugins/lootbox-system/reveals/:uuid/revealed')(request, response);
            }
            if (url.pathname === '/favicon.ico') {
                response.writeHead(204);
                return response.end();
            }
            if (url.pathname === '/resource/test-resource-token') {
                response.setHeader('content-type', 'image/png');
                return response.end(
                    Buffer.from(
                        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLTsAAAAASUVORK5CYII=',
                        'base64',
                    ),
                );
            }
            if (
                ['/test/angular.js', '/test/angular-sanitize.js', '/test/firebot-input.js', '/test/backend-communicator.js'].includes(url.pathname)
            ) {
                response.setHeader('content-type', 'application/javascript');
                return response.end(
                    fs.readFileSync(
                        url.pathname.endsWith('angular-sanitize.js')
                            ? require.resolve('angular-sanitize/angular-sanitize.min.js')
                            : url.pathname.endsWith('angular.js')
                            ? require.resolve('angular/angular.min.js')
                            : path.join(
                                __dirname,
                                url.pathname.endsWith('backend-communicator.js')
                                    ? 'fixtures/backend-communicator.v5.67.0.js'
                                    : 'fixtures/firebot-input.v5.67.0.js',
                            ),
                    ),
                );
            }
            response.setHeader('content-type', 'text/html');
            if (url.pathname === '/test/settings.html') return response.end(settings.page(host.effects, host.plugin.registers.uiExtensions[0]));
            response.end(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:100%;height:100%}.reward-name{color:rgb(10,20,30)}.msgg-lootbox-wrapper{opacity:0!important}</style>
            <script src="/test/overlay-events.js"></script>${dependencies.map((url) => `<script src="${url}"></script>`).join('')}</head>
            <body><div id="wrapper"><div id="unrelated-goal" class="reward-name">Other overlay</div><div id="video-wrapper"><video></video></div></div>
            <script type="module">window.effectEvents=new EventEmitter();${registrations}window.applyLoot=data=>effectEvents.emit(data.__testEventName||'msgg-lootbox-manager',data);</script></body></html>`);
        });
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const address = `http://127.0.0.1:${server.address().port}`;
        browser = spawn(
            executable,
            [
                '--headless=new',
                '--disable-gpu',
                '--no-first-run',
                '--no-default-browser-check',
                ...(process.env.CI ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
                '--disable-background-networking',
                '--remote-debugging-port=0',
                '--remote-debugging-address=127.0.0.1',
                `--user-data-dir=${profile}`,
                '--window-size=1000,800',
                'about:blank',
            ],
            { windowsHide: true, stdio: 'ignore' },
        );
        const portFile = path.join(profile, 'DevToolsActivePort');
        await until(() => fs.existsSync(portFile), 'browser debugger');
        const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
        const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
            socket.once('open', resolve);
            socket.once('error', reject);
        });
        let sequence = 0;
        const pending = new Map(),
            contexts = new Map();
        socket.on('message', (raw) => {
            const message = JSON.parse(raw);
            if (message.id) {
                const item = pending.get(message.id);
                if (!item) return;
                pending.delete(message.id);
                message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result);
            }
            if (message.method === 'Target.attachedToTarget') void send('Runtime.enable', {}, message.params.sessionId);
            if (message.method === 'Runtime.executionContextCreated' && message.params.context.auxData?.isDefault) {
                contexts.set(`${message.sessionId || 'root'}:${message.params.context.id}`, {
                    ...message.params.context,
                    sessionId: message.sessionId,
                });
            }
            if (message.method === 'Runtime.executionContextDestroyed')
                contexts.delete(`${message.sessionId || 'root'}:${message.params.executionContextId}`);
            if (
                message.method === 'Runtime.executionContextsCleared' ||
                message.method === 'Target.detachedFromTarget'
            ) {
                const session = message.params?.sessionId || message.sessionId;
                for (const [key, context] of contexts) if (context.sessionId === session) contexts.delete(key);
            }
            if (message.method === 'Runtime.exceptionThrown')
                errors.push(JSON.stringify(message.params.exceptionDetails));
        });
        const send = (method, params = {}, sessionId) =>
            new Promise((resolve, reject) => {
                const id = ++sequence;
                pending.set(id, { resolve, reject });
                socket.send(JSON.stringify({ id, method, params, sessionId }));
            });
        const evaluate = async (expression, key) => {
            const context = key ? contexts.get(key) : undefined;
            const result = await send(
                'Runtime.evaluate',
                { expression, contextId: context?.id, returnByValue: true, awaitPromise: true },
                context?.sessionId,
            );
            if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
            return result.result.value;
        };
        const count = () => evaluate('document.querySelectorAll("[data-loot-draw-id]").length');
        const inReveal = (uuid, expression) =>
            evaluate(
                `(()=>{const host=[...document.querySelectorAll('[data-loot-draw-id]')].find(h=>h.dataset.lootDrawId===${JSON.stringify(uuid)});if(!host)return null;const root=host.shadowRoot;return (${expression})})()`,
            );
        await send('Page.enable');
        await send('Runtime.enable');
        await send('Page.navigate', { url: address });
        await until(() => evaluate('typeof window.applyLoot==="function"'), 'overlay host and renderer dependency');
        assert.equal(await evaluate('effectEvents.events["msgg-lootbox-manager"].length'), 1);
        assert.equal(await evaluate('effectEvents.events["msgg-lootbox"].length'), 1);
        assert.equal(await evaluate('document.querySelectorAll("#msgg-loot-fonts").length'), 1);
        for (const packet of fixtures) await evaluate(`window.applyLoot(${JSON.stringify(packet)})`);
        await until(async () => (await count()) === 2, 'two same-document reveals');
        assert.equal(
            await evaluate('document.querySelectorAll("iframe").length'),
            0,
            'reveals never create child documents',
        );
        assert.equal(
            await evaluate('document.getElementById("wrapper").querySelectorAll("[data-loot-draw-id]").length'),
            2,
        );
        assert.equal(
            await evaluate('getComputedStyle(document.getElementById("unrelated-goal")).color'),
            'rgb(10, 20, 30)',
            'loot styles cannot leak into another overlay',
        );
        await evaluate('document.getElementById("video-wrapper").remove()');
        assert.equal(await count(), 2, 'video wrapper cleanup retains both reveals');
        for (const [packet, color, font] of [
            [fixtures[0], '#ff0000', 'Montserrat'],
            [fixtures[1], '#0000ff', 'Orbitron'],
        ]) {
            assert.equal(
                await inReveal(
                    packet.uuid,
                    'getComputedStyle(root.querySelector(".msgg-lootbox-wrapper")).getPropertyValue("--accent-color").trim()',
                ),
                color,
            );
            assert.equal(
                await inReveal(packet.uuid, 'root.querySelector(".reward-name").textContent.includes("</script><img")'),
                true,
            );
            assert.equal(await evaluate('window.injected===true'), false);
            assert.equal(await inReveal(packet.uuid, 'root.querySelectorAll("img").length'), 1);
            await until(
                () => inReveal(packet.uuid, 'root.querySelector(".reward-image img").naturalWidth>0'),
                'local prize image',
            );
            assert.equal(
                await inReveal(
                    packet.uuid,
                    'root.querySelector(".reward-image img").src.endsWith("/resource/test-resource-token")',
                ),
                true,
            );
            assert.equal(
                await inReveal(
                    packet.uuid,
                    `getComputedStyle(root.querySelector('.reward-name')).fontFamily.includes(${JSON.stringify(font)})`,
                ),
                true,
            );
        }
        const fonts = await evaluate(
            `(async()=>{const result=[];for(const name of ['Montserrat','Orbitron','Poppins','Rajdhani','Russo One','Work Sans']){const font='MSGG Loot Bundled '+name;await document.fonts.load('400 24px "'+font+'"');result.push([font,[...document.fonts].some(face=>face.family.replace(/['"]/g,'')===font&&face.status==='loaded')])}return result})()`,
        );
        assert.equal(
            fonts.every(([, loaded]) => loaded),
            true,
            'every advertised font family loads in the overlay document',
        );
        await delay(1100);
        for (const packet of fixtures) {
            assert.equal(
                await inReveal(packet.uuid, 'getComputedStyle(root.querySelector(".msgg-lootbox-wrapper")).opacity'),
                '1',
                'root becomes visible in the main document',
            );
            assert.equal(
                await inReveal(packet.uuid, 'getComputedStyle(root.querySelector(".reward-display")).opacity'),
                '1',
                'reward popup actually becomes visible',
            );
        }
        await evaluate(`window.applyLoot(${JSON.stringify(fixtures[0])})`);
        assert.equal(await count(), 2, 'duplicate packets do not replay');
        await until(async () => (await count()) === 1, 'one reveal finishes without removing another');
        await evaluate(`window.applyLoot(${JSON.stringify(fixtures[1])})`);
        assert.equal(await count(), 1, 'finished reveal cannot replay');
        const canceled = {
            ...fixtures[0],
            generation: 'client-test',
            uuid: 'client-only',
            sequence: 1,
            props: { ...fixtures[0].props, revealDelayMs: 5000 },
        };
        await evaluate(`window.applyLoot(${JSON.stringify(canceled)})`);
        assert.equal(await count(), 2);
        await evaluate(`window.applyLoot(${JSON.stringify({ ...canceled, type: 'remove', sequence: 2 })})`);
        assert.equal(await count(), 1, 'targeted remove keeps other reveals');
        const quickConfiguration = configuration('quick', '#00ff00', "'Russo One', sans-serif");
        quickConfiguration.EventData.props.showGiftBox = false;
        quickConfiguration.EventData.props.revealHoldMs = 1500;
        await create.onTriggerEvent({ effect: quickConfiguration });
        await manager.onTriggerEvent({ effect: { lootBoxId: 'quick', action: 'open' } });
        const quick = { ...events.at(-1).data, __testEventName: events.at(-1).event };
        await evaluate(`window.applyLoot(${JSON.stringify(quick)})`);
        assert.equal(await count(), 2);
        await delay(1150);
        assert.equal(
            await inReveal(
                quick.uuid,
                'root.querySelector(".msgg-lootbox-wrapper").classList.contains("msgg-hide-gift-box")',
            ),
            true,
        );
        assert.equal(
            await inReveal(quick.uuid, 'getComputedStyle(root.querySelector(".reward-display")).opacity'),
            '1',
            'popup-only mode becomes visible',
        );
        await until(async () => (await count()) === 1, 'automatic reveal and timer cleanup');
        await evaluate(
            '(async()=>{const source=await(await fetch("/plugins/lootbox-system/renderer.js")).text();(0,eval)(source)})()',
        );
        assert.equal(
            await evaluate('document.querySelectorAll("#msgg-loot-fonts").length'),
            1,
            'repeated dependency registration is idempotent',
        );
        await evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide"))');
        assert.equal(await count(), 0);
        assert.equal(await evaluate('window.__msggLootOverlay.reveals.size'), 0);
        assert.equal(await evaluate('document.querySelectorAll("#msgg-loot-fonts").length'), 0);
        assert.equal(
            await evaluate('!!document.getElementById("unrelated-goal")'),
            true,
            'page cleanup touches only plugin-owned nodes',
        );
        await send('Page.navigate', { url: address });
        await until(() => evaluate('typeof window.applyLoot==="function"'), 'refreshed overlay');
        assert.equal(await count(), 0);
        await require('./custom-font-browser.cjs')({ evaluate, until, packet: fixtures[0] });
        await settings.verify({ send, evaluate, until, address });
        await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(profile, 'downloads') });
        await management.verify({ send, evaluate, until, address });
        await until(() => fs.existsSync(path.join(profile, 'downloads', 'lootbox-templates.json')), 'template download');
        assert.equal(JSON.parse(fs.readFileSync(path.join(profile, 'downloads', 'lootbox-templates.json'), 'utf8')).format, 'msgg:lootbox-templates');
        assert.equal(host.events.filter(event => event.data.type === 'show' && event.data.lootBoxId === 'browser-ui-box').length, 1, 'UI Open reveals once');
        assert.deepEqual(host.errors, []);
        assert.deepEqual(errors, [], 'browser exceptions');
        console.log(
            'Overlay passed: production artifact, registered event dispatch, same-document simultaneous reveals, visible rewards, scoped styles, literal prize text, local images, six embedded fonts, targeted removal, video cleanup, duplicate packets, disposal and reload.',
        );
    } finally {
        if (errors.length) console.error('Runtime errors:', errors);
        await host?.unload();
        socket?.close();
        if (server) {
            server.closeAllConnections?.();
            await new Promise((resolve) => server.close(resolve));
        }
        if (browser && browser.exitCode == null) {
            browser.kill();
            await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), delay(3000)]);
        }
        // Delete only the isolated profile created above, after checking its resolved parent and prefix.
        const resolved = path.resolve(profile),
            tempRoot = path.resolve(os.tmpdir());
        if (path.dirname(resolved) === tempRoot && path.basename(resolved).startsWith('firebot-loot-browser-')) {
            try {
                fs.rmSync(resolved, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
            } catch {
                /* browser descendants may release profile files later */
            }
        }
    }
}

run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});

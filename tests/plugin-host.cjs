/* Minimal host for the released 5.67 registration/lifecycle/overlay contracts. No live Firebot access. */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');

function loadBundle(api, filename = path.resolve(__dirname, '../dist/MSGG-LootBox.js')) {
    const instance = new Module(filename, module);
    instance.filename = filename;
    instance.paths = Module._nodeModulePaths(path.dirname(filename));
    instance.require = (name) => {
        if (name === '@crowbartools/firebot-types') return { __esModule: true, default: api, ...api };
        if (!Module.isBuiltin(name)) throw new Error(`Unexpected runtime external in single-file plugin: ${name}`);
        return require(name);
    };
    instance._compile(fs.readFileSync(filename, 'utf8'), filename);
    return instance.exports.default ?? instance.exports;
}

function createHost(storagePath, overrides = {}) {
    const effects = [],
        variables = [],
        routes = new Map(),
        frontendHandlers = new Map(),
        events = [],
        errors = [];
    const overlayServer = new EventEmitter();
    const backendEvents = [],
        frontendEvents = [];
    const api = {
        logger: {
            debug() { },
            info() { },
            warn() { },
            error(...args) {
                errors.push(args.map(String).join(' '));
            },
        },
        storage: { path: storagePath },
        events: { trigger: async (source, event, metadata) => backendEvents.push({ source, event, metadata }) },
        frontendCommunicator: { send: (name, data) => frontendEvents.push({ name, data }) },
        effects: {
            processEffects: async context => {
                for (const instance of context.effects.list) {
                    const effect = effects.find(effect => effect.definition.id === instance.type);
                    if (!effect) throw new Error('Unknown effect ' + instance.type);
                    await effect.onTriggerEvent({ effect: instance, trigger: context.trigger, outputs: context.outputs || {} });
                }
            }
        },
        plugins: { getInstalledPlugins: async () => [] },
        webServer: { createResourceToken: (file) => 'test-resource-token' },
        ...overrides,
    };
    const plugin = loadBundle(api);
    const resolve = (entry) => (typeof entry === 'function' ? entry({ parameters: {} }) : entry);
    const clear = () => {
        effects.length = 0;
        variables.length = 0;
        routes.clear();
        frontendHandlers.clear();
    };
    return {
        plugin,
        api,
        effects,
        variables,
        routes,
        frontendHandlers,
        events,
        errors,
        overlayServer,
        backendEvents,
        frontendEvents,
        async load() {
            try {
                for (const entry of plugin.registers.effects) {
                    const effect = await resolve(entry),
                        onTriggerEvent = effect.onTriggerEvent;
                    effects.push({
                        ...effect,
                        onTriggerEvent: (event) =>
                            onTriggerEvent({
                                trigger: {},
                                outputs: {},
                                abortSignal: new AbortController().signal,
                                ...event,
                                sendDataToOverlay: (data, overlay) =>
                                    events.push({ event: effect.overlayExtension.event.name, data, overlay }),
                            }),
                    });
                }
                for (const entry of plugin.registers.variables) variables.push(await resolve(entry));
                for (const entry of plugin.registers.frontendListeners) {
                    const listener = await resolve(entry);
                    frontendHandlers.set(listener.eventName, listener.handler);
                }
                const definition = await resolve(plugin.registers.httpRoutes);
                for (const route of definition.routes)
                    routes.set(`/plugins/${definition.prefix}/${route.path.replace(/^\//, '')}`, route.handler);
                await plugin.onLoad({ parameters: {} });
            } catch (error) {
                clear();
                throw error;
            }
        },
        async unload() {
            try {
                await plugin.onUnload({ parameters: {} });
            } finally {
                clear();
            }
        },
    };
}

module.exports = { createHost, loadBundle };

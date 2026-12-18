import { createEditorDialogs } from './editor-dialogs';

/** Self-contained browser helper: one bounded pair of IPC listeners, disposable modal clients. */
function createEditor($scope: any, communicator: any) {
    const host = window as any;
    const bridge = host.__msggLootEditor ||= (() => {
        const pending = new Map<string, any>();
        let sequence = 0;
        // Firebot 5.67's async listener contract invokes Promise-returning callbacks reliably.
        communicator.on('msgg:lootbox:reply', async (message: any) => {
            const item = pending.get(message?.requestId);
            if (!item)
                return;
            pending.delete(message.requestId);
            clearTimeout(item.timer);
            if (message.error)
                item.reject(new Error(message.error));
            else
                item.resolve(message.result);
        }, true);
        return { pending, id: () => `${Date.now()}-${++sequence}-${Math.random()}`, subscribers: new Set<Function>(), subscribed: false };
    })();
    const provided = new Set<string>(), auto = new Map<string, any>(), requests = new Set<string>(), latest = new Map<string, string>();
    let destroyed = false;
    const subscriptions = new Set<Function>();
    const get = (object: any, path: string) => path.split('.').reduce((value, key) => value?.[key], object);
    for (const [key, value] of Object.entries($scope.effect || {})) {
        if (value !== undefined)
            provided.add(key);
        if (key === 'setting' || key === 'itemSetting')
            for (const [nested, child] of Object.entries(value || {}))
                if (child !== undefined)
                    provided.add(`${key}.${nested}`);
    }
    const selection = () => JSON.stringify([$scope.effect?.lootBoxId, $scope.effect?.selectionMode, $scope.effect?.action]);
    $scope.$on('$destroy', () => {
        destroyed = true;
        for (const callback of subscriptions) bridge.subscribers.delete(callback);
        for (const id of requests) {
            const item = bridge.pending.get(id);
            if (item) {
                clearTimeout(item.timer);
                bridge.pending.delete(id);
                item.reject(new Error('Editor closed'));
            }
        }
        requests.clear();
    });
    return {
        captureDefaults() {
            for (const [key, value] of Object.entries($scope.effect))
                auto.set(key, value);
            for (const key of ['setting', 'itemSetting'])
                for (const [nested, value] of Object.entries($scope.effect[key] || {}))
                    auto.set(`${key}.${nested}`, value);
        },
        prefill(path: string, value: any, force = false) {
            if (destroyed)
                return;
            const current = get($scope.effect, path);
            if (!force && (provided.has(path) || !Object.is(current, auto.get(path))))
                return;
            const keys = path.split('.');
            let object = $scope.effect;
            for (const key of keys.slice(0, -1))
                object = object[key] ||= {};
            object[keys[keys.length - 1]] = value;
            auto.set(path, value);
            if (force)
                provided.delete(path);
        },
        client: {
            subscribe(callback: Function) {
                if (!bridge.subscribed) {
                    communicator.on('msgg:lootbox:changed', async (change: any) => {
                        for (const listener of bridge.subscribers) listener(change);
                    }, true);
                    bridge.subscribed = true;
                }
                bridge.subscribers.add(callback); subscriptions.add(callback);
            },
            fireEventAsync(action: string, payload: any = {}) {
                const cancelled = () => Object.assign(new Error('Loot box request cancelled'), { cancelled: true });
                if (destroyed)
                    return Promise.reject(cancelled());
                const requestId = bridge.id(), original = selection(), key = JSON.stringify([action, payload]);
                // Snapshot and picker may request the same page independently, each owns its stale-response guard.
                const ordered = !action.startsWith('ui:') && !action.endsWith(':getItemsPage');
                if (ordered) latest.set(key, requestId);
                const request = new Promise<any>((resolve, reject) => {
                    const timer = setTimeout(() => { bridge.pending.delete(requestId); requests.delete(requestId); reject(new Error(action === 'ui:open' ? 'Open response timed out. The draw may have completed, check inventory before opening again.' : 'Loot box request timed out')); }, action === 'ui:open' ? 120000 : 10000);
                    bridge.pending.set(requestId, { resolve, reject, timer });
                    requests.add(requestId);
                    try {
                        communicator.fireEvent('msgg:lootbox:request', { requestId, action, payload });
                    }
                    catch (error) {
                        clearTimeout(timer);
                        bridge.pending.delete(requestId);
                        reject(error);
                    }
                });
                return request.then(result => {
                    requests.delete(requestId);
                    if (destroyed || original !== selection() || (ordered && latest.get(key) !== requestId)) throw cancelled();
                    if (latest.get(key) === requestId) latest.delete(key);
                    $scope.$evalAsync();
                    return result;
                }, error => {
                    requests.delete(requestId);
                    if (destroyed || original !== selection() || (ordered && latest.get(key) !== requestId)) throw cancelled();
                    if (latest.get(key) === requestId) latest.delete(key);
                    // UI actions own their context checks and error display after async work.
                    if (action.startsWith('ui:')) $scope.$evalAsync();
                    else $scope.$evalAsync(() => { $scope.lootError = error.message; });
                    throw error;
                });
            },
        },
    };
}
export function withEditor<T extends (...args: any[]) => any>(parameters: string[], callback: T, ...data: unknown[]): (...args: any[]) => any {
    const dialogs = parameters.includes('modalFactory') ? `editor.dialogs=(${createEditorDialogs.toString()})($scope,modalFactory);` : '';
    return new Function(`return (${parameters.join(',')}) => {const editor=(${createEditor.toString()})($scope,backendCommunicator);${dialogs}return (${callback.toString()})(editor,$scope,editor.client${parameters.slice(2).map(name => `,${name}`).join('')}${data.map(value => `,${typeof value === 'function' ? `(${value.toString()})` : JSON.stringify(value)}`).join('')});}`)();
}

/** Firebot's UI loader evaluates a factory expression, effect editors evaluate a function. */
export function rendererExpression<T extends Function>(callback: T): T {
    const expression = `(${callback.toString()})`;
    Object.defineProperty(callback, 'toString', { value: () => expression });
    return callback;
}

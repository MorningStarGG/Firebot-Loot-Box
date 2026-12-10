/** Browser-only factory, serialized into the overlay with its metadata argument. */
export function createLootFontLoader(bundled: { value: string; alias: string }[], waitMs: number) {
    const fallback = `${JSON.stringify(bundled[0].alias)}, sans-serif`;
    const pending = new Map<string, { promise: Promise<string>; cancel: () => void }>();
    let disposed = false;

    const prepare = (value: unknown, text: string): Promise<string> => {
        const builtin = bundled.find(font => font.value === value);
        if (builtin) return Promise.resolve(`${JSON.stringify(builtin.alias)}, sans-serif`);
        if (disposed || typeof value !== 'string' || !value.trim()) return Promise.resolve(fallback);
        const css = document.createElement('span').style;
        css.fontFamily = `${value}, ${fallback}`;
        const family = css.fontFamily;
        if (!family || !document.fonts?.load) return Promise.resolve(fallback);
        // Text matters for the Unicode subsets of a face. Only in-flight work is retained.
        const key = JSON.stringify([family, [...new Set(text)].sort().join('')]);
        const existing = pending.get(key);
        if (existing) return existing.promise;
        let finish: (result: string) => void = () => { };
        let observer: MutationObserver | undefined;
        let timer: number | undefined;
        let settled = false;
        const promise = new Promise<string>(resolve => {
            finish = result => {
                if (settled) return;
                settled = true;
                if (timer !== undefined) window.clearTimeout(timer);
                observer?.disconnect();
                pending.delete(key);
                resolve(result);
            };
        });
        pending.set(key, { promise, cancel: () => finish(fallback) });
        timer = window.setTimeout(() => finish(fallback), waitMs);
        let started = false;
        const load = () => {
            // Firebot installs this style atomically after fetching its imported-font catalog.
            if (started || !document.getElementById('firebot-overlay-fonts')) return;
            started = true;
            observer?.disconnect();
            Promise.resolve().then(() => Promise.all([400, 600, 700, 800].map(weight => document.fonts.load(`${weight} 24px ${family}`, text || ' '))))
                .then(() => finish(family), () => finish(fallback));
        };
        observer = new MutationObserver(load);
        observer.observe(document.head, { childList: true });
        load();
        return promise;
    };
    return {
        prepare,
        dispose() {
            disposed = true;
            for (const entry of pending.values()) entry.cancel();
            pending.clear();
        },
    };
}

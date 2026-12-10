import type { EventData } from '../types/types';

/** Serialized once into the overlay dependency, no backend closures may be referenced here. */
export function initializeLootRenderer(
    markup: string,
    fontCss: string,
    render: (
        data: EventData,
        root: HTMLElement,
        complete: () => void,
        acknowledge: () => void,
        registerCleanup: (cleanup: () => void) => void,
    ) => void,
    createFonts: (fonts: { value: string; alias: string }[], waitMs: number) => {
        prepare: (value: unknown, text: string) => Promise<string>;
        dispose: () => void;
    },
    bundledFonts: { value: string; alias: string }[],
    fontWaitMs: number,
) {
    const windowState = window as any;
    if (windowState.__msggLootOverlay) return;
    const reveals = new Map<string, { host: HTMLElement; cleanup: () => void }>();
    const versions = new Map<string, number>();
    let stopped = false;
    const fonts = document.createElement('style');
    fonts.id = 'msgg-loot-fonts';
    fonts.textContent = fontCss;
    document.head.appendChild(fonts);
    const fontLoader = createFonts(bundledFonts, fontWaitMs);

    const remove = (key: string) => {
        const entry = reveals.get(key);
        if (!entry) return;
        reveals.delete(key);
        entry.cleanup();
        entry.host.remove();
    };
    const apply = (data: any) => {
        if (
            stopped ||
            data?.protocol !== 1 ||
            typeof data.uuid !== 'string' ||
            typeof data.generation !== 'string' ||
            !Number.isFinite(data.sequence)
        )
            return;
        if ((versions.get(data.generation) || 0) >= data.sequence) return;
        versions.set(data.generation, data.sequence);
        const key = `${data.generation}:${data.uuid}`;
        if (data.type === 'remove') {
            remove(key);
            return;
        }
        if (data.type !== 'show' || !data.selectedItem || !data.props || reveals.has(key)) return;
        const host = document.createElement('div');
        host.dataset.lootDrawId = data.uuid;
        host.setAttribute('aria-label', 'Loot box reveal');
        Object.assign(host.style, {
            all: 'initial',
            display: 'block',
            position: 'fixed',
            inset: '0',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            isolation: 'isolate',
        });
        const shadow = host.attachShadow({ mode: 'open' });
        // Only the plugin's static template enters HTML. Prize text is assigned by the renderer.
        shadow.innerHTML = markup;
        const root = shadow.querySelector<HTMLElement>('.msgg-lootbox-wrapper');
        if (!root) {
            console.error('Advanced Loot Box: reveal template is missing its root');
            return;
        }
        root.id = data.uuid;
        const entry = { host, cleanup: () => { } };
        reveals.set(key, entry);
        (document.getElementById('wrapper') || document.body).appendChild(host);
        const start = (fontFamily: string) => {
            if (stopped || reveals.get(key) !== entry) return;
            try {
                render(
                    { ...data, props: { ...data.props, fontFamily } },
                    root,
                    () => remove(key),
                    () => {
                        const url = new URL(
                            `/plugins/lootbox-system/reveals/${encodeURIComponent(data.uuid)}/revealed`,
                            location.href,
                        );
                        url.searchParams.set('generation', data.generation);
                        void fetch(url, { method: 'POST' }).catch(() => { });
                    },
                    (cleanup) => {
                        entry.cleanup = cleanup;
                    },
                );
            } catch (error) {
                remove(key);
                console.error('Advanced Loot Box: reveal rendering failed', error);
            }
        };
        const hasText = data.props.showItemContent !== false;
        const text = hasText ? [data.selectedItem.label, data.selectedItem.subtitle, data.selectedItem.value].filter(Boolean).join(' ') : '';
        void fontLoader.prepare(hasText ? data.props.fontFamily : bundledFonts[0].value, text).then(start);
    };
    const dispose = () => {
        stopped = true;
        for (const key of reveals.keys()) remove(key);
        fontLoader.dispose();
        fonts.remove();
    };
    window.addEventListener('pagehide', dispose, { once: true });
    windowState.__msggLootOverlay = { apply, dispose, reveals };
}

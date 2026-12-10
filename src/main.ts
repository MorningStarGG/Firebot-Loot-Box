import firebot, { type Plugin } from '@crowbartools/firebot-types';
import { manifest } from './manifest';
import { overlayLootBoxEffectType } from './effects/lootBox';
import { lootBoxManagerEffectType } from './effects/lootBoxManager';
import { LootBoxEventSource } from './events/lootbox-events';
import * as variables from './variables/lootbox-variables';
import {
    prepareRuntime,
    initializeRuntime,
    unloadRuntime,
    runOperation,
    handleEditorRequest,
    presentation,
} from './plugin-runtime';
import html from './overlay/lootbox-system.html';
import { fontCss } from './overlay/generated-fonts';
import { initializeLootRenderer } from './overlay/renderer';
import { renderLootReveal } from './overlay/reveal-renderer';
import { createLootFontLoader } from './overlay/font-loader';
import { bundledFonts, customFontWaitMs } from './shared/fonts';
import { lootBoxUi } from './ui/extension';
const plugin: Plugin = {
    manifest,
    parametersSchema: [],
    registers: {
        uiExtensions: [lootBoxUi],
        effects: [
            async () => {
                await prepareRuntime();
                return overlayLootBoxEffectType();
            },
            () => lootBoxManagerEffectType(),
        ],
        variables: Object.values(variables),
        eventSources: [LootBoxEventSource],
        frontendListeners: [
            {
                eventName: 'msgg:lootbox:request',
                handler: async (data: unknown) => {
                    const packet = data as {
                        requestId?: string;
                        action?: string;
                        payload?: unknown;
                    };
                    if (!packet || typeof packet.requestId !== 'string' || typeof packet.action !== 'string') return;
                    try {
                        const result = await runOperation(() => handleEditorRequest(packet.action!, packet.payload));
                        firebot.frontendCommunicator.send('msgg:lootbox:reply', {
                            requestId: packet.requestId,
                            result,
                        });
                    } catch (error) {
                        firebot.frontendCommunicator.send('msgg:lootbox:reply', {
                            requestId: packet.requestId,
                            error: error instanceof Error ? error.message : 'Loot box request failed',
                        });
                    }
                },
            },
        ],
        httpRoutes: {
            prefix: 'lootbox-system',
            routes: [
                {
                    path: '/renderer.js',
                    method: 'GET',
                    handler: (_request, response) => {
                        response.setHeader('content-type', 'application/javascript');
                        response.end(
                            `(${initializeLootRenderer.toString()})(${JSON.stringify(html)},${JSON.stringify(fontCss)},${renderLootReveal.toString()},${createLootFontLoader.toString()},${JSON.stringify(bundledFonts)},${customFontWaitMs});`,
                        );
                    },
                },
                {
                    path: '/reveals/:uuid/revealed',
                    method: 'POST',
                    handler: (request, response) => {
                        const accepted =
                            typeof request.params.uuid === 'string' &&
                            typeof request.query.generation === 'string' &&
                            presentation.acknowledge(request.params.uuid, request.query.generation);
                        response.status(accepted ? 204 : 410).end();
                    },
                },
            ],
        },
    },
    onLoad: () => initializeRuntime(),
    onUnload: () => unloadRuntime(),
};
export default plugin;

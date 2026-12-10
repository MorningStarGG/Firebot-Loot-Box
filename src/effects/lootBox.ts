import type { EffectType } from '@crowbartools/firebot-types';
import type { EffectModel } from '../types/types';
import template from '../templates/lootBox-template.html';
import { configurationController } from './configuration-controller';
import { runOperation } from '../plugin-runtime';
import { onLootOverlayEvent, lootOverlayDependencies } from '../overlay/transport';
import { configure } from './actions';
import { validateCreate } from './validation';
import { logger } from '../logger';
export function overlayLootBoxEffectType(): EffectType<EffectModel> {
    return {
        definition: {
            id: "msgg:loot-box",
            name: "Advanced Loot Box",
            description: "Highly customizable loot box with prizes.",
            icon: "fad fa-box-open",
            categories: ["overlay"],
            dependencies: [],
            triggers: {
                command: true,
                custom_script: true,
                startup_script: true,
                api: true,
                event: true,
                hotkey: true,
                timer: true,
                counter: true,
                preset: true,
                manual: true,
                quick_action: true,
            },
        }, optionsTemplate: template, optionsController: configurationController, optionsValidator: validateCreate, onTriggerEvent: async (event) => {
            try {
                return await runOperation(async () => { const drawId = (event.trigger.metadata as any)?.eventData?.drawId; return await configure(event.effect, event.sendDataToOverlay, event.abortSignal, typeof drawId === 'string' ? drawId : undefined); });
            }
            catch (error) {
                logger.error('Loot box effect failed', error);
                return { success: false, reason: error instanceof Error ? error.message : String(error) };
            }
        }, overlayExtension: { dependencies: lootOverlayDependencies, event: { name: 'msgg-lootbox', onOverlayEvent: onLootOverlayEvent } }
    };
}

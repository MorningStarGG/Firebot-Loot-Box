import type { EffectModel } from './types';

export interface LootTemplate {
    id: string;
    name: string;
    description: string;
    configuration: EffectModel;
    createdAt: string;
    updatedAt: string;
}
export interface TemplateAsset { type: string; data: string }
export interface TemplateBundle {
    format: 'msgg:lootbox-templates';
    version: 1;
    templates: { name: string; description: string; configuration: EffectModel; images: Record<string, string> }[];
    assets: Record<string, TemplateAsset>;
}

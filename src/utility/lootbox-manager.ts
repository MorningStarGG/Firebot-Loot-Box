export * from '../shared/lootbox-rules';
export { LootBoxManager } from './inventory-service';
import { LootBoxManager } from './inventory-service';
export let lootBoxManager: LootBoxManager;
export function setLootBoxManager(manager: LootBoxManager) { lootBoxManager = manager; }

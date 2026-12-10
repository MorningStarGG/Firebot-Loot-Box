import type { EventSource } from '@crowbartools/firebot-types';
export const LOOTBOX_SOURCE_ID = "msgg:lootbox-system";
export const LOOTBOX_OPENED_EVENT = "lootBoxOpened";
export const LOOTBOX_ITEM_WON_EVENT = "lootBoxItemWon";
export const LOOTBOX_EMPTY_EVENT = "lootBoxEmpty";
export const LOOTBOX_ITEM_DEPLETED_EVENT = "lootBoxItemDepleted";
export const LootBoxEventSource: EventSource = {
    id: LOOTBOX_SOURCE_ID,
    name: "Advanced Loot Box System",
    events: [
        {
            id: LOOTBOX_OPENED_EVENT,
            name: "Loot Box Opened",
            description: "Triggered when a loot box is opened and an item is selected",
            cached: false,
            manualMetadata: {
                lootBoxId: "example_lootbox",
                lootBoxName: "Treasure Chest",
                itemId: "mythic-blade",
                itemLabel: "Mythic Blade",
                itemValue: "!give mythic_blade",
                itemSubtitle: "Legendary Drop",
                wins: 5,
                remaining: 10,
                maxWins: 15,
                weight: 1,
                totalOpens: 42
            }
        },
        {
            id: LOOTBOX_ITEM_WON_EVENT,
            name: "Loot Box Item Won",
            description: "Triggered when a loot box item is selected and committed",
            cached: false,
            manualMetadata: {
                lootBoxId: "example_lootbox",
                lootBoxName: "Treasure Chest",
                itemId: "mythic-blade",
                itemLabel: "Mythic Blade",
                itemValue: "!give mythic_blade",
                itemSubtitle: "Legendary Drop",
                wins: 5,
                remaining: 10,
                maxWins: 15,
                weight: 1,
                isFirstWin: false,
                totalOpens: 42
            }
        },
        {
            id: LOOTBOX_EMPTY_EVENT,
            name: "Loot Box Empty",
            description: "Triggered when trying to open a loot box with no available items",
            cached: false,
            manualMetadata: {
                lootBoxId: "example_lootbox",
                lootBoxName: "Treasure Chest",
                totalItems: 5,
                depletedItems: 5,
                totalOpens: 42
            }
        },
        {
            id: LOOTBOX_ITEM_DEPLETED_EVENT,
            name: "Loot Box Item Depleted",
            description: "Triggered when an item reaches its maximum wins and becomes unavailable",
            cached: false,
            manualMetadata: {
                lootBoxId: "example_lootbox",
                lootBoxName: "Treasure Chest",
                itemId: "mythic-blade",
                itemLabel: "Mythic Blade",
                itemValue: "!give mythic_blade",
                maxWins: 15,
                totalOpens: 42,
                remainingItems: 4
            }
        }
    ]
};
// Emit loot box opened event

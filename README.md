# Advanced Loot Box System for Firebot

A comprehensive and feature-rich loot box system for **Firebot**, designed to provide cinematic, game-inspired reveals with full inventory management and persistent storage.

## Features

### Loot Box Creation & Management
- Create loot boxes with multiple prize items
- Three input modes:
  - Manual item entry with full configuration
  - JSON file import for bulk item setup
  - Variable-based item loading for dynamic content
- Persistent database storage for inventory tracking
- Automatic item selection with weighted probability
- Draw modes: Random, Shuffle Bag, and Anti-Streak
- Stock management with max wins limits
- Multiple loot box support with unique IDs
- Reset functionality to restore all items to full stock
- Automatic tracking of wins per item
- Last opened timestamp tracking

### Loot Box Manager Actions
- **Open Loot Box** - Selects and reveals the next winning item
- **Add Item** - Insert new rewards with full configuration
- **Edit Item** - Modify existing item properties
- **Remove Item** - Removes items and their history
- **Remove Loot Box** - Removes loot boxes and their items/history
- **Adjust Stock** - Add or subtract remaining quantity
- **Set Max Wins** - Change total win cap (blank = unlimited)
- **Set Weight** - Adjust probability of selection
- **Edit Timing** - Modify overlay and animation durations
- **Reset Loot Box** - Restore all items to original stock

### Item Management
- Label (display name on reveal)
- Subtitle (rarity tag or flavor text)
- Weight (probability multiplier)
- Max Wins (stock limit, null = unlimited)
- Individual accent colors per item
- Image support:
  - URL-based images
  - Local file images (automatically tokenized)
- Win tracking per item
- Remaining stock calculation
- Last won timestamp

## Management UI

### Loot Box Management Page

- Open **Loot Boxes** in the firebot sidebar to manage loot boxes
- Top toolbar with a loot box selector, **New Loot Box**, **Templates**, and **Refresh**
- **Inventory**: Search rewards, add or edit items, adjust stock, and import reward JSON files
- **Configuration**: Edit the shared **Basic**, **Style**, and **Overlay** settings
- **Open Loot Box** uses the same draw, events, and reveal as the Manager effect, it consumes real stock
- **More** contains **Reset Wins & Stock** and **Remove Loot Box**
- Removing a box asks you to type its exact ID in Firebot's confirmation dialog. Cancel leaves the box intact.
- New boxes start with an empty inventory, creating or saving a box does not draw a reward
- Remembers the last selected box in each profile and preserves unsaved drafts during refreshes and tab changes
- Sections load as needed, and inventory and library tables use paged searches
- Shows reward wins, remaining stock, total opens, and the last selected reward, a complete winner-history log is not stored

## Template Library

### Reusable Loot Box Setups

- Save a configuration draft and its rewards with **Save Draft as Template**
- Enter a name in Firebot's dialog (1–200 characters), then save. Cancel closes the dialog without creating a template. Imported boxes use the same flow.
- Create, edit, duplicate, rename, preview, and delete library templates
- Preview templates for a new box or the selected box, then **Apply to Draft** before saving
- Applying to an existing box adds or updates rewards by ID and keeps other rewards and recorded wins
- The existing box keeps its ID, display name, and overlay instance
- **Load Template** in the Create effect copies settings once, later library changes do not alter saved effects
- Templates contain settings and configured reward limits, excluding recorded wins, remaining stock, draw state, and overlay-instance assignments
- Loading a template does not create or open a box

## Import & Export

### Shareable Template Files

- **Export Selected** or **Export Library** downloads shareable JSON files
- **Import Files** previews the contents and offers **Keep Both**, **Replace**, or **Skip** before importing
- Local reward images are included in exported files and stored with imported templates, image URLs remain URLs
- Limits: 500 templates per file, 50 MiB per JSON file, and 20 MiB per embedded image
- Imports update the library only, stored boxes do not change or open
- Existing reward-array JSON files remain supported through **Inventory > Import Rewards**, with a preview before applying
- See [management and template guidance](docs/MANAGEMENT-UI.md) for workflows, stock behavior, and storage details

## Display Features

### Visual Customization
- Custom background gradient (start and end colors)
- Optional background hiding for green screen
- Separate toggles for gift box, reward popup/card, and item content
- Custom glow color for effects
- Custom accent color for boxes
- Custom text color for item names
- Custom value/subtitle color
- Custom popup background, border, glow, and shine colors
- Custom gift box body, lid, border, band, icon, and shine colors
- Custom item shadow color
- Font family selection:
  - Montserrat (default)
  - Orbitron
  - Poppins
  - Rajdhani
  - Russo One
  - Work Sans
  - **Custom Font…** opens Firebot's font picker for imported and system fonts. This is available in Create, Manager, the Loot Boxes page, and template editing.

Import your own `.ttf`, `.otf`, `.woff`, or `.woff2` file using Firebot's **Manage Fonts** feature, then select it under **Custom Font…**. Imported fonts are served to the overlay, system fonts must be installed on the computer running OBS or the overlay browser. Importing through Firebot is recommended when OBS runs on another computer.

The reveal waits up to two seconds for a custom font before starting its animation. If loading fails or times out, that reveal uses bundled Montserrat and keeps the saved font selection for the next opening. Templates share the selection, not the font file, recipients import the matching font separately.

### Timing Controls
- **Build-up Delay** - Animation time before reveal (milliseconds)
- **Reward Hold** - Display time after reveal (milliseconds)
- **Exit Fade** - Fade-out time after the reward hold ends (milliseconds)
- Total overlay lifetime is calculated automatically from build-up + reward hold + exit fade

### Positioning
- Custom positioning support
- Overlay instance support

## Overlay UI Elements

### Real-time UI Features
- Live inventory updates
- Stock tracking display
- Manager interface with:
  - Dropdown list mode for easy selection
  - Manual entry mode for command/variable use
  - Live inventory snapshot table
  - Current timing display
  - Action-specific forms
- Selection mode toggle (list vs manual)
- Automatic ID sanitization (converts to lowercase with hyphens)

### Inventory Snapshot Table
Searchable snapshot with 50 items per page:

- Item names
- Current wins
- Remaining stock, including unlimited rewards
- Max wins limit

### Animations
The system includes cinematic animations for:
1. **Box Opening Sequence**:
   - Initial charge-up with glow effects
   - Shaking animation
   - Lid flying off with rotation
   - Particle explosion burst
   - Flash overlay effect

2. **Item Reveal**:
   - Smooth emergence animation
   - Card shine effects
   - Floating animation
   - Pulsing glow effects
   - Confetti celebration (optional)

3. **Visual Effects**:
   - Radial gradient backdrops
   - Dynamic shadow effects
   - Particle systems
   - Smooth transitions

## Technical Features

### Data Management
- Atomic JSON database storage in the installed plugin's storage folder (`lootbox.db`)
- Automatic data persistence
- Win history tracking
- Item history tracking
- Last opened tracking
- Multiple loot box instance support
- Automatic cleanup of expired selections

### Weighted Selection
- Crypto-backed probability-based item selection
- Weight multiplier support (higher = more likely)
- Automatic filtering of depleted items
- Minimum weight enforcement (must be > 0)
- Fallback to last valid item if selection fails

### Draw Modes
- **Random** - Default weighted random draw using `crypto.randomInt()` for manager selection.
- **Shuffle Bag** - Builds a weighted bag and draws without replacement until the bag is empty, then refills.
- **Anti-Streak** - Keeps weighted random behavior but temporarily reduces odds for recently won items.

### Effect Outputs
The Advanced Loot Box Manager provides:
- `winningItem` - Label of the selected item
- `remainingStock` - Remaining wins (blank if unlimited)

## Events

### Loot Box Events

- **Loot Box Opened** - Triggered when a box is opened and item selected
  - Metadata: lootBoxId, lootBoxName, itemId, itemLabel, itemValue, itemSubtitle, wins, remaining, maxWins, weight, totalOpens
  
- **Loot Box Item Won** - Triggered when the selected prize is completed, before the visual reveal.
  - Metadata: All opened metadata plus isFirstWin flag
  
- **Loot Box Empty** - Triggered when trying to open with no available items
  - Metadata: lootBoxId, lootBoxName, totalItems, depletedItems, totalOpens
  
- **Loot Box Item Depleted** - Triggered when item reaches max wins
  - Metadata: lootBoxId, lootBoxName, itemId, itemLabel, itemValue, maxWins, totalOpens, remainingItems

## Variables

### Loot Box Information Variables

#### `$lootBoxes[fields?]`
Returns information about all loot boxes with configurable output.

**Examples:**
- `$lootBoxes[]` - Comma-separated IDs (default)
- `$lootBoxes[names]` - Display names list
- `$lootBoxes[count]` - Total number of loot boxes
- `$lootBoxes[ids, names, opens]` - Combined information
- `$lootBoxes[detailed]` - IDs, names, and opens together
- `$lootBoxes[raw]` - Raw array for advanced processing

#### `$lootBoxInfo[lootBoxId, fields?]`
Returns configurable details for a single loot box.

**Examples:**
- `$lootBoxInfo[grand_prize]` - Name and opens (default)
- `$lootBoxInfo[grand_prize, displayName]` - Just the name
- `$lootBoxInfo[grand_prize, totalOpens]` - Just open count
- `$lootBoxInfo[grand_prize, itemCount]` - Total items
- `$lootBoxInfo[grand_prize, availableCount]` - Available items
- `$lootBoxInfo[grand_prize, exists]` - Returns 'true' or 'false'
- `$lootBoxInfo[grand_prize, pending]` - Has pending selection
- `$lootBoxInfo[grand_prize, raw]` - Raw record object

#### `$lootBoxInventory[lootBoxId, fields?]`
Returns formatted inventory information with flexible filtering.

**Examples:**
- `$lootBoxInventory[grand_prize]` - Item names (default)
- `$lootBoxInventory[grand_prize, ids]` - Item IDs
- `$lootBoxInventory[grand_prize, values]` - Item values
- `$lootBoxInventory[grand_prize, count]` - Total items
- `$lootBoxInventory[grand_prize, available]` - Available count
- `$lootBoxInventory[grand_prize, names, remaining]` - Names with stock
- `$lootBoxInventory[grand_prize, names, wins]` - Names with wins
- `$lootBoxInventory[grand_prize, names, weights]` - Names with weights
- `$lootBoxInventory[grand_prize, detailed]` - Full information
- `$lootBoxInventory[grand_prize, onlyAvailable]` - Filter to in-stock items
- `$lootBoxInventory[grand_prize, raw]` - Raw array

#### `$lootBoxItem[lootBoxId, itemId, fields?]`
Returns detailed information about a specific item.

**Examples:**
- `$lootBoxItem[grand_prize, legend_sword]` - Label and value (default)
- `$lootBoxItem[grand_prize, legend_sword, label]` - Just label
- `$lootBoxItem[grand_prize, legend_sword, value]` - Just value
- `$lootBoxItem[grand_prize, legend_sword, wins]` - Win count
- `$lootBoxItem[grand_prize, legend_sword, remaining]` - Stock remaining
- `$lootBoxItem[grand_prize, legend_sword, weight]` - Item weight
- `$lootBoxItem[grand_prize, legend_sword, available]` - 'true' or 'false'
- `$lootBoxItem[grand_prize, legend_sword, lastWon]` - Last won timestamp
- `$lootBoxItem[grand_prize, legend_sword, raw]` - Raw object

#### `$lootBoxFind[type, query, fields?]`
Search for loot boxes and items with flexible criteria.

**Search Types:**
- `boxes` - Find loot boxes by name/ID
- `items` - Find items across all boxes
- `itemsIn` - Find items in specific box
- `contains` - Find boxes containing specific item
- `available` - Find boxes with available items
- `empty` - Find empty/depleted boxes
- `minItems` - Find boxes with minimum item count
- `minOpens` - Find boxes with minimum opens
- `opened` - Find boxes that have been opened
- `pending` - Find boxes with pending selections
- `hasItems` - Find boxes with items defined

**Examples:**
- `$lootBoxFind[boxes, treasure]` - Boxes matching "treasure"
- `$lootBoxFind[items, sword]` - All items with "sword"
- `$lootBoxFind[itemsIn, grand_prize, sword]` - Swords in specific box
- `$lootBoxFind[contains, mythic-blade]` - Boxes with specific item
- `$lootBoxFind[available, true]` - Boxes with available items
- `$lootBoxFind[minItems, 5]` - Boxes with 5+ items
- `$lootBoxFind[raw]` - Raw data output

#### `$lootBoxLastSelection[lootBoxId, fields?]`
Returns information about the most recent selection.

**Examples:**
- `$lootBoxLastSelection[grand_prize]` - Item label (default)
- `$lootBoxLastSelection[grand_prize, id]` - Item ID
- `$lootBoxLastSelection[grand_prize, subtitle]` - Item subtitle
- `$lootBoxLastSelection[grand_prize, fulltitle]` - Item label and subtitle with a space and no separator
- `$lootBoxLastSelection[grand_prize, value]` - Item value
- `$lootBoxLastSelection[grand_prize, id, label, subtitle, value]` - All info
- `$lootBoxLastSelection[grand_prize, raw]` - Raw object

### Variable Display Options
- Multiple formatting options for each variable
- Customizable output formats
- Support for raw data output for advanced processing
- Comma-separated and pipe-separated list formats

## Usage

### Using the Management Page

1. Open **Loot Boxes** in the firebot sidebar and select a box or choose **New Loot Box**.
2. Use **Configuration** for appearance, timing, draw mode, and overlay instance. Use **Inventory** for rewards and stock.
3. Choose **Create Loot Box** or **Save Configuration** to save the configuration draft. Inventory edits on existing boxes save through their own action buttons.
4. Use **Open Loot Box** when ready to draw and reveal a reward. Saving configuration or applying a template does not open the box.

Saved Create effects remain reusable actions: running one reapplies its own settings and imports. Page edits do not rewrite those saved effects. Use **Load Template** in the effect editor to copy a library setup into an effect.

### Creating a Loot Box
1. Add the "Advanced Loot Box" effect to any effect list
2. Configure the loot box identity:
   - Set a unique Loot Box ID (letters, numbers, hyphens, underscores)
   - Optionally set a display name
3. Configure timing and behavior:
   - Set overlay length (how long it stays visible)
   - Set build-up delay (animation before reveal)
   - Set showcase hold (how long to display winner)
4. Customize the visual style:
   - Set background gradient colors
   - Choose glow, accent, and text colors
   - Select font family
   - Toggle background visibility
5. Add loot items:
   - Enter manually with full configuration
   - Import from JSON file
   - Use a variable for dynamic content
6. Configure positioning and overlay instance
7. Run the effect once to save the box and its items. Creation does not require a pending selection.

### Managing a Loot Box
1. Add the "Advanced Loot Box Manager" effect
2. Choose selection mode:
   - **List Mode**: Select from dropdown of existing boxes
   - **Manual Mode**: Enter loot box ID directly (for commands/variables)
3. Select the target loot box
4. Choose an action:
   - Open (selects the winner and displays the reveal)
   - Add/Edit/Remove items
   - Adjust stock or set limits
   - Edit timing settings
   - Reset entire box
5. Configure action-specific settings

### Opening Workflow
1. Run the "Advanced Loot Box" effect once to save the box configuration and items.
2. Use the Manager effect's "Open Loot Box" action to select the winner and display the reveal.
3. The Manager sends the overlay itself, the main effect does not need to run again for the draw.

Reveals render directly in Firebot's overlay . Each gets its own container and scoped styles, so simultaneous reveals remain independent. Refresh the OBS browser source after updating the plugin to load the shared renderer.

### Inventory and saved actions

- Reopening a saved Manager effect retains its configured action values. A saved action that sets blue remains blue even if the box is currently red. Current inventory/settings can populate summaries and unset fields without replacing saved values or edits in progress.
- Add creates a distinct reward. Use Edit to modify an existing reward. Imports retain explicit IDs and merge into existing inventory, omitted rewards remain stored.
- Configuration changes preserve recorded wins. Lowering Max Wins below the current win count leaves those wins intact and makes remaining stock zero. Explicit Reset clears item wins and recent draw state while retaining the box's cumulative Total Opens.
- Blank Max Wins means unlimited, zero means unavailable. Stock counts must be nonnegative integers and weights must be positive finite numbers. Failed imports leave stored inventory unchanged.
- Draws commit inventory before firing the existing events. A missing overlay or image does not silently reroll or refund an already committed prize.

### Tips and Best Practices
1. Use descriptive loot box IDs for easier management
2. Test visibility and positioning before going live
3. Use variables for dynamic loot box creation
4. Set appropriate max wins to prevent item depletion
5. Use weights to control chance (1 = baseline, higher = more likely)
6. Organize items by rarity using accent colors
7. Consider overlay layout when positioning boxes
8. Use subtitle field for rarity tags (Epic, Legendary, etc.)

### Known Limitations
- Pending selections expire five minutes after selection
- Maximum items limited by display space and memory
- Some animations may impact performance on lower-end systems
- Local image files must be accessible to Firebot

## Installation

### Native plugin installation

1. Use Firebot **5.67 or newer**. Disable/remove the old startup-script registration before enabling the plugin.
2. Download `MSGG-LootBox.js` from a release, or build it below. Import the file through **Settings > Plugins** and enable it.
3. Reload Firebot's main window after adding/updating UI extensions, then refresh the Firebot overlay in OBS.
4. Open **Loot Boxes** in the Firebot sidebar, or use the existing **Advanced Loot Box**, **Advanced Loot Box Manager** effects.

- Disable the legacy startup script before enabling the plugin, existing effect IDs and variable handles remain supported
- Read [Upgrading and using v2.0](docs/UPGRADING.md) for migration information.
- See [CHANGELOG.md](CHANGELOG.md) for the release changes

### Building
1. Clone the repository:
```
git clone https://github.com/MorningStarGG/Firebot-Loot-Box.git
```
2. Install dependencies:
```
npm ci
```
3. Build the script:
```
npm run build:prod
```

## Loot Item JSON Schema

When supplying items via file or variable, provide an array with the following structure:

```json
[
  {
    "id": "mythic_blade",
    "label": "Mythic Blade",
    "subtitle": "Legendary Drop",
    "value": "!give mythic_blade",
    "weight": 1,
    "maxWins": 5,
    "imageMode": "url",
    "imageUrl": "https://example.com/blade.png",
    "accentColor": "#ff4ecd"
  },
  {
    "label": "Credits",
    "value": "500 credits",
    "subtitle": "Common Reward",
    "weight": 10,
    "maxWins": null,
    "imageMode": "local",
    "imageFile": "C:/firebot/assets/credits.png",
    "accentColor": "#ffd700"
  }
]
```

### Field Descriptions
- `id` - Optional unique identifier (auto-generated if not provided)
- `label` - Display name shown on reveal (required)
- `value` - Command output or reward value (required)
- `subtitle` - Optional rarity tag or flavor text
- `weight` - Probability multiplier (default: 1, must be > 0)
- `maxWins` - Total times item can be won (null or omit for unlimited)
- `imageMode` - "url" or "local" (default: "url")
- `imageUrl` - HTTP/HTTPS URL to image (for url mode)
- `imageFile` - Full file path to image (for local mode)
- `accentColor` - Hex color code for item highlight (optional)

## Performance Considerations

### Optimization Tips
1. Use appropriate image sizes (recommended: 256x256 or 512x512)
2. Keep overlay length reasonable (10-20 seconds recommended)
3. Clean up ended loot boxes periodically using Manager to remove or reset lootboxes

### Database Maintenance
- Database grows with usage (wins, timestamps, etc.)
- Periodically back up the installed plugin's storage folder, including `lootbox.db` and its migration backups
- Consider resetting or removing loot boxes that are no longer used
- Monitor database size if running long-term

## Technical Support

### Troubleshooting

#### Loot Box Not Displaying
1. Check that the Firebot overlay is loaded in your streaming software
2. Verify the selected overlay instance matches your configuration
3. Check the position settings
4. Verify overlay length is sufficient for animations

#### Items Not Appearing
1. Ensure items have weight > 0
2. Check that items have remaining stock (maxWins not exceeded)
3. Verify the loot box ID matches between Manager and overlay effects
4. Check that the items array is not empty

#### Images Not Loading
1. For URL images: Verify the URL is accessible and returns an image
2. For local images: Ensure the file path is correct and accessible to Firebot
3. Check file format is supported (PNG, JPG, GIF, WEBP, SVG)
4. Verify resource token generation is working (check Firebot logs)

#### Database Issues
1. Check the installed plugin's scoped `lootbox.db` using the paths in [migration notes](docs/PLUGIN-MIGRATION.md).
2. Verify write permissions for that storage folder.
3. Check Firebot logs for database errors. Malformed data prevents loading instead of silently clearing inventory.
4. Disable the plugin before restoring a known-good backup. Keep the damaged file for investigation, the original legacy database is not automatically refreshed with later native changes.

### Requirements
- Firebot 5.67.0 or higher

### Support
For issues, questions, or feature requests:
- Open an issue on GitHub
- Join the Firebot Discord server

## License

This script is provided as-is under the GPL-3.0 license. You are free to modify and distribute it according to your needs.Bundled font notices are documented in [third-party notices](docs/THIRD-PARTY-NOTICES.md).

## Credits

Original codebase by CKY from his Spin Wheel script. May you rest in peace, my friend. You made many things in Firebot possible for many more.

## Acknowledgments

Special thanks to the Firebot community for their support and contributions.

---
 
**AI Disclaimer:** Parts of this was made with various AI tools to speed development time.

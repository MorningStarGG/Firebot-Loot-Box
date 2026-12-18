import { withEditor, rendererExpression } from '../utility/renderer-callback';
import { configurationOf } from '../shared/configuration';

export const pageController = rendererExpression(withEditor(['$scope', 'backendCommunicator', 'modalFactory'],
    (editor: any, $scope: any, backend: any, _modalFactory: any, defaults: any) => {
        const copy = (value: any) => JSON.parse(JSON.stringify(value));
        const drafts = new Map<string, any>();
        const rewardDrafts = new Map<string, any>();
        let closed = false, refreshRunning = false, refreshAgain = false, selectedSequence = 0, changeTimer: any;
        let pendingAreas: Record<string, boolean> = {};
        $scope.effect = {};
        $scope.boxes = []; $scope.selectedId = ''; $scope.tab = 'Inventory'; $scope.busy = false;
        $scope.selectedTemplates = {};
        $scope.more = false;
        $scope.toggleMore = () => { $scope.more = !$scope.more; };
        $scope.clearTemplateSelection = () => { $scope.selectedTemplates = {}; };
        $scope.closePanel = (name: string) => {
            if (['stockEditor', 'preview', 'libraryDraft', 'importDraft'].includes(name)) $scope[name] = undefined;
        };
        $scope.panes = { inventory: { rows: [], page: 1, pages: 1, search: '' }, templates: { rows: [], page: 1, pages: 1, search: '' } };
        const call = async (action: string, payload: any = {}) => {
            try { return await backend.fireEventAsync('ui:' + action, payload); }
            finally { if (!closed) $scope.$evalAsync(); }
        };
        const perform = async (operation: () => Promise<any>, message?: string) => {
            if ($scope.busy) return;
            $scope.busy = true; $scope.lootError = ''; $scope.notice = '';
            const context = selectedSequence;
            try { const result = await operation(); if (!closed && message && result !== false) $scope.notice = message; return result; }
            catch (error: any) { if (!closed && context === selectedSequence) $scope.lootError = error.message; }
            finally { if (!closed) { $scope.busy = false; $scope.$evalAsync(); } }
        };
        const captureBox = () => {
            const id = $scope.selectedId, sequence = selectedSequence, state = $scope.state;
            return { id, state, current: () => !closed && sequence === selectedSequence && id === $scope.selectedId && state === $scope.state };
        };
        const templateName = async (model: string, saveText: string, current: () => boolean) => {
            const name = await editor.dialogs.input({
                model, label: 'Template name', saveText, inputPlaceholder: 'Enter a template name',
                validationFn: async (value: string) => typeof value === 'string' && !!value.trim() && value.length <= 200,
                validationText: 'Enter a template name containing 1–200 characters.',
            }, current);
            return name === null ? null : name.trim();
        };
        const selected = () => $scope.boxes.find((box: any) => box.id === $scope.selectedId);
        const bind = (state: any) => { $scope.state = state; $scope.draft = state.configuration; };
        $scope.loadRows = (area: string, reset = false): Promise<void> => {
            const pane = $scope.panes[area];
            if (reset) pane.page = 1;
            if (area === 'inventory' && !$scope.selectedId) {
                const rows = ($scope.draft?.EventData.props.items || []).filter((item: any) => (item.label + ' ' + item.value).toLowerCase().includes(pane.search.toLowerCase()));
                pane.total = rows.length; pane.pages = Math.max(1, Math.ceil(rows.length / 50)); pane.page = Math.min(pane.page, pane.pages);
                pane.rows = rows.slice((pane.page - 1) * 50, pane.page * 50); return Promise.resolve();
            }
            if (pane.loading) { pane.again = true; return pane.pending; }
            pane.loading = true;
            pane.pending = (async () => {
                try {
                    do {
                        pane.again = false;
                        const id = $scope.selectedId, search = pane.search, currentPage = pane.page;
                        try {
                            const result = await call('query', { area, id, search, page: currentPage });
                            if (!closed && (area === 'templates' || id === $scope.selectedId) && search === pane.search && currentPage === pane.page) Object.assign(pane, result);
                        } catch (error: any) {
                            if (!closed && (area === 'templates' || id === $scope.selectedId)) $scope.lootError = error.message;
                        }
                    } while (pane.again && !closed);
                } finally { pane.loading = false; if (!closed) $scope.$evalAsync(); }
            })();
            return pane.pending;
        };
        $scope.refresh = async (areas?: Record<string, boolean>) => {
            if (!areas) { clearTimeout(changeTimer); pendingAreas = {}; }
            if (refreshRunning) { refreshAgain = true; return; }
            refreshRunning = true;
            try {
                if (!areas || areas.summary) {
                    const data = await call('dashboard'); if (closed) return;
                    $scope.boxes = data.boxes; $scope.selected = selected();
                }
                if ($scope.selectedId && !$scope.selected) { drafts.delete($scope.selectedId); $scope.selectedId = ''; $scope.draft = undefined; $scope.state = undefined; }
                if ((!areas || areas.inventory) && $scope.tab === 'Inventory' && ($scope.selected || $scope.draft)) await $scope.loadRows('inventory');
                if ((!areas || areas.templates) && $scope.tab === 'Templates') await $scope.loadRows('templates');
            } catch (error: any) { if (!closed) $scope.lootError = error.message; }
            finally { refreshRunning = false; if (refreshAgain && !closed) { refreshAgain = false; void $scope.refresh(); } }
        };
        $scope.selectBox = async () => {
            const id = $scope.selectedId, sequence = ++selectedSequence;
            $scope.draft = undefined; $scope.state = undefined; $scope.configurationLoading = !!id;
            const inventory = $scope.panes.inventory;
            if (inventory.ownerId !== id) Object.assign(inventory, { ownerId: id, rows: [], total: 0, page: 1, pages: 1 });
            $scope.rewardEditor = rewardDrafts.get(id); $scope.rewardEditorId = id; $scope.stockEditor = undefined; $scope.preview = undefined;
            $scope.selected = selected(); $scope.lootError = ''; $scope.more = false;
            if (!id) return;
            try {
                let state = drafts.get(id);
                if (!state) {
                    const data = await call('configuration', { id }); state = { ...data, baseline: JSON.stringify(data.configuration) }; drafts.set(id, state);
                }
                if (closed || sequence !== selectedSequence) return;
                bind(state); await call('remember', { id });
                if ($scope.tab !== 'Templates') await $scope.loadRows('inventory', true);
            } catch (error: any) { if (!closed && sequence === selectedSequence) $scope.lootError = error.message; }
            finally { if (!closed && sequence === selectedSequence) { $scope.configurationLoading = false; $scope.$evalAsync(); } }
        };
        $scope.newBox = () => {
            ++selectedSequence; $scope.selectedId = ''; $scope.selected = undefined; $scope.tab = 'Configuration';
            $scope.configurationLoading = false;
            if (!drafts.has('')) drafts.set('', { configuration: copy(defaults) });
            bind(drafts.get('')); $scope.rewardEditor = rewardDrafts.get(''); $scope.rewardEditorId = ''; $scope.preview = undefined; $scope.lootError = '';
        };
        $scope.selectTab = (tab: string) => { $scope.tab = tab; if (tab === 'Templates') void $scope.loadRows('templates'); else if (tab === 'Inventory' && $scope.draft) void $scope.loadRows('inventory'); };
        $scope.reloadConfiguration = () => perform(async () => {
            const target = captureBox();
            if (!await editor.dialogs.confirm({ title: 'Reload Stored Configuration', question: 'Discard this box draft and reload stored settings?', confirmLabel: 'Reload' }, target.current) || !target.current()) return false;
            const data = await call('configuration', { id: target.id });
            if (!target.current()) return false;
            drafts.set(target.id, data); bind(data);
        });
        $scope.save = () => perform(async () => {
            const target = captureBox(), state = target.state, id = target.id;
            const payload = { configuration: copy(state.configuration), createOnly: !id, revision: state.revision, inventoryRevision: state.inventoryRevision };
            if (state.applied && !await editor.dialogs.confirm({ title: 'Save Imported Settings', question: 'Save these imported settings and rewards? Recorded wins and other rewards will be kept.', confirmLabel: 'Save', confirmBtnType: 'btn-primary' }, target.current)) return false;
            if (!target.current()) return false;
            const result = await call('save', payload);
            if (!target.current()) return false;
            if (rewardDrafts.has(id)) { rewardDrafts.set(result.id, rewardDrafts.get(id)); if (result.id !== id) rewardDrafts.delete(id); }
            drafts.delete(id); drafts.delete(result.id);
            await $scope.refresh(); if (!target.current()) return false;
            $scope.selectedId = result.id; const ownSequence = selectedSequence + 1; await $scope.selectBox();
            if (closed || ownSequence !== selectedSequence || result.id !== $scope.selectedId) return false;
        }, 'Loot box saved.');
        $scope.openBox = () => perform(async () => {
            const result = await call('open', { id: $scope.selectedId });
            if (!result.success) throw new Error(result.reason || 'Unable to open loot box');
            await $scope.refresh(); $scope.notice = 'Selected: ' + (result.outputs?.winningItem || 'reward') + '. Stock has been updated.';
        });
        $scope.resetBox = () => perform(async () => {
            const target = captureBox();
            if (!await editor.dialogs.confirm({ title: 'Reset Wins & Stock', question: 'Reset reward wins and recent selections? This restores configured stock and keeps cumulative Total Opens.', confirmLabel: 'Reset' }, target.current) || !target.current()) return false;
            await call('reset', { id: target.id }); if (target.current()) await $scope.refresh();
        });
        $scope.removeBox = () => perform(async () => {
            const target = captureBox(), id = target.id;
            const confirm = await editor.dialogs.input({
                model: '', label: 'Remove Loot Box', inputPlaceholder: id, saveText: 'Remove Loot Box',
                descriptionText: 'Remove this box and its rewards by typing its exact ID below.',
                validationFn: async (value: string) => value === id,
                validationText: 'Enter the exact loot box ID shown in the field.',
            }, target.current);
            if (confirm !== id || !target.current()) return false;
            await call('remove', { id, confirm }); drafts.delete(id); if (target.current()) await $scope.refresh();
        });
        $scope.editReward = (row?: any) => {
            $scope.rewardEditor = { original: row, revision: row?.revision, reward: row ? copy(row) : { id: 'item-' + window.crypto.randomUUID(), label: '', value: '', subtitle: '', weight: 1, maxWins: null, imageMode: 'url', imageUrl: '' } };
            $scope.rewardEditorId = $scope.selectedId;
            rewardDrafts.set($scope.selectedId, $scope.rewardEditor);
        };
        $scope.cancelReward = () => { rewardDrafts.delete($scope.rewardEditorId); $scope.rewardEditor = undefined; };
        $scope.saveReward = () => perform(async () => {
            const edit = $scope.rewardEditor, id = $scope.rewardEditorId;
            if (!id) {
                edit.reward = await call('validateReward', { reward: edit.reward });
                const items = $scope.draft.EventData.props.items;
                if (edit.original) {
                    const index = items.findIndex((item: any) => item.id === edit.original.id);
                    if (index < 0) throw new Error('This reward is no longer in the draft. Your edit was kept.');
                    items.splice(index, 1, edit.reward);
                } else items.push(edit.reward);
            } else await call('reward', { id, itemId: edit.original?.id, action: edit.original ? 'edit' : 'add', revision: edit.revision, reward: edit.reward });
            rewardDrafts.delete(id); $scope.rewardEditor = undefined; await $scope.refresh();
        });
        $scope.removeReward = (row: any) => perform(async () => {
            const target = captureBox(), itemId = row.id, revision = row.revision;
            if (!await editor.dialogs.confirm({ title: 'Remove Reward', question: 'Remove reward ' + (row.label || itemId) + '? Its recorded wins will be removed.', confirmLabel: 'Remove' }, target.current) || !target.current()) return false;
            if (!target.id) {
                const index = $scope.draft.EventData.props.items.findIndex((item: any) => item.id === row.id);
                if (index < 0) throw new Error('Reward no longer exists in this draft');
                $scope.draft.EventData.props.items.splice(index, 1);
            }
            else await call('reward', { id: target.id, itemId, action: 'remove', revision });
            if (target.current()) await $scope.refresh();
        });
        $scope.adjustStock = (row: any) => { $scope.stockEditor = { row, operation: 'add', amount: 1 }; };
        $scope.saveStock = () => perform(async () => {
            const edit = $scope.stockEditor;
            await call('reward', { id: $scope.selectedId, itemId: edit.row.id, action: 'stock', revision: edit.row.revision, operation: edit.operation, amount: edit.amount });
            $scope.stockEditor = undefined; await $scope.refresh();
        });
        $scope.rewardFile = (text: string, fileError: string) => perform(async () => {
            if (fileError) throw new Error(fileError);
            $scope.preview = await call('previewRewards', { id: $scope.selectedId || undefined, text });
            $scope.previewTarget = $scope.selectedId;
            if (!$scope.selectedId) {
                $scope.preview.configuration.lootBoxId = $scope.draft.lootBoxId;
                $scope.preview.configuration.lootBoxDisplayName = $scope.draft.lootBoxDisplayName;
                $scope.preview.configuration.overlayInstance = $scope.draft.overlayInstance;
                $scope.preview.configuration.EventData.props = { ...copy($scope.draft.EventData.props), items: $scope.preview.configuration.EventData.props.items };
            }
        });
        $scope.usePreview = () => {
            if ($scope.previewTarget !== $scope.selectedId) return;
            bind({ ...$scope.preview, applied: true }); drafts.set($scope.selectedId, $scope.state);
            $scope.preview = undefined; $scope.tab = 'Configuration';
        };
        $scope.saveAsTemplate = () => perform(async () => {
            const target = captureBox(), configuration = copy($scope.draft);
            const name = await templateName(configuration.lootBoxDisplayName || $scope.selected?.displayName || '', 'Save Template', target.current);
            if (name === null || !target.current()) return false;
            if (target.id) {
                // Include stored rewards while retaining unsaved configuration and any imported reward draft.
                const stored = await call('previewTemplateSource', { id: target.id });
                if (!target.current()) return false;
                const merged = new Map(stored.EventData.props.items.map((item: any) => [item.id, item]));
                for (const item of configuration.EventData.props.items) merged.set(item.id, item);
                configuration.EventData.props.items = [...merged.values()];
            }
            await call('saveTemplate', { name, configuration });
            if (!target.current()) return false;
        }, 'Template saved.');
        $scope.editTemplate = (row?: any) => perform(async () => {
            const entry = row ? await call('getTemplate', { id: row.id }) : { configuration: copy(defaults), name: '', description: '' };
            $scope.libraryDraft = copy(entry); $scope.tab = 'Templates';
        });
        $scope.saveLibraryTemplate = () => perform(async () => {
            await call('saveTemplate', copy($scope.libraryDraft)); $scope.libraryDraft = undefined; await $scope.loadRows('templates');
        }, 'Template saved.');
        $scope.templateAction = (row: any, action: string) => perform(async () => {
            const id = row.id, revision = row.revision, current = () => !closed;
            let name;
            if (action === 'rename') { name = await templateName(row.name, 'Rename', current); if (name === null) return false; }
            if (action === 'delete' && !await editor.dialogs.confirm({ title: 'Delete Template', question: 'Delete library template ' + row.name + '? Existing copies keep their settings and images.', confirmLabel: 'Delete' }, current)) return false;
            if (!current()) return false;
            await call('templateAction', { id, revision, action, name }); if (!closed) await $scope.loadRows('templates');
        });
        $scope.previewTemplate = (row: any, existing: boolean) => perform(async () => {
            const preview = await call('previewTemplate', { templateId: row.id, id: existing ? $scope.selectedId : undefined });
            if (!existing) {
                $scope.newBox();
                preview.configuration.lootBoxId = $scope.draft.lootBoxId;
                preview.configuration.lootBoxDisplayName = $scope.draft.lootBoxDisplayName;
                preview.configuration.overlayInstance = $scope.draft.overlayInstance;
            }
            $scope.preview = preview;
            $scope.previewTarget = $scope.selectedId;
        });
        $scope.exportTemplates = (ids?: string[]) => perform(async () => {
            const text = await call('exportTemplates', { ids });
            const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), anchor = document.createElement('a');
            anchor.href = url; anchor.download = 'lootbox-templates.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        });
        $scope.exportSelected = () => $scope.exportTemplates(Object.keys($scope.selectedTemplates).filter(id => $scope.selectedTemplates[id]));
        $scope.importFile = (text: string, fileError: string) => perform(async () => {
            if (fileError) throw new Error(fileError);
            $scope.importDraft = { text, choices: await call('previewImport', { text }) };
        });
        $scope.replacementTargets = (choice: any) => [...new Map([...choice.matches, ...$scope.panes.templates.rows].map((row: any) => [row.id, row])).values()];
        $scope.chooseReplacement = (choice: any) => { choice.targetRevision = $scope.replacementTargets(choice).find((row: any) => row.id === choice.targetId)?.revision; };
        $scope.commitImport = () => perform(async () => {
            const draft = $scope.importDraft, current = () => !closed && draft === $scope.importDraft;
            const payload = { text: draft.text, choices: draft.choices.map((choice: any) => ({ action: choice.action, targetId: choice.targetId, revision: choice.targetRevision })) };
            if (!await editor.dialogs.confirm({ title: 'Import Templates', question: 'Import these templates into the library? Stored boxes will not change or open.', confirmLabel: 'Import', confirmBtnType: 'btn-primary' }, current) || !current()) return false;
            await call('importTemplates', payload); if (!current()) return false;
            $scope.importDraft = undefined; await $scope.loadRows('templates');
        });
        backend.subscribe((change: any) => {
            if (closed || !change?.areas) return;
            if (change.areas.includes('summary')) pendingAreas.summary = true;
            if (change.areas.includes('templates')) pendingAreas.templates = true;
            if (change.areas.includes('inventory') && change.ids?.includes($scope.selectedId)) pendingAreas.inventory = true;
            clearTimeout(changeTimer); changeTimer = setTimeout(() => {
                const areas = pendingAreas; pendingAreas = {};
                if (!closed) void $scope.refresh(areas);
            }, 40);
        });
        $scope.$on('$destroy', () => { closed = true; clearTimeout(changeTimer); });
        void (async () => {
            try {
                const data = await call('dashboard'); if (closed) return;
                $scope.boxes = data.boxes;
                if (data.boxes.some((box: any) => box.id === data.selectedId)) { $scope.selectedId = data.selectedId; await $scope.selectBox(); }
            } catch (error: any) { if (!closed) $scope.lootError = error.message; }
        })();
    }, configurationOf()));

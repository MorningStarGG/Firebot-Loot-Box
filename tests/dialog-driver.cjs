module.exports = function dialogDriver(root, delay) {
    const wait = async kind => {
        for (let i = 0; i < 150; i++) {
            root.$digest();
            if (window.dialogHost.current?.kind === kind) return window.dialogHost.current;
            await delay(10);
        }
        throw Error('Timed out waiting for native ' + kind + ' dialog');
    };
    const input = async (value, enter = false) => {
        const dialog = await wait('input'), field = dialog.element.querySelector('input');
        field.value = value; field.dispatchEvent(new Event('input', { bubbles: true })); root.$digest();
        if (enter) field.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true }));
        else dialog.element.querySelector('button[ng-click="$ctrl.save()"]').click();
        await delay(5); root.$digest(); return dialog;
    };
    const confirm = async accepted => {
        const dialog = await wait('confirm');
        dialog.element.querySelector(accepted ? 'button[ng-click="confirm()"]' : 'button[ng-click="dismiss()"]').click();
        await delay(5); root.$digest();
    };
    const dismiss = async (kind, method = 'cancel') => {
        const dialog = await wait(kind);
        if (method === 'escape') dialog.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        else if (method === 'close') dialog.element.querySelector('.modal-header .close').click();
        else dialog.element.querySelector(kind === 'input' ? 'button[ng-click="$ctrl.dismiss()"]' : 'button[ng-click="dismiss()"]').click();
        await delay(5); root.$digest();
    };
    return {
        wait, input, confirm, dismiss,
        async answer(action, kind, value) {
            const task = action();
            if (kind === 'input') await input(value); else await confirm(value);
            const result = await task; root.$digest(); return result;
        },
    };
};

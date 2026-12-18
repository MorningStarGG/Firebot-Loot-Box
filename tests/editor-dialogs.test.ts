import { createEditorDialogs } from '../src/utility/editor-dialogs';

function fixture() {
    let destroy: () => void = () => {};
    const scope = { $on: (_event: string, callback: () => void) => { destroy = callback; } };
    let close: (value: string) => void = () => {}, dismiss = () => {}, answer: (value: boolean) => void = () => {};
    const factory = {
        openGetInputModal: jest.fn((_options, accepted, cancelled) => { close = accepted; dismiss = cancelled; }),
        showConfirmationModal: jest.fn(() => new Promise<boolean>(resolve => { answer = resolve; })),
    };
    return { dialogs: createEditorDialogs(scope, factory), factory, close: (value: string) => close(value), dismiss: () => dismiss(), answer: (value: boolean) => answer(value), destroy: () => destroy() };
}

describe('serialized editor dialogs', () => {
    const options = { model: 'Initial', label: 'Template name' };
    test('wraps Firebot input callbacks and prevents concurrent dialogs', async () => {
        const f = fixture(), first = f.dialogs.input(options);
        expect(await f.dialogs.input(options)).toBeNull();
        expect(await f.dialogs.confirm({ title: 'Remove', question: 'Remove?' })).toBe(false);
        expect(f.factory.openGetInputModal).toHaveBeenCalledTimes(1);
        f.close('New name'); f.close('Repeated callback');
        expect(await first).toBe('New name');
        const cancelled = f.dialogs.input(options); f.dismiss(); expect(await cancelled).toBeNull();
        expect(f.factory.openGetInputModal.mock.calls[0][0]).toMatchObject({ inputType: 'text', model: 'Initial' });
        expect(f.factory.openGetInputModal.mock.calls[0][0]).not.toHaveProperty('trigger');
    });
    test('maps confirmation decisions and dismissal to booleans', async () => {
        const f = fixture();
        const accepted = f.dialogs.confirm({ title: 'Reset', question: 'Reset?' }); f.answer(true); expect(await accepted).toBe(true);
        const cancelled = f.dialogs.confirm({ title: 'Reset', question: 'Reset?' }); f.answer(false); expect(await cancelled).toBe(false);
    });
    test('ignores stale contexts before opening and after accepting', async () => {
        const f = fixture(); let current = false;
        expect(await f.dialogs.input(options, () => current)).toBeNull(); expect(f.factory.openGetInputModal).not.toHaveBeenCalled();
        current = true; const task = f.dialogs.input(options, () => current); current = false; f.close('Stale');
        expect(await task).toBeNull();
    });
    test.each(['input', 'confirm'] as const)('settles pending %s on destruction and ignores late responses', async kind => {
        const f = fixture();
        const task = kind === 'input' ? f.dialogs.input(options) : f.dialogs.confirm({ title: 'Remove', question: 'Remove?' });
        f.destroy(); expect(await task).toBe(kind === 'input' ? null : false);
        f.close('Late'); f.answer(true);
        expect(await f.dialogs.input(options)).toBeNull();
    });
    test('surfaces host failures and releases the pending slot for retry', async () => {
        const f = fixture();
        f.factory.openGetInputModal.mockImplementationOnce(() => { throw Error('host failure'); });
        await expect(f.dialogs.input(options)).rejects.toThrow('host failure');
        const retry = f.dialogs.input(options); f.close('Retry'); expect(await retry).toBe('Retry');
        f.factory.showConfirmationModal.mockRejectedValueOnce(Error('confirmation failure'));
        await expect(f.dialogs.confirm({ title: 'Reset', question: 'Reset?' })).rejects.toThrow('confirmation failure');
    });
});

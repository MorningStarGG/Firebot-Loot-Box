export interface EditorInputOptions {
    model: string;
    label: string;
    inputPlaceholder?: string;
    saveText?: string;
    descriptionText?: string;
    validationFn?: (value: string) => Promise<boolean>;
    validationText?: string;
}
export interface EditorConfirmationOptions {
    title: string;
    question: string;
    tip?: string;
    cancelLabel?: string;
    confirmLabel?: string;
    confirmBtnType?: string;
}
interface NativeModalFactory {
    openGetInputModal(options: EditorInputOptions & { inputType: 'text' }, close: (value: string) => void, dismiss: () => void): void;
    showConfirmationModal(options: EditorConfirmationOptions): Promise<boolean>;
}

/** Embedded in serialized controllers: only renderer arguments and local closures are used. */
export function createEditorDialogs($scope: { $on: (name: string, callback: () => void) => unknown }, modalFactory: NativeModalFactory) {
    let closed = false;
    let cancelPending: (() => void) | undefined;
    $scope.$on('$destroy', () => {
        closed = true;
        cancelPending?.();
    });
    const request = <T>(cancelled: T, current: () => boolean, show: (accept: (value: T) => void, dismiss: () => void, reject: (error: unknown) => void) => void): Promise<T> => {
        if (closed || cancelPending || !current()) return Promise.resolve(cancelled);
        return new Promise<T>((resolve, reject) => {
            let settled = false;
            const finish = (value: T, error?: unknown) => {
                if (settled) return;
                settled = true;
                cancelPending = undefined;
                if (closed || !current()) resolve(cancelled);
                else if (error !== undefined) reject(error);
                else resolve(value);
            };
            cancelPending = () => finish(cancelled);
            try { show(value => finish(value), () => finish(cancelled), error => finish(cancelled, error)); }
            catch (error) { finish(cancelled, error); }
        });
    };
    return {
        input(options: EditorInputOptions, current: () => boolean = () => true): Promise<string | null> {
            return request<string | null>(null, current, (accept, dismiss) => {
                // No trigger is supplied: Firebot hides the variable menu for literal UI input.
                modalFactory.openGetInputModal({ ...options, inputType: 'text' }, accept, dismiss);
            });
        },
        confirm(options: EditorConfirmationOptions, current: () => boolean = () => true): Promise<boolean> {
            return request(false, current, (accept, _dismiss, reject) => {
                modalFactory.showConfirmationModal({ cancelLabel: 'Cancel', ...options }).then(accept, reject);
            });
        },
    };
}

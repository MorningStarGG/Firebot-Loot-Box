// Modal transport only. Firebot's released factory, components and templates supply behavior.
module.exports = function installDialogHost(confirmationTemplate) {
    for (const name of ['prompt', 'confirm', 'alert']) window[name] = () => { throw Error(name + '() is not supported'); };
    window.dialogHost = { current: null, opened: 0, trace: [] };
    angular.module('firebotApp').run(function ($templateCache) { $templateCache.put('./templates/misc-modals/confirmationModal.html', confirmationTemplate); })
        .value('logger', { warn() {}, info() {}, debug() {}, error() {} })
        .factory('modalService', function ($rootScope, $compile, $injector, $templateCache) {
            return { showModal(context) {
                if (window.dialogHost.current) throw Error('Unexpected overlapping native dialogs');
                const scope = $rootScope.$new(), resolved = {};
                for (const [key, value] of Object.entries(context.resolveObj || {})) resolved[key] = typeof value === 'function' ? value() : value;
                let closed = false;
                const finish = (accepted, value) => {
                    if (closed) return;
                    closed = true;
                    window.dialogHost.trace.push({ phase: 'close', accepted });
                    scope.$broadcast('modal.closing');
                    scope.$destroy(); holder.remove();
                    window.dialogHost.current = null;
                    if (accepted) context.closeCallback?.(value); else context.dismissCallback?.();
                };
                const instance = { close: value => finish(true, value), dismiss: () => finish(false) };
                scope.resolved = resolved; scope.acceptNative = value => instance.close(value); scope.dismissNative = () => instance.dismiss();
                const holder = angular.element('<div class="test-native-modal" role="dialog" aria-modal="true"></div>');
                if (context.component === 'inputModal') holder.append('<input-modal resolve="resolved" close="acceptNative($value)" dismiss="dismissNative()"></input-modal>');
                else {
                    holder.append($templateCache.get(context.templateUrl));
                    $injector.invoke(context.controllerFunc, {}, { $scope: scope, $uibModalInstance: instance, ...resolved });
                }
                angular.element(document.body).append(holder); $compile(holder)(scope);
                const entry = { kind: context.component === 'inputModal' ? 'input' : 'confirm', scope, element: holder[0], instance, resolved };
                window.dialogHost.current = entry; window.dialogHost.opened++;
                window.dialogHost.trace.push({ phase: 'open', kind: entry.kind, label: resolved.label || resolved.title });
                // Emulate the host's dismissal routes without supplying an approval result.
                holder.on('keydown', event => { if (event.key === 'Escape') scope.$apply(() => instance.dismiss()); });
                if (!$rootScope.$$phase) $rootScope.$digest();
            } };
        });
};

import type { UIExtension } from '@crowbartools/firebot-types';
import page from './lootboxes.html';
import configurationTemplate from '../templates/lootBox-template.html';
import rewardTemplate from '../templates/reward-fields.html';
import { configurationController } from '../effects/configuration-controller';
import { rendererExpression } from '../utility/renderer-callback';
import { pageController } from './page-controller';
import { fontSelector } from './font-selector';

const component = rendererExpression(new Function(`return function($scope,backendCommunicator,utilityService,$q,$rootScope,modalFactory){
    this.$onInit=()=>{ $scope.configurationContext=this.context||'page'; $scope.lockIdentity=this.lockIdentity;
        $scope.effect=this.model; (${configurationController.toString()})($scope,backendCommunicator,utilityService,$q,$rootScope,modalFactory); };
};`)());
const fileDirective = () => ({
    restrict: 'A', scope: { onLootFile: '&' },
    link(scope: any, element: any) {
        let closed = false, sequence = 0;
        const change = async () => {
            const current = ++sequence, file = element[0].files?.[0];
            if (!file) return;
            try {
                if (file.size > 50 * 1024 * 1024) throw new Error('File exceeds 50 MiB');
                const text = await file.text();
                if (!closed && current === sequence) scope.$evalAsync(() => scope.onLootFile({ text }));
            } catch (error: any) {
                if (!closed && current === sequence) scope.$evalAsync(() => scope.onLootFile({ fileError: error.message }));
            } finally { element[0].value = ''; }
        };
        element.on('change', change);
        scope.$on('$destroy', () => { closed = true; element.off('change', change); });
    },
});
export const lootBoxUi: UIExtension = {
    id: 'msgg-lootbox-system',
    pages: [{ id: 'lootboxes', name: 'Loot Boxes', icon: 'fa-box-open', type: 'angularjs', template: page, controller: pageController }],
    providers: {
        components: [
            fontSelector,
            { name: 'msggLootConfiguration', bindings: { model: '=', context: '@', lockIdentity: '<' }, template: configurationTemplate, controller: component },
            { name: 'msggLootRewardFields', bindings: { item: '=' }, template: rewardTemplate.replace(/\bitem\./g, '$ctrl.item.'), controller: rendererExpression(function () { }) },
        ],
        directives: [{ name: 'msggLootFile', function: fileDirective }],
    },
};

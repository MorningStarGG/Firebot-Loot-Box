import { bundledFonts } from '../shared/fonts';
import { rendererExpression } from '../utility/renderer-callback';

// One selector for effect editors, the management page and library templates.
export const fontSelector = {
    name: 'msggLootFontSelect',
    bindings: { model: '=', label: '@?' },
    template: `
        <div role="group" aria-label="{{$ctrl.label || 'Headline font'}}">
            <div class="input-group">
                <span class="input-group-addon">{{$ctrl.label || 'Headline font'}}</span>
                <select class="form-control" ng-model="$ctrl.choice" ng-change="$ctrl.selectChoice()"
                    aria-label="{{$ctrl.label || 'Headline font'}}">
                    <option ng-repeat="font in $ctrl.fonts track by font.value" value="{{font.value}}">{{font.family}}</option>
                    <option value="custom">Custom Font…</option>
                </select>
            </div>
            <div ng-if="$ctrl.choice === 'custom'" style="margin-top:10px">
                <firebot-font-select ng-model="$ctrl.customFamily" label="Custom font"
                    on-select="$ctrl.chooseCustom(item)" aria-label="Custom font"></firebot-font-select>
                <small class="muted" style="display:block;margin-top:6px">Import fonts through Firebot when OBS runs on another computer.</small>
            </div>
        </div>`,
    controller: rendererExpression(new Function(`return function() {
        const fonts = ${JSON.stringify(bundledFonts.map(({ family, value }) => ({ family, value })))};
        const ctrl = this;
        let observed = {};
        ctrl.fonts = fonts;
        ctrl.$doCheck = () => {
            if (ctrl.model === observed) return;
            observed = ctrl.model;
            ctrl.choice = !ctrl.model ? fonts[0].value : fonts.some(font => font.value === ctrl.model) ? ctrl.model : 'custom';
            ctrl.customFamily = ctrl.model || '';
            try {
                const decoded = JSON.parse(ctrl.customFamily);
                if (typeof decoded === 'string') ctrl.customFamily = decoded;
            } catch (_) { /* Preserve legacy CSS stacks and unresolved effect variables. */ }
        };
        ctrl.selectChoice = () => {
            if (ctrl.choice !== 'custom') ctrl.model = ctrl.choice;
            else ctrl.customFamily = fonts.some(font => font.value === ctrl.model) ? '' : ctrl.customFamily;
        };
        ctrl.chooseCustom = family => {
            if (typeof family === 'string' && family.trim()) ctrl.model = JSON.stringify(family);
        };
    }`)()),
};

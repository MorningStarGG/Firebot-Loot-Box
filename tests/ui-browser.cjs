const assert = require('node:assert/strict');
// Same backend preparation used by Firebot 5.67 UIExtensionManager.prepareFunc.
const prepareFunc = (func, name) => func.toString().replace(/^[\s]*function[\s]*\(/, 'function ' + name + '(');
const rawExtension = (extension) => ({
    id: extension.id,
    pages: extension.pages.map((page) => ({
        ...page,
        controller: undefined,
        controllerRaw: prepareFunc(page.controller, 'pageCtrl'),
    })),
    providers: {
        directives: (extension.providers.directives || []).map((d) => ({
            ...d,
            function: undefined,
            functionRaw: prepareFunc(d.function, 'directiveCtrl'),
        })),
        components: extension.providers.components.map((component) => ({
            ...component,
            controller: undefined,
            controllerRaw: prepareFunc(component.controller, 'componentCtrl'),
        })),
    },
});
const serialize = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
exports.page = (
    effects,
    extension,
) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/test/bootstrap.v5.67.0.css"><style>
/* Layout rules from Firebot v5.67.0 _controls.scss, _global.scss and _bootstrap-overrides.scss (GPL-3.0); theme colors omitted. */
.effect-setting-content{padding-left:25px;padding-right:15px}.setting-padtop{padding-top:20px;display:block}
.form-control{height:40px;border-width:2px;border-radius:10px;box-shadow:none}.input-group-addon{border-width:2px;border-radius:8px}
textarea.form-control{resize:vertical;padding-top:9px;min-height:40px}textarea.form-control.single-line-textarea{height:40px;scrollbar-width:none;scrollbar-color:transparent transparent}
.input-group>textarea.form-control{float:left!important}label{font-size:15px;font-weight:400}.btn{border-radius:10px;padding:9px 12px}
.control-fb{display:block;position:relative;padding-left:30px;margin-bottom:15px;cursor:pointer;font-size:15px;font-weight:400}
.control-fb input{position:absolute;z-index:-1;opacity:0}.control__indicator{position:absolute;top:0;left:0;height:20px;width:20px;background:#e6e6e6;border-radius:8px}
.controls-fb-inline .control-fb{display:inline-block;padding-right:25px;margin-bottom:5px}
/* Test host and a sized stand-in for the third-party color popup. */
#settings-host{padding:20px}.test-effect-editor{width:760px;max-width:100%}color-picker{display:table-cell;width:100%}
</style></head><body><div id="settings-host"></div>
<script src="/test/jquery.v5.67.0.js"></script><script src="/test/angular.js"></script><script src="/test/angular-sanitize.js"></script><script src="/test/ui-select.v5.67.0.js"></script><script>
window.settingsErrors=[];window.requests=[];window.replyDelay=0;
const listeners=new Map();window.require=name=>{if(name==='crypto')return{randomUUID:()=>crypto.randomUUID()};throw Error('Unexpected require '+name)};
window.ipcRenderer={on:(name,callback)=>{if(listeners.has(name))throw Error('Duplicate IPC listener');listeners.set(name,callback)},send:(name,packet)=>{
 if(name.endsWith(':reply'))return;if(name!=='msgg:lootbox:request')throw Error('Unexpected channel '+name);window.requests.push(packet);
 const wait=typeof window.replyDelay==='function'?window.replyDelay(packet):window.replyDelay;
 fetch('/test/ipc',{method:'POST',body:JSON.stringify(packet)}).then(r=>r.json()).then(reply=>setTimeout(()=>{for(const change of reply.notifications||[])listeners.get('msgg:lootbox:changed')?.({},change);listeners.get('msgg:lootbox:reply')({},reply);},wait)).catch(e=>window.settingsErrors.push(String(e)));
}};
const app=angular.module('firebotApp',['ui.select','ngSanitize']).config(function($compileProvider,$provide,$filterProvider){window.ngProviders={$compileProvider,$provide,$filterProvider};}).value('fontManager',{getInstalledFonts:async()=>[{name:'Test Imported'}],getSystemFonts:async()=>['Test System','Name "Quoted" Face']}).value('dynamicParameterRegistry',{register(){}}).value('settingsService',{getSetting:name=>name==='OverlayInstances'?['Elsewhere']:name==='UseOverlayInstances'}).value('utilityService',{showOverlayInfoModal(){},showInfoModal(){},showErrorModal(){}}).factory('$exceptionHandler',()=>error=>window.settingsErrors.push(String(error)));
app.component('colorPicker',{bindings:{ngModel:'='},template:'<input class="form-control" ng-model="$ctrl.ngModel" aria-label="Color value">'});
(${require('./dialog-host.cjs').toString()})(${serialize(require('node:fs').readFileSync(require('node:path').join(__dirname,'fixtures/confirmation-modal.v5.67.0.html'),'utf8'))});
</script><script src="/test/firebot-font-select.v5.67.0.js"></script><script src="/test/backend-communicator.js"></script><script src="/test/firebot-input.js"></script>
<script src="/test/input-modal.v5.67.0.js"></script><script src="/test/modal-factory.v5.67.0.js"></script>
<script src="/test/eos-container.v5.67.0.js"></script><script src="/test/firebot-radios.v5.67.0.js"></script>
<script src="/test/ui-extensions.v5.67.0.js"></script><script src="/test/angularjs-extension-page-content.v5.67.0.js"></script>
<script src="/test/color-picker-input.v5.67.0.js"></script><script src="/test/eos-overlay-position.v5.67.0.js"></script><script src="/test/eos-overlay-instance.v5.67.0.js"></script><script>
(async()=>{try{
 const definitions=${serialize(effects.map((e) => ({ controller: e.optionsController.toString(), validator: e.optionsValidator.toString(), template: e.optionsTemplate })))};
 const rawUi=${serialize(rawExtension(extension))};
 const injector=angular.bootstrap(document.getElementById('settings-host'),['firebotApp']),root=injector.get('$rootScope'),compile=injector.get('$compile');
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const uiService=injector.get('uiExtensionsService');listeners.get('ui-extensions:all-ui-extensions')({},[rawUi]);root.$digest();
 const ui=uiService.getPage(rawUi.id,rawUi.pages[0].id);
 const openPage=()=>{const parent=root.$new();parent.page=ui;const holder=angular.element('<div><angularjs-extension-page-content page="page"></angularjs-extension-page-content></div>');angular.element(document.getElementById('settings-host')).append(holder);compile(holder)(parent);root.$digest();const element=holder[0].querySelector('.msgg-loot-page');const scope=angular.element(element).scope();return{scope,element,close(){parent.$destroy();holder.remove();}};};
 const open=(definition,effect)=>{const scope=root.$new();scope.effect=effect;const fn=eval('('+definition.controller+')');injector.invoke(fn,{},{$scope:scope});const element=compile('<div class="test-effect-editor">'+definition.template+'</div>')(scope);angular.element(document.getElementById('settings-host')).append(element);root.$digest();return{scope,element,close(){scope.$destroy();element.remove()}}};
 const dialogs=(${require('./dialog-driver.cjs').toString()})(root,delay);
 await (${require("./ui-browser-actions.cjs").toString()})({openPage,open,definitions,root,delay,dialogs,dialogRegression:${require('./ui-dialog-browser.cjs').toString()}});
}catch(error){window.settingsErrors.push(String(error))}window.settingsDone=true})();
</script></body></html>`;
exports.verify = async ({ send, evaluate, until, address }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: address + '/test/management.html' });
    try { await until(() => evaluate('window.settingsDone===true'), 'native management UI'); }
    catch (error) { throw Error(error.message + ': ' + JSON.stringify(await evaluate('({errors:window.settingsErrors,trace:window.dialogHost?.trace,dialog:window.dialogHost?.current?.kind,model:window.dialogHost?.current?.element.querySelector("input")?.value,requests:window.requests?.slice(-3).map(p=>p.action)})'))); }
    assert.deepEqual(await evaluate('window.settingsErrors'), [], 'native management/serialized component errors');
    console.log('Management UI:', await evaluate('window.uiChecks'));
    if (process.env.LOOT_UI_SCREENSHOTS) { require('node:fs').writeFileSync(require('node:path').join(process.env.LOOT_UI_SCREENSHOTS, 'wide.png'), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); }
    await send('Emulation.setDeviceMetricsOverride', { width: 700, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'), true, 'management layout stays within viewport');
    if (process.env.LOOT_UI_SCREENSHOTS) { require('node:fs').writeFileSync(require('node:path').join(process.env.LOOT_UI_SCREENSHOTS, 'narrow.png'), Buffer.from((await send('Page.captureScreenshot')).data, 'base64')); }
};

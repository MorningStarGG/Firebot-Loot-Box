const assert = require('node:assert/strict');
const serialize = value => JSON.stringify(value).replace(/</g, '\\u003c');
exports.page = (effects, extension) => `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="settings-host"></div>
<script src="/test/jquery.v5.67.0.js"></script><script src="/test/angular.js"></script><script src="/test/angular-sanitize.js"></script><script src="/test/ui-select.v5.67.0.js"></script><script>
window.settingsErrors=[];window.requests=[];window.replyDelay=0;const listeners=new Map();
window.require=name=>{if(name==='crypto')return {randomUUID:()=>crypto.randomUUID()};throw Error('Unexpected require '+name)};
window.ipcRenderer={on:(name,callback)=>{if(listeners.has(name))throw Error('Duplicate IPC listener');listeners.set(name,callback)},send:(name,packet)=>{
 if(name.endsWith(':reply'))return;if(name!=='msgg:lootbox:request')throw Error('Unexpected channel '+name);window.requests.push(packet);
 const id=packet.payload?.lootBoxId||'a',action=packet.action.split(':').pop();
 const rewards=window.inventoryFixtures?.[id]||[{id:'prize',label:'Prize',value:'reward',weight:1,maxWins:10,wins:0,remaining:10}];
 const matches=rewards.filter(item=>(item.id+' '+item.label+' '+item.value).toLowerCase().includes((packet.payload?.search||'').toLowerCase()));
 const page=Math.min(Math.max(1,packet.payload?.page||1),Math.max(1,Math.ceil(matches.length/50)));
 const result=action==='getItemsPage'?{rows:matches.slice((page-1)*50,page*50),page,pages:Math.max(1,Math.ceil(matches.length/50)),total:matches.length}:action==='getItem'?(rewards.find(item=>item.id===packet.payload?.itemId)||null):action==='getLootBoxes'?[{id:'a',displayName:'A'},{id:'b',displayName:'B'}]:action==='getItems'?[{id:'prize',label:'Prize',value:'reward',weight:1,maxWins:10,wins:0}]:action==='getDetails'?{displayName:id==='a'?'Box A':'Box B',props:{accentColor:id==='a'?'#ff0000':'#0000ff',hideBackground:true,showGiftBox:true,revealHoldMs:5200},overlaySettings:{overlayInstance:'Current'}}:{};
 const delay=window.replyDelay instanceof Function?window.replyDelay(packet):window.replyDelay;
 setTimeout(()=>listeners.get('msgg:lootbox:reply')({}, {requestId:packet.requestId,result}),delay);
}};
const app=angular.module('firebotApp',['ui.select','ngSanitize']).value('fontManager',{getInstalledFonts:async()=>[{name:'Test Imported'},{name:'Montserrat'}],getSystemFonts:async()=>['Test System','Name "Quoted" Face']}).value('utilityService',{showOverlayInfoModal(){}}).factory('$exceptionHandler',()=>error=>window.settingsErrors.push(String(error)));
(${require('./dialog-host.cjs').toString()})(${serialize(require('node:fs').readFileSync(require('node:path').join(__dirname,'fixtures/confirmation-modal.v5.67.0.html'),'utf8'))});
for(const component of ${serialize(extension.providers.components.map(c => ({ ...c, controller: c.controller.toString() })))})app.component(component.name,{...component,controller:eval(component.controller)});
</script><script src="/test/firebot-font-select.v5.67.0.js"></script><script src="/test/backend-communicator.js"></script><script src="/test/firebot-input.js"></script>
<script src="/test/input-modal.v5.67.0.js"></script><script src="/test/modal-factory.v5.67.0.js"></script><script>
(async()=>{try{
 const definitions=${serialize(effects.map(effect => ({ controller: effect.optionsController.toString(), validator: effect.optionsValidator.toString(), template: effect.optionsTemplate })))};
 const injector=angular.bootstrap(document.getElementById('settings-host'),['firebotApp']),root=injector.get('$rootScope'),compile=injector.get('$compile');
 const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const open=(index,effect)=>{const scope=root.$new();scope.effect=effect;const controller=eval(definitions[index].controller);if(typeof controller!=='function'||typeof eval(definitions[index].validator)!=='function')throw Error('Callbacks failed bare eval');injector.invoke(controller,{},{$scope:scope,$rootScope:{$$phase:false,openLinkExternally(){}}});const element=compile('<div class="test-effect-editor">'+definitions[index].template+'</div>')(scope);angular.element(document.getElementById('settings-host')).append(element);root.$digest();return {scope,element,close(){scope.$destroy();element.remove()}}};
 let listenerCount;
 for(let n=0;n<4;n++){
  const main=open(0,{lootBoxId:'a'});await delay(30);root.$digest();if(main.scope.effect.EventData.props.fontFamily!=="'Montserrat', sans-serif")throw Error('Missing default font');main.close();if(n===0)listenerCount=listeners.size;
  const saved={lootBoxId:'a',selectionMode:'list',action:'editLootBox',boxAccentColor:'#00ff00',boxHideBackground:false,boxRevealDelayMs:0,boxOverlayInstance:'',boxDisplayName:'',setting:{type:'accentColor',value:'KEEP'},itemSetting:{type:'subtitle',value:''}};
  const editor=open(1,saved);await delay(40);root.$digest();const e=editor.scope.effect;
  if(e.boxAccentColor!=='#00ff00'||e.boxHideBackground!==false||e.boxRevealDelayMs!==0||e.boxOverlayInstance!==''||e.boxDisplayName!=='')throw Error('Saved configured values were overwritten');
  if(e.setting.value!=='KEEP'||e.itemSetting.value!=='')throw Error('Saved manual values were overwritten');
  for(const action of ['open','addItem','editItem','removeItem','adjustStock','editLootBox','reset','removeLootBox']){e.action=action;root.$digest();await delay(5);root.$digest();}
  editor.close();
 }
 await (${require('./manager-inventory-browser.cjs').toString()})({open,root,delay});
 await (${require('./font-selector-browser.cjs').toString()})({open,root,delay});
 // A new draft may prefill untouched fields, but a user edit during the request must win.
 window.replyDelay=80;const draft=open(1,{lootBoxId:'a',selectionMode:'list',action:'editLootBox'});draft.scope.effect.boxAccentColor='#123456';await delay(110);root.$digest();if(draft.scope.effect.boxAccentColor!=='#123456')throw Error('Late response overwrote a user edit');draft.close();
 window.replyDelay=packet=>packet.payload?.lootBoxId==='a'?120:10;const stale=open(1,{lootBoxId:'a',selectionMode:'list',action:'editLootBox'});stale.scope.effect.lootBoxId='b';root.$digest();await delay(160);root.$digest();if(stale.scope.lootBoxDetails.displayName!=='Box B')throw Error('Box A response populated Box B');stale.close();
 const validator=eval(definitions[1].validator);if(validator({lootBoxId:'a',action:'editItem',selectionMode:'manual',manualItemId:'prize',itemSetting:{type:'subtitle',value:'new'}}).length)throw Error('Subtitle edit required irrelevant weight');
 if(validator({lootBoxId:'a',action:'editItem',selectionMode:'manual',manualItemId:'prize',itemSetting:{type:'weight',value:'$customVariable[weight]'}}).length)throw Error('Variable rejected before runtime resolution');
 window.replyDelay=200;const closed=open(1,{lootBoxId:'a'});closed.close();await delay(250);
 if(window.__msggLootEditor.pending.size!==0)throw Error('Destroyed modal leaked requests');if(listeners.size!==listenerCount)throw Error('Permanent listeners accumulated');
 if(new Set(window.requests.map(request=>request.requestId)).size!==window.requests.length)throw Error('Request IDs reused');
}catch(error){window.settingsErrors.push(String(error))}window.settingsDone=true})();
</script></body></html>`;
exports.verify = async ({ send, evaluate, until, address }) => {
    await send('Page.navigate', { url: address + '/test/settings.html' }); await until(() => evaluate('window.settingsDone===true'), 'settings tests');
    assert.deepEqual(await evaluate('window.settingsErrors'), [], 'Angular/serialized editor errors');
    console.log('Editors passed: production bare eval, released Firebot communicator/input, saved blue/false/zero/blank values, late user edits, selection races, action forms, variables and disposal.');
};

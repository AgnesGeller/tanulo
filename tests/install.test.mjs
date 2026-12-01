import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// A böngésző által adott telepítőesemény tesztje; nem telepít semmit a gépre.
function installation({prompt=null,userAgent='Chrome/150',standalone=false}={}){
  const elements=new Map(),messages=[];
  const $=id=>{if(!elements.has(id))elements.set(id,{hidden:false,disabled:false,open:false,textContent:'',showModal(){this.open=true;},close(){this.open=false;}});return elements.get(id);};
  const context=vm.createContext({navigator:{userAgent,platform:'Win32',maxTouchPoints:0},matchMedia:()=>({matches:standalone}),$: $,toast:message=>messages.push(message),installPrompt:prompt,installingApp:false,installedThisVisit:false});
  const source=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
  vm.runInContext(source.slice(source.indexOf('function installationDetails()'),source.indexOf('async function refreshApp()')),context);
  return {context,$,messages};
}
test('PC-n telepítőesemény nélkül pontos Chrome-útmutató nyílik meg, nincs képletöltés',async()=>{
  const {context,$}=installation();await context.install();
  assert.equal($('toolsDialog').open,true);assert.equal($('installButton').hidden,true);
  assert.match($('installInstructions').textContent,/Oldal telepítése alkalmazásként/);
  assert.match($('installLocation').textContent,/chrome:\/\/apps/);
});
test('Az elérhető natív telepítőt egyszer nyitjuk meg, dupla kattintás nem indít másodikat',async()=>{
  let count=0,resolve;const choice=new Promise(r=>resolve=r);
  const {context,messages}=installation({prompt:{prompt:async()=>{count++;},userChoice:choice}});
  const pending=context.install();await context.install();assert.equal(count,1);
  resolve({outcome:'accepted'});await pending;
  assert.match(messages.at(-1),/jóváhagytad/);assert.doesNotMatch(messages.at(-1),/telepítése sikerült/);
});
test('Megszakított vagy hibás telepítésnél nem állítjuk, hogy elkészült az alkalmazás',async()=>{
  const canceled=installation({prompt:{prompt:async()=>{},userChoice:Promise.resolve({outcome:'dismissed'})}});
  await canceled.context.install();assert.match(canceled.messages.at(-1),/megszakítottad/);assert.equal(canceled.$('toolsDialog').open,true);
  const failed=installation({prompt:{prompt:async()=>{throw new Error('test');}}});
  await failed.context.install();assert.match(failed.messages.at(-1),/nem nyílt meg/);assert.equal(failed.context.installingApp,false);
});
test('A telepített nézet nem kínál újratelepítést; Edge saját lépéseket kap',()=>{
  const installed=installation({standalone:true});installed.context.updateInstallUI();assert.equal(installed.$('installButton').hidden,true);assert.match(installed.$('installDescription').textContent,/már önálló alkalmazásként fut/);
  const edge=installation({userAgent:'Chrome/150 Edg/150'});edge.context.updateInstallUI();assert.match(edge.$('installLocation').textContent,/edge:\/\/apps/);assert.match(edge.$('installInstructions').textContent,/Edge-ben/);
});

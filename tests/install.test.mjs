import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// A böngésző által adott telepítőesemény tesztje; nem telepít semmit a gépre.
function installation({prompt=null,userAgent='Chrome/150',standalone=false,webInstall=null}={}){
  const elements=new Map(),messages=[];
  const $=id=>{if(!elements.has(id))elements.set(id,{hidden:false,disabled:false,open:false,textContent:'',showModal(){this.open=true;},close(){this.open=false;}});return elements.get(id);};
  const context=vm.createContext({URL,location:{href:'https://agnesgeller.github.io/tanulo/#home'},navigator:{userAgent,platform:'Win32',maxTouchPoints:0,...(webInstall?{install:webInstall}:{})},matchMedia:()=>({matches:standalone}),$: $,toast:message=>messages.push(message),installPrompt:prompt,installingApp:false,installedThisVisit:false});
  const source=readFileSync(new URL('../js/app.js',import.meta.url),'utf8');
  vm.runInContext(source.slice(source.indexOf('function installationDetails()'),source.indexOf('async function refreshApp()')),context);
  return {context,$,messages};
}
test('Nem elérhető telepítőnél rövid, őszinte állapot jelenik meg belső címek nélkül',async()=>{
  const {context,$}=installation();await context.install();
  assert.equal($('toolsDialog').open,true);assert.equal($('installButton').hidden,true);
  assert.match($('installInstructions').textContent,/Nem történt telepítés/);
  assert.doesNotMatch($('installLocation').textContent,/chrome:\/\/|edge:\/\//);
});
test('A közvetlen Web Install API várakozó esemény nélkül is rögtön elindul',async()=>{
  let called=0,target;
  const {context,$,messages}=installation({webInstall:async options=>{called++;target=options;}});
  context.updateInstallUI();assert.equal($('installButton').hidden,false);
  await context.install();assert.equal(called,1);assert.equal($('toolsDialog').open,false);
  assert.equal(target.manifest,'https://agnesgeller.github.io/tanulo/manifest.webmanifest');
  assert.equal(target.manifestId,'https://agnesgeller.github.io/tanulo/');
  assert.match(messages.at(-1),/telepítése vagy megnyitása/);
});
test('Ha mindkét telepítő elérhető, a közvetlen API elsőbbséget kap',async()=>{
  let direct=0,legacy=0;
  const {context}=installation({webInstall:async()=>{direct++;},prompt:{prompt:async()=>{legacy++;},userChoice:Promise.resolve({outcome:'accepted'})}});
  await context.install();assert.equal(direct,1);assert.equal(legacy,0);
});
test('A közvetlen API megszakítása nem jelent sikeres telepítést, és újrapróbálható',async()=>{
  let count=0;const {context,$,messages}=installation({webInstall:async()=>{count++;const e=new Error('cancel');e.name='AbortError';throw e;}});
  await context.install();await context.install();assert.equal(count,2);assert.equal(context.installingApp,false);
  assert.equal($('installButton').hidden,false);assert.match(messages.at(-1),/megszakítottad/);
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
test('A már telepített nézet nem kínál újratelepítést',()=>{
  const installed=installation({standalone:true});installed.context.updateInstallUI();
  assert.equal(installed.$('installButton').hidden,true);
  assert.match(installed.$('installDescription').textContent,/már önálló alkalmazásként fut/);
});

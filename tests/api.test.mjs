import test from 'node:test';
import assert from 'node:assert/strict';

let moduleId = 0;
function memoryStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,String(value)),removeItem:key=>store.delete(key),store};
}
async function freshApi(storage = memoryStorage()) {
  globalThis.localStorage = storage;
  return import(`../js/api.js?test=${moduleId++}`);
}
// Kizárólag helyi HTTP-helyettesítők. Nem hozunk létre Auth-fiókot vagy valódi PIN-t.
const fakePin = '123456';
const ownSession = (overrides = {}) => ({access_token:'test-access',refresh_token:'test-refresh',expires_in:3600,
  user:{id:'own-test-id',email:'agi@tanulo.diszkertek.hu',app_metadata:{tanulo_managed:true}},...overrides});
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const state = {profile:{id:'own-test-id',name:'Ági',role:'office'},balance:0};

test('A régi helyi Tanuló-munkamenet nem kerül át az új belépésbe',async()=>{
  const storage=memoryStorage({'tanulo-session-v1':JSON.stringify(ownSession()),'unrelated-app-session':'untouched'});
  const api=await freshApi(storage);
  assert.equal(api.hasSession(),false);assert.equal(storage.getItem('tanulo-session-v1'),null);
  assert.equal(storage.getItem('unrelated-app-session'),'untouched');
});
test('PIN nélküli fióknál nem küldünk be jelszót az Auth végpontra',async()=>{
  const api=await freshApi();const calls=[];
  globalThis.fetch=async(url)=>{calls.push(url);return json(false);};
  await assert.rejects(api.login('agi',fakePin),/még nincs beállítva saját Tanuló-PIN/);
  assert.equal(calls.length,1);assert.ok(calls[0].endsWith('/rpc/tanulo_login_ready'));
});
test('A név kizárólag saját Tanuló-fiókra oldódik fel, a PIN nem kerül a tárolóba',async()=>{
  const storage=memoryStorage();const api=await freshApi(storage);const calls=[];
  globalThis.fetch=async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});
    if(url.endsWith('/tanulo_login_ready'))return json(true);
    if(url.includes('/token?'))return json(ownSession());return json(state);};
  assert.deepEqual(await api.login('agi',fakePin),state);
  assert.equal(calls[1].body.email,'agi@tanulo.diszkertek.hu');
  assert.equal(calls[1].body.password,fakePin);assert.equal(api.hasSession(),true);
  assert.ok(!storage.getItem('tanulo-session-v2').includes(fakePin));
});
test('Hibás saját PIN érthető magyar hiba, munkamenet nélkül',async()=>{
  const api=await freshApi();
  globalThis.fetch=async(url)=>url.endsWith('/tanulo_login_ready')?json(true):json({code:'invalid_credentials'},422);
  await assert.rejects(api.login('agi',fakePin),/Tanuló-PIN nem megfelelő/);assert.equal(api.hasSession(),false);
});
test('Más alkalmazás fiókját érvényesnek látszó Auth-válasznál sem fogadjuk el',async()=>{
  const api=await freshApi();
  globalThis.fetch=async(url)=>url.endsWith('/tanulo_login_ready')?json(true):json(ownSession({user:{id:'other',email:'agi@another-app.example',app_metadata:{tanulo_managed:true}}}));
  await assert.rejects(api.login('agi',fakePin),/Csak saját Tanuló-fiókkal/);assert.equal(api.hasSession(),false);
});
test('Kilépés azonnal törli a saját helyi munkamenetet, és csak scope=local kérést küld',async()=>{
  const stored={...ownSession(),expires_at:Date.now()/1000+3600};const storage=memoryStorage({'tanulo-session-v2':JSON.stringify(stored),'unrelated-app-session':'untouched'});
  const api=await freshApi(storage);let finish;let requested;
  globalThis.fetch=async(url)=>{requested=url;return new Promise(resolve=>{finish=resolve;});};
  const closing=api.logout();assert.equal(api.hasSession(),false);assert.equal(storage.getItem('tanulo-session-v2'),null);
  assert.equal(storage.getItem('unrelated-app-session'),'untouched');assert.ok(requested.endsWith('/logout?scope=local'));
  finish(new Response(null,{status:204}));assert.deepEqual(await closing,{revoked:true});
});
test('Megszakadt hálózat mellett is megszűnik a helyi belépés',async()=>{
  const api=await freshApi(memoryStorage({'tanulo-session-v2':JSON.stringify(ownSession())}));
  globalThis.fetch=async()=>{throw new TypeError('offline');};
  assert.deepEqual(await api.logout(),{revoked:false});assert.equal(api.hasSession(),false);
});
test('Későn visszaérkező tokenfrissítés nem jelentkeztet vissza kilépés után',async()=>{
  const api=await freshApi(memoryStorage({'tanulo-session-v2':JSON.stringify({...ownSession(),expires_at:0})}));
  let finishRefresh;
  globalThis.fetch=async(url)=>url.includes('grant_type=refresh_token')?new Promise(resolve=>{finishRefresh=resolve;}):new Response(null,{status:204});
  const pending=api.rpc('state');const rejection=assert.rejects(pending,/Időközben kiléptél/);
  await api.logout();finishRefresh(json(ownSession()));await rejection;assert.equal(api.hasSession(),false);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {PLANTS} from '../js/plants.js';
import {REWARDS,MAX_ATTEMPTS,normalizeAnswer,isCorrect,rewardAt,shuffle,levelFor} from '../js/domain.js';
import {readFileSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
test('Tíz különböző, képpel és gondozási adatokkal ellátott növény',()=>{assert.ok(PLANTS.length>=10);assert.equal(new Set(PLANTS.map(p=>p.id)).size,PLANTS.length);for(const p of PLANTS){for(const key of (p.facts?['name','latin','care','image']:['name','latin','care','health','light','water','size','bloom','image']))assert.ok(p[key]?.length>0);assert.ok(existsSync(root+p.image));assert.ok(isCorrect(p.name,p.aliases));}});
test('Magyar ékezetek, szóközök és kis-/nagybetűk normalizálása',()=>{assert.equal(normalizeAnswer('  SZÉLES-LEVELŰ  FAGYAL '),'szeleslevelufagyal');assert.equal(normalizeAnswer('a\u0301rnye\u0301kliliom'),'arnyekliliom');assert.ok(isCorrect(' TUZToVIS ',PLANTS[0].aliases));assert.ok(isCorrect('NYÁRI ORGONA',PLANTS[9].aliases));});
test('Üres és hibás válaszra nem jár találat, nincs bizonytalan szöveges egyezés',()=>{assert.equal(isCorrect('',PLANTS[0].aliases),false);assert.equal(isCorrect('  ---  ',PLANTS[0].aliases),false);assert.equal(isCorrect('tűztövi',PLANTS[0].aliases),false);assert.equal(isCorrect('aranyvessző',PLANTS[7].aliases),false);});
test('Tíz díjazott alkalom összesen 640 Ft; utána nulla',()=>{assert.equal(REWARDS.length,10);assert.equal(REWARDS.reduce((a,b)=>a+b,0),640);assert.equal(rewardAt(0),100);assert.equal(rewardAt(1),20);assert.equal(rewardAt(9),100);for(const i of [-1,10,11,NaN,1.2])assert.equal(rewardAt(i),0);});
test('Egy első válasz és három újrapróbálkozás',()=>assert.equal(MAX_ATTEMPTS,4));
test('Keverés nem hagy el és nem dupláz elemet, nem módosítja az eredetit',()=>{const original=PLANTS.map(p=>p.id);const mixed=shuffle(original,()=>.25);assert.deepEqual([...mixed].sort(),[...original].sort());assert.deepEqual(original,PLANTS.map(p=>p.id));assert.notEqual(mixed,original);});
test('A szintek valódi elért eredményhez kötődnek',()=>{assert.equal(levelFor(0).name,'Felfedező');assert.equal(levelFor(5).name,'Kertészpalánta');assert.equal(levelFor(20).name,'Növényismerő');assert.equal(levelFor(50).name,'Kertmester');});
test('A frontend és a szerver azonos elfogadott válaszokat és növényeket használ',()=>{const sql=readFileSync(root+'supabase/setup.sql','utf8');for(const p of PLANTS.filter(p=>p.source!=='newgarden')){assert.ok(sql.includes(`('${p.id}','${p.name}',array[`));for(const alias of p.aliases)assert.ok(sql.includes(`'${alias}'`));}});
test('Minden hivatkozott statikus fájl létezik, tíz kép az offline csomagban',()=>{const html=readFileSync(root+'index.html','utf8');for(const match of html.matchAll(/(?:href|src)="((?:assets|css|js)\/[^"?#]+)(?:[?#][^"]*)?"/g))assert.ok(existsSync(root+match[1]),match[1]);const sw=readFileSync(root+'sw.js','utf8');for(const p of PLANTS)assert.ok(sw.includes(`'${p.id}'`)||readFileSync(root+'js/newgarden-cache.js','utf8').includes(p.image));});
test('PWA-ikonok, nyelv, hatókör és megosztási cím a Tanulóhoz tartoznak',()=>{const manifest=JSON.parse(readFileSync(root+'manifest.webmanifest','utf8'));assert.equal(manifest.lang,'hu');assert.equal(manifest.scope,'./');for(const icon of manifest.icons)assert.ok(existsSync(root+icon.src));const html=readFileSync(root+'index.html','utf8');assert.ok(html.includes('https://agnesgeller.github.io/tanulo/'));assert.ok(html.includes('assets/share.png'));assert.ok(!html.includes('napi/assets'));});
test('Belépési névsor a kért kilenc név magyar ábécérendben',async()=>{globalThis.localStorage={getItem:()=>null};const {LOGIN_NAMES}=await import('../js/api.js');const names=LOGIN_NAMES.map(([,name])=>name);assert.deepEqual(names,['Ádám','Ági','Attila','Bendegúz','Gábor','Gyula','Márk','Tamás','Zoltán']);assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'hu')));});

test('A belépés frissített fájljai verziózott URL-lel offline is a cache-listában szerepelnek',()=>{const html=readFileSync(root+'index.html','utf8'),sw=readFileSync(root+'sw.js','utf8'),app=readFileSync(root+'js/app.js','utf8');for(const path of ['css/style.css?v=1.4.11','js/app.js?v=1.4.11']){assert.ok(html.includes(path));assert.ok(sw.includes("'"+path+"'"));}assert.ok(app.includes("./api.js?v=1.4.11"));assert.ok(sw.includes("'js/api.js?v=1.4.11'"));});

test('A Tanuló manifestazonosítója a W3C eredethez viszonyított feldolgozásával sem ütközik a közös domain gyökerével',()=>{
 const manifest=JSON.parse(readFileSync(root+'manifest.webmanifest','utf8'));
 const manifestUrl='https://agnesgeller.github.io/tanulo/manifest.webmanifest';
 const start=new URL(manifest.start_url,manifestUrl);
 const identity=new URL(manifest.id,start.origin+'/');
 assert.equal(identity.href,'https://agnesgeller.github.io/tanulo/');
 assert.notEqual(identity.pathname,'/');
 assert.equal(new URL(manifest.scope,manifestUrl).pathname,'/tanulo/');
});

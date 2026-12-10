import test from 'node:test';
import assert from 'node:assert/strict';
import { isCorrect } from '../js/domain.js';
import { CATALOG_PLANTS } from '../js/plants.js';
import { LESSONS, GARDEN_PRACTICE, practiceTaskFor } from '../js/lessons.js';
import { mountLearning } from '../js/learning.js';
import { mountGardenPractice } from '../js/garden-practice.js';

function setup(mount){
  const events={};
  const list={innerHTML:'',insertAdjacentHTML(position,html){this.innerHTML+=html;}};
  const sentinel={hidden:false};
  const root={innerHTML:'',addEventListener:(name,fn)=>events[name]=fn,
    querySelector(selector){return selector==='.learn-list'?list:selector==='[data-lesson-scroll]'?sentinel:null;},
    scrollIntoView(){}};
  return {root,list,events,api:mount(root)};
}
function click(view,attribute,dataset={}){
  view.events.click({target:{closest:()=>({dataset,hasAttribute:name=>name===attribute})}});
}
function withStorage(run){
  const previous=globalThis.localStorage,values=new Map();
  globalThis.localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  try{run(values);}
  finally{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;}
}

test('minden lecke olvasnivaló, a növények ismertetője és a kerti alapok teljes tartalma szerepel',()=>{
  const basics=LESSONS.filter(lesson=>lesson.group==='basics');
  const plants=LESSONS.filter(lesson=>lesson.group==='plants');
  assert.ok(basics.length>=100);
  assert.deepEqual(plants.map(lesson=>lesson.id),CATALOG_PLANTS.map(plant=>`plant-${plant.id}`));
  assert.equal(new Set(LESSONS.map(lesson=>lesson.id)).size,LESSONS.length);
  for(const lesson of LESSONS){
    assert.ok(lesson.steps.every(step=>step.type==='read'&&step.lines.length&&!step.prompt));
  }
  for(const [index,plant] of CATALOG_PLANTS.entries()){
    const [intro]=plants[index].steps;
    assert.equal(intro.title,plant.name);
    assert.equal(intro.lines[0],plant.latin);
    assert.ok(intro.lines.length>1,plant.latin);
    if(plant.description?.length)assert.deepEqual(intro.lines.slice(1),plant.description);
  }
  assert.equal(GARDEN_PRACTICE.length,basics.length);
  assert.ok(LESSONS.find(lesson=>lesson.id==='photosynthesis').steps.some(step=>step.lines.some(line=>line.includes('C₆H₁₂O₆'))));
});

test('szabad témaválasztás, teljes lecke első megnyitáskor, oda-vissza lapozás és javítható olvasottság',()=>withStorage(values=>{
  const view=setup(mountLearning);
  const state=()=>JSON.parse(values.get('tanulo-lessons-v1:one'));
  view.api.setUser('one');
  assert.match(view.root.innerHTML,/data-group="all" aria-pressed="true">Mind/);
  assert.match(view.list.innerHTML,/data-start="plant-/);
  click(view,'unused',{group:'basics'});
  assert.match(view.list.innerHTML,/Fotoszintézis/);
  assert.doesNotMatch(view.list.innerHTML,/data-start="plant-/);
  click(view,'unused',{start:'photosynthesis'});
  assert.match(view.root.innerHTML,/A növény a fény energiájával/);
  assert.match(view.root.innerHTML,/C₆H₁₂O₆/);
  assert.match(view.root.innerHTML,/data-start="greenhouse"/);
  assert.doesNotMatch(view.root.innerHTML,/<form|kérdés|Feladatok|tanulási kör/i);
  click(view,'data-read');
  assert.ok(state().records.photosynthesis);
  click(view,'unused',{start:'greenhouse'});
  assert.match(view.root.innerHTML,/A légköri üvegházhatás/);
  assert.match(view.root.innerHTML,/data-start="photosynthesis"/);
  click(view,'unused',{start:'photosynthesis'});
  assert.match(view.root.innerHTML,/Olvasottnak jelölve/);
  click(view,'data-unread');
  assert.ok(!state().records.photosynthesis);
  assert.match(view.root.innerHTML,/Elolvastam/);
}));

test('a régi félbehagyott kérdés helyett a leírás nyílik meg és a felhasználók haladása elkülönül',()=>withStorage(values=>{
  const view=setup(mountLearning);
  values.set('tanulo-lessons-v1:one',JSON.stringify({records:{},current:{id:'photosynthesis',queue:[1,3],draft:'szél'}}));
  view.api.setUser('one');
  assert.equal(view.api.resumeTitle(),'Fotoszintézis');
  assert.match(view.root.innerHTML,/A növény a fény energiájával/);
  assert.doesNotMatch(view.root.innerHTML,/Megnéztem, jöhet a kérdés|learnAnswer/);
  view.api.setUser('two');
  assert.match(view.root.innerHTML,/<h1>Tanulás<\/h1>/);
  view.api.start('greenhouse');
  view.api.setUser('one');
  assert.equal(view.api.resumeTitle(),'Fotoszintézis');
}));

test('a kerti kérdés kizárólag a külön gyakorlóban válaszolható meg és javítható',()=>{
  let correct=0;
  const view=setup(root=>mountGardenPractice(root,()=>correct++));
  const submit=value=>view.events.submit({preventDefault(){},submitter:{name:'choice',value}});
  assert.match(view.root.innerHTML,/Mi adja az energiát a fotoszintézishez/);
  submit('Szél');
  assert.match(view.root.innerHTML,/A helyes válasz: Napfény/);
  assert.equal(correct,0);
  click(view,'data-retry');
  submit('Napfény');
  assert.equal(correct,1);
  click(view,'unused',{move:'1'});
  assert.match(view.root.innerHTML,/Milyen gáz keletkezik/);
});
test('fotó nélkül is van gyakorlófeladat',()=>{
  const plant=CATALOG_PLANTS.find(item=>!item.image||item.illustration);
  assert.ok(plant);
  const group=[plant,...CATALOG_PLANTS.slice(0,9)];
  const recognition=practiceTaskFor(plant,'recognition',group);
  assert.ok(recognition.prompt.includes(plant.latin));
  assert.ok(isCorrect(plant.name,recognition.answers));
  const matching=practiceTaskFor(plant,'matching',group);
  assert.ok(matching.pairs.every(pair=>group.some(item=>pair.label===item.name+' · '+item.latin)));
});

test('a növényi illusztráció megjelenik a leckében, a névfelidézés szöveges marad',()=>{
  const illustrations=CATALOG_PLANTS.filter(plant=>plant.illustration);
  assert.ok(illustrations.length>=7);
  for(const plant of illustrations){
    const lesson=LESSONS.find(item=>item.id===`plant-${plant.id}`);
    assert.equal(lesson.steps[0].image,plant.image);
    assert.ok(lesson.steps.slice(1).every(step=>!step.image));
    assert.ok(practiceTaskFor(plant,'recognition',[]).prompt.includes(plant.latin));
  }
});

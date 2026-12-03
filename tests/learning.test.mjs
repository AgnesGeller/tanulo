import test from 'node:test';
import assert from 'node:assert/strict';
import { isCorrect } from '../js/domain.js';
import { CATALOG_PLANTS } from '../js/plants.js';
import { LESSONS } from '../js/lessons.js';
import { newLesson,validLesson,answerLesson,advanceLesson,reviewRecord,recommendedLesson,mountLearning } from '../js/learning.js';

test('a tananyag minden növényt tartalmaz, a leckék megoldhatók',()=>{
  assert.equal(LESSONS.filter(l=>l.group==='basics').length,14);
  const plantLessons=LESSONS.filter(l=>l.group==='plants');
  assert.deepEqual(plantLessons.map(l=>l.id),CATALOG_PLANTS.map(plant=>`plant-${plant.id}`));
  assert.equal(new Set(LESSONS.map(l=>l.id)).size,14+CATALOG_PLANTS.length);
  for(const plant of CATALOG_PLANTS.filter(plant=>!plant.image)){
    const lesson=plantLessons.find(lesson=>lesson.id===`plant-${plant.id}`);
    assert.ok(lesson.steps.every(step=>!step.image));
    assert.ok(lesson.steps.some(step=>step.prompt?.includes(plant.latin)));
  }
  for(const lesson of LESSONS){const state=newLesson(lesson.id);assert.ok(validLesson(state));let safety=0;
    while(state.queue.length){assert.ok(++safety<20);const step=lesson.steps[state.queue[0]];
      if(step.type!=='read'){assert.ok(step.answers.length);if(step.options)assert.equal(step.options.filter(o=>isCorrect(o,step.answers)).length,1);assert.equal(answerLesson(state,step.answers[0]),true);}
      assert.equal(advanceLesson(state),true);
    }
    assert.equal(state.done.length,lesson.steps.length);
  }
  assert.ok(LESSONS.find(l=>l.id==='photosynthesis').steps.some(s=>s.lines?.some(t=>t.includes('C₆H₁₂O₆'))));
  assert.ok(LESSONS.find(l=>l.id==='greenhouse'));
});
test('hiba után a kérdés később tér vissza, csak önálló helyes válasz zárja le',()=>{
  const state=newLesson('photosynthesis');advanceLesson(state);assert.equal(answerLesson(state,'szél'),false);
  assert.equal(answerLesson(state,'napfény'),null);advanceLesson(state);assert.deepEqual(state.queue,[2,3,1]);
  advanceLesson(state);assert.equal(answerLesson(state,'oxigen'),true);advanceLesson(state);
  assert.equal(state.queue[0],1);assert.equal(answerLesson(state,'NAPFÉNY'),true);advanceLesson(state);
  assert.equal(state.queue.length,0);assert.equal(state.done.length,4);
});
test('segítség után a helyes válasz is ismétlődik; válasz nélkül nincs tovább',()=>{
  const state=newLesson('photosynthesis');advanceLesson(state);assert.equal(advanceLesson(state),false);
  assert.equal(answerLesson(state,''),null);state.helped=true;answerLesson(state,'napfény');advanceLesson(state);
  assert.equal(state.queue.at(-1),1);assert.equal(state.mistakes,1);assert.equal(state.helped,false);
  assert.ok(validLesson(JSON.parse(JSON.stringify(state))));
});
test('hibás tárolt állapotot elutasít, ismeretlen leckét nem indít',()=>{
  assert.equal(validLesson(null),false);assert.equal(validLesson({id:'missing'}),false);
  const state=newLesson('photosynthesis');state.queue=[1,1];assert.equal(validLesson(state),false);
  state.queue=[999];assert.equal(validLesson(state),false);assert.throws(()=>newLesson('missing'));
});
test('ismétlés 1, 3, 7 napra kerül, segítség után újra másnapra',()=>{
  const state=newLesson('photosynthesis'),now=1000000;let record=reviewRecord(null,state,now);assert.equal(record.due,now+86400000);
  record=reviewRecord(record,state,now);assert.equal(record.due,now+3*86400000);
  record=reviewRecord(record,state,now);assert.equal(record.due,now+7*86400000);
  state.mistakes=1;record=reviewRecord(record,state,now);assert.equal(record.stage,0);assert.equal(record.due,now+86400000);
  assert.equal(recommendedLesson({greenhouse:{due:now-1}},'basics',now).id,'greenhouse');
  assert.equal(recommendedLesson({},'plants',now).id,'plant-pyracantha');
});
test('külön felhasználók és vendég félbehagyott leckéi elkülönülnek',()=>{
  const previous=globalThis.localStorage,values=new Map();
  globalThis.localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
  const root={innerHTML:'',addEventListener(){},querySelector(){return null;},scrollIntoView(){}};
  try{
    const app=mountLearning(root);app.setUser('one');app.start('photosynthesis');
    app.setUser('two');assert.ok(root.innerHTML.includes('Előbb megtanulom.'));app.start('greenhouse');
    app.setUser('one');assert.ok(root.innerHTML.includes('A növény a fény energiájával'));assert.ok(!root.innerHTML.includes('A légköri üvegházhatás'));
    app.setUser(null);assert.ok(root.innerHTML.includes('0 / 14 befejezve'));
    assert.equal(JSON.parse(values.get('tanulo-lessons-v1:one')).current.id,'photosynthesis');
    assert.equal(JSON.parse(values.get('tanulo-lessons-v1:two')).current.id,'greenhouse');
  }finally{if(previous===undefined)delete globalThis.localStorage;else globalThis.localStorage=previous;}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLANTS} from '../js/plants.js';
import {TASK_KINDS,taskFor,taskAnswer,checkTask,usableTask} from '../js/tasks.js';

test('Mind a tíz növényhez három használható feladattípus tartozik',()=>{
  for(const p of PLANTS)for(const kind of TASK_KINDS){
    const task=taskFor(p.id,kind);assert.ok(usableTask(task));assert.equal(task.kind,kind);assert.ok(task.solution);assert.ok(task.answers.length);
    for(const answer of task.answers)assert.ok(checkTask(task,answer));
    assert.equal(checkTask(task,'biztosan helytelen válasz'),false);
    if(kind==='gap')assert.equal(task.prompt.split('___').length,2);
    if(kind==='matching'){assert.equal(new Set(task.options.map(o=>o.label)).size,3);assert.ok(task.pairs.some(pair=>pair.label===p.name||pair.label===`${p.name} (${p.latin})`));}
  }
});
test('Hiányos vagy ugyanoda mutató párosítás nem küldhető be',()=>{
  const task=taskFor('lavandula','matching');
  assert.equal(taskAnswer(task,{}),'');assert.equal(taskAnswer(task,{a:'z',b:'x'}),'');
  assert.equal(taskAnswer(task,{a:'x',b:'x',c:'y'}),'');
  assert.equal(taskAnswer(task,{a:'z',b:'x',c:'q'}),'');
  assert.equal(checkTask(task,taskAnswer(task,{a:'z',b:'y',c:'x'})),false);
  assert.equal(checkTask(task,taskAnswer(task,{c:'y',a:'z',b:'x'})),true);
});
test('A mondatkiegészítés elfogadja a jóváhagyott magyar szóváltozatokat és ékezet nélkül is működik',()=>{
  assert.ok(checkTask(taskFor('hosta','gap'),'  MEZTELENCSIGAK '));
  assert.ok(checkTask(taskFor('lavandula','gap'),'vízáteresztő'));
  assert.equal(checkTask(taskFor('buddleja','gap'),'ősszel'),false);
});
test('A szerver tananyaga pontosan a kliens harminc feladatát tartalmazza',()=>{
  const sql=readFileSync(new URL('../supabase/mixed-tasks.sql',import.meta.url),'utf8');
  for(const p of PLANTS)assert.ok(sql.includes(JSON.stringify(TASK_KINDS.map(k=>taskFor(p.id,k)))));
});

test('A kifogásolt kérdések növényi tulajdonságot és szaporítást kérnek számon',()=>{
  const firethorn=taskFor('pyracantha','gap');
  assert.ok(checkTask(firethorn,'terméseivel'));
  assert.ok(checkTask(firethorn,'termésével'));
  assert.equal(checkTask(firethorn,'kesztyű'),false);
  assert.equal(checkTask(taskFor('taxus','gap'),'örökzöld'),true);
  assert.equal(checkTask(taskFor('hemerocallis','gap'),'tőosztás'),true);
  for(const p of PLANTS){
    const tasks=TASK_KINDS.map(kind=>taskFor(p.id,kind));
    assert.ok(!JSON.stringify(tasks).includes('kesztyű'));
    for(const file of ['setup.sql','mixed-tasks.sql','newgarden-cards.sql']){
      const sql=readFileSync(new URL('../supabase/'+file,import.meta.url),'utf8');
      assert.ok(sql.includes(JSON.stringify(tasks)),file+' / '+p.id);
    }
  }
});

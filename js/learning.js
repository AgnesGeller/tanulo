import { LESSONS } from './lessons.js?v=1.4.25';
import { browsePlants, PLANT_GROUPS, observePlantScroll } from './plants.js?v=1.4.25';
import { isCorrect, shuffle, normalizeAnswer } from './domain.js';
const intervals=[1,3,7,14,30];
const lessonsById=new Map(LESSONS.map(lesson=>[lesson.id,lesson]));
const lessonFor=id=>lessonsById.get(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function newLesson(id){const lesson=lessonFor(id);if(!lesson)throw new Error('Ismeretlen lecke.');return {id,queue:lesson.steps.map((_,i)=>i),done:[],feedback:null,helped:false,mistakes:0,draft:''};}
export function validLesson(state){const lesson=lessonFor(state?.id);return Boolean(lesson&&Array.isArray(state.queue)&&state.queue.length<=lesson.steps.length&&new Set(state.queue).size===state.queue.length&&state.queue.every(i=>Number.isInteger(i)&&lesson.steps[i])&&Array.isArray(state.done)&&state.done.every(i=>Number.isInteger(i)&&lesson.steps[i])&&Number.isInteger(state.mistakes)&&state.mistakes>=0&&typeof state.draft==='string'&&typeof state.helped==='boolean'&&(!state.feedback||typeof state.feedback.correct==='boolean'));}
export function answerLesson(state,value){
  if(state.feedback||!state.queue.length)return null;
  const step=lessonFor(state.id).steps[state.queue[0]];if(step.type==='read'||!String(value).trim())return null;
  const correct=isCorrect(value,step.answers);state.feedback={correct,repeat:!correct||state.helped};
  if(!correct||state.helped)state.mistakes++;
  return correct;
}
export function advanceLesson(state){
  if(!state.queue.length)return false;
  const index=state.queue[0],step=lessonFor(state.id).steps[index];
  if(step.type!=='read'&&!state.feedback)return false;
  state.queue.shift();
  if(state.feedback?.repeat)state.queue.push(index);
  else if(!state.done.includes(index))state.done.push(index);
  state.feedback=null;state.helped=false;state.draft='';state.options=null;
  return true;
}
export function reviewRecord(previous,state,now=Date.now()){
  const stage=state.mistakes?0:Math.min((previous?.stage??-1)+1,intervals.length-1);
  return {stage,completed:now,due:now+intervals[stage]*86400000};
}
export function recommendedLesson(records,group,now=Date.now()){
  const items=LESSONS.filter(l=>l.group===group);
  return items.filter(l=>Number.isFinite(records[l.id]?.due)&&records[l.id].due<=now).sort((a,b)=>records[a.id].due-records[b.id].due)[0]||items.find(l=>!records[l.id])||items[0];
}
export function newLearningRound(records,number=1){
  const next=(group,count)=>LESSONS.filter(lesson=>lesson.group===group)
    .sort((a,b)=>(records[a.id]?.completed??-1)-(records[b.id]?.completed??-1))
    .slice(0,count).map(lesson=>lesson.id);
  return {number,plants:next('plants',10),basics:next('basics',2),done:[],tasksFinished:false};
}
function validLearningRound(plan){
  return Number.isInteger(plan?.number)&&plan.number>0&&['plants','basics'].every(group=>
    Array.isArray(plan[group])&&plan[group].length===(group==='plants'?10:2)&&
    new Set(plan[group]).size===plan[group].length&&plan[group].every(id=>lessonFor(id)?.group===group))&&
    Array.isArray(plan.done)&&new Set(plan.done).size===plan.done.length&&
    plan.done.every(id=>plan.plants.includes(id)||plan.basics.includes(id))&&typeof plan.tasksFinished==='boolean';
}
export function nextRoundLesson(plan){
  return [...plan.plants,...plan.basics].find(id=>!plan.done.includes(id));
}
export function mountLearning(root,{onSuccess=()=>{},onTasks=()=>{},onError=()=>{}}={}){
  const taskKey=(guided=true)=>userKey&&`${userKey}:${guided?data.plan.number:'free'}`;
  const plantIds=()=>data.plan.plants.map(id=>id.slice('plant-'.length));
  const readyForReview=()=>Boolean(data.plan&&!data.plan.tasksFinished&&!nextRoundLesson(data.plan));
  function finishTasks(){if(readyForReview()){data.plan.tasksFinished=true;save();}}
  function nextRound(){
    if(!data.plan.tasksFinished)return;
    data.plan=newLearningRound(data.records,data.plan.number+1);
    data.current=null;delete data.suspended;save();render();
  }
  function markFinished(state){
    data.records[state.id]=reviewRecord(data.records[state.id],state);
    if((data.plan.plants.includes(state.id)||data.plan.basics.includes(state.id))&&!data.plan.done.includes(state.id)){
      data.plan.done.push(state.id);
    }
  }
  function startNext(){
    const next=nextRoundLesson(data.plan);
    if(next){
      if(data.current?.id===next&&data.current.queue.length)render();
      else start(next);
    }else if(data.plan.tasksFinished){nextRound();startNext();}
    else if(readyForReview())onTasks();
  }
  function planPanel(){
    const plan=data.plan,next=lessonFor(nextRoundLesson(plan));
    const plants=plan.plants.filter(id=>plan.done.includes(id)).length;
    const basics=plan.basics.filter(id=>plan.done.includes(id)).length;
    const action=next?(plan.done.length||data.current?.queue.length?'Tanulás folytatása':'Tanulás indítása'):plan.tasksFinished?'Következő tanulási kör':'Feladatok indítása';
    return `<section class="learn-recommend" aria-label="Tanulási kör"><span>${plan.number}. kör · ${plants} / ${plan.plants.length} növény · ${basics} / ${plan.basics.length} kerti alap</span><h2>${next?escape(next.title):plan.tasksFinished?'Kész a kör':'Végeztél a kör leckéivel'}</h2><button class="btn btn-start" data-plan-next>${action} →</button></section>`;
  }
  let userKey=null,group='plants',lessonSearch='',plantGroup='',data={records:{},current:null};
  let stopScrolling=()=>{};
  function save(){try{localStorage.setItem(userKey,JSON.stringify(data));}catch{onError('A tanulási haladás most nem menthető ezen a készüléken.');}}
  function setUser(user){const key='tanulo-lessons-v1:'+(user||'guest');if(key===userKey)return;userKey=key;data={records:{},current:null};try{const stored=JSON.parse(localStorage.getItem(key)||'null');if(stored?.records&&typeof stored.records==='object'&&!Array.isArray(stored.records))for(const l of LESSONS){const r=stored.records[l.id];if(r&&Number.isFinite(r.due)&&Number.isFinite(r.completed)&&Number.isInteger(r.stage)&&r.stage>=0&&r.stage<intervals.length)data.records[l.id]=r;}if(validLesson(stored?.current)&&(stored.current.queue.length||data.records[stored.current.id]))data.current=stored.current;if(validLesson(stored?.suspended))data.suspended=stored.suspended;if(validLearningRound(stored?.plan))data.plan=stored.plan;}catch{onError('A korábbi tanulás nem olvasható. A leckéket újra elindíthatod.');}data.plan??=newLearningRound(data.records);render();}
  function resumableLesson(){
    if(data.current?.queue.length)return data.current;
    if(data.suspended?.queue.length)return data.suspended;
  }
  function resumeTitle(){return lessonFor(resumableLesson()?.id)?.title;}
  function resume(){
    const saved=resumableLesson();
    if(!saved)return;
    data.current=saved;delete data.suspended;save();render();
  }
  function openLibrary(){
    if(data.current?.queue.length)data.suspended=data.current;
    data.current=null;save();render();
  }
  function start(id){
    const previous=resumableLesson();
    if(previous?.id===id)resume();
    else{
      if(data.current?.queue.length)data.suspended=data.current;
      data.current=newLesson(id);save();render();
    }
    root.scrollIntoView({block:'start'});
  }
  function updateList(){
    stopScrolling();
    const list=root.querySelector('.learn-list'),sentinel=root.querySelector('[data-lesson-scroll]');
    if(!list)return;
    const term=normalizeAnswer(lessonSearch);
    const entries=group==='plants'
      ?browsePlants(plantGroup).map(entry=>({...entry,lesson:lessonFor('plant-'+entry.plant.id)}))
        .filter(entry=>normalizeAnswer(entry.lesson.search).includes(term))
      :LESSONS.filter(lesson=>lesson.group==='basics').map(lesson=>({lesson}));
    let shown=0;
    list.innerHTML=entries.length?'':'<p class="small-note">Nincs ilyen növény a tanulható leckék között.</p>';
    function append(limit=48){
      const html=entries.slice(shown,shown+limit).map(({lesson,plant,section},offset)=>{
        const index=shown+offset;
        const heading=plant&&!plantGroup&&(index===0||section!==entries[index-1].section)
          ?`<h2 class="plant-section-title">${escape(section)}</h2>`:'';
        const label=plant?`<span><strong>${escape(plant.name)}</strong><i class="lesson-latin">${escape(plant.latin)}</i></span>`:`<span>${escape(lesson.title)}</span>`;
        const state=data.records[lesson.id];
        const action=!state?'Megtanulom →':state.due<=Date.now()?'Ismétlem ↻':'Átismétlem ✓';
        return `${heading}<button type="button" data-start="${escape(lesson.id)}">${label}<small>${action}</small></button>`;
      }).join('');
      list.insertAdjacentHTML('beforeend',html);
      shown=Math.min(shown+limit,entries.length);
      sentinel.hidden=shown>=entries.length;
      if(sentinel.hidden)stopScrolling();
    }
    append();
    if(!sentinel.hidden)stopScrolling=observePlantScroll(sentinel,append);
  }
  function render(){
    stopScrolling();
    const state=data.current,lesson=lessonFor(state?.id);
    if(!lesson){const next=recommendedLesson(data.records,group),groupItems=LESSONS.filter(l=>l.group===group),completed=groupItems.filter(l=>data.records[l.id]).length;
      root.innerHTML=`<p class="eyebrow">KIS LÉPÉSEK, HASZNÁLHATÓ TUDÁS</p><h1>Tanulás</h1><p>Válassz leckét, vagy indulj el a 10 növényből és 2 kerti alapleckéből álló körön.</p><a class="btn btn-outline-forest mb-3" href="#tasks">Feladatokhoz →</a>${planPanel()}<div class="learn-tabs" role="group" aria-label="Tananyag"><button class="btn btn-outline-forest" data-group="plants" aria-pressed="${group==='plants'}">Növényismeret</button><button class="btn btn-outline-forest" data-group="basics" aria-pressed="${group==='basics'}">Kerti alapok</button></div>${group==='plants'?`<label class="form-label" for="lessonSearch">Tanulható növény keresése</label><input id="lessonSearch" class="form-control mb-3" type="search" maxlength="120" value="${escape(lessonSearch)}" placeholder="Magyar vagy latin név"><label class="form-label" for="lessonCategory">Növénycsoport</label><select id="lessonCategory" class="form-select mb-3"><option value="">Minden növénycsoport</option>${PLANT_GROUPS.map(name=>`<option value="${escape(name)}" ${plantGroup===name?'selected':''}>${escape(name)}</option>`).join('')}</select>`:''}<div class="learn-recommend">${data.suspended?'<button class="btn btn-outline-forest mb-3" data-resume>Félbehagyott lecke folytatása →</button>':''}<span>${groupItems.length} ${group==='plants'?'tanulható növény':'kerti alaplecke'} · ${completed} / ${groupItems.length} befejezve</span><h2>${escape(next.title)}</h2><button class="btn btn-start" data-start="${next.id}">${data.records[next.id]?'Átismétlem':'Kezdjük el'} →</button></div><p class="small-note">Itt korlátlanul próbálkozhatsz. Céges jutalom a külön feladatokért jár. A tanulási haladás ezen a készüléken, belépve a saját nevedhez mentődik.</p><div class="learn-list"></div><div class="scroll-marker" data-lesson-scroll aria-hidden="true"></div>`;
      updateList();return;
    }
    if(!state.queue.length){root.innerHTML=`<p class="eyebrow">SZÉP MUNKA!</p><h1>${escape(lesson.title)}</h1><p>Végigértél a leckén, és segítség nélkül is felidézted a válaszokat.</p><p>Következő ajánlott ismétlés: ${new Date(data.records[state.id].due).toLocaleDateString('hu-HU')} Később is visszatérhetsz a leckéhez.</p><button class="btn btn-start" data-plan-next>${readyForReview()?'Feladatok indítása':data.plan.tasksFinished?'Következő tanulási kör':'Következő lecke'} →</button><button class="btn btn-outline-forest mt-3" data-catalog>Leckék áttekintése</button>`;return;}
    const step=lesson.steps[state.queue[0]],feedback=state.feedback;
    if(step.options&&!state.options){state.options=shuffle(step.options);save();}
    const options=step.options&&Array.isArray(state.options)&&state.options.length===step.options.length&&state.options.every(o=>step.options.includes(o))?state.options:step.options;
    root.innerHTML=`<button class="text-button" data-catalog>← Leckék</button><p class="eyebrow">${escape(lesson.group==='plants'&&step.type!=='read'?'Növényismeret':lesson.title)}</p><div class="learn-progress"><progress max="${lesson.steps.length}" value="${state.done.length}" aria-label="Lecke haladása"></progress><span>${state.done.length} / ${lesson.steps.length}</span></div>${step.image?`<img class="learn-image" src="${escape(step.image)}" alt="${step.type==='read'?escape(lesson.title):'Felismerendő növény'}">`:''}${step.type==='read'?`<h1 tabindex="-1">${escape(step.title)}</h1>${step.lines.map(line=>`<p class="learn-copy">${escape(line)}</p>`).join('')}<button class="btn btn-start" data-next>Megnéztem, jöhet a kérdés →</button>`:`<h1 tabindex="-1">${escape(step.prompt)}</h1><form id="learnAnswer">${step.type==='choice'?`<div class="learn-options">${options.map(o=>`<button class="btn btn-outline-forest" name="choice" value="${escape(o)}" ${feedback?'disabled':''}>${escape(o)}</button>`).join('')}</div>`:`<label for="learnInput" class="form-label">A válaszod</label><input id="learnInput" class="form-control answer-input" maxlength="120" autocomplete="off" required value="${escape(state.draft)}" ${feedback?'disabled':''}><p class="small-note">Az ékezet és a kis- vagy nagybetű nem számít.</p><button class="btn btn-start" ${feedback?'disabled':''}>Ellenőrzöm →</button>`}</form>${!feedback?`<button class="text-button mt-3" data-hint>Kérek segítséget</button>`:''}${state.helped&&!feedback?`<p class="learn-feedback">Segítség: ${escape(step.answers[0])}. ${escape(step.explanation)}</p>`:''}${feedback?`<div class="learn-feedback" role="status"><strong>${feedback.correct?'Így van!':'Semmi baj, együtt megjegyezzük.'}</strong><p>A helyes válasz: ${escape(step.answers[0])}. ${escape(step.explanation)}</p>${feedback.repeat?'<p>Ezt egy kicsit később újra megkérdezzük.</p>':''}</div><button class="btn btn-start" data-next>Tovább →</button>`:''}`}`;
    root.querySelector('h1')?.focus({preventScroll:true});
  }
  root.addEventListener('input',event=>{if(event.target.id==='lessonSearch'){lessonSearch=event.target.value;updateList();return;}if(event.target.id==='learnInput'&&data.current){data.current.draft=event.target.value;save();}});
  root.addEventListener('change',event=>{
    if(event.target.id==='lessonCategory'){plantGroup=event.target.value;updateList();}
  });
  root.addEventListener('submit',event=>{event.preventDefault();if(event.target.id!=='learnAnswer')return;const state=data.current,value=event.submitter?.name==='choice'?event.submitter.value:root.querySelector('#learnInput')?.value;if(answerLesson(state,value)===true)onSuccess();save();render();});
  root.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-resume'))resume();
    else if(b.dataset.start)start(b.dataset.start);
    else if(b.dataset.group){group=b.dataset.group;render();}
    else if(b.hasAttribute('data-catalog'))openLibrary();
    else if(b.hasAttribute('data-plan-next'))startNext();
    else if(b.hasAttribute('data-hint')){data.current.helped=true;save();render();}
    else if(b.hasAttribute('data-next')){const state=data.current;if(advanceLesson(state)&&!state.queue.length)markFinished(state);save();render();}
  });
  return {setUser,render,start,resume,resumeTitle,openLibrary,taskKey,plantIds,readyForReview,finishTasks,nextRound};
}

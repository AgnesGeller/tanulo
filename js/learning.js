import { LESSONS } from './lessons.js?v=1.4.41';
import { browsePlants, PLANT_GROUPS, observePlantScroll } from './plants.js?v=1.4.41';
import { normalizeAnswer } from './domain.js';
const intervals=[1,3,7,14,30];
const lessonsById=new Map(LESSONS.map(lesson=>[lesson.id,lesson]));
const lessonFor=id=>lessonsById.get(id);
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function restoreLesson(saved,records){
  if(!lessonFor(saved?.id))return null;
  if(typeof saved.read==='boolean')return {id:saved.id,read:saved.read&&Boolean(records[saved.id])};
  if(Array.isArray(saved.queue))return {id:saved.id,read:!saved.queue.length&&Boolean(records[saved.id])};
  return null;
}
export function reviewRecord(previous,now=Date.now()){
  const stage=Math.min((previous?.stage??-1)+1,intervals.length-1);
  return {stage,completed:now,due:now+intervals[stage]*86400000};
}
export function mountLearning(root,{onError=()=>{}}={}){
  const storageKey=()=>userKey;
  const plantLessons=LESSONS.filter(lesson=>lesson.group==='plants');
  const basics=LESSONS.filter(lesson=>lesson.group==='basics');
  function markFinished(state){
    if(!state||state.read)return;
    state.read=true;
    data.records[state.id]=reviewRecord(data.records[state.id]);
    if(data.suspended?.id===state.id)delete data.suspended;
    save();render();
  }
  let userKey=null,group='all',lessonSearch='',plantGroup='',data={records:{},current:null};
  let stopScrolling=()=>{};
  function save(){try{localStorage.setItem(userKey,JSON.stringify(data));}catch{onError('A tanulási haladás most nem menthető ezen a készüléken.');}}
  function setUser(user){
    const key='tanulo-lessons-v1:'+(user||'guest');
    if(key===userKey)return;
    userKey=key;
    data={records:{},current:null};
    try{
      const stored=JSON.parse(localStorage.getItem(key)||'null');
      if(stored?.records&&typeof stored.records==='object'&&!Array.isArray(stored.records)){
        for(const lesson of LESSONS){
          const record=stored.records[lesson.id];
          if(record&&Number.isFinite(record.due)&&Number.isFinite(record.completed)&&
             Number.isInteger(record.stage)&&record.stage>=0&&record.stage<intervals.length){
            data.records[lesson.id]=record;
          }
        }
      }
      data.current=restoreLesson(stored?.current,data.records);
      const suspended=restoreLesson(stored?.suspended,data.records);
      if(suspended&&!suspended.read)data.suspended=suspended;
    }catch{onError('A korábbi tanulás nem olvasható. A leckéket újra megnyithatod.');}
    render();
  }
  function resumableLesson(){
    if(data.current&&!data.current.read)return data.current;
    if(data.suspended&&!data.suspended.read)return data.suspended;
  }
  function resumeTitle(){return lessonFor(resumableLesson()?.id)?.title;}
  function resume(){
    const saved=resumableLesson();
    if(!saved)return;
    data.current=saved;delete data.suspended;save();render();
  }
  function openLibrary(){
    if(data.current&&!data.current.read)data.suspended=data.current;
    data.current=null;save();render();
  }
  function start(id){
    if(!lessonFor(id))return;
    const previous=resumableLesson();
    if(previous?.id===id)resume();
    else{
      if(data.current&&!data.current.read)data.suspended=data.current;
      data.current={id,read:Boolean(data.records[id])};save();render();
    }
    root.scrollIntoView({block:'start'});
  }
  function libraryEntries(){
    if(group==='basics')return basics.map(lesson=>({lesson}));
    const term=normalizeAnswer(lessonSearch);
    const plants=browsePlants(plantGroup).map(entry=>({...entry,lesson:lessonFor('plant-'+entry.plant.id)}))
      .filter(entry=>normalizeAnswer(entry.lesson.search).includes(term));
    return group==='all'?[...plants,...basics.map(lesson=>({lesson,section:'Kerti alapok'}))]:plants;
  }
  function updateList(){
    stopScrolling();
    const list=root.querySelector('.learn-list'),sentinel=root.querySelector('[data-lesson-scroll]');
    if(!list||!sentinel)return;
    const entries=libraryEntries();
    let shown=0;
    list.innerHTML=entries.length?'':'<p class="small-note">Nincs ilyen növény a tanulható leckék között.</p>';
    function append(limit=48){
      const html=entries.slice(shown,shown+limit).map(({lesson,plant,section},offset)=>{
        const index=shown+offset;
        const heading=section&&(!plant||!plantGroup)&&(index===0||section!==entries[index-1].section)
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
    if(!lesson){
      const groupItems=group==='all'?LESSONS:group==='plants'?plantLessons:basics;
      const completed=groupItems.filter(item=>data.records[item.id]).length;
      root.innerHTML=`<h1>Tanulás</h1>
        <div class="learn-tabs" role="group" aria-label="Tananyag">
          ${[['all','Mind'],['plants','Növényismeret'],['basics','Kerti alapok']].map(([key,label])=>
            `<button type="button" class="btn btn-outline-forest" data-group="${key}" aria-pressed="${group===key}">${label}</button>`).join('')}
        </div>
        ${group!=='basics'?`<label class="form-label" for="lessonSearch">Növény keresése</label>
        <input id="lessonSearch" class="form-control mb-3" type="search" maxlength="120" value="${escape(lessonSearch)}" placeholder="Magyar vagy latin név">
        <label class="form-label" for="lessonCategory">Növénycsoport</label>
        <select id="lessonCategory" class="form-select mb-3"><option value="">Minden növénycsoport</option>${PLANT_GROUPS.map(name=>`<option value="${escape(name)}" ${plantGroup===name?'selected':''}>${escape(name)}</option>`).join('')}</select>`:''}
        ${data.suspended?'<button type="button" class="btn btn-outline-forest mb-3" data-resume>Félbehagyott lecke folytatása →</button>':''}
        <p class="small-note">${completed} / ${groupItems.length} elolvasva</p>
        <div class="learn-list"></div><div class="scroll-marker" data-lesson-scroll aria-hidden="true"></div>`;
      updateList();return;
    }
    const [intro,...sections]=lesson.steps;
    const latin=lesson.group==='plants'?intro.lines[0]:null;
    const lines=latin?intro.lines.slice(1):intro.lines;
    let items=libraryEntries().map(entry=>entry.lesson);
    if(!items.includes(lesson))items=lesson.group==='plants'?plantLessons:basics;
    const index=items.indexOf(lesson),previous=items[index-1],next=items[index+1];
    root.innerHTML=`<button class="text-button" data-catalog>← Leckék</button>
      <h1 tabindex="-1">${escape(intro.title)}</h1>
      ${latin?`<p class="lesson-latin">${escape(latin)}</p>`:''}
      ${intro.image?`<img class="learn-image" src="${escape(intro.image)}" alt="${escape(intro.title)}">`:''}
      ${lines.map(line=>`<p class="learn-copy">${escape(line)}</p>`).join('')}
      ${sections.map(section=>`<section><h2 class="subheading">${escape(section.title)}</h2>
        ${section.lines.map(line=>`<p class="learn-copy">${escape(line)}</p>`).join('')}
      </section>`).join('')}
      ${state.read?'<p role="status">Olvasottnak jelölve.</p><button type="button" class="btn btn-outline-forest" data-unread>Megjelölés olvasatlanként</button>':'<button type="button" class="btn btn-start" data-read>Elolvastam</button>'}
      <div class="learn-tabs" role="group" aria-label="Lapozás a leckék között">
        <button type="button" class="btn btn-outline-forest" data-start="${escape(previous?.id)}" ${previous?'':'disabled'}>← Előző lecke</button>
        <button type="button" class="btn btn-outline-forest" data-start="${escape(next?.id)}" ${next?'':'disabled'}>Következő lecke →</button>
      </div>`;
    root.querySelector('h1')?.focus({preventScroll:true});
  }
  root.addEventListener('input',event=>{if(event.target.id==='lessonSearch'){lessonSearch=event.target.value;updateList();}});
  root.addEventListener('change',event=>{
    if(event.target.id==='lessonCategory'){plantGroup=event.target.value;updateList();}
  });
  root.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-resume'))resume();
    else if(b.dataset.start)start(b.dataset.start);
    else if(b.dataset.group){group=b.dataset.group;render();}
    else if(b.hasAttribute('data-catalog'))openLibrary();
    else if(b.hasAttribute('data-read'))markFinished(data.current);
    else if(b.hasAttribute('data-unread')&&data.current){
      delete data.records[data.current.id];
      data.current.read=false;
      save();render();
    }
  });
  return {setUser,render,start,resume,resumeTitle,openLibrary,storageKey};
}

import { mountLearning } from './learning.js?v=1.4.22';
import { practiceTaskFor } from './lessons.js?v=1.4.22';
import { PLANTS, CATALOG_PLANTS, browsePlants, PLANT_GROUPS, observePlantScroll } from './plants.js?v=1.4.22';
import { TASK_KINDS, taskFor, taskAnswer, checkTask, usableTask, hasTextAnswer } from './tasks.js?v=1.4.22';
import { mountMatching } from './matching.js?v=1.4.22';
import { REWARDS, MAX_ATTEMPTS, normalizeAnswer, shuffle, formatMoney, levelFor, rewardAt } from './domain.js';
import { LOGIN_NAMES, hasSession, sessionVersion, loginReady, login, logout, rpc } from './api.js?v=1.4.22';
let learning;
const views=['start','learn','tasks','home','cards','progress','office','more','results'];
const taskLabels={recognition:'Növényfelismerés',gap:'Mondatkiegészítés',matching:'Összehúzós párosítás'};
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plantsById=new Map(CATALOG_PLANTS.map(plant=>[plant.id,plant]));
const plantFor=id=>plantsById.get(id);
const isGuided=candidate=>candidate?.guided!==false;
const inLearningRound=candidate=>candidate?.learningRound===learning.taskKey(isGuided(candidate));
const STORAGE='tanulo-practice-v1', ROUND_STORAGE='tanulo-round-v1', ROUNDS_STORAGE='tanulo-rounds-v2';
let selectedKind='recognition',savedRounds={};
const roundSlot=(mode,userId,kind)=>[mode,mode==='paid'?userId:'local',kind].join(':');
function validRound(r){return r&&['practice','paid'].includes(r.mode)&&Array.isArray(r.results)&&r.results.length<=5&&Array.isArray(r.queue)&&r.queue.every(id=>plantFor(id))&&(!r.current||plantFor(r.current.card_id));}
function discardPaidRounds(){for(const key of Object.keys(savedRounds))if(savedRounds[key].mode==='paid')delete savedRounds[key];}
let practice={correct:0,rewards:0,progress:{},history:[],sound:true};
let installedThisVisit=false,installingApp=false,refreshingApp=false;
let round=null, official=null, officeData=null, busy=false, audio=null, audioReady=false, installPrompt=null, swRegistration=null, activeView='home', toastTimer, reloadOnControllerChange=false, loginAvailability=null, loginAvailabilityRequest=0;
function readSaved() {
  try {
    const p=JSON.parse(localStorage.getItem(STORAGE)||'null');
    if(p && Number.isInteger(p.correct)&&p.correct>=0&&Number.isInteger(p.rewards)&&p.rewards>=0) practice={...practice,...p,progress:p.progress&&typeof p.progress==='object'?p.progress:{},history:Array.isArray(p.history)?p.history.slice(0,40):[]};
    const stored=JSON.parse(localStorage.getItem(ROUNDS_STORAGE)||'null');
    if(stored&&TASK_KINDS.includes(stored.selectedKind)&&stored.rounds&&typeof stored.rounds==='object'){
      selectedKind=stored.selectedKind;
      for(const [key,value] of Object.entries(stored.rounds))if(validRound(value)&&TASK_KINDS.includes(value.kind)&&key===roundSlot(value.mode,value.userId,value.kind))savedRounds[key]=value;
      if(validRound(savedRounds[stored.currentSlot]))round=savedRounds[stored.currentSlot];
    }else{
      const r=JSON.parse(localStorage.getItem(ROUND_STORAGE)||'null');
      if(validRound(r)){selectedKind=usableTask(r.current?.task)?r.current.task.kind:'recognition';r.kind=selectedKind;round=r;}
    }
  } catch { toast('A mentett gyakorlás nem olvasható. Új kört indíthatsz.'); }
}
function refreshPracticeTasks(){
  for(const r of new Set([...Object.values(savedRounds),round].filter(Boolean))){
    if(r.mode!=='practice'||!r.current||r.current.closed||r.contentVersion==='plant-focused-v1')continue;
    if(/^1\.[34]\.\d+$/.test(r.contentVersion||'')){r.contentVersion='plant-focused-v1';continue;}
    r.current.task=taskFor(r.current.card_id,r.kind||selectedKind);delete r.current.draft;delete r.current.matches;delete r.current.optionOrder;r.contentVersion='plant-focused-v1';
  }
}
function persist() {
  try {
    localStorage.setItem(STORAGE,JSON.stringify(practice));
    if(round){round.kind=selectedKind;savedRounds[roundSlot(round.mode,round.userId,selectedKind)]=round;localStorage.setItem(ROUND_STORAGE,JSON.stringify(round));}
    else localStorage.removeItem(ROUND_STORAGE);
    localStorage.setItem(ROUNDS_STORAGE,JSON.stringify({selectedKind,currentSlot:round?roundSlot(round.mode,round.userId,selectedKind):null,rounds:savedRounds}));
  }catch{toast('A böngésző nem tudja menteni a gyakorlást. A céges eredményeket továbbra is a szerver őrzi.');}
}
async function chooseTask(kind){
  if(busy||!TASK_KINDS.includes(kind))return;
  const guided=Boolean(round?.current)&&isGuided(round);
  persist();selectedKind=kind;
  const mode=official&&navigator.onLine?'paid':'practice';
  const saved=savedRounds[roundSlot(mode,official?.profile.id,kind)];
  round=inLearningRound(saved)?saved:null;
  persist();renderHome();
  if(round?.current){
    if(mode==='paid'&&!round.current.closed&&!round.current.pending){
      setBusy(true);
      try{const data=await rpc('begin_mixed',{kind});if(data.challenge){round.current=round.current.id===data.challenge.id?{...round.current,...data.challenge}:{...data.challenge};persist();}}
      catch(err){toast(err.message);}finally{setBusy(false);}
    }
    renderQuestion();navigate('home');
  }else await startRound(guided);
}
function toast(message) { clearTimeout(toastTimer); $('toast').textContent=message; $('toast').hidden=false; toastTimer=setTimeout(()=>$('toast').hidden=true,6500); }
function showFeedback(message,wrong=false) { $('feedback').innerHTML=message; $('feedback').classList.toggle('wrong',wrong); $('feedback').hidden=false; }
function setBusy(value) {
  busy=value;
  for(const id of ['anotherRound','submitAnswer','nextButton','loginSubmit','adminSubmit','retryNetworkButton','sessionAction','cardsStartButton','taskRetry']) $(id).disabled=value;
  $('loginSubmit').disabled=value||loginAvailability===false||loginAvailability==='checking';
  document.querySelectorAll('[data-task-kind]').forEach(button=>button.disabled=value);
  document.querySelectorAll('#matchingTask button').forEach(button=>button.disabled=value||Boolean(round?.current?.pending));
}
function showView(view) {
  if(view==='play')view='home';
  if(view==='office'&&official?.profile?.role!=='office'){navigate('start');return;}
  if(view==='results'&&(!inLearningRound(round)||!round?.results?.length))view='start';
  if(view==='home'&&!inLearningRound(round))round=null;
  const currentTab=['home','results'].includes(view)?'tasks':['cards','progress','office'].includes(view)?'more':view;
  activeView=view;
  if(view==='home')renderHome();
  document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==view);
  document.querySelectorAll('.bottom-nav a').forEach(a=>{ const active=a.dataset.view===currentTab; a.classList.toggle('active',active); if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current'); });
  if(view==='start')renderStart();
  if(view==='learn'){learning.setUser(official?.profile.id);learning.render();} if(view==='cards') renderCards(); if(view==='progress') renderProgress(); if(view==='office') loadOffice(); if(view==='home'){if(round?.current)renderQuestion();else startRound();} if(view==='results') renderResults();
  window.scrollTo({top:0,behavior:'instant'});
}
function resumableTask(){
  const mode=official&&navigator.onLine?'paid':'practice';
  return [round,...Object.values(savedRounds).reverse()]
    .find(candidate=>candidate?.current&&candidate.mode===mode&&inLearningRound(candidate));
}
function renderStart(){
  const lesson=learning.resumeTitle();
  const task=resumableTask();
  $('continuePanel').hidden=!lesson&&!task;
  $('resumeLesson').hidden=!lesson;
  $('resumeTask').hidden=!task;
  $('resumeLessonTitle').textContent=lesson||'';
  $('resumeTaskTitle').textContent=task?taskLabels[task.kind]:'';
}
function navigate(view) { if(location.hash===`#${view}`)showView(view); else location.hash=view; }
function currentTotals() { return official?{correct:official.correct||0,rewards:official.balance||0}:practice; }
function renderHome() {
  learning?.setUser(official?.profile.id);
  document.querySelectorAll('[data-task-kind]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.taskKind===selectedKind)));
  $('cardCount').textContent=CATALOG_PLANTS.length+' TANULÓKÁRTYA';
  $('sessionAction').textContent=hasSession()?'Kilépés':'Belépés';
  $('sessionLabel').textContent=official?official.profile.name+' · '+formatMoney(official.balance)+' elszámolásra vár':hasSession()?'Belépés ellenőrzése…':'Szabad gyakorlás';
  $('logoutButton').hidden=!hasSession();$('officeNav').hidden=official?.profile.role!=='office';
  if(activeView==='start')renderStart();
  $('soundButton').setAttribute('aria-pressed',String(practice.sound));$('soundButton').querySelector('span').textContent=practice.sound?'Hang be':'Hang ki';
}
function careHTML(p) { if(p.facts)return `${p.description.map(line=>`<p>${esc(line)}</p>`).join('')}<dl class="plant-facts">${p.facts.map(f=>`<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>`; return `<dl class="plant-facts"><div><dt>Fényigény</dt><dd>${esc(p.light)}</dd></div><div><dt>Vízigény</dt><dd>${esc(p.water)}</dd></div><div><dt>Várható méret</dt><dd>${esc(p.size)}</dd></div><div><dt>Virágzás</dt><dd>${esc(p.bloom)}</dd></div></dl><h3>Kertfenntartási teendő</h3><p>${esc(p.care)}</p><h3>Mire figyelj?</h3><p>${esc(p.health)}</p><p class="knowledge-quote">${esc(p.clue)}</p>`; }
let stopCardsScroll=()=>{};
function renderCards() {
  stopCardsScroll();
  const term=normalizeAnswer($('plantSearch').value);
  const category=$('plantCategory').value;
  const filtered=browsePlants(category).filter(({plant:p})=>normalizeAnswer(p.name+p.latin+p.aliases.join('')).includes(term));
  const grid=$('plantGrid'),sentinel=$('cardScroll');
  grid.replaceChildren();
  $('noPlants').hidden=filtered.length>0;
  let shown=0;
  function append(limit=48){
    const cards=filtered.slice(shown,shown+limit).map(({plant:p,section},offset)=>{
      const index=shown+offset;
      const heading=!category&&(index===0||section!==filtered[index-1].section)?`<h2 class="plant-section-title">${esc(section)}</h2>`:'';
      return `${heading}<button class="plant-tile" type="button" data-plant="${p.id}" aria-label="${esc(p.name)} tanulókártyája">${p.image?`<img src="${esc(p.thumbnail||p.image)}" width="300" height="375" alt="${esc(p.name)}" loading="lazy">`:''}<span class="tile-category">${esc(p.category)}</span><h2>${esc(p.name)}</h2><p class="latin-name">${esc(p.latin)}</p><span class="tile-cta">Kártya megnyitása ↗</span></button>`;
    }).join('');
    grid.insertAdjacentHTML('beforeend',cards);
    shown=Math.min(shown+limit,filtered.length);
    sentinel.hidden=shown>=filtered.length;
    if(sentinel.hidden)stopCardsScroll();
  }
  append();
  if(!sentinel.hidden)stopCardsScroll=observePlantScroll(sentinel,append);
}
function openPlant(id) {
  const p=CATALOG_PLANTS.find(plant=>plant.id===id); if(!p)return;
  const study=()=>{$('cardDialog').close();navigate('learn');learning.start(`plant-${p.id}`);};
  if(!p.image){
    $('cardDialogContent').innerHTML=`<div class="plant-detail-copy"><span class="tile-category">${esc(p.category)}</span><h2>${esc(p.name)}</h2><p class="latin-name">${esc(p.latin)}</p>${careHTML(p)}<button id="cardStartButton" class="btn btn-start" type="button">Megtanulom →</button></div>`;
    $('cardStartButton').addEventListener('click',study);
    $('cardDialog').showModal();
    return;
  }
  $('cardDialogContent').innerHTML=`<div id="plantFront"><div class="question-photo-wrap"><img class="plant-detail-image" src="${esc(p.thumbnail||p.image)}" alt="${esc(p.name)}"><button id="cardZoomButton" class="zoom-button" type="button" aria-haspopup="dialog" aria-controls="zoomDialog">Kép nagyítása</button></div><div class="plant-detail-copy"><span class="tile-category">${esc(p.category)}</span><h2>${esc(p.name)}</h2><p class="latin-name">${esc(p.latin)}</p>${p.id==='ng-68d8f90fdeb987a1' && p.image==='assets/catalog/ng-68d8f90fdeb987a1-zoom.webp' ? '<p class="small-note">Fotó: David J. Stang · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a> · átméretezve</p>' : ''}</div></div><div id="plantBack" class="plant-detail-copy" hidden><p class="eyebrow">A KÁRTYA HÁTOLDALA</p><h2>${esc(p.name)}</h2><p class="latin-name">${esc(p.latin)}</p>${careHTML(p)}</div><div class="plant-card-actions"><button id="flipCard" class="btn btn-outline-forest w-100" type="button" aria-pressed="false" aria-controls="plantFront plantBack">Megfordítás: gondozási tudnivalók ↻</button><button id="cardStartButton" class="btn btn-start" type="button">Megtanulom →</button></div>`;
  $('cardDialog').showModal();
  $('cardZoomButton').addEventListener('click',()=>{
    $('zoomImage').src=p.image;
    $('zoomImage').alt=p.name;
    $('zoomDialog').showModal();
  });
  $('flipCard').addEventListener('click',()=>{ const back=$('plantBack'),showBack=back.hidden;back.hidden=!showBack;$('plantFront').hidden=showBack;$('flipCard').setAttribute('aria-pressed',String(showBack));$('flipCard').textContent=showBack?'Vissza a növény képéhez ↻':'Megfordítás: gondozási tudnivalók ↻';$('cardDialog').scrollTop=0; });
  $('cardStartButton').addEventListener('click',study);
}
async function unlockAudio() {
  if(!practice.sound)return;
  try { const Context=window.AudioContext||window.webkitAudioContext; if(!Context)return; if(!audio)audio=new Context(); if(audio.state==='suspended')await audio.resume(); audioReady=audio.state==='running'; } catch { audioReady=false; }
}
function playSuccess() {
  if(!practice.sound||!audioReady||!audio)return;
  try { [523.25,659.25,783.99].forEach((frequency,i)=>{ const osc=audio.createOscillator(),gain=audio.createGain(); const start=audio.currentTime+i*.095; osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(.12,start+.015);gain.gain.exponentialRampToValueAtTime(.001,start+.27);osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+.29); }); } catch { /* A vizuális sikerjelzés hangtól függetlenül működik. */ }
}
function celebrate() { if(matchMedia('(prefers-reduced-motion: reduce)').matches)return; $('celebration').innerHTML=Array.from({length:24},(_,i)=>`<i style="--x:${(i%2?-1:1)*(40+Math.random()*220)}px;--y:${Math.random()*280-100}px;--r:${Math.random()*700}deg;animation-delay:${Math.random()*.1}s"></i>`).join(''); setTimeout(()=>$('celebration').replaceChildren(),1400); }
function currentTask() {
  const q=round?.current;
  return usableTask(q?.task)?q.task:taskFor(q.card_id);
}
async function startRound(guided=false) {
  if(busy)return;
  if(inLearningRound(round)&&round?.current){navigate('home');return;}
  setBusy(true);$('taskError').hidden=true;$('taskLoading').hidden=false;$('taskBody').hidden=true;
  const version=sessionVersion();
  try {
    guided=guided&&learning.readyForReview();
    const eligibleIds=guided?learning.plantIds():CATALOG_PLANTS.map(plant=>plant.id);
    const next={kind:selectedKind,mode:official&&navigator.onLine?'paid':'practice',userId:official?.profile.id||null,
      guided,learningRound:learning.taskKey(guided),results:[],money:0,streak:0,best:0,
      queue:shuffle(eligibleIds).slice(0,5),current:null};
    if(hasSession()&&!official)throw new Error('A belépés ellenőrzése még nem sikerült. Próbáld újra internetkapcsolattal, vagy lépj ki a szabad gyakorláshoz.');
    if(next.mode==='paid'){
      const data=await rpc('begin_mixed',{kind:selectedKind});
      if(version!==sessionVersion())return;
      if(data.challenge)next.current={...data.challenge};else{next.mode='practice';toast('Mára nincs több jutalmazható növény. Most kifizetés nélkül gyakorolhatsz.');}
    }
    round=next;if(!round.current)practiceQuestion();persist();renderQuestion();
    if(activeView!=='home')navigate('home');
  }catch(err){$('taskErrorMessage').textContent=err.message;$('taskError').hidden=false;}
  finally{setBusy(false);$('taskLoading').hidden=true;renderHome();}
}
function practiceQuestion() {
  const id=round.queue.shift();if(!id)return;
  round.contentVersion='plant-focused-v1';
  const candidates=isGuided(round)?learning.plantIds():[id,...round.queue,...round.results.map(result=>result.card_id)];
  round.current={id:crypto.randomUUID(),card_id:id,task:practiceTaskFor(plantFor(id),selectedKind,candidates.map(plantFor)),attempts:0,closed:false,correct:false,amount:rewardAt(practice.progress[id]?.rounds||0)};
}
function renderQuestion() {
  const q=round?.current,p=plantFor(q?.card_id);if(!p)return;
  const task=currentTask(),matching=task.kind==='matching',recognition=task.kind==='recognition';
  $('taskBody').hidden=false;$('taskLoading').hidden=true;$('taskError').hidden=true;
  $('playMode').textContent=round.mode==='paid'?'Céges jutalmazás':'Gyakorlás · kifizetés nélkül';
  $('rewardLabel').textContent=round.mode==='paid'?'Helyes megoldásért':'Gyakorlójutalom';
  $('roundCount').textContent=Math.min(round.results.length+(q.closed?0:1),5)+' / 5 feladat';
  $('roundMoney').textContent=formatMoney(round.money);
  $('streakLabel').textContent=round.streak>1?round.streak+' helyes egymás után!':'Minden helyes válasz számít.';
  $('roundProgress').style.width=round.results.length*20+'%';document.querySelector('.round-track').setAttribute('aria-valuenow',round.results.length);
  $('questionReward').textContent='+'+formatMoney(q.amount);
  const showPhoto=recognition&&Boolean(p.image)&&!p.illustration;
  $('taskBody').classList.toggle('text-task',!showPhoto);
  $('questionPhotoWrap').hidden=!showPhoto;
  if(showPhoto)$('questionPhoto').src=p.image;
  $('questionLatin').textContent=showPhoto?p.latin:task.kind==='gap'?p.name:'';
  $('questionLatin').hidden=!$('questionLatin').textContent;
  $('taskTypeLabel').textContent=recognition?'NÖVÉNYFELISMERÉS':matching?'PÁROSÍTÁS':'MONDATKIEGÉSZÍTÉS';
  $('playTitle').textContent=recognition?task.prompt:matching?task.prompt:'Egészítsd ki!';
  $('gapSentence').hidden=task.kind!=='gap';
  if(task.kind==='gap')$('gapSentence').innerHTML=task.prompt.split('___').map(esc).join('<span class="gap-blank" aria-label="hiányzó szó">?</span>');
  $('textAnswer').hidden=matching;$('matchingTask').hidden=!matching;
  $('answerInput').required=!matching;$('answerLabel').textContent=recognition?'A növény magyar neve':'A hiányzó szó';
  $('answerInput').readOnly=Boolean(q.pending);$('answerInput').value=matching?'':q.pending?.answer||q.draft||'';
  $('attemptDots').innerHTML=Array.from({length:MAX_ATTEMPTS},(_,i)=>'<span class="'+(i<q.attempts?'used':'')+'"></span>').join('');
  $('attemptText').textContent=q.closed?'Feladat lezárva':q.attempts?'Még '+(MAX_ATTEMPTS-q.attempts)+' próbálkozásod maradt.':'Első válasz + 3 újrapróbálkozás';
  $('answerForm').hidden=q.closed;$('feedback').hidden=true;$('nextButton').hidden=!q.closed;$('answerDetails').hidden=!q.closed;$('answerDetails').open=false;
  $('retryNetworkButton').hidden=!q.pending;$('submitAnswer').disabled=busy||Boolean(q.pending);
  if(matching)mountMatching($('matchingTask'),task,q,{disabled:busy||Boolean(q.pending)||q.closed,onChange:persist});
  if(q.closed){
    const solution=q.solution||task.solution||p.name;
    showFeedback(q.canceled?'<strong>Ez a feladat vissza lett vonva.</strong>Indíts új feladatot.':q.correct?'<strong>Helyes! +'+formatMoney(q.awarded||0)+'</strong>'+(round.streak>=3?'Szép sorozat! ':'')+(round.mode==='paid'?'A jutalmad jóváírva.':'Gyakorlójutalom · kifizetés nélkül.'):'<strong>Most tanultál valami újat.</strong>'+esc(solution).replace(/\n/g,'<br>'),!q.correct);
    $('solutionDetails').innerHTML='<p>'+esc(solution).replace(/\n/g,'<br>')+'</p><p>'+esc(p.care)+'</p>';
    $('nextButton').textContent=round.results.length>=5?'Kör eredménye →':'Következő feladat →';
  }else if(q.pending)showFeedback('A beküldés eredményét még ellenőrizni kell. Nyomd meg a „Beküldés ellenőrzése” gombot.');
  else if(q.attempts)showFeedback('<strong>Még nem ez az.</strong>Próbáld újra! A korábbi jutalmadból nem veszítettél.',true);
}
function recordClosed(correct,amount) {
  const q=round.current; if(round.results.some(r=>r.id===q.id))return;
  q.closed=true;q.correct=correct;q.awarded=amount;
  round.results.push({id:q.id,card_id:q.card_id,correct,amount}); round.money+=amount; round.streak=correct?round.streak+1:0;round.best=Math.max(round.best,round.streak);
  if(round.mode==='practice') {
    const state=practice.progress[q.card_id]||{rounds:0,correct:0};state.rounds++;state.correct+=correct?1:0;practice.progress[q.card_id]=state;
    practice.correct+=correct?1:0;practice.rewards+=amount;
    practice.history.unshift({card_id:q.card_id,amount,created_at:new Date().toISOString(),kind:'practice'});practice.history=practice.history.slice(0,40);
  }
  persist();renderHome();
  if(correct){playSuccess();celebrate(); if(navigator.vibrate&&practice.sound)navigator.vibrate([35,35,65]);}
}
async function submitAnswer(event) {
  event?.preventDefault(); if(busy||!inLearningRound(round)||!round?.current||round.current.closed)return;
  await unlockAudio();const q=round.current;
  const task=currentTask();
  const answer=q.pending?.answer||taskAnswer(task,task.kind==='matching'?q.matches:$('answerInput').value);
  if(!hasTextAnswer(answer)){toast(task.kind==='matching'?'Előbb válaszd ki mindhárom párt.':'Írd be a válaszodat.');return;}
  setBusy(true);
  try {
    let result;
    if(round.mode==='paid') {
      if(!q.pending)q.pending={request_id:crypto.randomUUID(),challenge_id:q.id,answer};
      persist();result=await rpc('answer',q.pending);q.pending=null;q.draft='';q.attempts=result.attempts;q.solution=result.solution;q.canceled=result.canceled;
      if(result.closed)recordClosed(result.correct,result.awarded||0);
      if(result.state)official=result.state;
    } else { q.draft='';q.attempts++;const correct=checkTask(task,answer);result={closed:correct||q.attempts>=MAX_ATTEMPTS,correct};if(result.closed)recordClosed(correct,correct?q.amount:0); }
    persist();renderQuestion();renderHome();
    if(!result.closed){(task.kind==='matching'?$('matchingTask').querySelector('button'):$('answerInput')).focus({preventScroll:true});}
    else $('nextButton').focus({preventScroll:true});
  } catch(err){toast(err.message);renderQuestion();}finally{setBusy(false);$('submitAnswer').disabled=Boolean(q.pending);}
}
async function nextQuestion() {
  if(busy||!inLearningRound(round)||!round?.current?.closed)return;
  if(round.results.length>=5){finishTaskRound();return;}
  setBusy(true);
  try {
    if(round.mode==='paid') { const data=await rpc('begin_mixed',{kind:selectedKind}); if(!data.challenge){finishTaskRound();return;}round.current={...data.challenge}; }
    else practiceQuestion();
    persist();renderQuestion(); window.scrollTo({top:0,behavior:'instant'});
  }catch(err){toast(err.message);}finally{setBusy(false);}
}
function finishTaskRound(){
  round.current=null;if(isGuided(round))learning.finishTasks();persist();navigate('results');
}
function renderResults() {
  $('anotherRound').textContent=isGuided(round)?'Következő tanulási kör →':'Új feladatkör →';
  const correct=round.results.filter(r=>r.correct).length;
  $('resultSummary').textContent=`${round.results.length} feladatból ${correct} helyes válasz${round.best>=3?` · Legjobb sorozat: ${round.best}`:''}.`;
  $('resultMoney').textContent=`+${formatMoney(round.money)}`;
  $('resultMoneyCaption').textContent=round.mode==='paid'?'Megszerezted. A céges jutalmad a nyilvántartásba került.':'Gyakorlójutalom. Céges jutalmakért jelentkezz be.';
  $('resultPlants').innerHTML=round.results.map(r=>{
    const plant=plantFor(r.card_id);
    const thumbnail=plant.image?`<img src="${esc(plant.thumbnail||plant.image)}" alt="${esc(plant.name)}">`:`<small class="p-2">${esc(plant.name)}</small>`;
    return `<div class="result-plant ${r.correct?'':'missed'}">${thumbnail}<span aria-label="${r.correct?'helyes':'hibás'}">${r.correct?'✓':'↻'}</span></div>`;
  }).join('');
}
function renderProgress() {
  const t=currentTotals(),level=levelFor(t.correct);
  $('progressCaption').textContent=official?`${official.profile.name} · A céges eredményeidet a központi nyilvántartás őrzi.`:'A szabad gyakorlás eredménye ezen a készüléken marad meg.';
  $('progressStats').innerHTML=`<div class="col-6 col-md-4 stat-cell"><strong>${t.correct}</strong><span>helyes válasz</span></div><div class="col-6 col-md-4 stat-cell"><strong class="gold">${formatMoney(t.rewards)}</strong><span>${official?'elszámolásra vár':'gyakorlójutalom'}</span></div><div class="col-12 col-md-4 stat-cell"><strong>${official?formatMoney(official.paid||0):String(PLANTS.length)}</strong><span>${official?'kifizetésként rögzítve':'tanulható növény'}</span></div>`;
  $('levelPanel').innerHTML=`<p>JELENLEGI SZINTED</p><h2>${level.name}</h2><p>${Math.max(0,level.next-t.correct)} helyes válasz a következő mérföldkőig.</p><div class="level-track"><span style="width:${Math.min(100,t.correct/level.next*100)}%"></span></div>`;
  $('progressList').innerHTML=PLANTS.map(p=>{const s=(official?official.progress?.find(x=>x.card_id===p.id):practice.progress[p.id])||{};const completed=official?s.completed||0:s.rounds||0;return `<div class="progress-row"><img src="${p.image}" alt="" loading="lazy"><div><b>${esc(p.name)}</b><small>${esc(p.latin)}</small></div><strong>${official?`${completed}/10 alkalom`:`${completed} gyakorlás`}</strong></div>`;}).join('');
  $('rewardSchedule').innerHTML=(official?.rewards||REWARDS).map((n,i)=>`<div><small>${i+1}. alkalom</small><b>${formatMoney(n)}</b></div>`).join('');
  const history=official?.history||practice.history;
  $('historyList').innerHTML=history.length?history.map(row=>{const title=row.kind==='payout'?'Kifizetés':row.kind==='adjust'?'Irodai korrekció':plantFor(row.card_id)?.name||'Jutalom';return `<div class="history-row"><div>${esc(title)}<small>${dateLabel(row.created_at)}${row.note?` · ${esc(row.note)}`:''}</small></div><strong>${row.amount>0?'+':''}${formatMoney(row.amount)}</strong></div>`;}).join(''):'<p class="empty-state">Az első felismeréssel indul a történeted. Kezdj egy rövid kört!</p>';
}
function dateLabel(value){const date=new Date(value);return Number.isNaN(date.getTime())?'':new Intl.DateTimeFormat('hu-HU',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Budapest'}).format(date);}
async function syncState(announce=false) {
  if(!hasSession()){if(announce)toast('A gyakorlási eredmények ezen a készüléken naprakészek.');renderProgress();return;}
  const version=sessionVersion();
  try {
    const data=await rpc('state');
    if(version!==sessionVersion()||!hasSession())return;
    official=data;renderHome();
    if(activeView==='progress')renderProgress();
    if(announce)toast('Az eredményeid naprakészek.');
  } catch(err) {
    if(version!==sessionVersion()&&hasSession())return;
    if(!hasSession()){official=null;renderHome();}
    if(announce)toast(err.message);
    $('connection').textContent=err.message;$('connection').hidden=false;
  }
}
async function updateLoginAvailability() {
  const requestId=++loginAvailabilityRequest;
  $('loginError').hidden=true;
  const name=$('loginName').value;
  loginAvailability=name?'checking':null;
  $('loginPin').disabled=false;
  $('loginAvailability').textContent=name?'Hozzáférés ellenőrzése…':'Válaszd ki a neved a hozzáférés ellenőrzéséhez.';
  $('loginSubmit').disabled=busy||Boolean(name);
  if(!name)return;
  try {
    const ready=await loginReady(name);
    if(requestId!==loginAvailabilityRequest)return;
    loginAvailability=ready;
    $('loginAvailability').textContent=ready?'Saját Tanuló-fiók. Add meg a hozzá tartozó PIN-edet.':'Ehhez a névhez még nincs beállítva Tanuló-PIN. A hozzáférést az iroda aktiválja.';
    $('loginPin').disabled=!ready;
    if(!ready)$('loginPin').value='';
    $('loginSubmit').disabled=busy||!ready;
  } catch(err) {
    if(requestId!==loginAvailabilityRequest)return;
    loginAvailability=null;
    $('loginAvailability').textContent=err.message;
    $('loginSubmit').disabled=busy;
  }
}
function signOut() {
  if(busy){toast('Várd meg a folyamatban lévő művelet végét.');return;}
  const revocation=logout();
  const version=sessionVersion();
  official=null;officeData=null;
  $('officeMembers').replaceChildren();$('progressStats').replaceChildren();$('historyList').replaceChildren();
  discardPaidRounds();
  if(round?.mode==='paid'){round=null;persist();}
  renderHome();navigate('start');
  toast('Kiléptél ezen az eszközön.');
  revocation.then(result=>{if(!result.revoked&&version===sessionVersion())toast('Kiléptél ezen az eszközön. A szerverkapcsolat most nem érhető el.');});
}
async function loadOffice(){
  if(official?.profile.role!=='office')return;
  try{officeData=await rpc('office');officeData.members.sort((a,b)=>a.name.localeCompare(b.name,'hu'));$('officeMembers').innerHTML=officeData.members.map(m=>`<div class="office-member"><div><h2>${esc(m.name)}</h2><small>${m.correct} helyes · ${formatMoney(m.paid)} kifizetve</small><strong>${formatMoney(m.balance)} elszámolásra vár</strong>${m.custom_rewards?'<small>Egyedi jutalomsorrend</small>':''}</div><button class="btn btn-outline-forest" data-member="${m.id}" type="button">Kezelés →</button></div>`).join('');$('scheduleInputs').innerHTML=officeData.rewards.map((n,i)=>`<label>${i+1}. alkalom (Ft)<input name="reward${i}" class="form-control" type="number" min="0" max="10000" step="1" value="${n}" required></label>`).join('');}
  catch(err){$('officeMembers').textContent=err.message;}
}
function adminActionChanged(){const action=$('adminAction').value;$('adminAmountWrap').hidden=['reset','override'].includes(action);$('adminAmount').required=!['reset','override'].includes(action);$('adminAmount').min=action==='adjust'?'-1000000':'1';$('adminRewardsWrap').hidden=action!=='override';}
function openMember(id){const member=officeData?.members.find(m=>m.id===id);if(!member)return;$('adminUser').value=id;$('adminTitle').textContent=`${member.name} – elszámolás`;$('adminForm').reset();$('adminUser').value=id;$('adminAmount').value=member.balance>0?member.balance:'';$('adminRewards').value=(member.custom_rewards||[]).join(', ');$('adminError').hidden=true;adminActionChanged();$('adminDialog').showModal();}
async function adminSubmit(event){event.preventDefault();if(busy)return;const action=$('adminAction').value;const amount=Number($('adminAmount').value);const note=$('adminNote').value.trim();if(note.length<5){toast('Írj legalább öt karakteres indoklást.');return;}const rewards=$('adminRewards').value.trim()?$('adminRewards').value.split(',').map(v=>Number(v.trim())):null;if(action==='override'&&rewards&&(!validRewards(rewards))){toast('Pontosan tíz egész összeget adj meg, 0 és 10 000 Ft között.');return;}if(action==='reset'&&!confirm('Új jutalmazási ciklus indul ennél a dolgozónál. A korábbi elszámolás megmarad. Folytatod?'))return;
  const requestKey=JSON.stringify([action,$('adminUser').value,amount,note,rewards]);if(adminSubmit.lastKey!==requestKey){adminSubmit.lastKey=requestKey;adminSubmit.requestId=crypto.randomUUID();}setBusy(true);try{await rpc('admin',{action,user_id:$('adminUser').value,amount,note,rewards,request_id:adminSubmit.requestId});$('adminDialog').close();adminSubmit.lastKey=null;await loadOffice();await syncState();toast('Az irodai művelet rögzítve.');}catch(err){$('adminError').textContent=err.message;$('adminError').hidden=false;}finally{setBusy(false);}}
function validRewards(list){return list.length===10&&list.every(n=>Number.isInteger(n)&&n>=0&&n<=10000);}
function csvCell(v){let s=String(v??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`;}
function exportOffice(){if(!officeData)return;const rows=[['Név','Helyes válasz','Megszerezve (Ft)','Kifizetve (Ft)','Egyenleg (Ft)'],...officeData.members.map(m=>[m.name,m.correct,m.earned,m.paid,m.balance])];const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='tanulo-elszamolas.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function installationDetails(){
  const ua=navigator.userAgent||'',ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios)return {steps:'Ezen a készüléken a böngésző nem enged közvetlen telepítést. A Tanulót a Megosztás → Főképernyőhöz adás művelettel telepítheted.',location:'A telepített alkalmazás a saját kék T ikonjával indítható.'};
  return {steps:'A böngésző most nem teszi elérhetővé a telepítőt. Nem történt telepítés.',location:'A Tanulót közben továbbra is használhatod. A telepítés nem külön ikon vagy fájl letöltése.'};
}
function updateInstallUI(){
  const installed=installedThisVisit||navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const details=installationDetails();
  $('installDescription').textContent=installed?'A Tanuló már önálló alkalmazásként fut.':'Telepítsd a Tanulót, hogy a saját ikonjával, külön alkalmazásként indíthasd.';
  $('installButton').hidden=installed||(!installPrompt&&typeof navigator.install!=='function');$('installButton').disabled=installingApp;
  $('installInstructions').hidden=installed||Boolean(installPrompt)||typeof navigator.install==='function';$('installInstructions').textContent=details.steps;
  $('installLocation').textContent=details.location;
}
function showInstallHelp(){updateInstallUI();if(!$('toolsDialog').open)$('toolsDialog').showModal();}
async function install(){
  if(installingApp)return;
  if(!installPrompt&&typeof navigator.install!=='function'){showInstallHelp();return;}
  const webInstall=typeof navigator.install==='function';
  const prompt=installPrompt;installPrompt=null;installingApp=true;updateInstallUI();
  try{
    if(webInstall){
      const manifest=new URL('manifest.webmanifest',location.href).href;
      const manifestId=new URL('/tanulo/',manifest).href;
      await navigator.install({manifest,manifestId});
      if($('toolsDialog').open)$('toolsDialog').close();
      toast('A Tanuló alkalmazás telepítése vagy megnyitása megtörtént.');
      return;
    }
    await prompt.prompt();const choice=await prompt.userChoice;
    if(choice.outcome==='accepted'){if($('toolsDialog').open)$('toolsDialog').close();toast('A telepítést jóváhagytad. A böngésző befejezi az alkalmazás telepítését.');}
    else {showInstallHelp();toast('A telepítést megszakítottad. A Tanulót továbbra is használhatod.');}
  }catch(error){
    if(error.name!=='AbortError')console.error('Tanuló telepítés:',error.name,error.message);
    if(error.name==='AbortError')toast('A telepítést megszakítottad, vagy a böngésző nem engedélyezte.');
    else toast('A telepítőablak nem nyílt meg. Nem történt telepítés.');
  }
  finally{installingApp=false;updateInstallUI();}
}
async function refreshApp(){
  if(refreshingApp)return;
  if(busy){toast('A folyamatban lévő művelet után tudsz frissíteni.');return;}
  if(!navigator.onLine){toast('A frissítéshez internetkapcsolat szükséges.');return;}
  persist();refreshingApp=true;let leaving=false;const button=$('refreshButton');button.disabled=true;button.classList.add('is-refreshing');button.setAttribute('aria-busy','true');$('refreshLabel').textContent='Frissítés…';
  try{if(swRegistration){
      await swRegistration.update();
      const installing=swRegistration.installing;
      if(installing && installing.state!=='installed') await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(new Error('A frissítés még tart. Próbáld újra egy kicsit később.')),12000);
        installing.addEventListener('statechange',()=>{
          if(installing.state==='installed'){clearTimeout(timeout);resolve();}
          if(installing.state==='redundant'){clearTimeout(timeout);reject(new Error('A frissítés nem sikerült.'));}
        });
      });
      if(swRegistration.waiting){leaving=true;reloadOnControllerChange=true;swRegistration.waiting.postMessage({type:'SKIP_WAITING'});return;}
    }await syncState();leaving=true;location.reload();}catch{leaving=false;toast('A frissítés most nem sikerült. A mentett eredményeid megmaradtak.');}finally{if(!leaving){refreshingApp=false;button.disabled=false;button.classList.remove('is-refreshing');button.setAttribute('aria-busy','false');$('refreshLabel').textContent='Frissítés';}}
}
function updateConnection(){if(!navigator.onLine){$('connection').hidden=false;$('connection').textContent='Nincs internetkapcsolat. A kártyákat és a szabad gyakorlást továbbra is használhatod.';}else{$('connection').hidden=true;}}
function setupEvents(){
  $('answerInput').addEventListener('input',()=>{if(round?.current&&!round.current.pending){round.current.draft=$('answerInput').value;persist();}});
  document.querySelectorAll('[data-task-kind]').forEach(button=>button.addEventListener('click',()=>chooseTask(button.dataset.taskKind)));
  window.addEventListener('hashchange',()=>{
    const view=location.hash.slice(1);
    if(view==='main')return;
    showView(views.includes(view)||view==='play'?view:'start');
  });
  document.querySelectorAll('[data-lesson-library]').forEach(link=>link.addEventListener('click',()=>learning.openLibrary()));
  $('resumeLesson').addEventListener('click',()=>{learning.resume();navigate('learn');});
  $('resumeTask').addEventListener('click',()=>{const saved=resumableTask();if(saved)chooseTask(saved.kind);});
  document.addEventListener('click',event=>{const opener=event.target.closest('[data-open]');if(opener){if(opener.dataset.open==='toolsDialog')install();else{$(opener.dataset.open).showModal();if(opener.dataset.open==='loginDialog')updateLoginAvailability();}}const closer=event.target.closest('[data-close]');if(closer)closer.closest('dialog').close();const tile=event.target.closest('[data-plant]');if(tile)openPlant(tile.dataset.plant);const member=event.target.closest('[data-member]');if(member)openMember(member.dataset.member);});
  document.querySelectorAll('dialog').forEach(dialog=>dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}}));
  $('taskRetry').addEventListener('click',async()=>{if(hasSession())await syncState();startRound();});$('cardsStartButton').addEventListener('click',()=>navigate('tasks'));$('anotherRound').addEventListener('click',()=>{const guided=isGuided(round);round=null;persist();if(guided){learning.nextRound();navigate('learn');}else startRound();});$('answerForm').addEventListener('submit',submitAnswer);$('retryNetworkButton').addEventListener('click',submitAnswer);$('nextButton').addEventListener('click',nextQuestion);$('plantSearch').addEventListener('input',renderCards);$('soundButton').addEventListener('click',async()=>{practice.sound=!practice.sound;persist();renderHome();if(practice.sound){await unlockAudio();playSuccess();}toast(practice.sound?'Hangjelzés bekapcsolva.':'Hangjelzés kikapcsolva.');});
  for(const category of PLANT_GROUPS){
    $('plantCategory').add(new Option(category,category));
  }
  $('plantCategory').addEventListener('change',renderCards);
  $('zoomButton').addEventListener('click',()=>{$('zoomImage').alt='Nagyított növényfotó';$('zoomImage').src=$('questionPhoto').src;$('zoomDialog').showModal();});
  $('loginName').addEventListener('change',updateLoginAvailability);
  $('loginDialog').addEventListener('close',()=>{$('loginPin').value='';});
  $('loginForm').addEventListener('submit',async event=>{event.preventDefault();if(busy)return;setBusy(true);$('loginSubmit').textContent='Belépés…';$('loginError').hidden=true;try{const data=await login($('loginName').value,$('loginPin').value);official=data;discardPaidRounds();$('loginPin').value='';$('loginDialog').close();if(round?.mode==='practice'){round=null;persist();}if(round?.mode==='paid'&&round.userId!==official.profile.id){round=null;persist();}renderHome();toast(`Szia, ${official.profile.name}! Indulhat a jutalmazott tanulás.`);}catch(err){$('loginError').textContent=err.message;$('loginError').hidden=false;}finally{$('loginSubmit').textContent='Belépek →';setBusy(false);if(activeView==='home'&&!round?.current)startRound();}});
  $('logoutButton').addEventListener('click',signOut);
  $('sessionAction').addEventListener('click',()=>{if(hasSession())signOut();else {$('loginDialog').showModal();updateLoginAvailability();}});
  $('syncButton').addEventListener('click',()=>syncState(true));$('refreshButton').addEventListener('click',refreshApp);$('installButton').addEventListener('click',install);$('adminAction').addEventListener('change',adminActionChanged);$('adminForm').addEventListener('submit',adminSubmit);$('exportButton').addEventListener('click',exportOffice);
  $('scheduleForm').addEventListener('submit',async event=>{event.preventDefault();if(busy)return;const rewards=Array.from({length:10},(_,i)=>Number(event.target.elements[`reward${i}`].value));if(!validRewards(rewards)){toast('Tíz egész összeg szükséges 0 és 10 000 Ft között.');return;}setBusy(true);try{await rpc('schedule',{rewards,request_id:crypto.randomUUID()});await loadOffice();await syncState();toast('Az új jutalomsorrend mentve.');}catch(err){toast(err.message);}finally{setBusy(false);}});
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;updateInstallUI();});window.addEventListener('appinstalled',()=>{installPrompt=null;installedThisVisit=true;updateInstallUI();toast('A Tanuló telepítése sikerült.');});window.addEventListener('online',()=>{updateConnection();syncState();});window.addEventListener('offline',updateConnection);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')persist();});
}
async function init(){
  $('loginName').innerHTML='<option value="">Válaszd ki a neved</option>'+LOGIN_NAMES.map(([slug,name])=>`<option value="${slug}">${name}</option>`).join('');
  learning=mountLearning($('learningContent'),{onSuccess:()=>{unlockAudio().then(playSuccess);},onTasks:()=>startRound(true),onError:toast});
  readSaved();refreshPracticeTasks();
  if(!hasSession()){discardPaidRounds();if(round?.mode==='paid')round=null;persist();}
  setupEvents();renderHome();updateConnection();
  const openingView=location.hash.slice(1);
  const reopened=performance.getEntriesByType('navigation')[0]?.type==='reload';
  const initial=reopened&&['learn','tasks','home','play','results'].includes(openingView)?'start':openingView;
  if(initial!==openingView)history.replaceState(null,'','#start');
  $('taskBody').hidden=true;$('taskLoading').hidden=true;
  if(hasSession()){
    await syncState();
    if(round?.mode==='paid'&&round.userId!==official?.profile.id){round=null;persist();}
    if(round?.mode==='practice'&&official){round=null;persist();}
    if(['home','play'].includes(initial)&&inLearningRound(round)&&round?.mode==='paid'&&round.current&&!round.current.closed&&official){
      try{const data=await rpc('begin_mixed',{kind:selectedKind});if(data.challenge){round.current=round.current.id===data.challenge.id?{...round.current,...data.challenge}:{...data.challenge};persist();}}catch(err){toast(err.message);}
    }
  }
  showView(views.includes(initial)||initial==='play'?initial:'start');
  if('serviceWorker' in navigator){try{swRegistration=await navigator.serviceWorker.register('sw.js',{scope:'./',updateViaCache:'none'});let reloading=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(reloading||!reloadOnControllerChange)return;reloading=true;location.reload();});swRegistration.addEventListener('updatefound',()=>{const worker=swRegistration.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'&&navigator.serviceWorker.controller)toast('Új verzió érhető el. A Frissítés gombbal betöltheted.');});});}catch{toast('Az offline használat most nem kapcsolható be. Internetkapcsolattal továbbra is tanulhatsz.');}}
}
init();

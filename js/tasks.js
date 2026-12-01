import { PLANTS } from './plants.js';
import { isCorrect, normalizeAnswer } from './domain.js';

// Saját magyar feladatok. A források a docs/tananyag-forrasok.md fájlban vannak.
const GAPS = {
  pyracantha:['A tűztövis tövises ágainak metszésekor erős ___ védi a kezed.',['kesztyű','védőkesztyű'],'kesztyű'],
  taxus:['A tiszafa metszési hulladékát gyűjtsd össze, mert a növény több része ___.',['mérgező'],'mérgező'],
  hedera:['A borostyán ___ hajtásait tartsd távol az eresztől és a nyílásoktól.',['kúszó','kapaszkodó'],'kúszó'],
  ligustrum:['A fagyalból nevelt sövény alakját rendszeres ___ tartjuk fenn.',['nyírással','sövénynyírással','metszéssel'],'nyírással'],
  hosta:['Az árnyékliliom levelein látható rágásnyomokat gyakran ___ okozzák.',['csigák','meztelencsigák'],'meztelencsigák'],
  hemerocallis:['A sásliliom elnyílt virágszárait és ___ leveleit távolítsd el.',['elszáradt','száraz','elhalt'],'elszáradt'],
  spiraea:['A kerti gyöngyvesszőt a ___ után alakítsd és ritkítsd.',['virágzás','elvirágzás'],'virágzás'],
  forsythia:['Az aranycserjét közvetlenül ___ után metsszük.',['virágzás','elvirágzás'],'virágzás'],
  lavandula:['A levendula napos helyet és jó ___ talajt szeret.',['vízelvezetésű','vízáteresztő'],'vízelvezetésű'],
  buddleja:['A nyáriorgonát kora ___ metsszük vissza.',['tavasszal'],'tavasszal']
};
const CARE = {
  pyracantha:'Tövises ágak: metszéshez erős kesztyű',
  taxus:'Mérgező részek: a nyesedéket gondosan gyűjtsd össze',
  hedera:'Kúszó hajtásait tartsd távol az eresztől',
  ligustrum:'Sövényként rendszeresen nyírd',
  hosta:'A nagy leveleken keresd a csigák rágásnyomait',
  hemerocallis:'Az elnyílt virágszárakat távolítsd el',
  spiraea:'Virágzás után ritkítsd az íves bokrot',
  forsythia:'A sárga virágok elnyílása után metszd',
  lavandula:'Napos hely, jó vízelvezetésű talaj',
  buddleja:'Kora tavasszal metszd vissza'
};
export const TASK_KINDS = Object.freeze(['recognition','gap','matching']);
export function taskFor(cardId, kind='recognition') {
  const index=PLANTS.findIndex(p=>p.id===cardId),plant=PLANTS[index];
  if(!plant)throw new Error('Ismeretlen növény.');
  if(kind==='gap') {
    const [prompt,answers,solution]=GAPS[cardId];
    return {kind,prompt,answers,solution};
  }
  if(kind==='matching') {
    const plants=[plant,PLANTS[(index+3)%PLANTS.length],PLANTS[(index+6)%PLANTS.length]];
    const pairs=plants.map((p,i)=>({id:['a','b','c'][i],label:p.name}));
    const options=plants.map((p,i)=>({id:['z','x','y'][i],label:CARE[p.id]}));
    return {kind,prompt:'Párosítsd a növényt a teendőjével!',pairs,options,answers:['azbxcy'],solution:plants.map(p=>`${p.name}: ${CARE[p.id]}`).join('\n')};
  }
  return {kind:'recognition',prompt:'Mi a növény magyar neve?',answers:[...plant.aliases],solution:plant.name};
}
export function taskAnswer(task, value) {
  if(task.kind!=='matching')return String(value??'').trim();
  if(!value||typeof value!=='object')return '';
  const picked=task.pairs.map(pair=>value[pair.id]);
  if(picked.some(id=>!task.options.some(option=>option.id===id))||new Set(picked).size!==task.pairs.length)return '';
  return task.pairs.map(pair=>pair.id+value[pair.id]).join('');
}
export function checkTask(task,answer) { return isCorrect(answer,task.answers||[]); }
export function usableTask(task) {
  if(!task||!TASK_KINDS.includes(task.kind)||typeof task.prompt!=='string')return false;
  if(task.kind!=='matching')return true;
  return ['pairs','options'].every(key=>Array.isArray(task[key])&&task[key].length===3&&new Set(task[key].map(x=>x.id)).size===3&&task[key].every(x=>typeof x.id==='string'&&typeof x.label==='string'));
}
export function hasTextAnswer(answer) { return normalizeAnswer(answer).length>0; }

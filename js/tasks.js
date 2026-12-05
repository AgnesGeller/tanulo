import { PLANTS } from './plants.js?v=1.4.26';
import { isCorrect, normalizeAnswer } from './domain.js';

// Saját magyar feladatok. A források a docs/tananyag-forrasok.md fájlban vannak.
const GAPS = {
  pyracantha:['A tűztövis ősszel színes ___ díszít.',['terméseivel','termésével'],'terméseivel'],
  taxus:['A tiszafa télen is megtartja tűleveleit: ___ növény.',['örökzöld'],'örökzöld'],
  hedera:['A borostyán ___ hajtásait tartsd távol az eresztől és a nyílásoktól.',['kúszó','kapaszkodó'],'kúszó'],
  ligustrum:['A fagyalból nevelt sövényt rendszeres ___ tartjuk formában.',['nyírással','sövénynyírással','metszéssel'],'nyírással'],
  hosta:['Az árnyékliliom levelein látható rágásnyomokat gyakran ___ okozzák.',['csigák','meztelencsigák'],'meztelencsigák'],
  hemerocallis:['A sásliliom beállt tövét szétválasztva új növényeket kapunk. Ez a szaporítási mód a ___.',['tőosztás'],'tőosztás'],
  spiraea:['A kerti gyöngyvesszőt a ___ után alakítsd és ritkítsd.',['virágzás','elvirágzás'],'virágzás'],
  forsythia:['Az aranycserjét közvetlenül ___ után metsszük.',['virágzás','elvirágzás'],'virágzás'],
  lavandula:['A levendula napos helyet és jó ___ talajt szeret.',['vízelvezetésű','vízáteresztő'],'vízelvezetésű'],
  buddleja:['A nyáriorgonát kora ___ metsszük vissza.',['tavasszal'],'tavasszal']
};
const CARE = {
  pyracantha:'Tövises cserje, ősszel piros vagy narancsszínű termésekkel',
  taxus:'Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet',
  hedera:'Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak',
  ligustrum:'Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható',
  hosta:'Szív alakú, nagy levelek; a csigák rágása gyakran károsítja',
  hemerocallis:'Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható',
  spiraea:'Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk',
  forsythia:'Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük',
  lavandula:'Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel',
  buddleja:'Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük'
};
export const TASK_KINDS = Object.freeze(['recognition','gap','matching']);
export function taskFor(cardId, kind='recognition') {
  const index=PLANTS.findIndex(p=>p.id===cardId),plant=PLANTS[index];
  if(!plant)throw new Error('Ismeretlen növény.');
  if(kind==='gap') {
    const [prompt,answers,solution]=plant.gap||GAPS[cardId];
    return {kind,prompt,answers,solution};
  }
  if(kind==='matching') {
    const plants=[plant];
    for(const candidate of [...PLANTS.slice(index+3),...PLANTS.slice(0,index+3)]){if(plants.length===3)break;if(!plants.some(p=>p.id===candidate.id||(CARE[p.id]||p.clue)===(CARE[candidate.id]||candidate.clue)))plants.push(candidate);}
    const pairs=plants.map((p,i)=>({id:['a','b','c'][i],label:PLANTS.some(other=>other.id!==p.id&&other.name===p.name)?`${p.name} (${p.latin})`:p.name}));
    const options=plants.map((p,i)=>({id:['z','x','y'][i],label:(CARE[p.id]||p.clue)}));
    return {kind,prompt:'Párosítsd a növényt a jellemzőivel!',pairs,options,answers:['azbxcy'],solution:plants.map(p=>`${p.name}: ${(CARE[p.id]||p.clue)}`).join('\n')};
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

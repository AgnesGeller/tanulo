import { IMPORTED_PLANTS } from './plant-catalog.js?v=1.4.36';
import { ILLUSTRATED_PLANTS } from './plant-illustrations.js?v=1.4.36';
const ORIGINAL_PLANTS = [
  { id:'pyracantha', name:'Tűztövis', latin:'Pyracantha coccinea', aliases:['tűztövis','közönséges tűztövis'], category:'Cserje', light:'Nap / félárnyék', water:'Mérsékelt', size:'2–3 m', bloom:'Május–június', care:'Sűrű, tövises ágrendszerű cserje. Alakításkor óvd a virágzó és termést hozó részeket; használj erős kesztyűt.', health:'Levél- és hajtáselváltozásnál vizsgáld meg a növényt, és jelezd a csoportvezetőnek.', clue:'Ősszel élénk színű termésekkel díszítő, tövises cserje.', task:'Metszés és alakítás' },
  { id:'taxus', name:'Tiszafa', latin:'Taxus baccata', aliases:['tiszafa','közönséges tiszafa'], category:'Örökzöld', light:'Nap / félárnyék / árnyék', water:'Mérsékelt', size:'Alapfaj: 15–20 m', bloom:'Március–április', care:'Jól alakítható örökzöld. A metszési hulladékot gondosan gyűjtsd össze; a növény mérgező részeket tartalmaz.', health:'Legyengült növényen pajzstetvek és atkák is megjelenhetnek.', clue:'Lapos tűlevelei között piros magköpenyek jelenhetnek meg.', task:'Sövénynyírás' },
  { id:'hedera', name:'Borostyán', latin:'Hedera helix', aliases:['borostyán','közönséges borostyán'], category:'Kúszónövény', light:'Árnyék / félárnyék', water:'Mérsékelt', size:'Kapaszkodva több méter', bloom:'Szeptember–október', care:'Kúszó hajtásait szükség szerint tartsd kordában. Ellenőrizd, hogy nem nőtt-e ereszbe, nyílásba vagy más növényre.', health:'Száraz környezetben atkák, párás körülmények között levélbetegségek károsíthatják.', clue:'Kapaszkodó hajtások, gyakran karéjos, örökzöld levelek.', task:'Hajtások visszavágása' },
  { id:'ligustrum', name:'Széleslevelű fagyal', latin:'Ligustrum ovalifolium', aliases:['széleslevelű fagyal','széles levelű fagyal','fagyal'], category:'Sövénycserje', light:'Nap / félárnyék', water:'Mérsékelt', size:'2–3 m', bloom:'Június–július', care:'Sövényként rendszeres alakítást igényel. Száraz időben ellenőrizd a talaj nedvességét, különösen fiatal telepítésnél.', health:'A fagyaltripsz ezüstös foltokat okozhat a leveleken.', clue:'Fényes, tojásdad levelekből álló, sűrű sövénynek nevelhető cserje.', task:'Sövénynyírás és öntözés' },
  { id:'hosta', name:'Útifűlevelű árnyékliliom', latin:'Hosta plantaginea', aliases:['útifűlevelű árnyékliliom','útifű levelű árnyékliliom','árnyékliliom'], category:'Évelő', light:'Árnyék / félárnyék', water:'Mérsékelt, egyenletes', size:'50–70 cm', bloom:'Augusztus–szeptember', care:'A talaj kiszáradását kerüld. A leszáradt leveleket távolítsd el; tavasszal tőosztással szaporítható.', health:'A leveleken megjelenő rágásnyomokat gyakran meztelencsigák okozzák.', clue:'Nagy, szív alakú levelek és fehér, illatos virágok.', task:'Ágyásgondozás' },
  { id:'hemerocallis', name:'Lángszínű sásliliom', latin:'Hemerocallis fulva', aliases:['lángszínű sásliliom','sásliliom'], category:'Évelő', light:'Napos', water:'Mérsékelt', size:'80–120 cm', bloom:'Június–július', care:'Száraz időszakban öntözd. Az elnyílt virágszárakat és az elszáradt leveleket távolítsd el. Beállt töve tavasszal vagy ősszel tőosztással szaporítható.', health:'Figyeld a levelek elszíneződését és a virágbimbók rendellenességeit.', clue:'Narancssárga virágok, hosszú, keskeny levelek.', task:'Évelőágyás gondozása' },
  { id:'spiraea', name:'Kerti gyöngyvessző', latin:'Spiraea × vanhouttei', aliases:['kerti gyöngyvessző','gyöngyvessző'], category:'Cserje', light:'Napos', water:'Mérsékelt', size:'1,5–2 m', bloom:'Május', care:'A virágzás után alakítsd és ritkítsd. Az elöregedett ágak eltávolításával őrizd meg az íves bokorformát.', health:'A fiatal hajtásokat levéltetvek károsíthatják.', clue:'Ívesen lehajló ágait tavasszal fehér virágok borítják.', task:'Virágzás utáni metszés' },
  { id:'forsythia', name:'Hibrid aranycserje', latin:'Forsythia × intermedia', aliases:['hibrid aranycserje','aranycserje'], category:'Cserje', light:'Nap / félárnyék', water:'Mérsékelt', size:'2–3 m', bloom:'Március–április', care:'Virágzás után metszd és ritkítsd. A tél végi erős visszavágás eltávolíthatja a tavasszal nyíló virágrügyeket.', health:'A sérült, elszáradt hajtásokat távolítsd el, az eltéréseket jelezd.', clue:'Sárga virágai már a levelek megjelenése előtt kinyílnak.', task:'Virágzás utáni metszés', source:'https://www.rhs.org.uk/plants/forsythia/growing-guide' },
  { id:'lavandula', name:'Keskenylevelű levendula', latin:'Lavandula angustifolia', aliases:['keskenylevelű levendula','orvosi levendula','valódi levendula','levendula'], category:'Félcserje', light:'Napos', water:'Kevés, jó vízelvezetéssel', size:'Fajtától függően 30–90 cm', bloom:'Június–augusztus', care:'Óvatosan alakítsd, a zöld, leveles részekből hagyj meg. A lombtalan, öreg fába történő erős visszavágást kerüld.', health:'A pangó víz és a rossz vízelvezetés károsítja a tövet.', clue:'Illatos, szürkészöld levelek és lila virágfüzérek.', task:'Alakítás és talajellenőrzés', source:'https://www.rhs.org.uk/plants/lavender/growing-guide' },
  { id:'buddleja', name:'Nyáriorgona', latin:'Buddleja davidii', aliases:['nyáriorgona','illatos nyáriorgona','nyári orgona'], category:'Cserje', light:'Napos', water:'Mérsékelt, jó vízelvezetéssel', size:'Fajtától függően 2–4 m', bloom:'Július–szeptember', care:'Kora tavasszal metszd vissza. Az elnyílt virágzatok eltávolítása rendezettebbé teszi a bokrot.', health:'Figyeld a gyenge hajtásokat és a levelek rendellenes elszíneződését.', clue:'Hosszú virágbugáit gyakran látogatják a lepkék.', task:'Tavaszi metszés', source:'https://www.rhs.org.uk/plants/buddleja/growing-guide' }
].map(plant => Object.freeze({ ...plant, image:`assets/plants/${plant.id}.jpg` }));

const sameLatin=(a,b)=>a.toLocaleLowerCase('hu').replace(/\s+/g,' ').trim()===b.toLocaleLowerCase('hu').replace(/\s+/g,' ').trim();
function combinePlants(imported) {
  const matched=new Set();
  const original=ORIGINAL_PLANTS.map(plant=>{
    const match=imported.find(item=>!matched.has(item.id)&&sameLatin(item.latin,plant.latin));
    if(!match)return plant;
    matched.add(match.id);
    return Object.freeze({...match,id:plant.id,aliases:[...new Set([...plant.aliases,...match.aliases])]});
  });
  return [...original,...imported.filter(plant=>!matched.has(plant.id)).map(Object.freeze)];
}
function withIllustration(plant) {
  if(plant.image || !ILLUSTRATED_PLANTS.has(plant.id))return plant;
  const path=`assets/catalog/${plant.id}-illustration`;
  return Object.freeze({...plant,image:`${path}.webp`,thumbnail:`${path}-thumb.webp`,illustration:true});
}
export const CATALOG_PLANTS = combinePlants(IMPORTED_PLANTS.map(withIllustration));
export const PLANTS = combinePlants(IMPORTED_PLANTS.filter(plant=>plant.gap));

const categoryLabels=new Map([
  ['Örökzöld','Örökzöldek'],['Évelő','Évelők'],['Évelő növények','Évelők'],
  ['Cserje','Díszcserjék'],['Sövénycserje','Díszcserjék'],['Félcserje','Díszcserjék'],
  ['Kúszónövény','Kúszónövények'],['Örökzöld fenyő- és tujafélék','Fenyők és tuják']
]);
const huNames=new Intl.Collator('hu');
const groupPriority=['Örökzöldek','Évelők','Bambuszok','Díszcserjék','Díszfák','Kúszónövények','Fenyők és tuják'];
function groupRank(name){
  const rank=groupPriority.indexOf(name);
  return rank===-1?groupPriority.length:rank;
}

const plantBrowseEntries=new Map(CATALOG_PLANTS.map(plant=>{
  const main=categoryLabels.get(plant.category)||plant.category||'Egyéb növények';
  const evergreen=plant.id==='hedera'||main==='Örökzöldek'||main==='Fenyők és tuják'||
    plant.facts?.some(fact=>fact.label==='Téli lombtartás'&&fact.value.toLocaleLowerCase('hu')==='örökzöld');
  const categories=evergreen&&main!=='Örökzöldek'?['Örökzöldek',main]:[main];
  return [plant.id,{plant,section:categories[0],categories}];
}));
const sortedPlants=[...plantBrowseEntries.values()].sort((a,b)=>
  groupRank(a.section)-groupRank(b.section)||huNames.compare(a.section,b.section)||
  huNames.compare(a.plant.name,b.plant.name)||huNames.compare(a.plant.latin,b.plant.latin));
export const PLANT_GROUPS=[...new Set(sortedPlants.flatMap(entry=>entry.categories))].sort((a,b)=>
  groupRank(a)-groupRank(b)||huNames.compare(a,b));

export function browsePlants(group){
  return group?sortedPlants.filter(entry=>entry.categories.includes(group)):sortedPlants;
}

export function observePlantScroll(sentinel,append){
  if(!sentinel)return ()=>{};
  if(typeof IntersectionObserver!=='function'){
    append(Infinity);
    return ()=>{};
  }
  const observer=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))append();
  },{rootMargin:'320px 0px'});
  observer.observe(sentinel);
  return ()=>observer.disconnect();
}

import { isCorrect, normalizeAnswer } from './domain.js';
import { CATALOG_PLANTS, PLANTS } from './plants.js?v=1.4.24';
import { taskFor } from './tasks.js?v=1.4.24';
import { GARDEN_LESSONS } from './garden-lessons.js?v=1.4.24';

const read=(title,...lines)=>({type:'read',title,lines});
const question=(prompt,answers,explanation,options)=>({type:options?'choice':'text',prompt,answers,explanation,options});
function basics(id,title,intro,facts,prompt,answer,wrong,recall,aliases,explanation){
  return {id,group:'basics',title,steps:[read(title,...intro),question(prompt,[answer],explanation,[answer,...wrong]),read('A kertben így használd',...facts),question(recall,aliases,explanation)]};
}
const plantsWithTasks=new Map(PLANTS.map(plant=>[plant.id,plant]));
const plantNames=[...new Set(CATALOG_PLANTS.map(plant=>plant.name))];
const practicalPrompts=new Map([
  ['Fényigény','Mennyi fényt szeret ez a növény?'],
  ['Vízigény','Milyen a növény vízigénye?'],
  ['Virágzási idő','Mikor virágzik ez a növény?'],
  ['Téli lombtartás','Hogyan tartja meg a lombját télen?'],
  ['Talajigény (pH)','Milyen kémhatású talajt kedvel?'],
  ['Várható magasság','Mekkora magasságot érhet el?']
]);
const factOptions=new Map([...practicalPrompts].map(([label,prompt])=>[label,{prompt,values:new Map()}]));
for(const plant of CATALOG_PLANTS){
  for(const {label,value} of plant.facts||[]){
    const options=factOptions.get(label);
    if(options&&value.trim().length<=120&&normalizeAnswer(value))options.values.set(normalizeAnswer(value),value);
  }
}

function practicalQuestion(facts){
  for(const [label,{prompt,values}] of factOptions){
    const fact=facts.find(item=>item.label===label&&values.has(normalizeAnswer(item.value))&&item.value.length<=120);
    if(!fact)continue;
    const alternatives=[];
    for(const [key,value] of values){
      if(key!==normalizeAnswer(fact.value))alternatives.push(value);
      if(alternatives.length===2)break;
    }
    if(alternatives.length)return question(prompt,[fact.value],`${label}: ${fact.value}`,[fact.value,...alternatives]);
  }
}

function plantLesson(plant){
  const existing=plantsWithTasks.get(plant.id);
  const title=plant.catalogEntry?`${plant.name} · ${plant.latin}`:plant.name;
  return {id:`plant-${plant.id}`,group:'plants',search:`${plant.name} ${plant.latin} ${plant.aliases.join(' ')}`,
    title,steps:existing?existingPlantSteps(existing):catalogPlantSteps(plant)};
}

function existingPlantSteps(plant){
  const gap=taskFor(plant.id,'gap');
  return [
    {...read(plant.name,plant.latin,plant.clue),image:plant.image},
    {...question('Melyik növény ez?',plant.aliases,`${plant.name}. ${plant.clue}`,
      [plant.name,...plantNames.filter(name=>!isCorrect(name,plant.aliases)).slice(0,2)]),image:plant.image},
    read('A növény jellemzői',...(plant.facts?plant.description.slice(0,5):[
      `Fény: ${plant.light}. Víz: ${plant.water}. Méret: ${plant.size}. Virágzás: ${plant.bloom}.`,plant.care,plant.health])),
    ...(plant.facts?[read('A növény igényei',...plant.facts.map(fact=>`${fact.label}: ${fact.value}`))]:[]),
    question(gap.prompt,gap.answers,`${gap.solution}. ${plant.care}`),
    {...question('Írd be a növény magyar nevét!',plant.aliases,plant.clue),image:plant.image}
  ];
}

export function practiceTaskFor(plant,kind,group){
  if(kind==='matching'){
    const plants=[plant],clueFor=item=>item.clue||item.description[0];
    const used=new Set([normalizeAnswer(clueFor(plant))]);
    for(const other of group){
      if(other.id===plant.id||used.has(normalizeAnswer(clueFor(other))))continue;
      plants.push(other);used.add(normalizeAnswer(clueFor(other)));
      if(plants.length===3)break;
    }
    if(plants.length===3){
      const ids=['a','b','c'],options=['x','y','z'];
      return {kind,prompt:'Párosítsd a növényt a jellemzőivel!',
        pairs:plants.map((item,index)=>({id:ids[index],label:`${item.name} · ${item.latin}`})),
        options:plants.map((item,index)=>({id:options[index],label:clueFor(item)})),
        answers:['axbycz'],solution:plants.map(item=>`${item.name}: ${clueFor(item)}`).join('\n')};
    }
    kind='gap';
  }
  if(kind==='gap'){
    if(plantsWithTasks.has(plant.id))return taskFor(plant.id,kind);
    const practice=practicalQuestion(plant.facts||[]);
    if(practice)return {kind,prompt:practice.prompt,answers:practice.answers,solution:practice.answers[0]};
    kind='recognition';
  }
  return {kind,prompt:plant.image&&!plant.illustration?'Mi a növény magyar neve?':`Melyik növény latin neve a(z) ${plant.latin}?`,
    answers:plant.aliases,solution:plant.name};
}

function catalogPlantSteps(plant){
  const facts=plant.facts||[];
  const practice=practicalQuestion(facts);
  const photo=plant.illustration?null:plant.image;
  const namePrompt=photo?'Mi a növény magyar neve?':`Mi a(z) ${plant.latin} magyar neve?`;
  return [
    {...read(plant.name,plant.latin,...plant.description),image:plant.image},
    read('A növény igényei',...facts.filter(fact=>practicalPrompts.has(fact.label)).map(fact=>`${fact.label}: ${fact.value}`)),
    ...(practice?[practice]:[]),
    {...question(namePrompt,plant.aliases,`${plant.name} · ${plant.latin}`),image:photo}
  ].filter(step=>step.type!=='read'||step.lines.length);
}

export const LESSONS=[
  basics('photosynthesis','Fotoszintézis',[
    'A növény a fény energiájával vízből és szén-dioxidból cukrot készít. A cukor energiát és építőanyagot ad a növekedéshez; közben oxigén keletkezik.',
    'Napfény: energia. Víz: a gyökereken át jut be. Szén-dioxid: a levelek gázcserenyílásain át jut be. Klorofill: a zöld színanyag, amely elnyeli a fényt.'
  ],['Szén-dioxid + víz + fényenergia → cukor + oxigén','6 CO₂ + 6 H₂O + fényenergia → C₆H₁₂O₆ + 6 O₂','A fajnak megfelelő fény és vízellátás segíti a növekedést. A túlöntözés nem pótolja a fényhiányt.'],
  'Mi adja az energiát a fotoszintézishez?','Napfény',['Műtrágya','Szél'],'Milyen gáz keletkezik a fotoszintézis során?',['oxigén','O2','O₂'],'A fény energiájából cukorban tárolt kémiai energia lesz. A folyamat során oxigén is keletkezik.'),
  basics('greenhouse','Üvegházhatás és kerti üvegház',[
    'A légköri üvegházhatás természetes folyamat: egyes gázok elnyelik és újra kisugározzák a Föld hősugárzásának egy részét. Így a felszín melegebb, mint nélkülük lenne.',
    'A szén-dioxid és a metán üvegházhatású gáz. Mennyiségük növekedése erősíti a felmelegedést.'
  ],['A kerti üvegházban a burkolat a levegő szabad cseréjét is korlátozza. Ez nem ugyanaz a mechanizmus, mint a légköri üvegházhatás.','Napsütésben a kerti üvegház túlmelegedhet. Figyeld a hőmérsékletet, és szükség szerint szellőztess, árnyékolj.'],
  'Melyik üvegházhatású gáz?','Szén-dioxid',['Oxigén','Nitrogén'],'Mivel cseréljük ki a túlmelegedett üvegház levegőjét?',['szellőztetés','szellőztetéssel'],'A szén-dioxid üvegházhatású gáz. A kerti üvegház túlmelegedése ellen a szellőztetés is segít.'),
  basics('soil','Talaj: víz és levegő', ['A gyökereknek vízre és levegőre is szükségük van. A tömörödött, tartósan vízzel telített talajban kevés lehet a levegő.'],['Nedves talajt ne taposs és ne tömöríts feleslegesen.','A megfelelően érett komposzt javíthatja a talaj szerkezetét. A talaj javítását a helyszínhez igazítsd.'],'Mire van szüksége a gyökérnek a víz mellett?','Levegőre',['Folyamatos vízborításra','A talaj erős tömörítésére'],'Mi szorul ki a talaj pórusaiból, ha az tartósan vízzel telített?',['levegő','a levegő'],'A gyökér légzéséhez levegő kell; a tartós víztelítettség károsíthatja a gyökereket.'),
  basics('water','Öntözés okosan',['Az öntözést a növényhez, talajhoz és időjáráshoz igazítsd. A száraz talajfelszín önmagában még nem bizonyítja, hogy a gyökérzóna is száraz.'],['Előbb ellenőrizd a talaj nedvességét a felszín alatt.','A vizet lassan, a gyökérzónához juttasd. Ne csak a leveleket nedvesítsd meg.'],'Mit ellenőrzöl öntözés előtt?','A talaj nedvességét',['Csak a talajfelszín színét','Kizárólag az előző öntözés dátumát'],'Az öntözővizet a talajon keresztül a növény ___ juttatjuk.',['gyökérzónájába','gyökereihez'],'A talaj nedvessége és a növény igénye alapján dönts. A víz a gyökérzónában hasznosul.'),
  basics('planting','Ültetés lépésenként',['Ültetés előtt nézd meg a növény fényigényét, várható méretét és a talaj állapotát. A jó hely kiválasztása későbbi munkát takarít meg.'],['A gyökérlabdát ne hagyd kiszáradni. A legtöbb konténeres dísznövényt a korábbi talajszintjére ültesd; a faj különleges igényeit ellenőrizd.','Ültetés után alaposan öntözz be, majd rendszeresen ellenőrizd a nedvességet.'],'Mit veszel figyelembe a hely kiválasztásakor?','A növény fényigényét és végleges méretét',['Csak a vásárláskori magasságát','Csak a virágok színét'],'Mivel segítjük ültetés után a talaj és a gyökérlabda kapcsolatát?',['beöntözéssel','öntözéssel','beöntözés','öntözés'],'A megfelelő hely és az ültetés utáni beöntözés segíti a megeredést.'),
  basics('mulch','Mulcsozás',['A mulcs a talaj felszínét takaró réteg. Csökkentheti a párolgást és a gyomok kelését.'],['Nedves, kigyomlált talajt takarj. A mulcs nem helyettesíti a szükséges öntözést.','A mulcsot ne halmozd a törzs vagy a növény töve köré; hagyd azt szabadon.'],'Mi a mulcs egyik feladata?','A párolgás csökkentése',['A gyökér kiszárítása','A törzs betemetése'],'Hogy nevezzük a talajt takaró réteget?',['mulcs','talajtakaró'],'A mulcs segíti a nedvesség megtartását. A törzs közvetlen környezetét hagyd szabadon.'),
  basics('pruning','Metszés: előbb felismerés',['Metszés előtt azonosítsd a növényt, és tudd, mi a cél: ritkítás, alakítás vagy beteg rész eltávolítása. Nem minden cserjét ugyanakkor metszünk.'],['Az aranycserjét a virágzás után alakítjuk. A nyáriorgona visszametszése kora tavasszal történik.','Éles, tiszta szerszámmal dolgozz; az élővilágot és az esetleges fészkeket is ellenőrizd a munka előtt.'],'Mi dönti el a metszés idejét?','A növény faja és a metszés célja',['Minden növénynél ugyanaz a nap','Csak a bokor magassága'],'Az aranycserjét a ___ után alakítjuk.',['virágzás','elvirágzás'],'Az aranycserje a korábban képződött vesszőkön virágzik; ezért virágzás után alakítjuk.'),
  basics('lawn','Gyepápolás',['A gyep nyírását a növekedéshez, időjáráshoz és a gyep használatához igazítsd. A túl rövidre vágott gyep könnyebben legyengül.'],['Általános irányelv: egy nyíráskor legfeljebb a fűszál hosszának körülbelül egyharmadát vágd le.','Szárazságban hagyd magasabbra a gyepet. Munka előtt távolítsd el a köveket és egyéb tárgyakat.'],'Egy fűnyíráskor a fűszál hosszának legfeljebb mekkora részét célszerű levágni?','A fűszál körülbelül egyharmada',['Mindig az egész fűszál','Mindig a kétharmada'],'Szárazság idején a gyepet érdemes a szokásosnál ___ hagyni.',['magasabbra','hosszabbra'],'A magasabbra hagyott gyep jobban árnyékolja a talajt. Egyszerre túl sok levél levágása gyengíti a füvet.'),
  basics('compost','Komposztálás',['A kerti komposzt lebomlott szerves anyag, amely talajjavítóként használható. A lebontáshoz nedvesség és levegő is kell.'],['Keverd a nedves, zöld anyagokat szárazabb, barna anyagokkal. Ne tömörítsd levegőtlenné.','A komposzt legyen nyirkos, de ne tocsogjon. A beteg anyag és veszélyes gyom kezelése külön figyelmet igényel.'],'Mire van szüksége a levegős komposztálásnak?','Nedvességre és levegőre',['Levegőtlen tömörítésre','Teljes víz alá merítésre'],'A komposztálásnál a nedvesség mellett mi segíti a lebontó élőlényeket?',['levegő','oxigén'],'A levegős, megfelelően nedves anyagban működik jól a lebontás.'),
  basics('nutrition','Tápanyagellátás',['A tápanyaghiány és a túl sok tápanyag is gondot okozhat. A sárgulásnak több oka lehet: vízellátási vagy gyökérprobléma is.'],['Előbb vizsgáld meg a növényt és a körülményeket. Ne trágyázz találomra.','A kijuttatott termék adagját és alkalmazási idejét a címke, valamint az adott növény igénye szerint válaszd.'],'Mit teszel sárgulás láttán először?','Megvizsgálom a lehetséges okokat',['Minden sárgulást nitrogénhiánynak veszek','Vizsgálat nélkül emelem a műtrágya adagját'],'A levelek sárgulását nemcsak tápanyaghiány, hanem túl kevés vagy túl sok ___ is okozhatja.',['víz','öntözővíz'],'A tünet nem egyenlő a diagnózissal. A termék címkéjének előírásait követni kell.'),
  basics('health','Növényegészség',['Egy foltos vagy rágott levélből még nem tudjuk biztosan az okot. Figyeld meg a levél mindkét oldalát, a hajtásokat és a talaj állapotát.'],['Készíts éles fényképet a teljes növényről és a tünetről. Jegyezd fel, hol és mikor jelent meg.','A levelek vízellátási zavar esetén hervadhatnak; az okot a talaj és a gyökerek vizsgálatával is keresd. Ismeretlen problémát jelezz a csoportvezetőnek. Kezelést csak az ok azonosítása és az előírások ellenőrzése után válassz.'],'Mi legyen az első lépés ismeretlen tünetnél?','Megfigyelés és azonosítás',['A folt alapján rögtön gombabetegséget állapítok meg','A tünet okának ismerete nélkül választok kezelést'],'A gyökerek tartós vízhiányától a levelek elveszíthetik feszességüket: ez a ___.',['hervadás'],'A hervadás vízellátási zavarra utalhat. Túlöntözés miatti gyökérkárosodás is okozhatja, ezért a talajt is ellenőrizd.'),
  basics('drainage','Vízelvezetés',['A tartósan megálló víz nemcsak a burkolatot, hanem a növények gyökereit is károsíthatja. A víz útját a teljes területen kell megérteni.'],['Eső után figyeld meg, honnan folyik és hol áll meg a víz.','A terep és a burkolat lejtését a terv szerint alakítsd. A vizet ne vezesd ellenőrzés nélkül épülethez vagy szomszédos területre.'],'Mit figyelsz meg eső után?','A víz útját és a pangó vizes helyeket',['Csak a talajfelszín száraz foltjait','Csak a korábbi öntözés időpontját'],'Hogyan nevezzük az egy helyben megálló vizet? ___ víz.',['pangó'],'A pangó víz levegőtlenné teheti a talajt. A vízelvezetést tervezetten kell megoldani.'),
  basics('seasons','Évszakos teendők',['A kertészeti naptár támpont, de az időjárás és a növény állapota is számít. Fagyos, átázott vagy hőstresszes körülmények között más lehet a helyes teendő.'],['Tavasszal figyeld az induló növekedést; nyáron a vízellátást és a hőstresszt; ősszel a telelés előkészítését.','Metszési időpontot növényenként válassz. A lehullott levelekből az egészséges anyag megfelelő helyen hasznosítható.'],'Mit nézel a naptár mellett?','Az időjárást és a növény állapotát',['Csak az előző évi munkanaptárt','Csak a növény vásárláskori méretét'],'Melyik évszakban különösen fontos a hőstressz figyelése?',['nyáron','nyár'],'Nyáron a hőség és a szárazság külön figyelmet igényel. A munkát mindig a körülményekhez igazítsd.'),
  basics('safety','Biztonságos kerti munka',['Munkakezdés előtt ellenőrizd a gépet, a védőburkolatokat, a munkaterületet és az előírt védőfelszerelést. Csak olyan gépet használj, amelynek kezelésére felkészítettek.'],['Tisztítás vagy elakadás megszüntetése előtt állítsd le és a használati útmutató szerint válaszd le az energiaforrásról a gépet. Várd meg a mozgó részek teljes megállását.','A megfelelő szem-, hallás-, kéz- és lábvédelem a feladattól függ. A közelben álló embereket is védeni kell.'],'Mikor tisztítod a gép mozgó részei környékét?','Leállítás és biztonságos leválasztás után',['Alapjáraton működő gépnél','Csak a forgás lassulását megvárva'],'Minek kell teljesen megállnia tisztítás előtt? A ___ részeknek.',['mozgó','forgó'],'A kikapcsolás önmagában nem minden gépnél elég: kövesd a biztonságos leválasztás használati útmutatóban leírt módját.'),
  ...GARDEN_LESSONS.map(([id,title,copy,prompt,answer,...wrong])=>({
    id:`garden-${id}`,group:'basics',title,
    steps:[read(title,copy),question(prompt,[answer],copy,[answer,...wrong])]
  })),
  ...CATALOG_PLANTS.map(plant=>plantLesson(plant))
];

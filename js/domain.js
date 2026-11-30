export const REWARDS = Object.freeze([100,20,30,40,50,60,70,80,90,100]);
export const MAX_ATTEMPTS = 4;
export function normalizeAnswer(value) {
  return String(value ?? '').trim().toLocaleLowerCase('hu-HU').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
}
export function isCorrect(answer, aliases) { return normalizeAnswer(answer).length > 0 && aliases.some(a => normalizeAnswer(a) === normalizeAnswer(answer)); }
export function rewardAt(index, rewards=REWARDS) { return Number.isInteger(index) && index >= 0 && index < 10 ? rewards[index] : 0; }
export function shuffle(items, random=Math.random) {
  const copy=[...items]; for(let i=copy.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy;
}
export function formatMoney(value) { return `${new Intl.NumberFormat('hu-HU').format(value)} Ft`; }
export function levelFor(correct) {
  if(correct>=50) return {name:'Kertmester',next:100};
  if(correct>=20) return {name:'Növényismerő',next:50};
  if(correct>=5) return {name:'Kertészpalánta',next:20};
  return {name:'Felfedező',next:5};
}

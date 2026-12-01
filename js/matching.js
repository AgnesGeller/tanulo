import { shuffle } from './domain.js';

export function mountMatching(container,task,challenge,{disabled=false,onChange=()=>{}}={}) {
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  challenge.matches=challenge.matches||{};
  if(!Array.isArray(challenge.optionOrder)||challenge.optionOrder.length!==task.options.length||new Set(challenge.optionOrder).size!==task.options.length||challenge.optionOrder.some(id=>!task.options.some(o=>o.id===id)))challenge.optionOrder=shuffle(task.options.map(o=>o.id));
  let selected=null,lastDrag=0;
  const option=id=>task.options.find(o=>o.id===id);
  container.innerHTML=`<p class="matching-help">Húzd össze a párokat, vagy koppints egy növényre, majd a teendőjére.</p><div class="matching-board"><div class="matching-column" aria-label="Növények">${task.pairs.map((pair,i)=>`<button type="button" class="match-source" data-source="${esc(pair.id)}" aria-pressed="false" ${disabled?'disabled':''}><b>${i+1}. ${esc(pair.label)}</b><span class="match-picked"></span></button>`).join('')}</div><div class="matching-column" aria-label="Teendők">${challenge.optionOrder.map(id=>`<button type="button" class="match-target" data-target="${esc(id)}" ${disabled?'disabled':''}>${esc(option(id).label)}<span class="match-owner"></span></button>`).join('')}</div></div><p class="matching-status" role="status" aria-live="polite"></p>`;
  function paint() {
    container.querySelectorAll('[data-source]').forEach(button=>{
      const id=button.dataset.source,picked=option(challenge.matches[id]);
      button.setAttribute('aria-pressed',String(selected===id));button.classList.toggle('paired',Boolean(picked));
      button.querySelector('.match-picked').textContent=picked?'→ '+picked.label:'Még nincs párja';
    });
    container.querySelectorAll('[data-target]').forEach(button=>{
      const owner=task.pairs.findIndex(pair=>challenge.matches[pair.id]===button.dataset.target);
      button.classList.toggle('paired',owner>=0);button.querySelector('.match-owner').textContent=owner>=0?`${owner+1}. növényhez párosítva`:'';
    });
    const count=task.pairs.filter(p=>option(challenge.matches[p.id])).length;
    container.querySelector('.matching-status').textContent=selected?'Most válaszd ki a hozzá tartozó teendőt.':`${count} / 3 pár kiválasztva`;
  }
  const locked=()=>Boolean(container.querySelector('[data-source]')?.disabled);
  function pair(source,target) {
    if(locked()||!task.pairs.some(p=>p.id===source)||!option(target))return;
    for(const id of Object.keys(challenge.matches))if(challenge.matches[id]===target)delete challenge.matches[id];
    challenge.matches[source]=target;selected=null;paint();onChange();
  }
  container.querySelectorAll('[data-source]').forEach(button=>{
    button.addEventListener('click',()=>{if(button.disabled||Date.now()-lastDrag<300)return;selected=selected===button.dataset.source?null:button.dataset.source;paint();});
    button.addEventListener('pointerdown',event=>{
      if(button.disabled||event.button!==0)return;
      const startX=event.clientX,startY=event.clientY;let ghost=null,hover=null;
      button.setPointerCapture(event.pointerId);
      const move=e=>{
        if(!ghost&&Math.hypot(e.clientX-startX,e.clientY-startY)<8)return;
        if(!ghost){ghost=document.createElement('div');ghost.className='matching-drag';ghost.textContent=button.querySelector('b').textContent;document.body.append(ghost);}
        ghost.style.left=`${e.clientX+12}px`;ghost.style.top=`${e.clientY+12}px`;
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-target]');
        hover?.classList.remove('drag-over');hover=target&&container.contains(target)?target:null;hover?.classList.add('drag-over');
      };
      const finish=e=>{
        button.removeEventListener('pointermove',move);button.removeEventListener('pointerup',finish);button.removeEventListener('pointercancel',finish);button.removeEventListener('lostpointercapture',finish);
        if(ghost){lastDrag=Date.now();if(e.type==='pointerup'&&hover)pair(button.dataset.source,hover.dataset.target);ghost.remove();}hover?.classList.remove('drag-over');
      };
      button.addEventListener('pointermove',move);button.addEventListener('pointerup',finish);button.addEventListener('pointercancel',finish);button.addEventListener('lostpointercapture',finish);
    });
  });
  container.querySelectorAll('[data-target]').forEach(button=>button.addEventListener('click',()=>{if(selected)pair(selected,button.dataset.target);else {container.querySelector('.matching-status').textContent='Előbb válassz egy növényt a bal oldalon.';}}));
  paint();
}

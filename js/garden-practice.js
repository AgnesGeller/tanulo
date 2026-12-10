import { isCorrect, shuffle } from './domain.js';
import { GARDEN_PRACTICE } from './lessons.js?v=1.4.41';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[char]));

export function mountGardenPractice(root,onCorrect){
  const questions=GARDEN_PRACTICE.flatMap(topic=>topic.questions.map(question=>({...question,topic:topic.id})));
  let topic='',index=0,draft='',feedback=null,options=[];
  let items=questions;
  function showQuestion(){
    draft='';feedback=null;
    options=items[index].options?shuffle(items[index].options):[];
    render();
  }
  function render(){
    const question=items[index];
    root.innerHTML=`<label class="form-label" for="gardenTopic">Téma</label>
      <select class="form-select mb-3" id="gardenTopic"><option value="">Minden téma</option>
        ${GARDEN_PRACTICE.map(item=>`<option value="${escape(item.id)}" ${item.id===topic?'selected':''}>${escape(item.title)}</option>`).join('')}
      </select>
      <h2 class="subheading">${escape(question.prompt)}</h2>
      <form id="gardenAnswer">
        ${options.length?`<div class="learn-options">${options.map(option=>`<button class="btn btn-outline-forest" type="submit" name="choice" value="${escape(option)}" ${feedback!==null?'disabled':''}>${escape(option)}</button>`).join('')}</div>`:
          `<label class="form-label" for="gardenInput">A válaszod</label>
            <input id="gardenInput" class="form-control mb-3" type="text" maxlength="120" required value="${escape(draft)}" ${feedback!==null?'disabled':''}>
            <button type="submit" class="btn btn-start" ${feedback!==null?'disabled':''}>Ellenőrzöm</button>`}
      </form>
      ${feedback===null?'':`<div class="learn-feedback" role="status"><strong>${feedback?'Helyes válasz!':'A helyes válasz: '+escape(question.answers[0])}</strong>
        <p>${escape(question.explanation)}</p></div><button type="button" class="btn btn-outline-forest" data-retry>Újrapróbálom</button>`}
      <div class="learn-tabs" role="group" aria-label="Lapozás a kérdések között">
        <button type="button" class="btn btn-outline-forest" data-move="-1" ${index?'':'disabled'}>← Előző</button>
        <button type="button" class="btn btn-outline-forest" data-move="1" ${index+1<items.length?'':'disabled'}>Következő →</button>
      </div>`;
  }
  root.addEventListener('change',event=>{
    if(event.target.id!=='gardenTopic')return;
    topic=event.target.value;
    items=topic?questions.filter(question=>question.topic===topic):questions;
    index=0;
    showQuestion();
    root.querySelector('#gardenTopic')?.focus();
  });
  root.addEventListener('input',event=>{if(event.target.id==='gardenInput')draft=event.target.value;});
  root.addEventListener('submit',event=>{
    event.preventDefault();
    const answer=event.submitter?.name==='choice'?event.submitter.value:draft;
    if(feedback!==null||!answer.trim())return;
    feedback=isCorrect(answer,items[index].answers);
    if(feedback)onCorrect();
    render();
    root.querySelector('[data-retry]')?.focus();
  });
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-retry'))showQuestion();
    const next=index+Number(button.dataset.move);
    if(Number.isInteger(next)&&next>=0&&next<items.length){
      index=next;showQuestion();
    }
  });
  showQuestion();
}

import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {PLANTS} from '../js/plants.js';
import {TASK_KINDS,taskFor} from '../js/tasks.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const quote=s=>"'"+s.replaceAll("'","''")+"'";
const json=s=>{if(s.includes('$tasks$'))throw Error('Érvénytelen SQL-határoló.');return '$tasks$'+s+'$tasks$::jsonb';};
const records=PLANTS.map(p=>({p,tasks:JSON.stringify(TASK_KINDS.map(k=>taskFor(p.id,k)))}));
const body=records.map(({p,tasks})=>`insert into tanulo_private.cards(id,display_name,answers,tasks) values (${quote(p.id)},${quote(p.name)},array[${p.aliases.map(quote).join(',')}],${json(tasks)}) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;`).join('\n');
const refresh=`update tanulo_private.challenges q set task=c.tasks->(case q.task->>'kind' when 'recognition' then 0 when 'gap' then 1 when 'matching' then 2 end) from tanulo_private.cards c where q.card_id=c.id and q.closed_at is null and q.attempts=0 and q.task->>'kind' in ('recognition','gap','matching');`;
writeFileSync(root+'supabase/newgarden-cards.sql','-- Csak a Tanuló saját növénykártyái; a jutalom és a haladás változatlan.\nbegin;\n'+body+'\n'+refresh+'\ncommit;\n');
for(const file of ['supabase/setup.sql','supabase/mixed-tasks.sql']){
  let sql=readFileSync(root+file,'utf8');
  for(const {p,tasks} of records){
    const re=new RegExp("update tanulo_private\\.cards set tasks=\\$tasks\\$.*?\\$tasks\\$::jsonb where id='"+p.id+"';",'g');
    sql=sql.replace(re,()=>`update tanulo_private.cards set tasks=${json(tasks)} where id=${quote(p.id)};`);
  }
  const start='-- NEWGARDEN-CARDS-START',end='-- NEWGARDEN-CARDS-END';
  sql=sql.replace(new RegExp(start+'[\\s\\S]*?'+end+'\\n?','g'),'');
  const block=start+'\n'+body+'\n'+end+'\n';
  if(file.endsWith('setup.sql'))sql=sql.replace(/commit;\s*$/i,block+'commit;\n');else sql+='\n'+block;
  writeFileSync(root+file,sql);
}
console.log(PLANTS.length+' növény, '+records.length*3+' szerverrel összehangolt feladat.');

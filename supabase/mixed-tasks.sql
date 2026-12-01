-- Tanuló 1.1.0: vegyes feladatok. Kizárólag Tanuló-objektumok.
-- Meglévő elszámolás, hozzáférés, díjsorrend és napi/növényenkénti keret megmarad.
alter table tanulo_private.cards add column if not exists tasks jsonb;
alter table tanulo_private.challenges add column if not exists task jsonb;
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tűztövis","közönséges tűztövis"],"solution":"Tűztövis"},{"kind":"gap","prompt":"A tűztövis ősszel színes ___ díszít.","answers":["terméseivel","termésével"],"solution":"terméseivel"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tűztövis"},{"id":"b","label":"Széleslevelű fagyal"},{"id":"c","label":"Kerti gyöngyvessző"}],"options":[{"id":"z","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"x","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"y","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}],"answers":["azbxcy"],"solution":"Tűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nSzéleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}]$tasks$::jsonb where id='pyracantha';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tiszafa","közönséges tiszafa"],"solution":"Tiszafa"},{"kind":"gap","prompt":"A tiszafa télen is megtartja tűleveleit: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tiszafa"},{"id":"b","label":"Útifűlevelű árnyékliliom"},{"id":"c","label":"Hibrid aranycserje"}],"options":[{"id":"z","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"},{"id":"x","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"y","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}],"answers":["azbxcy"],"solution":"Tiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}]$tasks$::jsonb where id='taxus';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["borostyán","közönséges borostyán"],"solution":"Borostyán"},{"kind":"gap","prompt":"A borostyán ___ hajtásait tartsd távol az eresztől és a nyílásoktól.","answers":["kúszó","kapaszkodó"],"solution":"kúszó"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Borostyán"},{"id":"b","label":"Lángszínű sásliliom"},{"id":"c","label":"Keskenylevelű levendula"}],"options":[{"id":"z","label":"Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"},{"id":"x","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"y","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}],"answers":["azbxcy"],"solution":"Borostyán: Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}]$tasks$::jsonb where id='hedera';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["széleslevelű fagyal","széles levelű fagyal","fagyal"],"solution":"Széleslevelű fagyal"},{"kind":"gap","prompt":"A fagyalból nevelt sövényt rendszeres ___ tartjuk formában.","answers":["nyírással","sövénynyírással","metszéssel"],"solution":"nyírással"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Széleslevelű fagyal"},{"id":"b","label":"Kerti gyöngyvessző"},{"id":"c","label":"Nyáriorgona"}],"options":[{"id":"z","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"x","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"y","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}],"answers":["azbxcy"],"solution":"Széleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}]$tasks$::jsonb where id='ligustrum';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["útifűlevelű árnyékliliom","útifű levelű árnyékliliom","árnyékliliom"],"solution":"Útifűlevelű árnyékliliom"},{"kind":"gap","prompt":"Az árnyékliliom levelein látható rágásnyomokat gyakran ___ okozzák.","answers":["csigák","meztelencsigák"],"solution":"meztelencsigák"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Útifűlevelű árnyékliliom"},{"id":"b","label":"Hibrid aranycserje"},{"id":"c","label":"Tűztövis"}],"options":[{"id":"z","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"x","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"y","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"}],"answers":["azbxcy"],"solution":"Útifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel"}]$tasks$::jsonb where id='hosta';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["lángszínű sásliliom","sásliliom"],"solution":"Lángszínű sásliliom"},{"kind":"gap","prompt":"A sásliliom beállt tövét szétválasztva új növényeket kapunk. Ez a szaporítási mód a ___.","answers":["tőosztás"],"solution":"tőosztás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Lángszínű sásliliom"},{"id":"b","label":"Keskenylevelű levendula"},{"id":"c","label":"Tiszafa"}],"options":[{"id":"z","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"x","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"y","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}],"answers":["azbxcy"],"solution":"Lángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nTiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}]$tasks$::jsonb where id='hemerocallis';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["kerti gyöngyvessző","gyöngyvessző"],"solution":"Kerti gyöngyvessző"},{"kind":"gap","prompt":"A kerti gyöngyvesszőt a ___ után alakítsd és ritkítsd.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Kerti gyöngyvessző"},{"id":"b","label":"Nyáriorgona"},{"id":"c","label":"Borostyán"}],"options":[{"id":"z","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"x","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"y","label":"Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"}],"answers":["azbxcy"],"solution":"Kerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nBorostyán: Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"}]$tasks$::jsonb where id='spiraea';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["hibrid aranycserje","aranycserje"],"solution":"Hibrid aranycserje"},{"kind":"gap","prompt":"Az aranycserjét közvetlenül ___ után metsszük.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Hibrid aranycserje"},{"id":"b","label":"Tűztövis"},{"id":"c","label":"Széleslevelű fagyal"}],"options":[{"id":"z","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"x","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"y","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"}],"answers":["azbxcy"],"solution":"Hibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nSzéleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"}]$tasks$::jsonb where id='forsythia';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["keskenylevelű levendula","orvosi levendula","valódi levendula","levendula"],"solution":"Keskenylevelű levendula"},{"kind":"gap","prompt":"A levendula napos helyet és jó ___ talajt szeret.","answers":["vízelvezetésű","vízáteresztő"],"solution":"vízelvezetésű"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Keskenylevelű levendula"},{"id":"b","label":"Tiszafa"},{"id":"c","label":"Útifűlevelű árnyékliliom"}],"options":[{"id":"z","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"x","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"},{"id":"y","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}],"answers":["azbxcy"],"solution":"Keskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nTiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}]$tasks$::jsonb where id='lavandula';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["nyáriorgona","illatos nyáriorgona","nyári orgona"],"solution":"Nyáriorgona"},{"kind":"gap","prompt":"A nyáriorgonát kora ___ metsszük vissza.","answers":["tavasszal"],"solution":"tavasszal"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Nyáriorgona"},{"id":"b","label":"Borostyán"},{"id":"c","label":"Lángszínű sásliliom"}],"options":[{"id":"z","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"x","label":"Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"},{"id":"y","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}],"answers":["azbxcy"],"solution":"Nyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nBorostyán: Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}]$tasks$::jsonb where id='buddleja';
CREATE OR REPLACE FUNCTION tanulo_private.api(p_action text, p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid:=auth.uid(); v_me tanulo_private.members; v_target tanulo_private.members;
 v_q tanulo_private.challenges; v_progress tanulo_private.progress; v_old tanulo_private.submissions;
 v_today date:=(now() at time zone 'Europe/Budapest')::date;
 v_card text; v_rewards integer[]; v_request uuid; v_correct boolean; v_answer text;
 v_result jsonb; v_amount integer; v_action text; v_target_id uuid; v_note text; v_balance bigint;
 v_event tanulo_private.admin_events; v_task jsonb; v_task_index integer; v_solution text;
begin
 if v_uid is null or not exists(select 1 from auth.sessions s where s.user_id=v_uid and s.id::text=auth.jwt()->>'session_id') then
   raise exception 'A munkamenet lejárt. Jelentkezz be újra.' using errcode='42501';
 end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>12000 then raise exception 'Érvénytelen kérés.'; end if;
 if p_action in ('admin','schedule') then perform pg_advisory_xact_lock(72419821);end if;
 if not tanulo_private.has_own_login(v_uid) then raise exception 'Csak aktív, saját Tanuló-fiókkal jelentkezhetsz be.' using errcode='42501';end if;
 select * into v_me from tanulo_private.members where user_id=v_uid and active for update;
 if not found then raise exception 'Ehhez a fiókhoz még nincs aktív Tanuló-hozzáférés. Fordulj az irodához.' using errcode='42501';end if;
 select coalesce(v_me.custom_rewards,s.rewards) into v_rewards from tanulo_private.settings s where s.id;
 if p_action='state' then return tanulo_private.snapshot(v_uid);end if;

 if p_action in ('begin','begin_mixed') then
   select * into v_q from tanulo_private.challenges where user_id=v_uid and closed_at is null;
   if not found then
     select c.id into v_card from tanulo_private.cards c left join tanulo_private.progress p on p.card_id=c.id and p.user_id=v_uid
     where coalesce(p.completed,0)<10 and (p.last_day is null or p.last_day<v_today) order by random() limit 1;
     if v_card is null then return jsonb_build_object('challenge',null);end if;
     insert into tanulo_private.progress(user_id,card_id) values(v_uid,v_card) on conflict do nothing;
     select * into v_progress from tanulo_private.progress where user_id=v_uid and card_id=v_card;
     v_task:=null;
     if p_action='begin_mixed' then
       select (count(*)%3)::integer into v_task_index from tanulo_private.challenges where user_id=v_uid and closed_at is not null and not canceled;
       select tasks->v_task_index into v_task from tanulo_private.cards where id=v_card;
       if v_task is null or jsonb_typeof(v_task->'answers') is distinct from 'array' then raise exception 'A feladat még nem érhető el. Frissítsd az alkalmazást.';end if;
     end if;
     insert into tanulo_private.challenges(user_id,card_id,cycle,amount,task) values(v_uid,v_card,v_progress.cycle,v_rewards[v_progress.completed+1],v_task) returning * into v_q;
   end if;
   if p_action='begin' and v_q.task is not null then raise exception 'Új feladattípus érhető el. Nyomd meg a Frissítés gombot.';end if;
   return jsonb_build_object('challenge',jsonb_build_object('id',v_q.id,'card_id',v_q.card_id,'amount',v_q.amount,'attempts',v_q.attempts,'closed',false,'task',v_q.task-'answers'-'solution'));
 end if;

 if p_action='answer' then
   v_request:=(p_payload->>'request_id')::uuid;v_answer:=trim(p_payload->>'answer');
   if v_request is null or v_answer is null or length(v_answer) not between 1 and 120 or tanulo_private.normalized(v_answer)='' then raise exception 'Add meg a feladat megoldását.';end if;
   select * into v_old from tanulo_private.submissions where request_id=v_request;
   if found then
     if v_old.user_id<>v_uid or v_old.challenge_id<>(p_payload->>'challenge_id')::uuid or v_old.answer<>v_answer then raise exception 'A kérésazonosító már másik beküldéshez tartozik.';end if;
     return v_old.response||jsonb_build_object('state',tanulo_private.snapshot(v_uid));
   end if;
   select * into v_q from tanulo_private.challenges where id=(p_payload->>'challenge_id')::uuid and user_id=v_uid for update;
   if not found then raise exception 'A feladat nem található a saját feladataid között.' using errcode='42501';end if;
   select coalesce(v_q.task->>'solution',c.display_name) into v_solution from tanulo_private.cards c where c.id=v_q.card_id;
   if v_q.closed_at is not null then
     return jsonb_build_object('solution',v_solution,'closed',true,'correct',v_q.correct,'canceled',v_q.canceled,'attempts',v_q.attempts,'awarded',case when v_q.correct then v_q.amount else 0 end,'state',tanulo_private.snapshot(v_uid));
   end if;
   select exists(select 1 from tanulo_private.cards c cross join lateral jsonb_array_elements_text(coalesce(v_q.task->'answers',to_jsonb(c.answers))) a(value) where c.id=v_q.card_id and tanulo_private.normalized(a.value)=tanulo_private.normalized(v_answer)) into v_correct;
   update tanulo_private.challenges set attempts=attempts+1,correct=v_correct,closed_at=case when v_correct or attempts+1>=4 then now() else null end where id=v_q.id returning * into v_q;
   if v_q.closed_at is not null then
     update tanulo_private.progress set completed=completed+1,last_day=v_today where user_id=v_uid and card_id=v_q.card_id and cycle=v_q.cycle and completed<10;
     if not found then raise exception 'A jutalmazási ciklus megváltozott. Indíts új feladatot.';end if;
     if v_correct then insert into tanulo_private.ledger(user_id,card_id,challenge_id,kind,amount,actor_id) values(v_uid,v_q.card_id,v_q.id,'reward',v_q.amount,v_uid);end if;
   end if;
   v_result:=jsonb_build_object('solution',case when v_q.closed_at is not null then v_solution else null end,'closed',v_q.closed_at is not null,'correct',v_correct,'attempts',v_q.attempts,'awarded',case when v_correct then v_q.amount else 0 end);
   insert into tanulo_private.submissions(request_id,user_id,challenge_id,answer,response) values(v_request,v_uid,v_q.id,v_answer,v_result);
   return v_result||jsonb_build_object('state',tanulo_private.snapshot(v_uid));
 end if;

 if v_me.role<>'office' then raise exception 'Ehhez a művelethez irodai jogosultság szükséges.' using errcode='42501';end if;
 if p_action='office' then
   return jsonb_build_object('rewards',(select to_jsonb(rewards) from tanulo_private.settings where id),
   'members',coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name,'custom_rewards',m.custom_rewards,
    'balance',coalesce((select sum(l.amount) from tanulo_private.ledger l where l.user_id=m.user_id),0),
    'earned',coalesce((select sum(l.amount) from tanulo_private.ledger l where l.user_id=m.user_id and l.kind<>'payout'),0),
    'paid',coalesce((select -sum(l.amount) from tanulo_private.ledger l where l.user_id=m.user_id and l.kind='payout'),0),
    'correct',(select count(*) from tanulo_private.challenges c where c.user_id=m.user_id and c.correct))) from tanulo_private.members m where m.active),'[]'::jsonb));
 end if;
 if p_action not in ('admin','schedule') then raise exception 'Ismeretlen művelet.';end if;
 v_request:=(p_payload->>'request_id')::uuid;if v_request is null then raise exception 'Hiányzó kérésazonosító.';end if;
 select * into v_event from tanulo_private.admin_events where request_id=v_request;
 if found then
   if v_event.actor_id<>v_uid or v_event.payload<>p_payload or v_event.action<>p_action then raise exception 'A kérésazonosító már foglalt.';end if;
   return jsonb_build_object('ok',true);
 end if;
 if p_action='schedule' then
   if jsonb_typeof(p_payload->'rewards') is distinct from 'array' or jsonb_array_length(p_payload->'rewards')<>10 then raise exception 'Pontosan tíz jutalomösszeg szükséges.';end if;
   select array_agg((r#>>'{}')::integer order by ord) into v_rewards from jsonb_array_elements(p_payload->'rewards') with ordinality as t(r,ord);
   if not (0<=all(v_rewards) and 10000>=all(v_rewards)) or array_position(v_rewards,null) is not null then raise exception 'A díjak 0 és 10 000 Ft közötti egész összegek lehetnek.';end if;
   update tanulo_private.settings set rewards=v_rewards where id;
 else
   v_action:=p_payload->>'action';v_target_id:=(p_payload->>'user_id')::uuid;v_note:=trim(p_payload->>'note');
   if v_note is null or length(v_note) not between 5 and 400 then raise exception 'Legalább öt karakteres, legfeljebb 400 karakteres indoklás szükséges.';end if;
   select * into v_target from tanulo_private.members where user_id=v_target_id and active for update;
   if not found then raise exception 'A dolgozó nem található.';end if;
   if v_action in ('payout','adjust') then
     v_amount:=(p_payload->>'amount')::integer;
     if v_amount is null or v_amount=0 or abs(v_amount::bigint)>1000000 then raise exception 'Érvénytelen összeg.';end if;
     select coalesce(sum(amount),0) into v_balance from tanulo_private.ledger where user_id=v_target_id;
     if v_action='payout' then if v_amount<1 or v_amount>v_balance then raise exception 'Csak a rendelkezésre álló egyenleg fizethető ki.';end if;v_amount:=-v_amount;
     elsif v_balance+v_amount<0 then raise exception 'A korrekció nem eredményezhet negatív egyenleget.';end if;
     insert into tanulo_private.ledger(user_id,request_id,kind,amount,note,actor_id) values(v_target_id,v_request,case when v_action='payout' then 'payout' else 'adjust' end,v_amount,v_note,v_uid);
   elsif v_action='reset' then
     update tanulo_private.challenges set closed_at=now(),canceled=true where user_id=v_target_id and closed_at is null;
     update tanulo_private.progress set completed=0,cycle=cycle+1,last_day=null where user_id=v_target_id;
   elsif v_action='override' then
     if p_payload->'rewards'='null'::jsonb then v_rewards:=null;
     else
       if jsonb_typeof(p_payload->'rewards') is distinct from 'array' or jsonb_array_length(p_payload->'rewards')<>10 then raise exception 'Pontosan tíz összeg szükséges.';end if;
       select array_agg((r#>>'{}')::integer order by ord) into v_rewards from jsonb_array_elements(p_payload->'rewards') with ordinality as t(r,ord);
       if not (0<=all(v_rewards) and 10000>=all(v_rewards)) or array_position(v_rewards,null) is not null then raise exception 'Érvénytelen jutalomsorrend.';end if;
     end if;
     update tanulo_private.members set custom_rewards=v_rewards where user_id=v_target_id;
   else raise exception 'Ismeretlen irodai művelet.';end if;
 end if;
 insert into tanulo_private.admin_events(request_id,actor_id,target_id,action,payload) values(v_request,v_uid,v_target_id,p_action,p_payload);
 return jsonb_build_object('ok',true);
end;
$function$
;


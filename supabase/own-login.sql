-- Tanuló 1.0.1: saját, adminisztrátor által aktivált belépések.
-- Kizárólag tanulo_private és public.tanulo_* objektumokat módosít.
-- A meglévő auth-fiókok jelszavát, munkamenetét és más alkalmazás adatait nem módosítja.
begin;
create table if not exists tanulo_private.login_accounts (
  login_name text primary key check (login_name in ('adam','agi','attila','bendeguz','gabor','gyula','mark','tamas','zoltan')),
  display_name text not null,
  role text not null check (role in ('learner','office')),
  auth_user_id uuid unique,
  active boolean not null default false,
  activated_at timestamptz,
  check (not active or auth_user_id is not null)
);
alter table tanulo_private.login_accounts enable row level security;
revoke all on tanulo_private.login_accounts from public,anon,authenticated;
grant usage on schema tanulo_private to service_role;
insert into tanulo_private.login_accounts(login_name,display_name,role) values
('adam','Ádám','learner'),('agi','Ági','office'),('attila','Attila','learner'),
('bendeguz','Bendegúz','learner'),('gabor','Gábor','learner'),('gyula','Gyula','learner'),
('mark','Márk','learner'),('tamas','Tamás','office'),('zoltan','Zoltán','learner')
on conflict(login_name) do nothing;

-- A korábbi összekapcsolás csak a Tanuló saját tagsági táblájában szűnik meg.
-- Az előzményeket megőrizzük; más alkalmazás fiókjait nem töröljük és nem módosítjuk.
update tanulo_private.members m set active=false
where m.active and not exists (
 select 1 from tanulo_private.login_accounts a where a.auth_user_id=m.user_id and a.active
);

create or replace function tanulo_private.has_own_login(p_user_id uuid) returns boolean
language sql stable security invoker set search_path='' as $$
select exists (
 select 1 from tanulo_private.login_accounts a join auth.users u on u.id=a.auth_user_id
 where a.auth_user_id=p_user_id and a.active
 and u.email=a.login_name||'@tanulo.diszkertek.hu'
 and u.raw_app_meta_data->'tanulo_managed'='true'::jsonb
);
$$;
revoke all on function tanulo_private.has_own_login(uuid) from public,anon,authenticated;

-- Nyilvános, nem érzékeny készenléti jelzés: kizárólag egy logikai értéket ad vissza.
-- Nem ellenőriz PIN-t, nem ad ki azonosítót, szerepet vagy személyes eredményt.
create or replace function tanulo_private.login_ready(p_login_name text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from tanulo_private.login_accounts a
 where a.login_name=p_login_name and a.active and tanulo_private.has_own_login(a.auth_user_id));
$$;
create or replace function public.tanulo_login_ready(p_login_name text) returns boolean
language sql security invoker set search_path='' as $$ select tanulo_private.login_ready(p_login_name); $$;
revoke all on function tanulo_private.login_ready(text) from public;
revoke all on function public.tanulo_login_ready(text) from public;
grant usage on schema tanulo_private to anon;
grant execute on function tanulo_private.login_ready(text) to anon,authenticated;
grant execute on function public.tanulo_login_ready(text) to anon,authenticated;

-- Kizárólag helyi adminisztrációhoz, service_role hitelesítéssel használható.
-- A PIN-t ez a függvény nem kapja meg és nem tárolja.
create or replace function tanulo_private.account_admin(p_action text,p_login_name text,p_user_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_account tanulo_private.login_accounts;v_user auth.users;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Ehhez rendszergazdai hitelesítés szükséges.' using errcode='42501';end if;
 select * into v_account from tanulo_private.login_accounts where login_name=p_login_name for update;
 if not found then raise exception 'Ismeretlen Tanuló-név.';end if;
 select * into v_user from auth.users where email=v_account.login_name||'@tanulo.diszkertek.hu';
 if p_action='status' then
   if v_user.id is not null and v_user.raw_app_meta_data->'tanulo_managed' is distinct from 'true'::jsonb then
     raise exception 'Ez a Tanuló-azonosító már foglalt; a meglévő fiókhoz nem nyúltunk.';
   end if;
   return jsonb_build_object('name',v_account.display_name,'active',v_account.active,
     'user_id',v_user.id,'has_pin',coalesce(v_user.encrypted_password,'')<>'');
 end if;
 if p_action<>'activate' then raise exception 'Ismeretlen adminisztrációs művelet.';end if;
 if v_user.id is null or v_user.id is distinct from p_user_id
 or v_user.raw_app_meta_data->'tanulo_managed' is distinct from 'true'::jsonb then
   raise exception 'Csak az adott névhez tartozó saját Tanuló-fiók aktiválható.';
 end if;
 if coalesce(v_user.encrypted_password,'')='' or v_user.email_confirmed_at is null then
   raise exception 'Az aktiváláshoz előbb a tulajdonos által megadott PIN-t kell beállítani.';
 end if;
 if v_account.auth_user_id is not null and v_account.auth_user_id<>v_user.id then
   raise exception 'Ez a Tanuló-név már másik saját fiókhoz tartozik.';
 end if;
 insert into tanulo_private.members(user_id,display_name,role,active)
 values(v_user.id,v_account.display_name,v_account.role,true)
 on conflict(user_id) do update set display_name=excluded.display_name,role=excluded.role,active=true;
 update tanulo_private.login_accounts set auth_user_id=v_user.id,active=true,
 activated_at=coalesce(activated_at,now()) where login_name=p_login_name;
 return jsonb_build_object('active',true,'name',v_account.display_name);
end;
$$;
create or replace function public.tanulo_account_admin(p_action text,p_login_name text,p_user_id uuid default null) returns jsonb
language sql security invoker set search_path='' as $$ select tanulo_private.account_admin(p_action,p_login_name,p_user_id); $$;
revoke all on function tanulo_private.account_admin(text,text,uuid) from public,anon,authenticated;
revoke all on function public.tanulo_account_admin(text,text,uuid) from public,anon,authenticated;
grant execute on function tanulo_private.account_admin(text,text,uuid) to service_role;
grant execute on function public.tanulo_account_admin(text,text,uuid) to service_role;

create or replace function tanulo_private.api(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid:=auth.uid(); v_me tanulo_private.members; v_target tanulo_private.members;
 v_q tanulo_private.challenges; v_progress tanulo_private.progress; v_old tanulo_private.submissions;
 v_today date:=(now() at time zone 'Europe/Budapest')::date;
 v_card text; v_rewards integer[]; v_request uuid; v_correct boolean; v_answer text;
 v_result jsonb; v_amount integer; v_action text; v_target_id uuid; v_note text; v_balance bigint;
 v_event tanulo_private.admin_events;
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

 if p_action='begin' then
   select * into v_q from tanulo_private.challenges where user_id=v_uid and closed_at is null;
   if not found then
     select c.id into v_card from tanulo_private.cards c left join tanulo_private.progress p on p.card_id=c.id and p.user_id=v_uid
     where coalesce(p.completed,0)<10 and (p.last_day is null or p.last_day<v_today) order by random() limit 1;
     if v_card is null then return jsonb_build_object('challenge',null);end if;
     insert into tanulo_private.progress(user_id,card_id) values(v_uid,v_card) on conflict do nothing;
     select * into v_progress from tanulo_private.progress where user_id=v_uid and card_id=v_card;
     insert into tanulo_private.challenges(user_id,card_id,cycle,amount) values(v_uid,v_card,v_progress.cycle,v_rewards[v_progress.completed+1]) returning * into v_q;
   end if;
   return jsonb_build_object('challenge',jsonb_build_object('id',v_q.id,'card_id',v_q.card_id,'amount',v_q.amount,'attempts',v_q.attempts,'closed',false));
 end if;

 if p_action='answer' then
   v_request:=(p_payload->>'request_id')::uuid;v_answer:=trim(p_payload->>'answer');
   if v_request is null or v_answer is null or length(v_answer) not between 1 and 120 or tanulo_private.normalized(v_answer)='' then raise exception 'Írd be a növény magyar nevét.';end if;
   select * into v_old from tanulo_private.submissions where request_id=v_request;
   if found then
     if v_old.user_id<>v_uid or v_old.challenge_id<>(p_payload->>'challenge_id')::uuid or v_old.answer<>v_answer then raise exception 'A kérésazonosító már másik beküldéshez tartozik.';end if;
     return v_old.response||jsonb_build_object('state',tanulo_private.snapshot(v_uid));
   end if;
   select * into v_q from tanulo_private.challenges where id=(p_payload->>'challenge_id')::uuid and user_id=v_uid for update;
   if not found then raise exception 'A feladat nem található a saját feladataid között.' using errcode='42501';end if;
   if v_q.closed_at is not null then
     return jsonb_build_object('closed',true,'correct',v_q.correct,'canceled',v_q.canceled,'attempts',v_q.attempts,'awarded',case when v_q.correct then v_q.amount else 0 end,'state',tanulo_private.snapshot(v_uid));
   end if;
   select exists(select 1 from tanulo_private.cards c,unnest(c.answers) a where c.id=v_q.card_id and tanulo_private.normalized(a)=tanulo_private.normalized(v_answer)) into v_correct;
   update tanulo_private.challenges set attempts=attempts+1,correct=v_correct,closed_at=case when v_correct or attempts+1>=4 then now() else null end where id=v_q.id returning * into v_q;
   if v_q.closed_at is not null then
     update tanulo_private.progress set completed=completed+1,last_day=v_today where user_id=v_uid and card_id=v_q.card_id and cycle=v_q.cycle and completed<10;
     if not found then raise exception 'A jutalmazási ciklus megváltozott. Indíts új feladatot.';end if;
     if v_correct then insert into tanulo_private.ledger(user_id,card_id,challenge_id,kind,amount,actor_id) values(v_uid,v_q.card_id,v_q.id,'reward',v_q.amount,v_uid);end if;
   end if;
   v_result:=jsonb_build_object('closed',v_q.closed_at is not null,'correct',v_correct,'attempts',v_q.attempts,'awarded',case when v_correct then v_q.amount else 0 end);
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
$$;


create or replace function public.tanulo_api(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select tanulo_private.api(p_action,p_payload); $$;
revoke all on function tanulo_private.normalized(text) from public,anon,authenticated;
revoke all on function tanulo_private.snapshot(uuid) from public,anon,authenticated;
revoke all on function tanulo_private.api(text,jsonb) from public,anon,authenticated;
grant execute on function tanulo_private.api(text,jsonb) to authenticated;
revoke all on function public.tanulo_api(text,jsonb) from public,anon;
grant execute on function public.tanulo_api(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

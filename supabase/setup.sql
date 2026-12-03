-- Díszkertek Tanuló 1.0.0. Futtatás: a Kassza Supabase-projekt SQL Editorában.
-- Csak a tanulo_private séma és public.tanulo_api új objektumait kezeli.
-- Nem módosít meglévő munkalap-, napi- vagy kasszaadatokat, fiókokat és jogosultságokat.
begin;
create schema if not exists tanulo_private;
revoke all on schema tanulo_private from public, anon, authenticated;
grant usage on schema tanulo_private to authenticated;

create table if not exists tanulo_private.members (
  user_id uuid primary key,
  display_name text not null check (length(display_name) between 1 and 80),
  role text not null default 'learner' check (role in ('learner','office')),
  active boolean not null default true,
  custom_rewards integer[] check (custom_rewards is null or (array_length(custom_rewards,1)=10 and 0<=all(custom_rewards) and 10000>=all(custom_rewards)))
);
create table if not exists tanulo_private.cards (
  id text primary key,
  display_name text not null,
  answers text[] not null check (cardinality(answers)>0)
);
create table if not exists tanulo_private.settings (
  id boolean primary key default true check(id),
  rewards integer[] not null check (array_length(rewards,1)=10 and 0<=all(rewards) and 10000>=all(rewards))
);
create table if not exists tanulo_private.progress (
  user_id uuid not null references tanulo_private.members(user_id),
  card_id text not null references tanulo_private.cards(id),
  cycle integer not null default 1 check (cycle>=1),
  completed integer not null default 0 check (completed between 0 and 10),
  last_day date,
  primary key (user_id,card_id)
);
create table if not exists tanulo_private.challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references tanulo_private.members(user_id),
  card_id text not null references tanulo_private.cards(id),
  cycle integer not null,
  amount integer not null check (amount between 0 and 10000),
  attempts integer not null default 0 check (attempts between 0 and 4),
  correct boolean not null default false,
  canceled boolean not null default false,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  task jsonb
);
create unique index if not exists tanulo_one_open_per_kind on tanulo_private.challenges(user_id,(coalesce(task->>'kind','recognition'))) where closed_at is null;
create unique index if not exists tanulo_one_open_per_card on tanulo_private.challenges(user_id,card_id) where closed_at is null;
create index if not exists tanulo_challenges_user on tanulo_private.challenges(user_id,created_at desc);
create table if not exists tanulo_private.ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references tanulo_private.members(user_id),
  card_id text references tanulo_private.cards(id),
  challenge_id uuid unique references tanulo_private.challenges(id),
  request_id uuid unique,
  kind text not null check (kind in ('reward','payout','adjust')),
  amount integer not null check (amount between -1000000 and 1000000),
  note text not null default '',
  actor_id uuid not null,
  created_at timestamptz not null default now(),
  check ((kind='reward' and amount>=0 and challenge_id is not null) or (kind='payout' and amount<0 and challenge_id is null) or (kind='adjust' and amount<>0 and challenge_id is null))
);
create index if not exists tanulo_ledger_user on tanulo_private.ledger(user_id,created_at desc);
create table if not exists tanulo_private.submissions (
  request_id uuid primary key,
  user_id uuid not null references tanulo_private.members(user_id),
  challenge_id uuid not null references tanulo_private.challenges(id),
  answer text not null check (length(answer) between 1 and 120),
  response jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists tanulo_submissions_challenge on tanulo_private.submissions(challenge_id);
create table if not exists tanulo_private.admin_events (
  request_id uuid primary key,
  actor_id uuid not null references tanulo_private.members(user_id),
  target_id uuid references tanulo_private.members(user_id),
  action text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);
alter table tanulo_private.members enable row level security;
alter table tanulo_private.cards enable row level security;
alter table tanulo_private.settings enable row level security;
alter table tanulo_private.progress enable row level security;
alter table tanulo_private.challenges enable row level security;
alter table tanulo_private.ledger enable row level security;
alter table tanulo_private.submissions enable row level security;
alter table tanulo_private.admin_events enable row level security;
revoke all on all tables in schema tanulo_private from public,anon,authenticated;

insert into tanulo_private.settings(id,rewards) values(true,array[100,20,30,40,50,60,70,80,90,100]) on conflict(id) do nothing;
insert into tanulo_private.cards(id,display_name,answers) values
('pyracantha','Tűztövis',array['tűztövis','közönséges tűztövis']),
('taxus','Tiszafa',array['tiszafa','közönséges tiszafa']),
('hedera','Borostyán',array['borostyán','közönséges borostyán']),
('ligustrum','Széleslevelű fagyal',array['széleslevelű fagyal','széles levelű fagyal','fagyal']),
('hosta','Útifűlevelű árnyékliliom',array['útifűlevelű árnyékliliom','útifű levelű árnyékliliom','árnyékliliom']),
('hemerocallis','Lángszínű sásliliom',array['lángszínű sásliliom','sásliliom']),
('spiraea','Kerti gyöngyvessző',array['kerti gyöngyvessző','gyöngyvessző']),
('forsythia','Hibrid aranycserje',array['hibrid aranycserje','aranycserje']),
('lavandula','Keskenylevelű levendula',array['keskenylevelű levendula','orvosi levendula','valódi levendula','levendula']),
('buddleja','Nyáriorgona',array['nyáriorgona','illatos nyáriorgona','nyári orgona'])
on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers;

create or replace function tanulo_private.normalized(p_text text) returns text
language sql immutable strict set search_path='' as $$
select regexp_replace(translate(lower(trim(p_text)),'áéíóöőúüű','aeiooouuu'),'[^a-z0-9]','','g');
$$;

create or replace function tanulo_private.snapshot(p_user uuid) returns jsonb
language sql stable set search_path='' as $$
select jsonb_build_object(
 'profile',jsonb_build_object('id',m.user_id,'name',m.display_name,'role',m.role),
 'balance',coalesce((select sum(l.amount) from tanulo_private.ledger l where l.user_id=p_user),0),
 'paid',coalesce((select -sum(l.amount) from tanulo_private.ledger l where l.user_id=p_user and l.kind='payout'),0),
 'correct',(select count(*) from tanulo_private.challenges c where c.user_id=p_user and c.correct),
 'rewards',to_jsonb(coalesce(m.custom_rewards,s.rewards)),
 'progress',coalesce((select jsonb_agg(jsonb_build_object('card_id',p.card_id,'completed',p.completed,'cycle',p.cycle,'last_day',p.last_day)) from tanulo_private.progress p where p.user_id=p_user),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.created_at desc) from (select l.card_id,l.kind,l.amount,l.note,l.created_at from tanulo_private.ledger l where l.user_id=p_user order by l.created_at desc,l.id limit 40) h),'[]'::jsonb)
) from tanulo_private.members m cross join tanulo_private.settings s where m.user_id=p_user;
$$;

-- Az egyetlen írható belépési pont. A jogosultság, a feladat, a próbálkozás és az összeg
-- ellenőrzése itt történik, a böngésző által küldött eredményt soha nem fogadjuk el.
-- Tanuló 1.0.1: saját, adminisztrátor által aktivált belépések.
-- Kizárólag tanulo_private és public.tanulo_* objektumokat módosít.
-- A meglévő auth-fiókok jelszavát, munkamenetét és más alkalmazás adatait nem módosítja.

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
-- Tanuló 1.1.0: vegyes feladatok. Kizárólag Tanuló-objektumok.
-- Meglévő elszámolás, hozzáférés, díjsorrend és napi/növényenkénti keret megmarad.
alter table tanulo_private.cards add column if not exists tasks jsonb;
alter table tanulo_private.challenges add column if not exists task jsonb;
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tűztövis","közönséges tűztövis"],"solution":"Tűztövis"},{"kind":"gap","prompt":"A tűztövis ősszel színes ___ díszít.","answers":["terméseivel","termésével"],"solution":"terméseivel"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tűztövis"},{"id":"b","label":"Széleslevelű fagyal"},{"id":"c","label":"Útifűlevelű árnyékliliom"}],"options":[{"id":"z","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"x","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"y","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}],"answers":["azbxcy"],"solution":"Tűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nSzéleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}]$tasks$::jsonb where id='pyracantha';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tiszafa","közönséges tiszafa"],"solution":"Tiszafa"},{"kind":"gap","prompt":"A tiszafa télen is megtartja tűleveleit: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tiszafa"},{"id":"b","label":"Útifűlevelű árnyékliliom"},{"id":"c","label":"Lángszínű sásliliom"}],"options":[{"id":"z","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"},{"id":"x","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"y","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}],"answers":["azbxcy"],"solution":"Tiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}]$tasks$::jsonb where id='taxus';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["borostyán","közönséges borostyán"],"solution":"Borostyán"},{"kind":"gap","prompt":"A borostyán ___ hajtásait tartsd távol az eresztől és a nyílásoktól.","answers":["kúszó","kapaszkodó"],"solution":"kúszó"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Borostyán"},{"id":"b","label":"Lángszínű sásliliom"},{"id":"c","label":"Kerti gyöngyvessző"}],"options":[{"id":"z","label":"Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"},{"id":"x","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"y","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}],"answers":["azbxcy"],"solution":"Borostyán: Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}]$tasks$::jsonb where id='hedera';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["széleslevelű fagyal","széles levelű fagyal","fagyal"],"solution":"Széleslevelű fagyal"},{"kind":"gap","prompt":"A fagyalból nevelt sövényt rendszeres ___ tartjuk formában.","answers":["nyírással","sövénynyírással","metszéssel"],"solution":"nyírással"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Széleslevelű fagyal"},{"id":"b","label":"Kerti gyöngyvessző"},{"id":"c","label":"Hibrid aranycserje"}],"options":[{"id":"z","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"x","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"y","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}],"answers":["azbxcy"],"solution":"Széleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}]$tasks$::jsonb where id='ligustrum';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["útifűlevelű árnyékliliom","útifű levelű árnyékliliom","árnyékliliom"],"solution":"Útifűlevelű árnyékliliom"},{"kind":"gap","prompt":"Az árnyékliliom levelein látható rágásnyomokat gyakran ___ okozzák.","answers":["csigák","meztelencsigák"],"solution":"meztelencsigák"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Útifűlevelű árnyékliliom"},{"id":"b","label":"Hibrid aranycserje"},{"id":"c","label":"Keskenylevelű levendula"}],"options":[{"id":"z","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"x","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"y","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}],"answers":["azbxcy"],"solution":"Útifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}]$tasks$::jsonb where id='hosta';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["lángszínű sásliliom","sásliliom"],"solution":"Lángszínű sásliliom"},{"kind":"gap","prompt":"A sásliliom beállt tövét szétválasztva új növényeket kapunk. Ez a szaporítási mód a ___.","answers":["tőosztás"],"solution":"tőosztás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Lángszínű sásliliom"},{"id":"b","label":"Keskenylevelű levendula"},{"id":"c","label":"Nyáriorgona"}],"options":[{"id":"z","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"x","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"y","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}],"answers":["azbxcy"],"solution":"Lángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}]$tasks$::jsonb where id='hemerocallis';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["kerti gyöngyvessző","gyöngyvessző"],"solution":"Kerti gyöngyvessző"},{"kind":"gap","prompt":"A kerti gyöngyvesszőt a ___ után alakítsd és ritkítsd.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Kerti gyöngyvessző"},{"id":"b","label":"Nyáriorgona"},{"id":"c","label":"Arany bambusz"}],"options":[{"id":"z","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"x","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"y","label":"Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."}],"answers":["azbxcy"],"solution":"Kerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nArany bambusz: Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."}]$tasks$::jsonb where id='spiraea';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["hibrid aranycserje","aranycserje"],"solution":"Hibrid aranycserje"},{"kind":"gap","prompt":"Az aranycserjét közvetlenül ___ után metsszük.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Hibrid aranycserje"},{"id":"b","label":"Arany bambusz"},{"id":"c","label":"Törpebambusz (Pleioblastus 'Chino Tsuboi')"}],"options":[{"id":"z","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"x","label":"Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."},{"id":"y","label":"Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."}],"answers":["azbxcy"],"solution":"Hibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nArany bambusz: Bambusz, amelynek kezdetben zöld szára később aranysárga lesz.\nTörpebambusz: Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."}]$tasks$::jsonb where id='forsythia';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["keskenylevelű levendula","orvosi levendula","valódi levendula","levendula"],"solution":"Keskenylevelű levendula"},{"kind":"gap","prompt":"A levendula napos helyet és jó ___ talajt szeret.","answers":["vízelvezetésű","vízáteresztő"],"solution":"vízelvezetésű"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Keskenylevelű levendula"},{"id":"b","label":"Törpebambusz (Pleioblastus 'Chino Tsuboi')"},{"id":"c","label":"Törpebambusz (Fargesia 'Asian Wonder')"}],"options":[{"id":"z","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"x","label":"Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."},{"id":"y","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."}],"answers":["azbxcy"],"solution":"Keskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nTörpebambusz: Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel.\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."}]$tasks$::jsonb where id='lavandula';
update tanulo_private.cards set tasks=$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["nyáriorgona","illatos nyáriorgona","nyári orgona"],"solution":"Nyáriorgona"},{"kind":"gap","prompt":"A nyáriorgonát kora ___ metsszük vissza.","answers":["tavasszal"],"solution":"tavasszal"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Nyáriorgona"},{"id":"b","label":"Törpebambusz (Fargesia 'Asian Wonder')"},{"id":"c","label":"Törpebambusz (Pleioblastus pumilus)"}],"options":[{"id":"z","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"x","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."},{"id":"y","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."}],"answers":["azbxcy"],"solution":"Nyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m.\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."}]$tasks$::jsonb where id='buddleja';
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


-- Tanuló 1.2.0: közvetlen típusválasztás. A korábbi nyitott feladatok megmaradnak.
-- Egy növényhez egyszerre egy nyitott feladat tartozhat; a napi és tízes keret közös.
-- A felhasználó sorzárja továbbra is sorosítja a kiadást és a jóváírást.
drop index if exists tanulo_private.tanulo_one_open;
create unique index if not exists tanulo_one_open_per_kind on tanulo_private.challenges(user_id,(coalesce(task->>'kind','recognition'))) where closed_at is null;
create unique index if not exists tanulo_one_open_per_card on tanulo_private.challenges(user_id,card_id) where closed_at is null;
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
 v_event tanulo_private.admin_events; v_task jsonb; v_task_index integer; v_solution text; v_kind text;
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
   v_kind:=case when p_action='begin_mixed' then p_payload->>'kind' else null end;
   if v_kind is not null and v_kind not in ('recognition','gap','matching') then raise exception 'Ismeretlen feladattípus.';end if;
   select * into v_q from tanulo_private.challenges
    where user_id=v_uid and closed_at is null
    and (v_kind is null or coalesce(task->>'kind','recognition')=v_kind)
    order by created_at,id limit 1;
   if not found then
     select c.id into v_card from tanulo_private.cards c left join tanulo_private.progress p on p.card_id=c.id and p.user_id=v_uid
     where coalesce(p.completed,0)<10 and (p.last_day is null or p.last_day<v_today)
     and not exists(select 1 from tanulo_private.challenges reserved where reserved.user_id=v_uid and reserved.card_id=c.id and reserved.closed_at is null)
     order by random() limit 1;
     if v_card is null then return jsonb_build_object('challenge',null);end if;
     insert into tanulo_private.progress(user_id,card_id) values(v_uid,v_card) on conflict do nothing;
     select * into v_progress from tanulo_private.progress where user_id=v_uid and card_id=v_card;
     v_task:=null;
     if p_action='begin_mixed' then
       if v_kind is null then
         select (count(*)%3)::integer into v_task_index from tanulo_private.challenges where user_id=v_uid and closed_at is not null and not canceled;
       else v_task_index:=case v_kind when 'recognition' then 0 when 'gap' then 1 else 2 end;end if;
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


notify pgrst,'reload schema';
-- NEWGARDEN-CARDS-START
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('pyracantha','Tűztövis',array['tűztövis','közönséges tűztövis'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tűztövis","közönséges tűztövis"],"solution":"Tűztövis"},{"kind":"gap","prompt":"A tűztövis ősszel színes ___ díszít.","answers":["terméseivel","termésével"],"solution":"terméseivel"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tűztövis"},{"id":"b","label":"Széleslevelű fagyal"},{"id":"c","label":"Útifűlevelű árnyékliliom"}],"options":[{"id":"z","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"x","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"y","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}],"answers":["azbxcy"],"solution":"Tűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nSzéleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('taxus','Tiszafa',array['tiszafa','közönséges tiszafa'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["tiszafa","közönséges tiszafa"],"solution":"Tiszafa"},{"kind":"gap","prompt":"A tiszafa télen is megtartja tűleveleit: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Tiszafa"},{"id":"b","label":"Útifűlevelű árnyékliliom"},{"id":"c","label":"Lángszínű sásliliom"}],"options":[{"id":"z","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"},{"id":"x","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"y","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}],"answers":["azbxcy"],"solution":"Tiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet\nÚtifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('hedera','Borostyán',array['borostyán','közönséges borostyán'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["borostyán","közönséges borostyán"],"solution":"Borostyán"},{"kind":"gap","prompt":"A borostyán ___ hajtásait tartsd távol az eresztől és a nyílásoktól.","answers":["kúszó","kapaszkodó"],"solution":"kúszó"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Borostyán"},{"id":"b","label":"Lángszínű sásliliom"},{"id":"c","label":"Kerti gyöngyvessző"}],"options":[{"id":"z","label":"Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak"},{"id":"x","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"y","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}],"answers":["azbxcy"],"solution":"Borostyán: Kapaszkodó, örökzöld kúszónövény; hajtásai a falra is feljutnak\nLángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ligustrum','Széleslevelű fagyal',array['széleslevelű fagyal','széles levelű fagyal','fagyal'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["széleslevelű fagyal","széles levelű fagyal","fagyal"],"solution":"Széleslevelű fagyal"},{"kind":"gap","prompt":"A fagyalból nevelt sövényt rendszeres ___ tartjuk formában.","answers":["nyírással","sövénynyírással","metszéssel"],"solution":"nyírással"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Széleslevelű fagyal"},{"id":"b","label":"Kerti gyöngyvessző"},{"id":"c","label":"Hibrid aranycserje"}],"options":[{"id":"z","label":"Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható"},{"id":"x","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"y","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}],"answers":["azbxcy"],"solution":"Széleslevelű fagyal: Fényes, tojásdad levelű sövénycserje; rendszeres nyírással alakítható\nKerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('hosta','Útifűlevelű árnyékliliom',array['útifűlevelű árnyékliliom','útifű levelű árnyékliliom','árnyékliliom'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["útifűlevelű árnyékliliom","útifű levelű árnyékliliom","árnyékliliom"],"solution":"Útifűlevelű árnyékliliom"},{"kind":"gap","prompt":"Az árnyékliliom levelein látható rágásnyomokat gyakran ___ okozzák.","answers":["csigák","meztelencsigák"],"solution":"meztelencsigák"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Útifűlevelű árnyékliliom"},{"id":"b","label":"Hibrid aranycserje"},{"id":"c","label":"Keskenylevelű levendula"}],"options":[{"id":"z","label":"Szív alakú, nagy levelek; a csigák rágása gyakran károsítja"},{"id":"x","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"y","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}],"answers":["azbxcy"],"solution":"Útifűlevelű árnyékliliom: Szív alakú, nagy levelek; a csigák rágása gyakran károsítja\nHibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('hemerocallis','Lángszínű sásliliom',array['lángszínű sásliliom','sásliliom'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["lángszínű sásliliom","sásliliom"],"solution":"Lángszínű sásliliom"},{"kind":"gap","prompt":"A sásliliom beállt tövét szétválasztva új növényeket kapunk. Ez a szaporítási mód a ___.","answers":["tőosztás"],"solution":"tőosztás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Lángszínű sásliliom"},{"id":"b","label":"Keskenylevelű levendula"},{"id":"c","label":"Nyáriorgona"}],"options":[{"id":"z","label":"Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható"},{"id":"x","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"y","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}],"answers":["azbxcy"],"solution":"Lángszínű sásliliom: Narancssárga virágú, keskeny levelű évelő; tőosztással szaporítható\nKeskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('spiraea','Kerti gyöngyvessző',array['kerti gyöngyvessző','gyöngyvessző'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["kerti gyöngyvessző","gyöngyvessző"],"solution":"Kerti gyöngyvessző"},{"kind":"gap","prompt":"A kerti gyöngyvesszőt a ___ után alakítsd és ritkítsd.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Kerti gyöngyvessző"},{"id":"b","label":"Nyáriorgona"},{"id":"c","label":"Arany bambusz"}],"options":[{"id":"z","label":"Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk"},{"id":"x","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"y","label":"Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."}],"answers":["azbxcy"],"solution":"Kerti gyöngyvessző: Tavasszal fehér virágokkal borított, íves ágú bokor; virágzás után ritkítjuk\nNyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nArany bambusz: Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('forsythia','Hibrid aranycserje',array['hibrid aranycserje','aranycserje'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["hibrid aranycserje","aranycserje"],"solution":"Hibrid aranycserje"},{"kind":"gap","prompt":"Az aranycserjét közvetlenül ___ után metsszük.","answers":["virágzás","elvirágzás"],"solution":"virágzás"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Hibrid aranycserje"},{"id":"b","label":"Arany bambusz"},{"id":"c","label":"Törpebambusz (Pleioblastus 'Chino Tsuboi')"}],"options":[{"id":"z","label":"Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük"},{"id":"x","label":"Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."},{"id":"y","label":"Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."}],"answers":["azbxcy"],"solution":"Hibrid aranycserje: Lombfakadás előtt sárgán virágzó cserje; virágzás után metsszük\nArany bambusz: Bambusz, amelynek kezdetben zöld szára később aranysárga lesz.\nTörpebambusz: Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('lavandula','Keskenylevelű levendula',array['keskenylevelű levendula','orvosi levendula','valódi levendula','levendula'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["keskenylevelű levendula","orvosi levendula","valódi levendula","levendula"],"solution":"Keskenylevelű levendula"},{"kind":"gap","prompt":"A levendula napos helyet és jó ___ talajt szeret.","answers":["vízelvezetésű","vízáteresztő"],"solution":"vízelvezetésű"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Keskenylevelű levendula"},{"id":"b","label":"Törpebambusz (Pleioblastus 'Chino Tsuboi')"},{"id":"c","label":"Törpebambusz (Fargesia 'Asian Wonder')"}],"options":[{"id":"z","label":"Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel"},{"id":"x","label":"Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."},{"id":"y","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."}],"answers":["azbxcy"],"solution":"Keskenylevelű levendula: Illatos, szürkészöld levelű félcserje; napot és jó vízelvezetést igényel\nTörpebambusz: Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel.\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('buddleja','Nyáriorgona',array['nyáriorgona','illatos nyáriorgona','nyári orgona'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["nyáriorgona","illatos nyáriorgona","nyári orgona"],"solution":"Nyáriorgona"},{"kind":"gap","prompt":"A nyáriorgonát kora ___ metsszük vissza.","answers":["tavasszal"],"solution":"tavasszal"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Nyáriorgona"},{"id":"b","label":"Törpebambusz (Fargesia 'Asian Wonder')"},{"id":"c","label":"Törpebambusz (Pleioblastus pumilus)"}],"options":[{"id":"z","label":"Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük"},{"id":"x","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."},{"id":"y","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."}],"answers":["azbxcy"],"solution":"Nyáriorgona: Nyári virágbugáit lepkék látogatják; kora tavasszal visszametsszük\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m.\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-dbb109dabf4a5333','Arany bambusz',array['Arany bambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Arany bambusz"],"solution":"Arany bambusz"},{"kind":"gap","prompt":"A növény télen is megtartja lombját: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Arany bambusz"},{"id":"b","label":"Törpebambusz (Pleioblastus pumilus)"},{"id":"c","label":"Japán nyílbambusz"}],"options":[{"id":"z","label":"Bambusz, amelynek kezdetben zöld szára később aranysárga lesz."},{"id":"x","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."},{"id":"y","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m."}],"answers":["azbxcy"],"solution":"Arany bambusz: Bambusz, amelynek kezdetben zöld szára később aranysárga lesz.\nTörpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m.\nJapán nyílbambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-6988a685451bb32c','Törpebambusz',array['Törpebambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Törpebambusz"],"solution":"Törpebambusz"},{"kind":"gap","prompt":"A 'Chino Tsuboi' bambusz sárgásfehéren csíkozott levelei miatt ___ lombú növény.","answers":["tarka","csíkos","csíkozott","mintás"],"solution":"tarka"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Törpebambusz (Pleioblastus 'Chino Tsuboi')"},{"id":"b","label":"Japán nyílbambusz"},{"id":"c","label":"Feketeszárú bambusz"}],"options":[{"id":"z","label":"Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel."},{"id":"x","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m."},{"id":"y","label":"A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek."}],"answers":["azbxcy"],"solution":"Törpebambusz: Kis termetű bambusz, hosszában sárgásfehéren csíkozott, keskeny levelekkel.\nJapán nyílbambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m.\nFeketeszárú bambusz: A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek."}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-af8bcb29b103d5fd','Törpebambusz',array['Törpebambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Törpebambusz"],"solution":"Törpebambusz"},{"kind":"gap","prompt":"A növény télen is megtartja lombját: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Törpebambusz (Fargesia 'Asian Wonder')"},{"id":"b","label":"Feketeszárú bambusz"},{"id":"c","label":"Tűztövis"}],"options":[{"id":"z","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m."},{"id":"x","label":"A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek."},{"id":"y","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"}],"answers":["azbxcy"],"solution":"Törpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 2-3 m.\nFeketeszárú bambusz: A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek.\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-bb151b7b30a5aad2','Törpebambusz',array['Törpebambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Törpebambusz"],"solution":"Törpebambusz"},{"kind":"gap","prompt":"A növény télen is megtartja lombját: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Törpebambusz (Pleioblastus pumilus)"},{"id":"b","label":"Tűztövis"},{"id":"c","label":"Tiszafa"}],"options":[{"id":"z","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m."},{"id":"x","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"y","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}],"answers":["azbxcy"],"solution":"Törpebambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 0.5-1 m.\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nTiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-f3d3eeb50e217c43','Japán nyílbambusz',array['Japán nyílbambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Japán nyílbambusz"],"solution":"Japán nyílbambusz"},{"kind":"gap","prompt":"A növény télen is megtartja lombját: ___ növény.","answers":["örökzöld"],"solution":"örökzöld"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Japán nyílbambusz"},{"id":"b","label":"Tűztövis"},{"id":"c","label":"Tiszafa"}],"options":[{"id":"z","label":"Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m."},{"id":"x","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"y","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}],"answers":["azbxcy"],"solution":"Japán nyílbambusz: Fényigény: Napra vagy félárnyékba. · Vízigény: Vízigényes. · Várható magasság: 3-4 m.\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nTiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
insert into tanulo_private.cards(id,display_name,answers,tasks) values ('ng-2ad5f881c09006b4','Feketeszárú bambusz',array['Feketeszárú bambusz'],$tasks$[{"kind":"recognition","prompt":"Mi a növény magyar neve?","answers":["Feketeszárú bambusz"],"solution":"Feketeszárú bambusz"},{"kind":"gap","prompt":"A feketeszárú bambusz fiatal szára olajzöld; körülbelül két év alatt ___ színű lesz.","answers":["fekete"],"solution":"fekete"},{"kind":"matching","prompt":"Párosítsd a növényt a jellemzőivel!","pairs":[{"id":"a","label":"Feketeszárú bambusz"},{"id":"b","label":"Tűztövis"},{"id":"c","label":"Tiszafa"}],"options":[{"id":"z","label":"A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek."},{"id":"x","label":"Tövises cserje, ősszel piros vagy narancsszínű termésekkel"},{"id":"y","label":"Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}],"answers":["azbxcy"],"solution":"Feketeszárú bambusz: A fiatalon olajzöld szárak nagyjából két év alatt feketére színeződnek.\nTűztövis: Tövises cserje, ősszel piros vagy narancsszínű termésekkel\nTiszafa: Lapos tűlevelű örökzöld; nőivarú tövein piros magköpeny fejlődhet"}]$tasks$::jsonb) on conflict(id) do update set display_name=excluded.display_name,answers=excluded.answers,tasks=excluded.tasks;
-- NEWGARDEN-CARDS-END
commit;

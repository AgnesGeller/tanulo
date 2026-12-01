-- Visszavont szerveres teszt. Nem marad tesztjutalom, progresszió vagy munkamenet.
begin;
do $$
declare
 u uuid; sid uuid:=gen_random_uuid(); q jsonb; r jsonb; again jsonb; payload jsonb;
 answer text; solution text; before_balance bigint; after_balance bigint; reward integer; kinds text[]:='{}'; c integer;
begin
 select m.user_id into u from tanulo_private.members m where m.active and m.role='learner' and tanulo_private.has_own_login(m.user_id) limit 1;
 if u is null then raise exception 'FAIL: nincs saját Tanuló tesztfiók';end if;
 -- Csak saját Tanuló-identitás, token nélkül, a végén ROLLBACK.
 insert into auth.sessions(id,user_id,created_at,updated_at,aal) values(sid,u,now(),now(),'aal1');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',sid)::text,true);
 update tanulo_private.challenges set closed_at=now(),canceled=true where user_id=u and closed_at is null;
 update tanulo_private.progress set completed=0,last_day=null where user_id=u;
 select coalesce(sum(amount),0) into before_balance from tanulo_private.ledger where user_id=u;
 for i in 1..6 loop
   q:=public.tanulo_api('begin_mixed','{}')->'challenge';
   if q->>'id' is null then raise exception 'FAIL: nincs feladat';end if;
   kinds:=array_append(kinds,q->'task'->>'kind');
   if q->'task'?'answers' or q->'task'?'solution' then raise exception 'FAIL: megoldás szivárgás';end if;
   if (public.tanulo_api('begin_mixed','{}')->'challenge')<>q then raise exception 'FAIL: a folytatás más feladatot adott';end if;
   begin perform public.tanulo_api('begin','{}');raise exception 'FAIL: régi kliens vegyes feladatot kapott';exception when raise_exception then if sqlerrm like 'FAIL:%' then raise;end if;end;
   select task->'answers'->>0,task->>'solution' into answer,solution from tanulo_private.challenges where id=(q->>'id')::uuid;
   payload:=jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',q->>'id','answer','szándékosan hibás válasz','amount',999999,'correct',true,'task',jsonb_build_object('answers',jsonb_build_array('szándékosan hibás válasz')));
   r:=public.tanulo_api('answer',payload);again:=public.tanulo_api('answer',payload);
   if (r->>'correct')::boolean or (r->>'closed')::boolean or (again->>'attempts')::integer<>1 or r->>'solution' is not null then raise exception 'FAIL: hamis jutalom vagy idempotencia';end if;
   if i<=3 then
     payload:=jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',q->>'id','answer',upper(answer));
     r:=public.tanulo_api('answer',payload);again:=public.tanulo_api('answer',payload);
     if not (r->>'correct')::boolean or not (r->>'closed')::boolean or (r->>'attempts')::integer<>2 or r->>'solution'<>solution then raise exception 'FAIL: helyes válasz vagy megoldás';end if;
     reward:=(q->>'amount')::integer;
     if (r->>'awarded')::integer<>reward then raise exception 'FAIL: rossz jutalom';end if;
     select count(*) into c from tanulo_private.ledger where challenge_id=(q->>'id')::uuid;
     if c<>1 then raise exception 'FAIL: ismételt jóváírás';end if;
     before_balance:=before_balance+reward;
   else
     for attempt in 2..4 loop
       r:=public.tanulo_api('answer',jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',q->>'id','answer','újabb hibás válasz'));
       if (r->>'attempts')::integer<>attempt or (attempt<4 and (r->>'closed')::boolean) then raise exception 'FAIL: próbálkozások';end if;
     end loop;
     if not (r->>'closed')::boolean or (r->>'awarded')::integer<>0 or r->>'solution'<>solution then raise exception 'FAIL: negyedik hiba';end if;
   end if;
   select coalesce(sum(amount),0) into after_balance from tanulo_private.ledger where user_id=u;
   if after_balance<>before_balance then raise exception 'FAIL: egyenleg';end if;
 end loop;
 if (select count(distinct value) from unnest(kinds) value)<>3 then raise exception 'FAIL: nem mindhárom típus';end if;
 insert into tanulo_private.progress(user_id,card_id,completed,last_day) select u,id,10,null from tanulo_private.cards on conflict(user_id,card_id) do update set completed=10,last_day=null;
 if public.tanulo_api('begin_mixed','{}')->'challenge'<>'null'::jsonb then raise exception 'FAIL: túlléphető tízes keret';end if;
 if has_table_privilege('authenticated','tanulo_private.cards','SELECT') or has_table_privilege('anon','tanulo_private.challenges','SELECT') then raise exception 'FAIL: közvetlen hozzáférés';end if;
 raise notice 'PASS: mindhárom típus, szerveres válaszellenőrzés, jutalom, három újrapróbálkozás, idempotencia, folytatás, tízes keret, megoldásvédelem';
end;
$$;
rollback;

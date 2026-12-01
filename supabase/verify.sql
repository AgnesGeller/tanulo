-- Az adatbázis telepítése után futtatható önellenőrzés.
-- Minden tesztadat tranzakcióban készül és ROLLBACK-kel megszűnik.
begin;
do $$
declare
 v_user uuid;v_session uuid;v_office uuid;v_office_session uuid;v_q jsonb;v_r jsonb;v_again jsonb;v_id uuid;v_req uuid;
 v_answer text;v_balance bigint;v_count integer;v_card text;v_claims text;v_before bigint;v_amount integer;v_payload jsonb;
begin
 if has_function_privilege('anon','public.tanulo_api(text,jsonb)','EXECUTE') then raise exception 'FAIL: anonymous RPC';end if;
 if has_table_privilege('authenticated','tanulo_private.ledger','INSERT') or has_table_privilege('authenticated','tanulo_private.cards','SELECT') then raise exception 'FAIL: direct table access';end if;
 select count(*) into v_count from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='tanulo_private' and c.relkind='r' and not c.relrowsecurity;
 if v_count<>0 then raise exception 'FAIL: RLS';end if;
 -- Más alkalmazás munkamenete Tanuló-tagság esetén sem engedhető be.
 select m.user_id,s.id into v_user,v_session from tanulo_private.members m join auth.sessions s on s.user_id=m.user_id where not tanulo_private.has_own_login(m.user_id) limit 1;
 if v_user is not null then
   update tanulo_private.members set active=true where user_id=v_user;
   perform set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','authenticated','session_id',v_session)::text,true);
   begin perform public.tanulo_api('state','{}');raise exception 'FAIL: another app identity accepted';exception when insufficient_privilege then null;end;
   update tanulo_private.members set active=false where user_id=v_user;
 end if;
 if has_function_privilege('anon','public.tanulo_account_admin(text,text,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.tanulo_account_admin(text,text,uuid)','EXECUTE') then raise exception 'FAIL: public provisioning';end if;
 if exists(select 1 from tanulo_private.members m where m.active and not tanulo_private.has_own_login(m.user_id)) then raise exception 'FAIL: linked identity active';end if;
 select m.user_id,s.id into v_user,v_session from tanulo_private.members m join auth.sessions s on s.user_id=m.user_id where m.role='learner' and m.active limit 1;
 select m.user_id,s.id into v_office,v_office_session from tanulo_private.members m join auth.sessions s on s.user_id=m.user_id where m.role='office' and m.active limit 1;
 if v_user is null or v_office is null then raise notice 'PASS: jogosultságok és elkülönítés. A pozitív jutalmazási tesztekhez aktivált saját Tanuló-PIN és két saját munkamenet szükséges.';return;end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_user,'role','authenticated','session_id',v_session)::text,true);
 begin perform public.tanulo_api('office','{}');raise exception 'FAIL: learner office access';exception when insufficient_privilege then null;end;
 -- A teszt csak a saját új Tanuló-adataihoz nyúl, és a végén visszavonja azokat.
 update tanulo_private.challenges set closed_at=now(),canceled=true where user_id=v_user and closed_at is null;
 update tanulo_private.progress set completed=0,last_day=null where user_id=v_user;
 select coalesce(sum(amount),0) into v_before from tanulo_private.ledger where user_id=v_user;
 v_q:=public.tanulo_api('begin','{}')->'challenge';v_id:=(v_q->>'id')::uuid;v_card:=v_q->>'card_id';
 if v_id is null then raise exception 'FAIL: challenge';end if;
 if (public.tanulo_api('begin','{}')->'challenge'->>'id')::uuid<>v_id then raise exception 'FAIL: resume';end if;
 select answers[1] into v_answer from tanulo_private.cards where id=v_card;
 v_req:=gen_random_uuid();v_payload:=jsonb_build_object('request_id',v_req,'challenge_id',v_id,'answer','hibás tesztválasz');
 v_r:=public.tanulo_api('answer',v_payload);v_again:=public.tanulo_api('answer',v_payload);
 if (v_again->>'attempts')::integer<>1 or (v_r->>'closed')::boolean then raise exception 'FAIL: wrong answer idempotency';end if;
 v_req:=gen_random_uuid();v_payload:=jsonb_build_object('request_id',v_req,'challenge_id',v_id,'answer',upper(v_answer));
 v_r:=public.tanulo_api('answer',v_payload);v_again:=public.tanulo_api('answer',v_payload);
 if not (v_r->>'correct')::boolean or not (v_r->>'closed')::boolean or (v_r->>'attempts')::integer<>2 then raise exception 'FAIL: retry success';end if;
 select count(*) into v_count from tanulo_private.ledger where challenge_id=v_id;
 if v_count<>1 then raise exception 'FAIL: duplicate reward';end if;
 v_amount:=(v_q->>'amount')::integer;
 select coalesce(sum(amount),0) into v_balance from tanulo_private.ledger where user_id=v_user;
 if v_balance<>v_before+v_amount then raise exception 'FAIL: reward amount';end if;
 -- Új napi feladatban ugyanaz a növény nem szerepelhet újra.
 v_q:=public.tanulo_api('begin','{}')->'challenge';
 if v_q->>'card_id'=v_card then raise exception 'FAIL: daily limit';end if;
 v_id:=(v_q->>'id')::uuid;
 for i in 1..4 loop
  v_r:=public.tanulo_api('answer',jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',v_id,'answer','biztosan hibás válasz'));
  if (v_r->>'attempts')::integer<>i then raise exception 'FAIL: attempt count';end if;
  if i<4 and (v_r->>'closed')::boolean then raise exception 'FAIL: too few retries';end if;
 end loop;
 if not (v_r->>'closed')::boolean or (v_r->>'awarded')::integer<>0 then raise exception 'FAIL: fourth wrong answer';end if;
 v_r:=public.tanulo_api('answer',jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',v_id,'answer','újabb hiba'));
 if (v_r->>'attempts')::integer<>4 then raise exception 'FAIL: fifth answer accepted';end if;
 -- A tízes plafon az összes növényre érvényes.
 insert into tanulo_private.progress(user_id,card_id,completed,last_day) select v_user,id,10,null from tanulo_private.cards on conflict(user_id,card_id) do update set completed=10,last_day=null;
 if public.tanulo_api('begin','{}')->'challenge'<>'null'::jsonb then raise exception 'FAIL: ten round cap';end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v_office,'role','authenticated','session_id',v_office_session)::text,true);
 v_req:=gen_random_uuid();v_payload:=jsonb_build_object('request_id',v_req,'action','reset','user_id',v_user,'note','Tranzakciós teszt, visszavonva.');
 perform public.tanulo_api('admin',v_payload);perform public.tanulo_api('admin',v_payload);
 if exists(select 1 from tanulo_private.progress where user_id=v_user and completed<>0) then raise exception 'FAIL: reset';end if;
 select coalesce(sum(amount),0) into v_balance from tanulo_private.ledger where user_id=v_user;
 if v_balance<>v_before+v_amount then raise exception 'FAIL: reset deleted earnings';end if;
 v_req:=gen_random_uuid();v_payload:=jsonb_build_object('request_id',v_req,'action','adjust','user_id',v_user,'amount',123,'note','Tranzakciós teszt, visszavonva.');
 perform public.tanulo_api('admin',v_payload);perform public.tanulo_api('admin',v_payload);
 select count(*) into v_count from tanulo_private.ledger where request_id=v_req;if v_count<>1 then raise exception 'FAIL: admin idempotency';end if;
 begin perform public.tanulo_api('admin',jsonb_build_object('request_id',gen_random_uuid(),'action','payout','user_id',v_user,'amount',1000001,'note','Túlzott kifizetés tesztje'));raise exception 'FAIL: overpayment';exception when raise_exception then if sqlerrm='FAIL: overpayment' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',gen_random_uuid(),'role','authenticated','session_id',gen_random_uuid())::text,true);
 begin perform public.tanulo_api('state','{}');raise exception 'FAIL: unknown user';exception when insufficient_privilege then null;end;
 raise notice 'PASS: authorization, RLS, retries, idempotency, reward, daily cap, ten-round cap, reset and admin accounting';
end;
$$;
rollback;

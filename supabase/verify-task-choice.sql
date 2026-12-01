-- Csak saját Tanuló-adatok, a teszt végén minden tesztmódosítás visszavonva.
begin;
do $$
declare u uuid; sid uuid:=gen_random_uuid(); gap jsonb; matching jsonb; recognition jsonb; resumed jsonb; result jsonb; payload jsonb; answer text; n integer;
begin
 select m.user_id into u from tanulo_private.members m where m.active and m.role='learner' and tanulo_private.has_own_login(m.user_id) limit 1;
 if u is null then raise exception 'FAIL: nincs saját Tanuló tesztfiók';end if;
 insert into auth.sessions(id,user_id,created_at,updated_at,aal) values(sid,u,now(),now(),'aal1');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',u,'role','authenticated','session_id',sid)::text,true);
 update tanulo_private.challenges set closed_at=now(),canceled=true where user_id=u and closed_at is null;
 update tanulo_private.progress set completed=0,last_day=null where user_id=u;
 gap:=public.tanulo_api('begin_mixed','{"kind":"gap"}')->'challenge';
 if gap->'task'->>'kind'<>'gap' or (gap->>'attempts')::integer<>0 then raise exception 'FAIL: nem választható rögtön mondatkiegészítés';end if;
 result:=public.tanulo_api('answer',jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',gap->>'id','answer','hibás tesztválasz'));
 matching:=public.tanulo_api('begin_mixed','{"kind":"matching"}')->'challenge';
 recognition:=public.tanulo_api('begin_mixed','{"kind":"recognition"}')->'challenge';
 if matching->'task'->>'kind'<>'matching' or recognition->'task'->>'kind'<>'recognition' then raise exception 'FAIL: típusválasztás';end if;
 if (select count(distinct value) from unnest(array[gap->>'card_id',matching->>'card_id',recognition->>'card_id']) value)<>3 then raise exception 'FAIL: ugyanarra a növényre több nyitott feladat';end if;
 resumed:=public.tanulo_api('begin_mixed','{"kind":"gap"}')->'challenge';
 if resumed->>'id'<>gap->>'id' or (resumed->>'attempts')::integer<>1 or resumed->>'amount'<>gap->>'amount' or resumed->'task'<>gap->'task' then raise exception 'FAIL: váltás elveszítette vagy lenullázta a feladatot';end if;
 select count(*) into n from tanulo_private.challenges where user_id=u and closed_at is null;
 if n<>3 then raise exception 'FAIL: újrakiadott nyitott feladat';end if;
 begin perform public.tanulo_api('begin_mixed','{"kind":"ismeretlen"}');raise exception 'FAIL: érvénytelen típus elfogadva';exception when raise_exception then if sqlerrm like 'FAIL:%' then raise;end if;end;
 select task->'answers'->>0 into answer from tanulo_private.challenges where id=(matching->>'id')::uuid;
 payload:=jsonb_build_object('request_id',gen_random_uuid(),'challenge_id',matching->>'id','answer',answer);
 result:=public.tanulo_api('answer',payload);perform public.tanulo_api('answer',payload);
 if not (result->>'correct')::boolean or (result->>'awarded')::integer<>(matching->>'amount')::integer then raise exception 'FAIL: párosítás díja';end if;
 select count(*) into n from tanulo_private.ledger where challenge_id=(matching->>'id')::uuid;
 if n<>1 then raise exception 'FAIL: dupla jutalom';end if;
 resumed:=public.tanulo_api('begin_mixed','{"kind":"matching"}')->'challenge';
 if resumed->>'card_id'=matching->>'card_id' then raise exception 'FAIL: napi keret típusváltással kijátszható';end if;
 if (public.tanulo_api('begin_mixed','{"kind":"gap"}')->'challenge'->>'attempts')::integer<>1 then raise exception 'FAIL: más típus lezárása lenullázta a próbálkozást';end if;
 raise notice 'PASS: közvetlen választás mindhárom típusra, félbehagyás, próbálkozásmegőrzés, közös napi keret és egyszeri jutalom';
end;
$$;
rollback;

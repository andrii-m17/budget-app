-- CARD-DUE: нагадування про платіж за кредитною карткою (застосовано чатом 28.11 на робочому й тестовому проєктах).
-- Тип card-deadline; тумблер installment_deadline і інтервал installment_days спільні з ОЧ (окремої колонки немає).
-- Не шлемо, якщо в записі картки за місяць платежу min_payment_done = true (галочка «Мінімальний платіж внесено») або balance = 0, а також для прихованої картки.
-- День платежу > останнього дня місяця → нагадування за останній день (як у build_installment_deadlines).
create or replace function public.build_card_deadlines(p_today date default ((now() at time zone 'Europe/Kyiv'))::date)
returns table(user_id uuid, title text, body text, data jsonb)
language plpgsql stable security definer set search_path to 'public' as $fn$
declare m record; n int; target date; tmonth date; tlast int; items jsonb; cnt int; names text; amt numeric; when_txt text; ids jsonb;
begin
  for m in select distinct fm.user_id, fm.family_id from public.family_members fm loop
    continue when not public.notif_enabled(m.user_id, 'installment_deadline') or public.is_quiet_now(m.user_id);
    n := public.notif_installment_days(m.user_id);
    target := p_today + n;
    tmonth := date_trunc('month', target)::date;
    tlast := extract(day from (tmonth + interval '1 month - 1 day'))::int;
    select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'amount', d.min_payment) order by b.name)
      into items
    from public.bank_accounts b
    left join lateral (select x.min_payment, x.min_payment_done, x.balance from public.debts x
                        where x.bank_account_id = b.id and x.deleted_at is null and x.month = tmonth
                        order by x.updated_at desc limit 1) d on true
    where b.family_id = m.family_id and b.deleted_at is null and b.payment_day is not null
      and (b.payment_day = extract(day from target)::int or (extract(day from target)::int = tlast and b.payment_day > tlast))
      and not exists (select 1 from public.hidden_entities h where h.entity_type = 'bank' and h.entity_id = b.id
                        and h.deleted_at is null and h.hidden_from_month <= tmonth)
      and coalesce(d.min_payment_done, false) = false
      and coalesce(d.balance, 1) <> 0;
    cnt := coalesce(jsonb_array_length(items), 0);
    continue when cnt = 0;
    when_txt := case n when 1 then 'завтра' else 'через ' || n || ' ' || public.pl_ua(n, 'день', 'дні', 'днів') end;
    if cnt = 1 then
      amt := nullif((items->0->>'amount')::numeric, 0);
      body := public.trunc_push(concat_ws(' · ', items->0->>'name',
                case when amt is not null then 'мін. ' || public.fmt_money_ua(amt) end,
                'до ' || public.fmt_date_ua(target)), 80);
      data := jsonb_build_object('type', 'card-deadline', 'tag', 'card-deadline', 'bankId', items->0->>'id');
      title := public.trunc_push('Платіж за карткою ' || when_txt, 40);
    else
      select string_agg(e->>'name', ' · ') into names from jsonb_array_elements(items) t(e);
      select jsonb_agg(e->'id') into ids from (select e from jsonb_array_elements(items) t(e) limit 10) s;
      body := public.trunc_push(names || ' · до ' || public.fmt_date_ua(target), 80);
      data := jsonb_build_object('type', 'card-deadline', 'tag', 'card-deadline', 'bankIds', ids);
      title := public.trunc_push('Платежі за картками ' || when_txt, 40);
    end if;
    user_id := m.user_id;
    return next;
  end loop;
end $fn$;
revoke all on function public.build_card_deadlines(date) from public, anon, authenticated;

create or replace function public.notify_debt_and_installment_deadlines()
returns void language plpgsql security definer set search_path to 'public' as $fn$
declare r record;
begin
  for r in select * from public.build_month_start() loop
    perform public.push_send(r.user_id, r.title, r.body, r.data);
  end loop;
  for r in select * from public.build_installment_deadlines() loop
    perform public.push_send(r.user_id, r.title, r.body, r.data);
  end loop;
  for r in select * from public.build_card_deadlines() loop  -- CARD-DUE 28.11
    perform public.push_send(r.user_id, r.title, r.body, r.data);
  end loop;
end $fn$;

-- Приховування деталей (hide_details) для card-deadline у push_send і push_resend: «Money Tree» / «Наближається платіж за карткою».
-- Точкова заміна в чинному тексті функцій (зберігає адресу проєкту); повторний запуск нічого не змінює.
do $p$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.push_send(uuid,text,text,jsonb)'::regprocedure);
  if position('card-deadline' in d) = 0 then
    d2 := replace(d, '''other-actor-deleted'', ''installment-deadline'') then', '''other-actor-deleted'', ''installment-deadline'', ''card-deadline'') then');
    d2 := replace(d2, 'elsif v_type = ''other-actor-deleted'' then', 'elsif v_type = ''card-deadline'' then' || chr(10) || '      v_ptitle := ''Money Tree''; v_pbody := ''Наближається платіж за карткою'';' || chr(10) || '    elsif v_type = ''other-actor-deleted'' then');
    if position('платіж за карткою' in d2) = 0 then raise exception 'push_send: заміна не відбулась'; end if;
    execute d2;
  end if;
  d := pg_get_functiondef('public.push_resend(uuid,uuid[],integer)'::regprocedure);
  if position('card-deadline' in d) = 0 then
    d2 := replace(d, '''other-actor-deleted'', ''installment-deadline'') then', '''other-actor-deleted'', ''installment-deadline'', ''card-deadline'') then');
    d2 := replace(d2, 'elsif v_type = ''other-actor-deleted'' then', 'elsif v_type = ''card-deadline'' then' || chr(10) || '      v_t := ''Money Tree''; v_b := ''Наближається платіж за карткою'';' || chr(10) || '    elsif v_type = ''other-actor-deleted'' then');
    if position('платіж за карткою' in d2) = 0 then raise exception 'push_resend: заміна не відбулась'; end if;
    execute d2;
  end if;
end $p$;

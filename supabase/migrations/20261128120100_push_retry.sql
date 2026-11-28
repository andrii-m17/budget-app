-- PUSH-RETRY: повтори тимчасових збоїв доставки (застосовано чатом 28.11; робочий — з розкладом, тестовий — без pg_net/pg_cron, лише функції).
-- Адреса функції — робочого проєкту (як у push_send у baseline); на тестовому в push_resend стоїть адреса тестового.
-- push_resend: бере title/body/data з архіву user_notifications за data->>'push_id', застосовує hide_details так само, як push_send,
--   викликає send-push-notification з тим самим push_id, attempt і only_subs; новий рядок в архів НЕ пише. Тип 'test' в архіві нема — не повторюється.
-- push_retry_failed: рядки журналу 2–30 хв тому, attempt < 3, є statuses з transient true, немає рядка з тим самим push_id і більшим attempt;
--   тихі години → пропуск; статус transient без sub_id (exception, subs_read_error, auth_check_error) → усі підписки, крім ok: true;
--   інакше → sub_id з transient true (включно з unsent).
create or replace function public.push_resend(p_push_id uuid, p_sub_ids uuid[], p_attempt int)
returns bigint language plpgsql security definer set search_path to 'public' as $fn$
declare n record; v_hide boolean := false; v_type text; v_t text; v_b text; v_req bigint;
begin
  if p_push_id is null then return null; end if;
  if p_sub_ids is not null and cardinality(p_sub_ids) = 0 then return null; end if;
  select un.user_id, un.title, un.body, un.data into n
    from public.user_notifications un
   where un.data->>'push_id' = p_push_id::text
   order by un.created_at desc limit 1;
  if not found then return null; end if;
  v_type := coalesce(n.data->>'type', ''); v_t := n.title; v_b := n.body;
  select coalesce(s.hide_details, false) into v_hide from public.notification_settings s where s.user_id = n.user_id;
  if coalesce(v_hide, false) and v_type in ('mono-inbox', 'other-actor-summary', 'other-actor-deleted', 'installment-deadline') then
    if v_type = 'mono-inbox' and coalesce(n.data->>'tag', '') = 'daily-expense-reminder' then
      v_t := 'Money Tree'; v_b := 'У «Вхідних» є нові операції';
    elsif v_type = 'mono-inbox' then
      v_t := 'Monobank'; v_b := 'Нова операція';
    elsif v_type = 'installment-deadline' then
      v_t := 'Money Tree'; v_b := 'Наближається платіж за ОЧ';
    elsif v_type = 'other-actor-deleted' then
      v_t := 'Money Tree'; v_b := 'Є зміни у видалених даних';
    else
      v_t := 'Money Tree'; v_b := 'Нові зміни в бюджеті';
    end if;
  end if;
  select net.http_post(
    url := 'https://nbykagbcvjryxiaxqwbk.supabase.co/functions/v1/send-push-notification',
    headers := public.push_call_headers(),
    body := jsonb_build_object('user_id', n.user_id, 'title', v_t, 'body', v_b, 'data', n.data,
              'push_id', p_push_id, 'attempt', least(greatest(coalesce(p_attempt, 2), 1), 3), 'only_subs', to_jsonb(p_sub_ids)),
    timeout_milliseconds := 30000) into v_req;
  return v_req;
end $fn$;

create or replace function public.push_retry_failed()
returns integer language plpgsql security definer set search_path to 'public' as $fn$
declare r record; v_subs uuid[]; v_n int := 0;
begin
  if not exists (
    select 1 from public.push_delivery_log l
     where l.created_at >= now() - interval '30 minutes' and l.created_at < now() - interval '2 minutes'
       and l.attempt < 3 and l.push_id is not null and jsonb_typeof(l.statuses) = 'array'
       and exists (select 1 from jsonb_array_elements(l.statuses) e where e->>'transient' = 'true')
  ) then return 0; end if;

  for r in
    select distinct on (l.push_id) l.push_id, l.user_id, l.attempt, l.statuses
      from public.push_delivery_log l
     where l.created_at >= now() - interval '30 minutes' and l.created_at < now() - interval '2 minutes'
       and l.attempt < 3 and l.push_id is not null and jsonb_typeof(l.statuses) = 'array'
       and exists (select 1 from jsonb_array_elements(l.statuses) e where e->>'transient' = 'true')
       and not exists (select 1 from public.push_delivery_log l2 where l2.push_id = l.push_id and l2.attempt > l.attempt)
     order by l.push_id, l.attempt desc, l.created_at desc
  loop
    if public.is_quiet_now(r.user_id) then continue; end if;
    v_subs := null;
    if exists (select 1 from jsonb_array_elements(r.statuses) e
                where e->>'transient' = 'true' and coalesce(e->>'sub_id', '') = '') then
      select array_agg(ps.id) into v_subs from public.push_subscriptions ps
       where ps.user_id = r.user_id
         and not exists (select 1 from jsonb_array_elements(r.statuses) e
                          where e->>'ok' = 'true' and e->>'sub_id' = ps.id::text);
    else
      select array_agg(distinct (e->>'sub_id')::uuid) into v_subs from jsonb_array_elements(r.statuses) e
       where e->>'transient' = 'true'
         and e->>'sub_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
    end if;
    if v_subs is null or cardinality(v_subs) = 0 then continue; end if;
    if public.push_resend(r.push_id, v_subs, r.attempt + 1) is not null then v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $fn$;

revoke all on function public.push_resend(uuid, uuid[], int) from public, anon, authenticated;
revoke all on function public.push_retry_failed() from public, anon, authenticated;

-- Розклад (лише де є pg_cron; на робочому створено 28.11).
select cron.schedule('push-retry-failed', '*/5 * * * *', 'select public.push_retry_failed()');

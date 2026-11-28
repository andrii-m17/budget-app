-- PUSH-RETRY: номер спроби в журналі доставки (застосовано чатом 28.11 на робочому й тестовому проєктах).
alter table public.push_delivery_log add column if not exists attempt smallint not null default 1;

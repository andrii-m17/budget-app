-- TEST-PUSH: прибрано тестові серії сповіщень (застосовано чатом 28–29.11 на робочому й тестовому проєктах).
drop function if exists public.start_test_push_series(integer, integer[], text);
drop function if exists public.run_test_push_series();
drop table if exists public.push_test_series;

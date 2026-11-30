-- DUP-GUARD: унікальні назви карток, ОЧ, категорій і підкатегорій (у межах категорії); правило збігається з nameKey у js/util-safe.js.
create or replace function public.name_key(t text) returns text
  language sql immutable parallel safe set search_path = '' as
$$ select regexp_replace(lower(btrim(regexp_replace(coalesce(t, ''), '^[^[:alnum:]]+', ''))), '\s+', ' ', 'g') $$;

create unique index if not exists bank_accounts_live_name_uniq        on public.bank_accounts        (family_id,   public.name_key(name)) where deleted_at is null;
create unique index if not exists installment_accounts_live_name_uniq on public.installment_accounts (family_id,   public.name_key(name)) where deleted_at is null;
create unique index if not exists categories_live_name_uniq           on public.categories           (family_id,   public.name_key(name)) where deleted_at is null;
create unique index if not exists subcategories_live_name_uniq        on public.subcategories        (category_id, public.name_key(name)) where deleted_at is null;

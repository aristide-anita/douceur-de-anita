-- Saisie facilitée (décembre 2026)
-- Sans perte : une table ajoutée et une colonne élargie (valeurs inchangées).
-- Compatible avec la version précédente de l'application.

-- 1. Recettes de base : une recette peut en utiliser d'autres (génoise, crème…)
create table if not exists public.recette_bases (
  id uuid primary key default gen_random_uuid(),
  recette_id uuid not null references public.recettes(id) on delete cascade,
  sous_recette_id uuid not null references public.recettes(id) on delete restrict,
  quantite numeric(10,3) not null default 1,
  unite_quantite text not null default 'recette',
  ordre integer not null default 0,
  cree_le timestamptz not null default now(),
  constraint recette_bases_unite_check check (unite_quantite in ('recette', 'part')),
  constraint recette_bases_pas_elle_meme check (recette_id <> sous_recette_id)
);

comment on table public.recette_bases is
  'Recettes de base utilisées dans une autre recette. recette_id utilise sous_recette_id.';

create index if not exists idx_recette_bases_recette on public.recette_bases (recette_id);
create index if not exists idx_recette_bases_sous_recette on public.recette_bases (sous_recette_id);

alter table public.recette_bases enable row level security;

-- Même accès que les autres tables : utilisateurs connectés uniquement
grant select, insert, update, delete on public.recette_bases to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recette_bases' and policyname = 'auth_select') then
    create policy auth_select on public.recette_bases for select to authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recette_bases' and policyname = 'auth_insert') then
    create policy auth_insert on public.recette_bases for insert to authenticated with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recette_bases' and policyname = 'auth_update') then
    create policy auth_update on public.recette_bases for update to authenticated using (true) with check (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'recette_bases' and policyname = 'auth_delete') then
    create policy auth_delete on public.recette_bases for delete to authenticated using (true);
  end if;
end $$;

-- 2. Prix unitaire plus précis, pour qu'un total de ligne saisi (110 CHF pour
--    15 parts) reste exact après enregistrement.
alter table public.commande_items
  alter column prix_unitaire type numeric(12,6);

-- 3. Photo d'illustration des ingrédients (adresse d'une image, facultative)
alter table public.ingredients
  add column if not exists photo_url text;

comment on column public.ingredients.photo_url is
  'Adresse de la photo d''illustration. Null = pastille avec l''initiale.';

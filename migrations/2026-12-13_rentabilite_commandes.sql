-- Rentabilité par commande (décembre 2026)
-- Sans perte : aucune donnée existante n'est modifiée ni supprimée. Trois
-- colonnes ajoutées, trois valeurs ajoutées à une énumération, et la colonne
-- commande_items.quantite passe d'entier à décimal (valeurs inchangées).
-- Compatible avec la version précédente de l'application.

-- 1. Heures réellement passées et frais propres à une commande
alter table public.commandes
  add column if not exists heures_passees numeric(6,2),
  add column if not exists frais_supplementaires numeric(10,2) not null default 0;

comment on column public.commandes.heures_passees is
  'Heures réellement passées sur la commande. Null = pas encore saisies (on utilise le temps prévu des recettes).';
comment on column public.commandes.frais_supplementaires is
  'Frais propres à la commande (décor spécial, déplacement…), en CHF.';

-- 2. Quantité d'une ligne de commande : décimales admises (1.5 recette), et
--    une unité qui dit si l'on compte en recettes entières ou en parts.
alter table public.commande_items
  alter column quantite type numeric(10,2) using quantite::numeric;

alter table public.commande_items
  add column if not exists unite_quantite text not null default 'recette';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'commande_items_unite_quantite_check'
  ) then
    alter table public.commande_items
      add constraint commande_items_unite_quantite_check
      check (unite_quantite in ('recette', 'part'));
  end if;
end $$;

comment on column public.commande_items.quantite is
  'Quantité commandée, exprimée dans unite_quantite.';
comment on column public.commande_items.unite_quantite is
  'recette = recettes entières (1, 1.5…) ; part = parts ou pièces (10 parts d''une recette de 10 = 1 recette).';

-- 3. Unités d'achat supplémentaires
alter type public.unite_ingredient add value if not exists 'paquet';
alter type public.unite_ingredient add value if not exists 'boite';
alter type public.unite_ingredient add value if not exists 'sachet';

-- Coût de revient (décembre 2026)
-- Ajoute un réglage, sans toucher aux données existantes.

-- Tarif horaire visé (CHF/h) : sert au coût de revient des recettes, au prix
-- conseillé des commandes et à la couleur des feux. Modifiable dans
-- l'application (page Réglages).
insert into public.app_settings (cle, valeur, description)
values ('tarif_horaire', '28'::jsonb, 'Tarif horaire visé (CHF/h) pour le coût de revient')
on conflict (cle) do nothing;

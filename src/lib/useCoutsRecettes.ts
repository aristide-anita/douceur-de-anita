import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import type { Ingredient, Recette, RecetteIngredient } from './types'
import {
  calculerCoutsRecettes,
  type CoutRecette,
  type LienBase,
} from './rentabilite'

type RecetteMin = Pick<
  Recette,
  | 'id'
  | 'nom'
  | 'portions'
  | 'temps_prepa_min'
  | 'cout_matieres_forfait'
  | 'cout_emballage'
>
type LigneMin = Pick<
  RecetteIngredient,
  'recette_id' | 'ingredient_id' | 'quantite' | 'unite'
>
type IngredientMin = Pick<
  Ingredient,
  'id' | 'nom' | 'unite_achat' | 'prix_unitaire_chf' | 'actif'
>

const VIDE = new Map<string, CoutRecette>()

/**
 * Coût de toutes les recettes, recalculé depuis les ingrédients au prix du
 * jour. À utiliser partout où l'on affiche un coût ou une marge, pour que les
 * écrans donnent tous le même chiffre.
 */
export function useCoutsRecettes(): {
  couts: Map<string, CoutRecette>
  isLoading: boolean
} {
  const { data, isLoading } = useQuery<Map<string, CoutRecette>>({
    queryKey: ['couts-recettes'],
    queryFn: async () => {
      const [recettes, lignes, ingredients, liens] = await Promise.all([
        supabase
          .from('recettes')
          .select(
            'id, nom, portions, temps_prepa_min, cout_matieres_forfait, cout_emballage'
          )
          .limit(2000),
        supabase
          .from('recette_ingredients')
          .select('recette_id, ingredient_id, quantite, unite')
          .limit(20000),
        supabase
          .from('ingredients')
          .select('id, nom, unite_achat, prix_unitaire_chf, actif')
          .limit(5000),
        supabase
          .from('recette_bases')
          .select('recette_id, sous_recette_id, quantite, unite_quantite')
          .limit(5000),
      ])
      if (recettes.error) throw recettes.error
      if (lignes.error) throw lignes.error
      if (ingredients.error) throw ingredients.error
      if (liens.error) throw liens.error
      return calculerCoutsRecettes(
        (recettes.data ?? []) as RecetteMin[],
        (lignes.data ?? []) as LigneMin[],
        (ingredients.data ?? []) as IngredientMin[],
        (liens.data ?? []) as LienBase[]
      )
    },
    // Toujours relu à l'ouverture d'un écran : un prix d'ingrédient modifié
    // doit se voir tout de suite dans les marges.
    staleTime: 0,
  })
  return { couts: data ?? VIDE, isLoading }
}

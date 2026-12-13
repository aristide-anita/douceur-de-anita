import type { UniteIngredient } from './types'

/**
 * Tente de convertir une quantité d'une unité vers une autre.
 * Retourne null si la conversion n'est pas définie (unités incompatibles).
 *
 * Conversions supportées :
 *  - g ↔ kg (×/÷ 1000)
 *  - ml ↔ l (×/÷ 1000)
 *  - piece, cuillere, pincee : pas de conversion → seulement si unités identiques.
 */
export function convertirQuantite(
  quantite: number,
  depuis: UniteIngredient,
  vers: UniteIngredient
): number | null {
  if (depuis === vers) return quantite

  // Masse
  if (depuis === 'g' && vers === 'kg') return quantite / 1000
  if (depuis === 'kg' && vers === 'g') return quantite * 1000

  // Volume
  if (depuis === 'ml' && vers === 'l') return quantite / 1000
  if (depuis === 'l' && vers === 'ml') return quantite * 1000

  // Sinon : pas de conversion possible
  return null
}

/**
 * Calcule le coût d'une ligne de composition (un ingrédient dans une recette).
 * - `quantiteRecette` : quantité utilisée dans la recette
 * - `uniteRecette` : unité utilisée dans la recette
 * - `prixUnitaireAchat` : prix unitaire dans l'unité d'achat
 * - `uniteAchat` : unité d'achat de l'ingrédient
 *
 * Retourne le coût en CHF, ou null si conversion impossible.
 */
export function coutLigneCHF(
  quantiteRecette: number,
  uniteRecette: UniteIngredient,
  prixUnitaireAchat: number,
  uniteAchat: UniteIngredient
): number | null {
  const qConvertie = convertirQuantite(quantiteRecette, uniteRecette, uniteAchat)
  if (qConvertie === null) return null
  return qConvertie * prixUnitaireAchat
}

/** Unités dans lesquelles on peut dire « j'en ai acheté tant » pour une unité d'achat. */
export function unitesAchatPossibles(uniteAchat: UniteIngredient): UniteIngredient[] {
  if (uniteAchat === 'kg' || uniteAchat === 'g') return ['g', 'kg']
  if (uniteAchat === 'l' || uniteAchat === 'ml') return ['ml', 'l']
  return [uniteAchat]
}

/**
 * Prix unitaire à partir du ticket de caisse : « j'ai payé 3.95 CHF pour
 * 250 g » donne 15.80 CHF / kg. Null si le calcul est impossible.
 */
export function prixUnitaireDepuisAchat(
  prixPaye: number,
  quantiteAchetee: number,
  uniteQuantite: UniteIngredient,
  uniteAchat: UniteIngredient
): number | null {
  if (!(prixPaye > 0) || !(quantiteAchetee > 0)) return null
  const q = convertirQuantite(quantiteAchetee, uniteQuantite, uniteAchat)
  if (q === null || q <= 0) return null
  return Math.round((prixPaye / q) * 10000 + 1e-9) / 10000
}

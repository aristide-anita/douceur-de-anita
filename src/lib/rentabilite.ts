import type {
  Ingredient,
  Recette,
  RecetteIngredient,
  UniteQuantite,
} from './types'
import { coutLigneCHF } from './coutIngredient'

/**
 * Rentabilité : coût d'une recette calculé en direct depuis ses ingrédients,
 * puis ce qu'une commande laisse réellement et ce qu'elle paie de l'heure.
 *
 * Convention : dans une commande, la quantité d'une ligne est comptée soit en
 * recettes entières (1, 1.5…), soit en parts / pièces (10 parts d'une recette
 * de 10 = 1 recette). Tous les calculs (marge, temps, liste de courses)
 * passent par `nombreDeRecettes` pour ramener la quantité à un nombre de
 * recettes : un seul sens partout.
 */

/** Ramène la quantité d'un article de commande à un nombre de recettes. */
export function nombreDeRecettes(
  quantite: number,
  unite: UniteQuantite | null | undefined,
  portions: number | null | undefined
): number {
  const q = Number(quantite) || 0
  if (unite !== 'part') return q
  const p = Number(portions) || 0
  return p > 0 ? q / p : q
}

/** Gain horaire visé (CHF/h). À partir de ce seuil, le feu est vert. */
export const TARIF_HORAIRE_VISE = 28
/** En dessous de ce seuil (CHF/h), le feu est rouge. */
export const SEUIL_FEU_ROUGE = 14

/** Arrondi au centime, sans l'erreur de virgule flottante (16.935 → 16.94). */
function arrondi2(n: number): number {
  return Math.round(n * 100 + 1e-9) / 100
}

export type SourceCout = 'ingredients' | 'forfait'

export interface CoutRecette {
  recette_id: string
  /** Coût matières de la recette entière (CHF). */
  coutMatieres: number
  /** D'où vient le coût matières : la composition ou la valeur saisie à la main. */
  source: SourceCout
  coutEmballage: number
  /** Matières + emballage, pour la recette entière. */
  coutTotal: number
  /** Temps de préparation de la recette entière (minutes). */
  tempsMin: number
  portions: number
  /** Ce qui manque pour que le coût soit fiable. Vide = recette complète. */
  alertes: string[]
}

type RecettePourCout = Pick<
  Recette,
  'id' | 'portions' | 'temps_prepa_min' | 'cout_matieres_forfait' | 'cout_emballage'
>
type LignePourCout = Pick<RecetteIngredient, 'ingredient_id' | 'quantite' | 'unite'>
type IngredientPourCout = Pick<
  Ingredient,
  'id' | 'nom' | 'unite_achat' | 'prix_unitaire_chf'
> & { actif?: boolean }

/**
 * Coût d'une recette. Si la recette a une composition, le coût matières vient
 * des ingrédients au prix du jour ; sinon on garde le coût saisi à la main.
 */
export function calculerCoutRecette(
  recette: RecettePourCout,
  lignes: LignePourCout[],
  ingredients: Map<string, IngredientPourCout>
): CoutRecette {
  const alertes: string[] = []
  const lignesUtiles = lignes.filter(
    (l) => l.ingredient_id && Number(l.quantite) > 0
  )

  let coutMatieres = Number(recette.cout_matieres_forfait) || 0
  let source: SourceCout = 'forfait'

  if (lignesUtiles.length > 0) {
    source = 'ingredients'
    let somme = 0
    for (const l of lignesUtiles) {
      const ing = ingredients.get(l.ingredient_id)
      if (!ing) {
        alertes.push('Un ingrédient de la composition est introuvable ou désactivé')
        continue
      }
      if (ing.actif === false) {
        alertes.push(`Ingrédient désactivé : ${ing.nom}`)
        continue
      }
      const prix = Number(ing.prix_unitaire_chf) || 0
      if (prix <= 0) {
        alertes.push(`Prix manquant : ${ing.nom}`)
        continue
      }
      const c = coutLigneCHF(Number(l.quantite), l.unite, prix, ing.unite_achat)
      if (c === null) {
        alertes.push(`Unité incompatible : ${ing.nom}`)
        continue
      }
      somme += c
    }
    coutMatieres = arrondi2(somme)
  } else if (coutMatieres <= 0) {
    alertes.push('Aucun ingrédient ni coût matières saisi')
  }

  const tempsMin = Number(recette.temps_prepa_min) || 0
  if (tempsMin <= 0) alertes.push('Temps de préparation manquant')

  const coutEmballage = Number(recette.cout_emballage) || 0
  return {
    recette_id: recette.id,
    coutMatieres,
    source,
    coutEmballage,
    coutTotal: arrondi2(coutMatieres + coutEmballage),
    tempsMin,
    portions: Number(recette.portions) || 1,
    alertes,
  }
}

/** Calcule le coût de toutes les recettes d'un coup. */
export function calculerCoutsRecettes(
  recettes: RecettePourCout[],
  lignes: (LignePourCout & { recette_id: string })[],
  ingredients: IngredientPourCout[]
): Map<string, CoutRecette> {
  const indexIng = new Map<string, IngredientPourCout>()
  for (const i of ingredients) indexIng.set(i.id, i)

  const lignesParRecette = new Map<string, LignePourCout[]>()
  for (const l of lignes) {
    const liste = lignesParRecette.get(l.recette_id) ?? []
    liste.push(l)
    lignesParRecette.set(l.recette_id, liste)
  }

  const resultat = new Map<string, CoutRecette>()
  for (const r of recettes) {
    resultat.set(
      r.id,
      calculerCoutRecette(r, lignesParRecette.get(r.id) ?? [], indexIng)
    )
  }
  return resultat
}

/**
 * Prix en dessous duquel la recette paie moins que le tarif visé :
 * matières + emballage + temps de préparation au tarif visé, arrondi au franc
 * supérieur.
 */
export function prixMinimumRecette(c: CoutRecette): number {
  return Math.ceil(c.coutTotal + (c.tempsMin / 60) * TARIF_HORAIRE_VISE)
}

/** Ce que la recette paie de l'heure à un prix de vente donné. Null si le temps manque. */
export function gainHoraireRecette(
  c: CoutRecette,
  prixVente: number
): number | null {
  if (c.tempsMin <= 0 || prixVente <= 0) return null
  return (prixVente - c.coutTotal) / (c.tempsMin / 60)
}

// ---------------------------------------------------------------------------
// Commande
// ---------------------------------------------------------------------------

export type Feu = 'vert' | 'orange' | 'rouge' | 'incomplet'

export interface LignePourRentabilite {
  recette_id: string | null
  quantite: number
  /** Absent = recettes entières. */
  unite_quantite?: UniteQuantite | null
  prix_unitaire: number
}

export interface RentabiliteCommande {
  /** Prix de la commande (CHF). */
  total: number
  /** Matières + emballage des recettes liées (CHF). */
  coutRecettes: number
  /** Frais propres à cette commande (CHF). */
  frais: number
  /** Prix moins coût des recettes moins frais. */
  reste: number
  /** Temps prévu d'après les recettes (heures). */
  heuresPrevues: number
  /** Heures retenues pour le calcul : réelles si saisies, sinon prévues. */
  heures: number
  /** Vrai si les heures retenues sont celles réellement saisies. */
  heuresReelles: boolean
  /** Ce que la commande paie de l'heure. Null si le calcul est impossible. */
  gainHoraire: number | null
  feu: Feu
  message: string
  lignesAvecRecette: number
  lignesValides: number
}

export interface OptionsRentabilite {
  /** Frais propres à la commande (décor spécial, déplacement…). */
  frais?: number | null
  /** Heures réellement passées. Vide = on utilise le temps prévu des recettes. */
  heuresPassees?: number | null
}

/**
 * Rentabilité d'une commande. Les articles libres (sans recette) comptent dans
 * le prix mais pas dans le coût : mieux vaut lier chaque article à une recette.
 */
export function calculerRentabiliteCommande(
  lignes: LignePourRentabilite[],
  couts: Map<string, CoutRecette>,
  options: OptionsRentabilite = {}
): RentabiliteCommande {
  let total = 0
  let coutRecettes = 0
  let minutesPrevues = 0
  let lignesAvecRecette = 0
  let lignesValides = 0

  for (const l of lignes) {
    const q = Number(l.quantite) || 0
    if (q <= 0) continue
    lignesValides += 1
    total += q * (Number(l.prix_unitaire) || 0)
    if (!l.recette_id) continue
    const c = couts.get(l.recette_id)
    if (!c) continue
    lignesAvecRecette += 1
    const n = nombreDeRecettes(q, l.unite_quantite, c.portions)
    coutRecettes += n * c.coutTotal
    minutesPrevues += n * c.tempsMin
  }

  total = arrondi2(total)
  coutRecettes = arrondi2(coutRecettes)
  const frais = arrondi2(Math.max(0, Number(options.frais) || 0))
  const reste = arrondi2(total - coutRecettes - frais)
  const heuresPrevues = arrondi2(minutesPrevues / 60)

  const saisies = Number(options.heuresPassees)
  const heuresReelles = Number.isFinite(saisies) && saisies > 0
  const heures = heuresReelles ? saisies : heuresPrevues

  let gainHoraire: number | null = null
  let feu: Feu = 'incomplet'
  let message: string

  if (total <= 0) {
    message = 'À compléter : prix manquant'
  } else if (lignesAvecRecette === 0) {
    message = 'À compléter : aucun article lié à une recette'
  } else if (coutRecettes <= 0) {
    message = 'Coût à 0 : vérifier la recette'
  } else if (heures <= 0) {
    message = 'Temps manquant : vérifier la recette'
  } else {
    gainHoraire = reste / heures
    if (gainHoraire >= TARIF_HORAIRE_VISE) {
      feu = 'vert'
      message = 'Ça paie bien'
    } else if (gainHoraire >= SEUIL_FEU_ROUGE) {
      feu = 'orange'
      message = 'Limite'
    } else {
      feu = 'rouge'
      message = 'Ne paie pas assez'
    }
    if (!heuresReelles) message += ' (prévision)'
  }

  return {
    total,
    coutRecettes,
    frais,
    reste,
    heuresPrevues,
    heures,
    heuresReelles,
    gainHoraire,
    feu,
    message,
    lignesAvecRecette,
    lignesValides,
  }
}

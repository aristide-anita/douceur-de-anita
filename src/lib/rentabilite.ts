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

/**
 * Tarif horaire par défaut (CHF/h) : ce qu'une heure de travail doit rapporter.
 * Le tarif réellement utilisé se règle dans l'application (Réglages) ; cette
 * valeur ne sert que tant qu'aucun réglage n'est enregistré.
 */
export const TARIF_HORAIRE_VISE = 28
/** Seuil du feu rouge pour le tarif par défaut. */
export const SEUIL_FEU_ROUGE = 14

/** En dessous de la moitié du tarif visé, le feu est rouge. */
export function seuilFeuRouge(tarifHoraire: number): number {
  return tarifHoraire / 2
}

/** Tarif horaire utilisable : le réglage s'il est valide, sinon le défaut. */
export function tarifValide(tarif: unknown): number {
  const n = Number(tarif)
  return Number.isFinite(n) && n > 0 ? n : TARIF_HORAIRE_VISE
}

/** Arrondi au centime, sans l'erreur de virgule flottante (16.935 → 16.94). */
function arrondi2(n: number): number {
  return Math.round(n * 100 + 1e-9) / 100
}

export type SourceCout = 'ingredients' | 'forfait'

export interface CoutRecette {
  recette_id: string
  /** Coût matières de la recette entière, bases comprises (CHF). */
  coutMatieres: number
  /** Part du coût matières venant des ingrédients propres à la recette. */
  coutMatieresPropre: number
  /** Part du coût venant des recettes de base utilisées. */
  coutBases: number
  /** D'où vient le coût matières propre : la composition ou la valeur saisie. */
  source: SourceCout
  coutEmballage: number
  /** Matières (bases comprises) + emballage, pour la recette entière. */
  coutTotal: number
  /** Temps de préparation total, bases comprises (minutes). */
  tempsMin: number
  /** Temps propre à la recette, sans ses bases (minutes). */
  tempsPropreMin: number
  portions: number
  /** Ce qui manque pour que le coût soit fiable. Vide = recette complète. */
  alertes: string[]
}

type RecettePourCout = Pick<
  Recette,
  'id' | 'portions' | 'temps_prepa_min' | 'cout_matieres_forfait' | 'cout_emballage'
> & { nom?: string }

/** Une recette de base utilisée, avec son coût déjà calculé. */
export interface BaseUtilisee {
  quantite: number
  unite_quantite?: UniteQuantite | null
  /** Coût de la base. Absent si elle est introuvable. */
  cout: CoutRecette | undefined
  nom?: string
}

/** Lien « cette recette utilise cette base », tel qu'en base de données. */
export interface LienBase {
  recette_id: string
  sous_recette_id: string
  quantite: number
  unite_quantite?: UniteQuantite | null
}
type LignePourCout = Pick<RecetteIngredient, 'ingredient_id' | 'quantite' | 'unite'>
type IngredientPourCout = Pick<
  Ingredient,
  'id' | 'nom' | 'unite_achat' | 'prix_unitaire_chf'
> & { actif?: boolean }

/**
 * Coût d'une recette. Si la recette a une composition, le coût matières vient
 * des ingrédients au prix du jour ; sinon on garde le coût saisi à la main.
 * Les recettes de base utilisées (génoise, crème…) ajoutent leur coût et
 * leur temps, au prorata de la quantité utilisée.
 */
export function calculerCoutRecette(
  recette: RecettePourCout,
  lignes: LignePourCout[],
  ingredients: Map<string, IngredientPourCout>,
  bases: BaseUtilisee[] = []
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
  }

  // Recettes de base : coût et temps au prorata de la quantité utilisée
  const basesUtiles = bases.filter((b) => Number(b.quantite) > 0)
  let coutBases = 0
  let tempsBases = 0
  for (const b of basesUtiles) {
    if (!b.cout) {
      alertes.push('Une recette de base est introuvable')
      continue
    }
    const n = nombreDeRecettes(b.quantite, b.unite_quantite, b.cout.portions)
    coutBases += n * b.cout.coutTotal
    tempsBases += n * b.cout.tempsMin
    for (const a of b.cout.alertes) {
      const texte = `${b.nom ?? 'Recette de base'} : ${a}`
      if (!alertes.includes(texte)) alertes.push(texte)
    }
  }
  coutBases = arrondi2(coutBases)

  if (lignesUtiles.length === 0 && coutMatieres <= 0 && basesUtiles.length === 0) {
    alertes.push('Aucun ingrédient ni coût matières saisi')
  }

  const tempsPropreMin = Number(recette.temps_prepa_min) || 0
  const tempsMin = Math.round((tempsPropreMin + tempsBases) * 100) / 100
  if (tempsMin <= 0) alertes.push('Temps de préparation manquant')

  const coutEmballage = Number(recette.cout_emballage) || 0
  const coutMatieresPropre = coutMatieres
  coutMatieres = arrondi2(coutMatieresPropre + coutBases)
  return {
    recette_id: recette.id,
    coutMatieres,
    coutMatieresPropre,
    coutBases,
    source,
    coutEmballage,
    coutTotal: arrondi2(coutMatieres + coutEmballage),
    tempsMin,
    tempsPropreMin,
    portions: Number(recette.portions) || 1,
    alertes,
  }
}

/**
 * Calcule le coût de toutes les recettes d'un coup. Une recette qui utilise
 * des bases est calculée après elles ; une boucle (A utilise B qui utilise A)
 * est coupée et signalée.
 */
export function calculerCoutsRecettes(
  recettes: RecettePourCout[],
  lignes: (LignePourCout & { recette_id: string })[],
  ingredients: IngredientPourCout[],
  liens: LienBase[] = []
): Map<string, CoutRecette> {
  const indexIng = new Map<string, IngredientPourCout>()
  for (const i of ingredients) indexIng.set(i.id, i)

  const indexRecettes = new Map<string, RecettePourCout>()
  for (const r of recettes) indexRecettes.set(r.id, r)

  const lignesParRecette = new Map<string, LignePourCout[]>()
  for (const l of lignes) {
    const liste = lignesParRecette.get(l.recette_id) ?? []
    liste.push(l)
    lignesParRecette.set(l.recette_id, liste)
  }

  const liensParRecette = new Map<string, LienBase[]>()
  for (const l of liens) {
    const liste = liensParRecette.get(l.recette_id) ?? []
    liste.push(l)
    liensParRecette.set(l.recette_id, liste)
  }

  const resultat = new Map<string, CoutRecette>()
  const enCours = new Set<string>()

  const calculer = (id: string): CoutRecette | undefined => {
    const deja = resultat.get(id)
    if (deja) return deja
    const r = indexRecettes.get(id)
    if (!r) return undefined

    enCours.add(id)
    let boucle = false
    const bases: BaseUtilisee[] = []
    for (const l of liensParRecette.get(id) ?? []) {
      if (enCours.has(l.sous_recette_id)) {
        // La base utilise (directement ou non) la recette elle-même
        boucle = true
        continue
      }
      bases.push({
        quantite: l.quantite,
        unite_quantite: l.unite_quantite,
        cout: calculer(l.sous_recette_id),
        nom: indexRecettes.get(l.sous_recette_id)?.nom,
      })
    }
    enCours.delete(id)

    const cout = calculerCoutRecette(
      r,
      lignesParRecette.get(id) ?? [],
      indexIng,
      bases
    )
    if (boucle) {
      cout.alertes.push('Deux recettes de base se contiennent l\'une l\'autre')
    }
    resultat.set(id, cout)
    return cout
  }

  for (const r of recettes) calculer(r.id)
  return resultat
}

/**
 * Prix en dessous duquel la recette paie moins que le tarif visé :
 * matières + emballage + temps de préparation au tarif visé, arrondi au franc
 * supérieur.
 */
export function prixMinimumRecette(
  c: CoutRecette,
  tarifHoraire: number = TARIF_HORAIRE_VISE
): number {
  return Math.ceil(c.coutTotal + (c.tempsMin / 60) * tarifHoraire - 1e-9)
}

/** Décomposition du coût de revient d'une recette. */
export interface CoutDeRevient {
  /** Ingrédients, recettes de base comprises (CHF). */
  ingredients: number
  emballage: number
  /** Temps de travail total, bases comprises (heures). */
  heures: number
  /** Temps de travail × tarif horaire (CHF). */
  mainOeuvre: number
  /** Ingrédients + emballage + main-d'œuvre (CHF). */
  total: number
  /** Coût de revient d'une part (CHF). */
  parPart: number
}

/**
 * Coût de revient d'une recette : ce qu'elle coûte réellement à produire, en
 * comptant les ingrédients (au prix du jour), l'emballage et le temps de
 * travail au tarif horaire réglé.
 */
export function coutDeRevient(
  c: CoutRecette,
  tarifHoraire: number = TARIF_HORAIRE_VISE
): CoutDeRevient {
  const heures = c.tempsMin / 60
  const mainOeuvre = arrondi2(heures * tarifHoraire)
  const total = arrondi2(c.coutMatieres + c.coutEmballage + mainOeuvre)
  return {
    ingredients: c.coutMatieres,
    emballage: c.coutEmballage,
    heures,
    mainOeuvre,
    total,
    parPart: arrondi2(total / (c.portions || 1)),
  }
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
  /** Tarif horaire visé (CHF/h). Absent = tarif par défaut. */
  tarifHoraire?: number | null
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
    const tarif = tarifValide(options.tarifHoraire)
    if (gainHoraire >= tarif) {
      feu = 'vert'
      message = 'Ça paie bien'
    } else if (gainHoraire >= seuilFeuRouge(tarif)) {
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

// ---------------------------------------------------------------------------
// Aides à la saisie d'une commande
// ---------------------------------------------------------------------------

/**
 * Prix conseillé pour une ligne de commande : ce qu'il faut demander pour que
 * cette quantité paie le tarif visé (ingrédients + emballage + temps), arrondi
 * au franc supérieur. Null si la recette est incomplète (coût ou temps à 0).
 */
export function prixConseilleLigne(
  cout: CoutRecette | undefined,
  quantite: number,
  unite: UniteQuantite | null | undefined,
  /** Part des frais de la commande à couvrir par cette ligne (CHF). */
  partFrais = 0,
  tarifHoraire: number = TARIF_HORAIRE_VISE
): number | null {
  if (!cout || cout.coutTotal <= 0 || cout.tempsMin <= 0) return null
  const n = nombreDeRecettes(quantite, unite, cout.portions)
  if (n <= 0) return null
  return Math.ceil(
    n * (cout.coutTotal + (cout.tempsMin / 60) * tarifHoraire) +
      Math.max(0, Number(partFrais) || 0) -
      1e-9
  )
}

/** Prix unitaire à enregistrer pour qu'une ligne fasse exactement ce total. */
export function prixUnitairePourTotal(total: number, quantite: number): number {
  const q = Number(quantite) || 0
  if (q <= 0) return 0
  return Math.round((Math.max(0, Number(total) || 0) / q) * 1e6) / 1e6
}

/** Total d'une ligne, arrondi au centime. */
export function totalLigne(quantite: number, prixUnitaire: number): number {
  return arrondi2((Number(quantite) || 0) * (Number(prixUnitaire) || 0))
}

/**
 * Statut de paiement déduit de ce qui a été reçu : rien = impayé, tout =
 * payé, entre les deux = acompte. Évite de le saisir à la main.
 */
export function statutPaiementDepuis(
  total: number,
  recu: number
): 'impaye' | 'acompte' | 'paye' {
  const t = arrondi2(Number(total) || 0)
  const r = arrondi2(Number(recu) || 0)
  if (r <= 0) return 'impaye'
  if (t > 0 && r >= t) return 'paye'
  return 'acompte'
}

/** Bénéfice ou perte d'une recette vendue à un prix donné. */
export interface ResultatRecette {
  revient: CoutDeRevient
  /** Prix de vente moins prix de revient. Null tant qu'aucun prix n'est saisi. */
  benefice: number | null
  /** Bénéfice (ou perte) par part. Null tant qu'aucun prix n'est saisi. */
  beneficeParPart: number | null
}

/**
 * Bénéfice (positif) ou perte (négatif) d'une recette : prix de vente moins
 * prix de revient (ingrédients + emballage + temps passé au tarif horaire).
 */
export function resultatRecette(
  c: CoutRecette,
  prixVente: number,
  tarifHoraire: number = TARIF_HORAIRE_VISE
): ResultatRecette {
  const revient = coutDeRevient(c, tarifHoraire)
  const prix = Number(prixVente) || 0
  if (prix <= 0) return { revient, benefice: null, beneficeParPart: null }
  const benefice = arrondi2(prix - revient.total)
  return {
    revient,
    benefice,
    beneficeParPart: arrondi2(benefice / (c.portions || 1)),
  }
}

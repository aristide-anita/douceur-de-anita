import { supabase } from './supabase'
import type {
  CommandeAvecClient,
  CommandeItem,
  Ingredient,
  Recette,
  RecetteIngredient,
  UniteIngredient,
} from './types'
import { convertirQuantite } from './coutIngredient'
import { nombreDeRecettes, type LienBase } from './rentabilite'

/** Commande enrichie pour la planification (avec items et client court). */
export interface CommandePourPlan extends CommandeAvecClient {
  items: CommandeItem[]
}

export interface RegroupementRecette {
  recette_id: string | null
  recette_nom: string
  /**
   * Avec recette : nombre de recettes à préparer (les quantités en parts sont
   * ramenées en recettes). Article libre : somme des quantités commandées.
   */
  quantite_totale: number
  /** Lignes individuelles, pour drilldown. */
  lignes: {
    commande_id: string
    client_nom: string | null
    quantite: number
    date_evenement: string
  }[]
  /** Nombre de parts que cela représente (quantité × parts de la recette). */
  parts?: number
  /** Temps de prépa cumulé estimé (minutes). */
  temps_total_min?: number
}

export interface BesoinIngredient {
  ingredient_id: string
  nom: string
  /** Unité d'achat (utilisée pour la quantité affichée). */
  unite: UniteIngredient
  /** Quantité totale à avoir, exprimée en `unite`. */
  quantite_totale: number
  /** Stock actuel disponible. */
  stock_actuel: number
  /** Quantité manquante à acheter (= max(0, totale - stock)). */
  manquant: number
  /** Prix unitaire indicatif (CHF). */
  prix_unitaire: number
  /** Coût estimé du manquant. */
  cout_manquant: number
}

/**
 * Charge toutes les commandes "en production" sur [dateMin, dateMax] (inclus),
 * avec leurs items + client court. Filtre par statut.
 */
export async function chargerCommandesProduction(
  dateMin: string,
  dateMax: string
): Promise<CommandePourPlan[]> {
  const { data, error } = await supabase
    .from('commandes')
    .select(
      '*, client:clients(id, nom, telephone), items:commande_items(*)'
    )
    .gte('date_evenement', dateMin)
    .lte('date_evenement', dateMax)
    .in('statut', ['confirmee', 'en_preparation', 'prete'])
    .order('date_evenement', { ascending: true })
  if (error) throw error
  return (data ?? []) as unknown as CommandePourPlan[]
}

/** Regroupe les items par recette (utilisé pour la vue "production par recette"). */
export function regrouperParRecette(
  commandes: CommandePourPlan[],
  recettes: Map<string, Pick<Recette, 'id' | 'nom' | 'portions' | 'temps_prepa_min'>>,
  /** Temps total par recette, bases comprises (minutes). Facultatif. */
  tempsTotal?: Map<string, number>
): RegroupementRecette[] {
  const map = new Map<string, RegroupementRecette>()

  for (const cmd of commandes) {
    for (const item of cmd.items) {
      const key = item.recette_id ?? `libre:${item.nom_libre ?? 'Article'}`
      const recetteRef = item.recette_id
        ? recettes.get(item.recette_id)
        : undefined
      const nom =
        recetteRef?.nom ?? item.nom_libre ?? 'Article'
      const courant =
        map.get(key) ??
        ({
          recette_id: item.recette_id,
          recette_nom: nom,
          quantite_totale: 0,
          lignes: [],
        } as RegroupementRecette)
      // Tout est ramené à un nombre de recettes (10 parts d'une recette de
      // 10 = 1 recette), pour le temps comme pour la liste de courses.
      const nb = recetteRef
        ? nombreDeRecettes(
            item.quantite,
            item.unite_quantite,
            recetteRef.portions
          )
        : Number(item.quantite) || 0
      courant.quantite_totale += nb
      courant.lignes.push({
        commande_id: cmd.id,
        client_nom: cmd.client?.nom ?? null,
        quantite: nb,
        date_evenement: cmd.date_evenement,
      })

      if (recetteRef) {
        const portions = recetteRef.portions || 1
        courant.parts = courant.quantite_totale * portions
        // Temps total de la recette, bases comprises, quand il est fourni
        const tempsRecette =
          tempsTotal?.get(recetteRef.id) ?? recetteRef.temps_prepa_min
        if (tempsRecette) {
          courant.temps_total_min = courant.quantite_totale * tempsRecette
        }
      }

      map.set(key, courant)
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.recette_nom.localeCompare(b.recette_nom)
  )
}

/**
 * Calcule les besoins en ingrédients à partir des commandes filtrées,
 * en croisant recette_ingredients × nombre de recettes commandées.
 * Soustrait le stock actuel pour donner la quantité à acheter.
 */
export function calculerBesoinsIngredients(
  commandes: CommandePourPlan[],
  recettes: Map<string, Pick<Recette, 'id' | 'portions'>>,
  recetteIngredients: Map<string, RecetteIngredient[]>,
  ingredients: Map<string, Ingredient>,
  /** Recettes de base utilisées par chaque recette (clé : recette_id). */
  bases: Map<string, LienBase[]> = new Map()
): BesoinIngredient[] {
  // Accumulateur : { ingredient_id : quantite_totale en unite d'achat }
  const accu = new Map<string, number>()

  // Ajoute les ingrédients d'une recette × facteur, puis ceux de ses bases.
  // `chemin` coupe les boucles (A utilise B qui utilise A).
  const ajouter = (recetteId: string, facteur: number, chemin: string[]) => {
    if (facteur <= 0 || chemin.includes(recetteId)) return
    for (const ri of recetteIngredients.get(recetteId) ?? []) {
      const ing = ingredients.get(ri.ingredient_id)
      if (!ing) continue
      const qDansAchat = convertirQuantite(
        Number(ri.quantite) * facteur,
        ri.unite,
        ing.unite_achat
      )
      if (qDansAchat === null) continue
      accu.set(ri.ingredient_id, (accu.get(ri.ingredient_id) ?? 0) + qDansAchat)
    }
    for (const b of bases.get(recetteId) ?? []) {
      const base = recettes.get(b.sous_recette_id)
      if (!base) continue
      ajouter(
        b.sous_recette_id,
        facteur * nombreDeRecettes(b.quantite, b.unite_quantite, base.portions),
        [...chemin, recetteId]
      )
    }
  }

  for (const cmd of commandes) {
    for (const item of cmd.items) {
      if (!item.recette_id) continue
      const recette = recettes.get(item.recette_id)
      if (!recette) continue
      ajouter(
        item.recette_id,
        nombreDeRecettes(item.quantite, item.unite_quantite, recette.portions),
        []
      )
    }
  }

  const besoins: BesoinIngredient[] = []
  for (const [id, total] of accu.entries()) {
    const ing = ingredients.get(id)
    if (!ing) continue
    const stock = Number(ing.stock_actuel ?? 0)
    const manquant = Math.max(0, total - stock)
    besoins.push({
      ingredient_id: id,
      nom: ing.nom,
      unite: ing.unite_achat,
      quantite_totale: total,
      stock_actuel: stock,
      manquant,
      prix_unitaire: Number(ing.prix_unitaire_chf ?? 0),
      cout_manquant: manquant * Number(ing.prix_unitaire_chf ?? 0),
    })
  }

  return besoins.sort((a, b) => a.nom.localeCompare(b.nom))
}

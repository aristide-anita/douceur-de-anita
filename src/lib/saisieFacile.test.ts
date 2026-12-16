import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import {
  calculerCoutsRecettes,
  calculerRentabiliteCommande,
  coutDeRevient,
  resultatRecette,
  prixMinimumRecette,
  seuilFeuRouge,
  tarifValide,
  prixConseilleLigne,
  prixUnitairePourTotal,
  statutPaiementDepuis,
  totalLigne,
} from './rentabilite'
import { prixUnitaireDepuisAchat, unitesAchatPossibles } from './coutIngredient'
import { calculerBesoinsIngredients, regrouperParRecette } from './production'
import type { CommandePourPlan } from './production'
import type { Ingredient, RecetteIngredient } from './types'

const ingredients = [
  { id: 'farine', nom: 'Farine', unite_achat: 'kg' as const, prix_unitaire_chf: 2 },
  { id: 'oeufs', nom: 'Œufs', unite_achat: 'piece' as const, prix_unitaire_chf: 0.5 },
  { id: 'creme', nom: 'Crème', unite_achat: 'l' as const, prix_unitaire_chf: 8 },
]
// Génoise : 10 parts, 30 min, 250 g farine (0.50) + 4 œufs (2.00) = 2.50
const genoise = { id: 'genoise', nom: 'Génoise', portions: 10, temps_prepa_min: 30, cout_matieres_forfait: 0, cout_emballage: 0 }
// Crème : 8 parts, 15 min, 500 ml crème = 4.00
const creme = { id: 'creme-fouettee', nom: 'Crème fouettée', portions: 8, temps_prepa_min: 15, cout_matieres_forfait: 0, cout_emballage: 0 }
// Gâteau : 12 parts, 40 min de montage, emballage 1.00, 2 œufs en propre (1.00)
const gateau = { id: 'gateau', nom: 'Gâteau', portions: 12, temps_prepa_min: 40, cout_matieres_forfait: 0, cout_emballage: 1 }
const lignes = [
  { recette_id: 'genoise', ingredient_id: 'farine', quantite: 250, unite: 'g' as const },
  { recette_id: 'genoise', ingredient_id: 'oeufs', quantite: 4, unite: 'piece' as const },
  { recette_id: 'creme-fouettee', ingredient_id: 'creme', quantite: 500, unite: 'ml' as const },
  { recette_id: 'gateau', ingredient_id: 'oeufs', quantite: 2, unite: 'piece' as const },
]
// Le gâteau utilise 1.5 génoise et 4 parts de crème (= 0.5 recette)
const liens = [
  { recette_id: 'gateau', sous_recette_id: 'genoise', quantite: 1.5, unite_quantite: 'recette' as const },
  { recette_id: 'gateau', sous_recette_id: 'creme-fouettee', quantite: 4, unite_quantite: 'part' as const },
]

describe('recettes de base', () => {
  const couts = calculerCoutsRecettes([gateau, genoise, creme], lignes, ingredients, liens)

  it('ajoutent leur coût et leur temps au prorata', () => {
    const g = couts.get('gateau')!
    expect(couts.get('genoise')!.coutTotal).toBe(2.5)
    expect(g.coutMatieresPropre).toBe(1)
    expect(g.coutBases).toBe(5.75) // 1.5 × 2.50 + 0.5 × 4.00
    expect(g.coutMatieres).toBe(6.75)
    expect(g.coutTotal).toBe(7.75)
    expect(g.tempsPropreMin).toBe(40)
    expect(g.tempsMin).toBe(92.5) // 40 + 1.5 × 30 + 0.5 × 15
    expect(g.alertes).toEqual([])
  })

  it('une recette faite seulement de bases n’est pas signalée comme vide', () => {
    const c = calculerCoutsRecettes(
      [{ ...gateau, id: 'simple', cout_emballage: 0 }, genoise],
      lignes,
      ingredients,
      [{ recette_id: 'simple', sous_recette_id: 'genoise', quantite: 1 }]
    ).get('simple')!
    expect(c.coutMatieres).toBe(2.5)
    expect(c.alertes).toEqual([])
  })

  it('remontent ce qui manque dans la base', () => {
    const sansPrix = ingredients.map((i) => (i.id === 'farine' ? { ...i, prix_unitaire_chf: 0 } : i))
    const g = calculerCoutsRecettes([gateau, genoise, creme], lignes, sansPrix, liens).get('gateau')!
    expect(g.alertes).toEqual(['Génoise : Prix manquant : Farine'])
  })

  it('une boucle entre deux recettes est coupée et signalée', () => {
    const c = calculerCoutsRecettes([genoise, creme], lignes, ingredients, [
      { recette_id: 'genoise', sous_recette_id: 'creme-fouettee', quantite: 1 },
      { recette_id: 'creme-fouettee', sous_recette_id: 'genoise', quantite: 1 },
    ])
    expect(c.size).toBe(2)
    const alertes = [...c.values()].flatMap((x) => x.alertes).join(' | ')
    expect(alertes).toContain('se contiennent')
  })

  it('entrent dans la liste de courses et le temps de production', () => {
    const cmd = {
      id: 'c1',
      date_evenement: '2026-12-20',
      client: { id: 'x', nom: 'Client', telephone: null },
      items: [{ id: 'i1', commande_id: 'c1', recette_id: 'gateau', nom_libre: 'Gâteau', quantite: 2, unite_quantite: 'recette', prix_unitaire: 80, note: null, ordre: 0 }],
    } as unknown as CommandePourPlan
    const mapRecettes = new Map([gateau, genoise, creme].map((r) => [r.id, r]))
    const compo = new Map<string, RecetteIngredient[]>()
    for (const l of lignes) compo.set(l.recette_id, [...(compo.get(l.recette_id) ?? []), l as unknown as RecetteIngredient])
    const mapIng = new Map(ingredients.map((i) => [i.id, { ...i, stock_actuel: 0 } as unknown as Ingredient]))
    const mapBases = new Map([['gateau', liens]])

    const besoins = calculerBesoinsIngredients([cmd], mapRecettes, compo, mapIng, mapBases)
    const q = (id: string) => besoins.find((b) => b.ingredient_id === id)!.quantite_totale
    expect(q('farine')).toBeCloseTo(0.75, 6) // 2 gâteaux × 1.5 génoise × 250 g
    expect(q('oeufs')).toBe(16) // 2 × (2 + 1.5 × 4)
    expect(q('creme')).toBeCloseTo(0.5, 6) // 2 × 0.5 recette × 500 ml

    const tempsTotal = new Map([...couts].map(([id, c]) => [id, c.tempsMin]))
    const [groupe] = regrouperParRecette([cmd], mapRecettes, tempsTotal)
    expect(groupe.temps_total_min).toBe(185) // 2 × 92.5
  })

  it('une commande utilise le coût et le temps complets', () => {
    const r = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1, prix_unitaire: 60 }],
      couts
    )
    expect(r.coutRecettes).toBe(7.75)
    expect(r.heuresPrevues).toBe(1.54)
  })
})

describe('aides à la saisie', () => {
  it('prix unitaire depuis le ticket de caisse', () => {
    expect(prixUnitaireDepuisAchat(3.95, 250, 'g', 'kg')).toBe(15.8)
    expect(prixUnitaireDepuisAchat(1.6, 1, 'l', 'l')).toBe(1.6)
    expect(prixUnitaireDepuisAchat(4.2, 6, 'piece', 'piece')).toBe(0.7)
    expect(prixUnitaireDepuisAchat(2.7, 3, 'sachet', 'sachet')).toBe(0.9)
    expect(prixUnitaireDepuisAchat(2, 500, 'ml', 'kg')).toBeNull()
    expect(prixUnitaireDepuisAchat(0, 250, 'g', 'kg')).toBeNull()
    expect(unitesAchatPossibles('kg')).toEqual(['g', 'kg'])
    expect(unitesAchatPossibles('paquet')).toEqual(['paquet'])
  })

  it('prix conseillé : coût + temps à 28 CHF/h, arrondi au franc supérieur', () => {
    const couts = calculerCoutsRecettes([gateau, genoise, creme], lignes, ingredients, liens)
    const g = couts.get('gateau')!
    // 7.75 + 92.5 min × 28/60 = 7.75 + 43.17 = 50.92 → 51
    expect(prixConseilleLigne(g, 1, 'recette')).toBe(51)
    expect(prixConseilleLigne(g, 6, 'part')).toBe(26) // demi-recette : 25.46 → 26
    expect(prixConseilleLigne({ ...g, tempsMin: 0 }, 1, 'recette')).toBeNull()
    expect(prixConseilleLigne(undefined, 1, 'recette')).toBeNull()
    // avec 8 CHF de frais sur la commande, le prix conseillé les couvre
    expect(prixConseilleLigne(g, 1, 'recette', 8)).toBe(59)
    const avecFrais = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1, prix_unitaire: 59 }],
      couts,
      { frais: 8 }
    )
    expect(avecFrais.feu).toBe('vert')
    // au prix conseillé, la commande est verte
    const r = calculerRentabiliteCommande([{ recette_id: 'gateau', quantite: 1, prix_unitaire: 51 }], couts)
    expect(r.feu).toBe('vert')
  })

  it('un total de ligne saisi reste exact', () => {
    const pu = prixUnitairePourTotal(110, 15)
    expect(pu).toBe(7.333333)
    expect(totalLigne(15, pu)).toBe(110)
    expect(prixUnitairePourTotal(110, 0)).toBe(0)
  })

  it('statut de paiement déduit de ce qui est reçu', () => {
    expect(statutPaiementDepuis(110, 0)).toBe('impaye')
    expect(statutPaiementDepuis(110, 40)).toBe('acompte')
    expect(statutPaiementDepuis(110, 110)).toBe('paye')
    expect(statutPaiementDepuis(110, 120)).toBe('paye')
    expect(statutPaiementDepuis(0, 0)).toBe('impaye')
    expect(statutPaiementDepuis(0, 20)).toBe('acompte')
  })
})

describe('coût de revient', () => {
  const couts = calculerCoutsRecettes([gateau, genoise, creme], lignes, ingredients, liens)
  const g = couts.get('gateau')!

  it('additionne ingrédients, emballage et temps de travail', () => {
    const r = coutDeRevient(g) // tarif par défaut : 28 CHF/h
    expect(r.ingredients).toBe(6.75) // 1.00 en propre + 5.75 de bases
    expect(r.emballage).toBe(1)
    expect(r.heures).toBeCloseTo(92.5 / 60, 6)
    expect(r.mainOeuvre).toBe(43.17) // 92.5 min × 28 / 60
    expect(r.total).toBe(50.92)
    expect(r.parPart).toBe(4.24) // 12 parts
    // le prix minimum est le coût de revient arrondi au franc supérieur
    expect(prixMinimumRecette(g)).toBe(51)
  })

  it('suit le tarif horaire réglé', () => {
    const r = coutDeRevient(g, 35)
    expect(r.mainOeuvre).toBe(53.96) // 92.5 min × 35 / 60
    expect(r.total).toBe(61.71)
    expect(prixMinimumRecette(g, 35)).toBe(62)
    expect(prixConseilleLigne(g, 1, 'recette', 0, 35)).toBe(62)
  })

  it('une recette sans temps saisi n’a pas de main-d’œuvre', () => {
    const r = coutDeRevient({ ...g, tempsMin: 0 })
    expect(r.mainOeuvre).toBe(0)
    expect(r.total).toBe(7.75)
  })

  it('les feux suivent le tarif : vert au tarif, rouge sous la moitié', () => {
    // 1 gâteau à 51 CHF : reste 43.25 pour 1.54 h, soit 28 CHF/h
    const ligne = [{ recette_id: 'gateau', quantite: 1, prix_unitaire: 51 }]
    expect(calculerRentabiliteCommande(ligne, couts).feu).toBe('vert')
    expect(calculerRentabiliteCommande(ligne, couts, { tarifHoraire: 35 }).feu).toBe('orange')
    expect(calculerRentabiliteCommande(ligne, couts, { tarifHoraire: 60 }).feu).toBe('rouge')
    expect(seuilFeuRouge(35)).toBe(17.5)
  })

  it('un réglage absent ou invalide retombe sur 28', () => {
    expect(tarifValide(undefined)).toBe(28)
    expect(tarifValide(0)).toBe(28)
    expect(tarifValide('abc')).toBe(28)
    expect(tarifValide(32)).toBe(32)
    expect(tarifValide('32.5')).toBe(32.5)
  })
})

describe('bénéfice ou perte d’une recette', () => {
  const couts = calculerCoutsRecettes([gateau, genoise, creme], lignes, ingredients, liens)
  const g = couts.get('gateau')! // prix de revient 50.92 à 28 CHF/h, 12 parts

  it('bénéfice quand le prix de vente dépasse le prix de revient', () => {
    const r = resultatRecette(g, 60)
    expect(r.revient.total).toBe(50.92)
    expect(r.benefice).toBe(9.08)
    expect(r.beneficeParPart).toBe(0.76)
  })

  it('perte quand le prix de vente est en dessous', () => {
    const r = resultatRecette(g, 45)
    expect(r.benefice).toBe(-5.92)
    expect(r.beneficeParPart).toBe(-0.49)
  })

  it('pas de résultat tant que le prix de vente n’est pas saisi', () => {
    expect(resultatRecette(g, 0).benefice).toBeNull()
    expect(resultatRecette(g, 0).revient.total).toBe(50.92)
  })

  it('suit le tarif horaire réglé', () => {
    expect(resultatRecette(g, 60, 35).benefice).toBe(-1.71) // revient 61.71
  })
})

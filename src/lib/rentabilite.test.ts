import { describe, expect, it } from 'vitest'
import {
  calculerCoutRecette,
  calculerCoutsRecettes,
  calculerRentabiliteCommande,
  gainHoraireRecette,
  nombreDeRecettes,
  prixMinimumRecette,
} from './rentabilite'
import type { UniteIngredient } from './types'

function ing(id: string, nom: string, unite: UniteIngredient, prix: number) {
  return { id, nom, unite_achat: unite, prix_unitaire_chf: prix }
}

const ingredients = [
  ing('farine', 'Farine', 'kg', 1.8),
  ing('beurre', 'Beurre', 'kg', 14),
  ing('oeufs', 'Œufs', 'piece', 0.7),
  ing('chocolat', 'Chocolat noir', 'kg', 15),
  ing('sucre', 'Sucre', 'kg', 1.5),
  ing('boite', 'Boîte à gâteau', 'piece', 0.56),
  ing('lait', 'Lait', 'l', 1.6),
  ing('levure', 'Levure', 'paquet', 0.9),
  ing('sansprix', 'Vanille', 'g', 0),
  ing('sel', 'Sel', 'kg', 1),
]
const index = new Map(ingredients.map((i) => [i.id, i]))

const gateau = {
  id: 'gateau',
  portions: 10,
  temps_prepa_min: 90,
  cout_matieres_forfait: 3,
  cout_emballage: 0,
}
const lignesGateau = [
  { ingredient_id: 'farine', quantite: 200, unite: 'g' as const },
  { ingredient_id: 'beurre', quantite: 200, unite: 'g' as const },
  { ingredient_id: 'oeufs', quantite: 4, unite: 'piece' as const },
  { ingredient_id: 'chocolat', quantite: 300, unite: 'g' as const },
  { ingredient_id: 'sucre', quantite: 180, unite: 'g' as const },
  { ingredient_id: 'boite', quantite: 1, unite: 'piece' as const },
]

describe('coût d’une recette', () => {
  it('se calcule depuis les ingrédients et ignore le forfait', () => {
    const c = calculerCoutRecette(gateau, lignesGateau, index)
    expect(c.coutMatieres).toBe(11.29)
    expect(c.source).toBe('ingredients')
    expect(c.coutTotal).toBe(11.29)
    expect(c.alertes).toEqual([])
  })

  it('suit le prix de l’ingrédient', () => {
    const plusCher = new Map(index)
    plusCher.set('beurre', ing('beurre', 'Beurre', 'kg', 20))
    const c = calculerCoutRecette(gateau, lignesGateau, plusCher)
    expect(c.coutMatieres).toBe(12.49)
  })

  it('convertit les litres et accepte paquet en décimal', () => {
    const c = calculerCoutRecette(
      { ...gateau, id: 'r2' },
      [
        { ingredient_id: 'lait', quantite: 250, unite: 'ml' },
        { ingredient_id: 'levure', quantite: 0.5, unite: 'paquet' },
      ],
      index
    )
    expect(c.coutMatieres).toBe(0.85)
  })

  it('garde le forfait quand il n’y a pas de composition', () => {
    const c = calculerCoutRecette({ ...gateau, cout_emballage: 2 }, [], index)
    expect(c.source).toBe('forfait')
    expect(c.coutMatieres).toBe(3)
    expect(c.coutTotal).toBe(5)
  })

  it('signale ce qui manque', () => {
    const c = calculerCoutRecette(
      { ...gateau, temps_prepa_min: 0, cout_matieres_forfait: 0 },
      [
        { ingredient_id: 'sansprix', quantite: 5, unite: 'g' },
        { ingredient_id: 'sel', quantite: 1, unite: 'pincee' },
        { ingredient_id: 'farine', quantite: 100, unite: 'g' },
      ],
      index
    )
    expect(c.coutMatieres).toBe(0.18)
    expect(c.alertes).toEqual([
      'Prix manquant : Vanille',
      'Unité incompatible : Sel',
      'Temps de préparation manquant',
    ])
    const vide = calculerCoutRecette(
      { ...gateau, cout_matieres_forfait: 0 },
      [],
      index
    )
    expect(vide.alertes).toEqual(['Aucun ingrédient ni coût matières saisi'])
  })

  it('donne le prix minimum et le gain horaire', () => {
    const c = calculerCoutRecette(gateau, lignesGateau, index)
    expect(prixMinimumRecette(c)).toBe(54)
    expect(Math.round(gainHoraireRecette(c, 75)!)).toBe(42)
    expect(gainHoraireRecette({ ...c, tempsMin: 0 }, 75)).toBeNull()
  })
})

describe('rentabilité d’une commande', () => {
  const couts = calculerCoutsRecettes(
    [gateau],
    lignesGateau.map((l) => ({ ...l, recette_id: 'gateau' })),
    ingredients
  )

  it('une recette et demie à 110 CHF avec 8 CHF de frais', () => {
    const r = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1.5, prix_unitaire: 110 / 1.5 }],
      couts,
      { frais: 8 }
    )
    expect(r.total).toBe(110)
    expect(r.coutRecettes).toBe(16.94)
    expect(r.reste).toBe(85.06)
    expect(r.heuresPrevues).toBe(2.25)
    expect(r.heuresReelles).toBe(false)
    expect(Math.round(r.gainHoraire!)).toBe(38)
    expect(r.feu).toBe('vert')
    expect(r.message).toBe('Ça paie bien (prévision)')
  })

  it('les heures réelles remplacent la prévision', () => {
    const r = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1.5, prix_unitaire: 110 / 1.5 }],
      couts,
      { frais: 8, heuresPassees: 5 }
    )
    expect(r.heuresReelles).toBe(true)
    expect(Math.round(r.gainHoraire!)).toBe(17)
    expect(r.feu).toBe('orange')
    expect(r.message).toBe('Limite')
  })

  it('passe au rouge sous 14 CHF de l’heure', () => {
    const r = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1, prix_unitaire: 25 }],
      couts
    )
    expect(r.reste).toBe(13.71)
    expect(r.feu).toBe('rouge')
  })

  it('une recette entière payée 60 CHF', () => {
    const r = calculerRentabiliteCommande(
      [{ recette_id: 'gateau', quantite: 1, prix_unitaire: 60 }],
      couts
    )
    expect(r.reste).toBe(48.71)
    expect(Math.round(r.gainHoraire!)).toBe(32)
    expect(r.feu).toBe('vert')
  })

  it('15 parts à 7.35 CHF donnent le même résultat que 1.5 recette', () => {
    expect(nombreDeRecettes(15, 'part', 10)).toBe(1.5)
    expect(nombreDeRecettes(1.5, 'recette', 10)).toBe(1.5)
    expect(nombreDeRecettes(1.5, undefined, 10)).toBe(1.5)
    const enParts = calculerRentabiliteCommande(
      [
        {
          recette_id: 'gateau',
          quantite: 15,
          unite_quantite: 'part',
          prix_unitaire: 110 / 15,
        },
      ],
      couts,
      { frais: 8 }
    )
    expect(enParts.total).toBe(110)
    expect(enParts.coutRecettes).toBe(16.94)
    expect(enParts.heuresPrevues).toBe(2.25)
    expect(Math.round(enParts.gainHoraire!)).toBe(38)
  })

  it('10 parts à 6 CHF d’une recette de 10 parts = 1 recette', () => {
    const r = calculerRentabiliteCommande(
      [
        {
          recette_id: 'gateau',
          quantite: 10,
          unite_quantite: 'part',
          prix_unitaire: 6,
        },
      ],
      couts
    )
    expect(r.total).toBe(60)
    expect(r.coutRecettes).toBe(11.29)
    expect(r.reste).toBe(48.71)
    expect(r.heuresPrevues).toBe(1.5)
  })

  it('un ingrédient désactivé n’est pas compté et est signalé', () => {
    const c = calculerCoutRecette(
      gateau,
      [{ ingredient_id: 'x', quantite: 100, unite: 'g' }],
      new Map([['x', { ...ing('x', 'Cacao', 'kg', 20), actif: false }]])
    )
    expect(c.coutMatieres).toBe(0)
    expect(c.alertes).toEqual(['Ingrédient désactivé : Cacao'])
  })

  it('ne donne pas de feu sans recette liée ou sans coût', () => {
    const libre = calculerRentabiliteCommande(
      [{ recette_id: null, quantite: 1, prix_unitaire: 50 }],
      couts
    )
    expect(libre.feu).toBe('incomplet')
    expect(libre.message).toBe('À compléter : aucun article lié à une recette')
    expect(libre.gainHoraire).toBeNull()
    expect(libre.reste).toBe(50)

    const sansCout = calculerRentabiliteCommande(
      [{ recette_id: 'vide', quantite: 1, prix_unitaire: 50 }],
      calculerCoutsRecettes(
        [{ ...gateau, id: 'vide', cout_matieres_forfait: 0 }],
        [],
        ingredients
      )
    )
    expect(sansCout.feu).toBe('incomplet')
    expect(sansCout.message).toBe('Coût à 0 : vérifier la recette')
  })
})

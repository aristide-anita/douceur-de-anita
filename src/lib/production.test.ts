import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import {
  calculerBesoinsIngredients,
  regrouperParRecette,
  type CommandePourPlan,
} from './production'
import type { Ingredient, RecetteIngredient } from './types'

function commande(
  id: string,
  quantite: number,
  unite_quantite: 'recette' | 'part'
): CommandePourPlan {
  return {
    id,
    date_evenement: '2026-12-20',
    client: { id: 'c', nom: 'Client', telephone: null },
    items: [
      {
        id: 'i' + id,
        commande_id: id,
        recette_id: 'gateau',
        nom_libre: 'Gâteau',
        quantite,
        unite_quantite,
        prix_unitaire: 75,
        note: null,
        ordre: 0,
      },
    ],
  } as unknown as CommandePourPlan
}

const recettes = new Map([
  ['gateau', { id: 'gateau', nom: 'Gâteau', portions: 10, temps_prepa_min: 90 }],
])
const composition = new Map<string, RecetteIngredient[]>([
  [
    'gateau',
    [
      { ingredient_id: 'farine', quantite: 200, unite: 'g' },
      { ingredient_id: 'oeufs', quantite: 4, unite: 'piece' },
    ] as unknown as RecetteIngredient[],
  ],
])
const ingredients = new Map<string, Ingredient>([
  [
    'farine',
    {
      id: 'farine',
      nom: 'Farine',
      unite_achat: 'kg',
      prix_unitaire_chf: 1.8,
      stock_actuel: 0.1,
    } as unknown as Ingredient,
  ],
  [
    'oeufs',
    {
      id: 'oeufs',
      nom: 'Œufs',
      unite_achat: 'piece',
      prix_unitaire_chf: 0.7,
      stock_actuel: 0,
    } as unknown as Ingredient,
  ],
])

describe('production', () => {
  it('1.5 recette : une fois et demie les ingrédients et le temps', () => {
    const cmds = [commande('a', 1.5, 'recette')]
    const [groupe] = regrouperParRecette(cmds, recettes)
    expect(groupe.quantite_totale).toBe(1.5)
    expect(groupe.parts).toBe(15)
    expect(groupe.temps_total_min).toBe(135)

    const besoins = calculerBesoinsIngredients(
      cmds,
      recettes,
      composition,
      ingredients
    )
    const farine = besoins.find((b) => b.ingredient_id === 'farine')!
    expect(farine.quantite_totale).toBeCloseTo(0.3, 6)
    expect(farine.manquant).toBeCloseTo(0.2, 6)
    expect(besoins.find((b) => b.ingredient_id === 'oeufs')!.quantite_totale).toBe(6)
  })

  it('15 parts d’une recette de 10 = 1.5 recette', () => {
    const cmds = [commande('a', 15, 'part')]
    const [groupe] = regrouperParRecette(cmds, recettes)
    expect(groupe.quantite_totale).toBe(1.5)
    expect(groupe.temps_total_min).toBe(135)
    const besoins = calculerBesoinsIngredients(
      cmds,
      recettes,
      composition,
      ingredients
    )
    expect(besoins.find((b) => b.ingredient_id === 'oeufs')!.quantite_totale).toBe(6)
  })

  it('additionne recettes et parts de deux commandes', () => {
    const cmds = [commande('a', 1, 'recette'), commande('b', 5, 'part')]
    const [groupe] = regrouperParRecette(cmds, recettes)
    expect(groupe.quantite_totale).toBe(1.5)
    expect(groupe.parts).toBe(15)
  })
})

import { useQuery } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  UNITE_QUANTITE_LABELS,
  type Recette,
  type UniteQuantite,
} from '../lib/types'
import { nombreDeRecettes, type CoutRecette } from '../lib/rentabilite'

export interface LigneBase {
  uid: string
  sous_recette_id: string
  quantite: number
  unite_quantite: UniteQuantite
}

export function nouvelleLigneBase(): LigneBase {
  return {
    uid: Math.random().toString(36).slice(2),
    sous_recette_id: '',
    quantite: 1,
    unite_quantite: 'recette',
  }
}

type RecetteCourte = Pick<Recette, 'id' | 'nom' | 'portions'>

interface Props {
  lignes: LigneBase[]
  onChange: (lignes: LigneBase[]) => void
  /** Recette en cours d'édition : elle ne peut pas se contenir elle-même. */
  recetteCouranteId?: string
  /** Coût de toutes les recettes, pour afficher ce que chaque base ajoute. */
  couts: Map<string, CoutRecette>
  disabled?: boolean
}

function formatCHF(n: number): string {
  return new Intl.NumberFormat('fr-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
  }).format(n)
}

/**
 * Recettes de base utilisées dans cette recette (génoise, crème, glaçage…).
 * Leur coût, leur temps et leurs ingrédients s'ajoutent automatiquement.
 */
export default function BasesRecette({
  lignes,
  onChange,
  recetteCouranteId,
  couts,
  disabled,
}: Props) {
  const { data: recettes = [] } = useQuery<RecetteCourte[]>({
    queryKey: ['recettes-pour-bases'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recettes')
        .select('id, nom, portions')
        .order('nom', { ascending: true })
        .limit(2000)
      if (error) throw error
      return (data ?? []) as RecetteCourte[]
    },
    staleTime: 0,
  })

  const choix = recettes.filter((r) => r.id !== recetteCouranteId)
  const maj = (uid: string, patch: Partial<LigneBase>) =>
    onChange(lignes.map((l) => (l.uid === uid ? { ...l, ...patch } : l)))

  return (
    <div>
      {lignes.length === 0 && (
        <p className="text-sm text-warm-brown/60 mb-3">
          Si ce gâteau reprend une préparation que tu as déjà enregistrée
          (génoise, crème, glaçage…), ajoute-la ici au lieu de retaper ses
          ingrédients.
        </p>
      )}

      <ul className="space-y-3">
        {lignes.map((l) => {
          const c = l.sous_recette_id ? couts.get(l.sous_recette_id) : undefined
          const n = c ? nombreDeRecettes(l.quantite, l.unite_quantite, c.portions) : 0
          return (
            <li
              key={l.uid}
              className="grid gap-2 grid-cols-[1fr_auto] sm:grid-cols-[1fr_6rem_9rem_auto] items-start rounded-2xl bg-soft-taupe/20 p-3"
            >
              <label className="block col-span-2 sm:col-span-1">
                <span className="sr-only">Recette de base</span>
                <select
                  value={l.sous_recette_id}
                  onChange={(e) => maj(l.uid, { sous_recette_id: e.target.value })}
                  disabled={disabled}
                  className="input-field"
                >
                  <option value="">— Choisir une recette —</option>
                  {choix.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nom} ({r.portions} parts)
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="sr-only">Quantité</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={l.quantite}
                  onChange={(e) => maj(l.uid, { quantite: Number(e.target.value) })}
                  disabled={disabled}
                  className="input-field"
                />
              </label>
              <label className="block">
                <span className="sr-only">Unité de la quantité</span>
                <select
                  value={l.unite_quantite}
                  onChange={(e) =>
                    maj(l.uid, { unite_quantite: e.target.value as UniteQuantite })
                  }
                  disabled={disabled}
                  className="input-field"
                >
                  {(Object.keys(UNITE_QUANTITE_LABELS) as UniteQuantite[]).map((u) => (
                    <option key={u} value={u}>
                      {UNITE_QUANTITE_LABELS[u]}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => onChange(lignes.filter((x) => x.uid !== l.uid))}
                disabled={disabled}
                aria-label="Retirer cette recette de base"
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl text-warm-brown/60 hover:bg-alert-red/10 hover:text-alert-red row-start-2 col-start-2 sm:row-auto sm:col-auto"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              {c && n > 0 && (
                <p className="col-span-2 sm:col-span-4 text-xs text-warm-brown/70">
                  Ajoute {formatCHF(n * c.coutTotal)}
                  {c.tempsMin > 0 && ` et ${Math.round(n * c.tempsMin)} min`}
                  {c.alertes.length > 0 && (
                    <span className="text-caramel"> · base à compléter</span>
                  )}
                </p>
              )}
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={() => onChange([...lignes, nouvelleLigneBase()])}
        disabled={disabled || choix.length === 0}
        className="btn-secondary mt-3 disabled:opacity-60"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Ajouter une recette de base
      </button>
      {choix.length === 0 && (
        <p className="text-xs text-warm-brown/60 mt-2">
          Aucune autre recette enregistrée pour l'instant.
        </p>
      )}
    </div>
  )
}

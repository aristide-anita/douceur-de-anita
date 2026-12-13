import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, AlertCircle, Save, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { Ingredient } from '../lib/types'
import { UNITE_LABELS } from '../lib/types'
import VignetteIngredient from '../components/VignetteIngredient'

/**
 * Tous les prix sur un seul écran : on tape les prix à la suite, puis on
 * enregistre une fois. Pratique au démarrage et à chaque hausse de prix.
 */
export default function PrixIngredients() {
  const qc = useQueryClient()
  const [saisies, setSaisies] = useState<Record<string, string>>({})
  const [sansPrixSeulement, setSansPrixSeulement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [enregistres, setEnregistres] = useState<number | null>(null)

  const { data, isLoading, error } = useQuery<Ingredient[]>({
    queryKey: ['ingredients'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ingredients')
        .select('*')
        .order('nom', { ascending: true })
      if (error) throw error
      return (data ?? []) as Ingredient[]
    },
    staleTime: 60_000,
  })

  const actifs = useMemo(() => (data ?? []).filter((i) => i.actif), [data])
  const sansPrix = actifs.filter((i) => !(Number(i.prix_unitaire_chf) > 0)).length
  const lignes = sansPrixSeulement
    ? actifs.filter(
        (i) => !(Number(i.prix_unitaire_chf) > 0) || saisies[i.id] !== undefined
      )
    : actifs

  // Lignes dont le prix saisi diffère du prix enregistré
  const modifies = useMemo(
    () =>
      actifs.filter((i) => {
        const s = saisies[i.id]
        if (s === undefined || s.trim() === '') return false
        const n = Number(s)
        return Number.isFinite(n) && n >= 0 && n !== Number(i.prix_unitaire_chf)
      }),
    [actifs, saisies]
  )

  const enregistrer = useMutation({
    mutationFn: async () => {
      setErreur(null)
      setEnregistres(null)
      for (const i of modifies) {
        const { error } = await supabase
          .from('ingredients')
          .update({ prix_unitaire_chf: Number(saisies[i.id]) })
          .eq('id', i.id)
        if (error) throw new Error(`${i.nom} : ${error.message}`)
      }
      return modifies.length
    },
    onSuccess: (n) => {
      setEnregistres(n)
      setSaisies({})
      qc.invalidateQueries({ queryKey: ['ingredients'] })
      qc.invalidateQueries({ queryKey: ['ingredients-actifs'] })
      qc.invalidateQueries({ queryKey: ['couts-recettes'] })
    },
    onError: (e) => {
      setErreur((e as Error).message)
      // Ce qui a déjà été enregistré doit se voir
      qc.invalidateQueries({ queryKey: ['ingredients'] })
    },
  })

  return (
    <div>
      <Link
        to="/ingredients"
        className="inline-flex items-center gap-1.5 text-sm text-warm-brown/70 hover:text-warm-brown mb-4"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Retour aux ingrédients
      </Link>

      <header className="mb-5">
        <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
          Mettre les prix à jour
        </h1>
        <p className="text-sm text-warm-brown/60 mt-1">
          Tape les prix à la suite, puis enregistre une seule fois.
          {actifs.length > 0 &&
            (sansPrix > 0
              ? ` ${sansPrix} ingrédient${sansPrix > 1 ? 's' : ''} sans prix.`
              : ' Tous les ingrédients ont un prix.')}
        </p>
      </header>

      <label className="inline-flex items-center gap-2 cursor-pointer text-sm text-warm-brown/80 mb-4">
        <input
          type="checkbox"
          checked={sansPrixSeulement}
          onChange={(e) => setSansPrixSeulement(e.target.checked)}
          className="h-4 w-4 rounded border-soft-taupe text-warm-brown focus:ring-dusty-pink/50"
        />
        Afficher seulement ceux sans prix
      </label>

      {isLoading && (
        <div className="card flex items-center justify-center py-14 text-warm-brown/60">
          <Loader2 className="h-5 w-5 animate-spin mr-2" aria-hidden="true" />
          Chargement…
        </div>
      )}

      {error && (
        <div role="alert" className="card text-sm text-alert-red">
          Impossible de charger les ingrédients : {(error as Error).message}
        </div>
      )}

      {!isLoading && !error && lignes.length === 0 && (
        <div className="card text-sm text-warm-brown/70">
          {actifs.length === 0
            ? "Aucun ingrédient pour l'instant."
            : 'Rien à afficher : tous les ingrédients ont un prix.'}
        </div>
      )}

      {lignes.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (modifies.length > 0) enregistrer.mutate()
          }}
        >
          <ul className="card !p-0 divide-y divide-soft-taupe/50">
            {lignes.map((i) => {
              const change = modifies.some((m) => m.id === i.id)
              return (
                <li
                  key={i.id}
                  className={
                    'flex items-center gap-3 px-4 py-2.5 ' +
                    (change ? 'bg-dusty-pink/10' : '')
                  }
                >
                  <VignetteIngredient nom={i.nom} photoUrl={i.photo_url} taille="sm" />
                  <label
                    htmlFor={'prix-' + i.id}
                    className="flex-1 min-w-0 text-sm text-warm-brown truncate"
                  >
                    {i.nom}
                  </label>
                  <input
                    id={'prix-' + i.id}
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={saisies[i.id] ?? String(Number(i.prix_unitaire_chf) || '')}
                    placeholder="0.00"
                    onChange={(e) =>
                      setSaisies((prev) => ({ ...prev, [i.id]: e.target.value }))
                    }
                    onFocus={(e) => e.target.select()}
                    disabled={enregistrer.isPending}
                    className="input-field !w-28 text-right"
                  />
                  <span className="w-20 text-xs text-warm-brown/60 flex-shrink-0">
                    CHF / {UNITE_LABELS[i.unite_achat]}
                  </span>
                </li>
              )
            })}
          </ul>

          {erreur && (
            <div
              role="alert"
              className="mt-4 rounded-2xl bg-alert-red/10 border border-alert-red/30 px-4 py-3 text-sm text-alert-red flex items-start gap-2"
            >
              <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
              <div>L'enregistrement s'est arrêté. {erreur}</div>
            </div>
          )}

          <div className="flex items-center gap-3 justify-end sticky bottom-0 pt-3 pb-4 bg-gradient-to-t from-cream via-cream to-transparent">
            {enregistres !== null && modifies.length === 0 && (
              <span className="text-sm text-emerald-700 flex items-center gap-1.5 mr-auto">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {enregistres} prix enregistré{enregistres > 1 ? 's' : ''}
              </span>
            )}
            <button
              type="submit"
              disabled={enregistrer.isPending || modifies.length === 0}
              className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {enregistrer.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              {modifies.length > 0
                ? `Enregistrer ${modifies.length} prix`
                : 'Enregistrer'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

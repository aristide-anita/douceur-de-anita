import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CLE_TARIF_HORAIRE, useTarifHoraire } from '../lib/useTarifHoraire'
import { seuilFeuRouge } from '../lib/rentabilite'

/** Réglages de l'activité. Pour l'instant : le tarif horaire. */
export default function Reglages() {
  const qc = useQueryClient()
  const { tarif, isLoading } = useTarifHoraire()
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  useEffect(() => {
    if (!isLoading) setSaisie(String(tarif))
  }, [tarif, isLoading])

  const n = Number(saisie)
  const valide = Number.isFinite(n) && n > 0 && n <= 500

  const enregistrer = useMutation({
    mutationFn: async () => {
      setErreur(null)
      setOk(false)
      const { error } = await supabase.from('app_settings').upsert(
        {
          cle: CLE_TARIF_HORAIRE,
          valeur: n,
          description: "Tarif horaire visé (CHF/h) pour le coût de revient",
          modifie_le: new Date().toISOString(),
        },
        { onConflict: 'cle' }
      )
      if (error) throw error
    },
    onSuccess: () => {
      setOk(true)
      qc.invalidateQueries({ queryKey: ['tarif-horaire'] })
    },
    onError: (e) => setErreur((e as Error).message),
  })

  return (
    <div className="max-w-xl">
      <header className="mb-6">
        <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
          Réglages
        </h1>
      </header>

      <form
        className="card"
        onSubmit={(e) => {
          e.preventDefault()
          if (valide) enregistrer.mutate()
        }}
      >
        <h2 className="font-serif text-xl mb-1">Mon tarif horaire</h2>
        <p className="text-sm text-warm-brown/70 mb-4">
          Ce qu'une heure de ton travail doit te rapporter. Il sert à calculer
          le coût de revient des recettes, le prix conseillé des commandes et
          la couleur des feux.
        </p>

        <label className="block max-w-[14rem]">
          <span className="text-sm text-warm-brown/80 mb-2 block">
            Tarif horaire (CHF de l'heure)
          </span>
          <input
            type="number"
            min={1}
            max={500}
            step="0.5"
            inputMode="decimal"
            value={saisie}
            onChange={(e) => {
              setSaisie(e.target.value)
              setOk(false)
            }}
            disabled={isLoading || enregistrer.isPending}
            className="input-field"
          />
        </label>

        {valide && (
          <p className="text-sm text-warm-brown/70 mt-3">
            Feu vert à partir de {n} CHF de l'heure, orange entre{' '}
            {seuilFeuRouge(n)} et {n}, rouge en dessous de {seuilFeuRouge(n)}.
          </p>
        )}

        {erreur && (
          <div
            role="alert"
            className="mt-4 rounded-2xl bg-alert-red/10 border border-alert-red/30 px-4 py-3 text-sm text-alert-red flex items-start gap-2"
          >
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div>Le réglage n'a pas été enregistré. {erreur}</div>
          </div>
        )}

        <div className="flex items-center gap-3 mt-5">
          <button
            type="submit"
            disabled={!valide || enregistrer.isPending || n === tarif}
            className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {enregistrer.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            Enregistrer
          </button>
          {ok && (
            <span className="text-sm text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Enregistré
            </span>
          )}
        </div>
      </form>
    </div>
  )
}

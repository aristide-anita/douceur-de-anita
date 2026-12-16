import { Sparkles } from 'lucide-react'
import {
  prixConseilleLigne,
  prixUnitairePourTotal,
  totalLigne,
  type CoutRecette,
} from '../lib/rentabilite'
import type { UniteQuantite } from '../lib/types'
import { useTarifHoraire } from '../lib/useTarifHoraire'

interface Props {
  quantite: number
  unite: UniteQuantite
  prixUnitaire: number
  /** Coût de la recette liée, si la ligne en a une. */
  cout: CoutRecette | undefined
  onPrixUnitaire: (prix: number) => void
  /** Part des frais de la commande que cette ligne doit couvrir (CHF). */
  partFrais?: number
  classeInput?: string
  className?: string
}

/**
 * Sous une ligne de commande : le total de la ligne (qu'on peut saisir
 * directement, « 110 CHF pour le tout ») et le prix conseillé pour atteindre
 * le tarif visé.
 */
export default function PrixLigne({
  quantite,
  unite,
  prixUnitaire,
  cout,
  onPrixUnitaire,
  partFrais = 0,
  classeInput = 'input w-full',
  className = '',
}: Props) {
  const total = totalLigne(quantite, prixUnitaire)
  const { tarif } = useTarifHoraire()
  const conseille = prixConseilleLigne(cout, quantite, unite, partFrais, tarif)
  const qOk = Number(quantite) > 0

  return (
    <div className={'flex flex-wrap items-end gap-3 ' + className}>
      <label className="block w-36">
        <span className="block text-xs text-warm-brown/60 mb-1">
          Total de la ligne (CHF)
        </span>
        <input
          type="number"
          min={0}
          step="any"
          inputMode="decimal"
          value={total || ''}
          placeholder="0.00"
          disabled={!qOk}
          onChange={(e) =>
            onPrixUnitaire(prixUnitairePourTotal(Number(e.target.value), quantite))
          }
          className={classeInput}
        />
      </label>
      {conseille !== null && (
        <button
          type="button"
          onClick={() => onPrixUnitaire(prixUnitairePourTotal(conseille, quantite))}
          title={`Ingrédients, emballage, frais et temps payé ${tarif} CHF de l'heure`}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-caramel/40 bg-caramel/10 text-warm-brown hover:bg-caramel/20 px-3 py-2 text-sm min-h-[44px]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Prix conseillé : {conseille} CHF
        </button>
      )}
    </div>
  )
}

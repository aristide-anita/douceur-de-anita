import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  SEUIL_FEU_ROUGE,
  TARIF_HORAIRE_VISE,
  gainHoraireRecette,
  prixMinimumRecette,
  type CoutRecette,
} from '../lib/rentabilite'

function formatCHF(n: number): string {
  return new Intl.NumberFormat('fr-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
  }).format(n)
}

interface Props {
  bilan: CoutRecette
  prixVente: number
}

/**
 * Récapitulatif d'une recette : ce qu'elle coûte, le prix en dessous duquel
 * elle ne paie pas assez, et ce qu'elle paie de l'heure au prix de vente.
 */
export default function BilanRecette({ bilan, prixVente }: Props) {
  const reste = prixVente - bilan.coutTotal
  const gain = gainHoraireRecette(bilan, prixVente)
  const calculable = bilan.coutTotal > 0 && bilan.tempsMin > 0
  const couleurGain =
    gain === null
      ? 'text-warm-brown'
      : gain >= TARIF_HORAIRE_VISE
        ? 'text-emerald-700'
        : gain >= SEUIL_FEU_ROUGE
          ? 'text-amber-700'
          : 'text-alert-red'

  return (
    <>
      <dl className="mt-5 grid gap-3 grid-cols-2 sm:grid-cols-5 rounded-2xl bg-soft-taupe/20 p-4">
        <div>
          <dt className="text-xs text-warm-brown/60">Coût total</dt>
          <dd className="font-serif text-lg text-warm-brown mt-0.5">
            {formatCHF(bilan.coutTotal)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Coût par part</dt>
          <dd className="font-serif text-lg text-warm-brown mt-0.5">
            {formatCHF(bilan.coutTotal / (bilan.portions || 1))}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Ce qui me reste</dt>
          <dd
            className={
              'font-serif text-lg mt-0.5 ' +
              (reste >= 0 ? 'text-emerald-700' : 'text-alert-red')
            }
          >
            {formatCHF(reste)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">
            Prix minimum ({TARIF_HORAIRE_VISE} CHF/h)
          </dt>
          <dd className="font-serif text-lg text-warm-brown mt-0.5">
            {calculable ? formatCHF(prixMinimumRecette(bilan)) : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Gain par heure</dt>
          <dd className={'font-serif text-lg mt-0.5 ' + couleurGain}>
            {gain !== null && bilan.coutTotal > 0
              ? `${Math.round(gain)} CHF`
              : '—'}
          </dd>
        </div>
      </dl>

      {(bilan.coutBases > 0 || bilan.tempsMin !== bilan.tempsPropreMin) && (
        <p className="mt-3 text-sm text-warm-brown/70">
          Dont recettes de base : {formatCHF(bilan.coutBases)}. Temps total :{' '}
          {Math.round(bilan.tempsMin)} min, dont{' '}
          {Math.round(bilan.tempsMin - bilan.tempsPropreMin)} min de bases.
        </p>
      )}

      {bilan.alertes.length === 0 ? (
        <p className="mt-3 text-sm text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
          Recette complète : le calcul est fiable.
        </p>
      ) : (
        <ul className="mt-3 space-y-1 text-sm text-warm-brown/80">
          {bilan.alertes.map((a) => (
            <li key={a} className="flex items-start gap-2">
              <AlertCircle
                className="h-4 w-4 flex-shrink-0 mt-0.5 text-caramel"
                aria-hidden="true"
              />
              <span>{a}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

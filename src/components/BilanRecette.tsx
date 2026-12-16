import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  gainHoraireRecette,
  resultatRecette,
  type CoutRecette,
} from '../lib/rentabilite'
import { useTarifHoraire } from '../lib/useTarifHoraire'

export function formatCHF(n: number): string {
  return new Intl.NumberFormat('fr-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
  }).format(n)
}

function formaterDuree(heures: number): string {
  const minutes = Math.round(heures * 60)
  const hh = Math.floor(minutes / 60)
  const mm = minutes % 60
  if (hh === 0) return `${mm} min`
  if (mm === 0) return `${hh} h`
  return `${hh} h ${String(mm).padStart(2, '0')}`
}

interface Props {
  bilan: CoutRecette
  prixVente: number
}

/**
 * Prix de revient d'une recette, calculé tout seul : ingrédients (au prix du
 * jour, recettes de base comprises) + emballage + temps passé au tarif
 * horaire. Puis le bénéfice ou la perte au prix de vente saisi.
 */
export default function BilanRecette({ bilan, prixVente }: Props) {
  const { tarif } = useTarifHoraire()
  const { revient, benefice, beneficeParPart } = resultatRecette(
    bilan,
    prixVente,
    tarif
  )
  const gain = gainHoraireRecette(bilan, prixVente)

  return (
    <>
      <div className="mt-5 rounded-2xl bg-soft-taupe/20 p-4">
        <h3 className="font-serif text-lg text-warm-brown mb-3">
          Prix de revient
        </h3>
        <dl className="space-y-1.5 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-warm-brown/70">
              Ingrédients
              {bilan.coutBases > 0 && (
                <span className="text-warm-brown/50">
                  {' '}
                  (dont recettes de base {formatCHF(bilan.coutBases)})
                </span>
              )}
            </dt>
            <dd className="tabular-nums text-warm-brown">
              {formatCHF(revient.ingredients)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-warm-brown/70">+ Emballage</dt>
            <dd className="tabular-nums text-warm-brown">
              {formatCHF(revient.emballage)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-warm-brown/70">
              + Temps passé
              <span className="text-warm-brown/50">
                {' '}
                ({revient.heures > 0 ? formaterDuree(revient.heures) : 'non saisi'}
                {bilan.tempsMin !== bilan.tempsPropreMin &&
                  `, dont ${Math.round(bilan.tempsMin - bilan.tempsPropreMin)} min de bases`}
                {' '}à{' '}
                <Link
                  to="/reglages"
                  className="underline underline-offset-2 hover:text-warm-brown"
                >
                  {tarif} CHF/h
                </Link>
                )
              </span>
            </dt>
            <dd className="tabular-nums text-warm-brown">
              {formatCHF(revient.mainOeuvre)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-soft-taupe pt-2 mt-2">
            <dt className="font-medium text-warm-brown">= Prix de revient</dt>
            <dd className="font-serif text-xl tabular-nums text-warm-brown">
              {formatCHF(revient.total)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-warm-brown/70">
              Par part ({bilan.portions} part{bilan.portions >= 2 ? 's' : ''})
            </dt>
            <dd className="tabular-nums text-warm-brown">
              {formatCHF(revient.parPart)}
            </dd>
          </div>
        </dl>
      </div>

      {benefice === null ? (
        <p className="mt-3 rounded-2xl border border-dashed border-soft-taupe px-4 py-3 text-sm text-warm-brown/70">
          Indique le prix de vente pour voir ton bénéfice ou ta perte.
        </p>
      ) : (
        <div
          className={
            'mt-3 rounded-2xl border p-4 ' +
            (benefice >= 0
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-alert-red/10 border-alert-red/40')
          }
        >
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={
                'font-serif text-lg ' +
                (benefice >= 0 ? 'text-emerald-800' : 'text-alert-red')
              }
            >
              {benefice >= 0 ? 'Bénéfice' : 'Perte'}
            </span>
            <span
              className={
                'font-serif text-2xl tabular-nums ' +
                (benefice >= 0 ? 'text-emerald-800' : 'text-alert-red')
              }
            >
              {benefice >= 0 ? '+ ' : '− '}
              {formatCHF(Math.abs(benefice))}
            </span>
          </div>
          <p className="text-sm text-warm-brown/80 mt-1">
            Prix de vente {formatCHF(prixVente)} − prix de revient{' '}
            {formatCHF(revient.total)}
            {beneficeParPart !== null && bilan.portions >= 2 && (
              <>
                , soit {beneficeParPart >= 0 ? '+ ' : '− '}
                {formatCHF(Math.abs(beneficeParPart))} par part
              </>
            )}
            .
          </p>
          {gain !== null && bilan.coutTotal > 0 && (
            <p className="text-xs text-warm-brown/60 mt-1">
              Une fois ingrédients et emballage payés, ton temps est payé{' '}
              {Math.round(gain)} CHF de l'heure.
            </p>
          )}
        </div>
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

/**
 * Résumé en une ligne, à garder sous les yeux pendant qu'on compose la
 * recette : le prix de revient, et le bénéfice ou la perte.
 */
export function ResumeRecette({ bilan, prixVente }: Props) {
  const { tarif } = useTarifHoraire()
  const { revient, benefice } = resultatRecette(bilan, prixVente, tarif)
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-sm mr-auto">
      <span className="text-warm-brown/80">
        Prix de revient{' '}
        <strong className="font-serif text-base text-warm-brown tabular-nums">
          {formatCHF(revient.total)}
        </strong>
      </span>
      {benefice !== null && (
        <span className={benefice >= 0 ? 'text-emerald-800' : 'text-alert-red'}>
          {benefice >= 0 ? 'Bénéfice' : 'Perte'}{' '}
          <strong className="font-serif text-base tabular-nums">
            {benefice >= 0 ? '+ ' : '− '}
            {formatCHF(Math.abs(benefice))}
          </strong>
        </span>
      )}
    </div>
  )
}

import { Link } from 'react-router-dom'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  coutDeRevient,
  gainHoraireRecette,
  seuilFeuRouge,
  type CoutRecette,
} from '../lib/rentabilite'
import { useTarifHoraire } from '../lib/useTarifHoraire'

function formatCHF(n: number): string {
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
 * Coût de revient d'une recette, calculé tout seul : ingrédients (au prix du
 * jour, recettes de base comprises), emballage et temps de travail au tarif
 * horaire réglé. Puis ce que le prix de vente laisse.
 */
export default function BilanRecette({ bilan, prixVente }: Props) {
  const { tarif } = useTarifHoraire()
  const revient = coutDeRevient(bilan, tarif)
  const gain = gainHoraireRecette(bilan, prixVente)
  const ecart = prixVente - revient.total
  const couleurGain =
    gain === null
      ? 'text-warm-brown'
      : gain >= tarif
        ? 'text-emerald-700'
        : gain >= seuilFeuRouge(tarif)
          ? 'text-amber-700'
          : 'text-alert-red'

  return (
    <>
      <div className="mt-5 rounded-2xl bg-soft-taupe/20 p-4">
        <h3 className="font-serif text-lg text-warm-brown mb-3">
          Coût de revient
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
            <dt className="text-warm-brown/70">Emballage</dt>
            <dd className="tabular-nums text-warm-brown">
              {formatCHF(revient.emballage)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-warm-brown/70">
              Temps de travail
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
            <dt className="font-medium text-warm-brown">Coût de revient</dt>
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

      {prixVente > 0 && (
        <dl className="mt-3 grid gap-3 grid-cols-2 sm:grid-cols-3 rounded-2xl bg-soft-taupe/20 p-4">
          <div>
            <dt className="text-xs text-warm-brown/60">Prix de vente</dt>
            <dd className="font-serif text-lg text-warm-brown mt-0.5">
              {formatCHF(prixVente)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-warm-brown/60">
              {ecart >= 0 ? 'Au-dessus du coût de revient' : 'En dessous du coût de revient'}
            </dt>
            <dd
              className={
                'font-serif text-lg mt-0.5 ' +
                (ecart >= 0 ? 'text-emerald-700' : 'text-alert-red')
              }
            >
              {ecart >= 0 ? '+ ' : '− '}
              {formatCHF(Math.abs(ecart))}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-warm-brown/60">Ce que ça paie de l'heure</dt>
            <dd className={'font-serif text-lg mt-0.5 ' + couleurGain}>
              {gain !== null && bilan.coutTotal > 0
                ? `${Math.round(gain)} CHF`
                : '—'}
            </dd>
          </div>
        </dl>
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

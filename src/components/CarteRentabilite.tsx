import { AlertCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { type Feu, type RentabiliteCommande } from '../lib/rentabilite'
import { useTarifHoraire } from '../lib/useTarifHoraire'

function formatCHF(n: number): string {
  return new Intl.NumberFormat('fr-CH', {
    style: 'currency',
    currency: 'CHF',
    minimumFractionDigits: 2,
  }).format(n)
}

export function formaterHeures(h: number): string {
  const minutes = Math.round(h * 60)
  const hh = Math.floor(minutes / 60)
  const mm = minutes % 60
  if (hh === 0) return `${mm} min`
  if (mm === 0) return `${hh} h`
  return `${hh} h ${String(mm).padStart(2, '0')}`
}

const STYLE_FEU: Record<Feu, { pastille: string; cadre: string; texte: string }> = {
  vert: {
    pastille: 'bg-emerald-600',
    cadre: 'bg-emerald-50 border-emerald-200',
    texte: 'text-emerald-800',
  },
  orange: {
    pastille: 'bg-amber-500',
    cadre: 'bg-amber-50 border-amber-200',
    texte: 'text-amber-800',
  },
  rouge: {
    pastille: 'bg-alert-red',
    cadre: 'bg-alert-red/10 border-alert-red/40',
    texte: 'text-alert-red',
  },
  incomplet: {
    pastille: 'bg-warm-brown/30',
    cadre: 'bg-soft-taupe/20 border-soft-taupe',
    texte: 'text-warm-brown/80',
  },
}

/** Pastille de couleur seule, pour les listes. */
export function PastilleFeu({ feu, titre }: { feu: Feu; titre?: string }) {
  return (
    <span
      className={
        'inline-block h-2.5 w-2.5 rounded-full flex-shrink-0 ' +
        STYLE_FEU[feu].pastille
      }
      title={titre}
      aria-label={titre}
    />
  )
}

interface Props {
  rentabilite: RentabiliteCommande
  frais: string
  onFraisChange: (v: string) => void
  heuresPassees: string
  onHeuresPasseesChange: (v: string) => void
  /** Ce qui manque dans les recettes utilisées (prix, temps…). */
  alertes?: string[]
  disabled?: boolean
  classeInput?: string
}

/**
 * Répond à la question « est-ce que cette commande me rapporte ? » :
 * ce qui reste après les achats, et ce que ça paie de l'heure.
 */
export default function CarteRentabilite({
  rentabilite: r,
  frais,
  onFraisChange,
  heuresPassees,
  onHeuresPasseesChange,
  alertes = [],
  disabled,
  classeInput = 'input w-full',
}: Props) {
  const { tarif } = useTarifHoraire()
  const style = STYLE_FEU[r.feu]
  const articlesLibres = r.lignesValides - r.lignesAvecRecette

  return (
    <section className="card p-5">
      <div className="flex items-baseline justify-between gap-3 flex-wrap mb-3">
        <h2 className="font-serif text-lg">Est-ce que cette commande paie ?</h2>
        <Link
          to="/reglages"
          className="text-xs text-warm-brown/60 underline underline-offset-2 hover:text-warm-brown"
        >
          Objectif : {tarif} CHF de l'heure
        </Link>
      </div>

      <div className={'rounded-2xl border p-4 ' + style.cadre}>
        <div className="flex items-center gap-3">
          <span
            className={'h-4 w-4 rounded-full flex-shrink-0 ' + style.pastille}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className={'font-medium ' + style.texte}>{r.message}</p>
            {r.gainHoraire !== null && (
              <p className="font-serif text-2xl text-warm-brown mt-0.5">
                {Math.round(r.gainHoraire)} CHF de l'heure
              </p>
            )}
          </div>
        </div>
      </div>

      <dl className="grid gap-3 grid-cols-2 sm:grid-cols-4 rounded-2xl bg-soft-taupe/20 p-4 mt-3">
        <div>
          <dt className="text-xs text-warm-brown/60">Prix de la commande</dt>
          <dd className="font-serif text-lg mt-0.5">{formatCHF(r.total)}</dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Ingrédients et emballage</dt>
          <dd className="font-serif text-lg mt-0.5">
            − {formatCHF(r.coutRecettes)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Frais en plus</dt>
          <dd className="font-serif text-lg mt-0.5">− {formatCHF(r.frais)}</dd>
        </div>
        <div>
          <dt className="text-xs text-warm-brown/60">Ce qui me reste</dt>
          <dd
            className={
              'font-serif text-lg mt-0.5 ' +
              (r.reste >= 0 ? 'text-emerald-700' : 'text-alert-red')
            }
          >
            {formatCHF(r.reste)}
          </dd>
        </div>
      </dl>

      <div className="grid sm:grid-cols-2 gap-4 mt-4">
        <label className="block">
          <span className="block text-sm text-warm-brown/70 mb-1">
            Frais en plus pour cette commande (CHF)
          </span>
          <input
            type="number"
            min={0}
            step="0.05"
            inputMode="decimal"
            value={frais}
            onChange={(e) => onFraisChange(e.target.value)}
            disabled={disabled}
            className={classeInput}
          />
          <span className="block text-xs text-warm-brown/60 mt-1">
            Décor spécial, bougies, déplacement…
          </span>
        </label>
        <label className="block">
          <span className="block text-sm text-warm-brown/70 mb-1">
            Heures réellement passées
          </span>
          <input
            type="number"
            min={0}
            step="0.25"
            inputMode="decimal"
            placeholder={
              r.heuresPrevues > 0 ? String(r.heuresPrevues) : 'Ex. 3.5'
            }
            value={heuresPassees}
            onChange={(e) => onHeuresPasseesChange(e.target.value)}
            disabled={disabled}
            className={classeInput}
          />
          <span className="block text-xs text-warm-brown/60 mt-1">
            {r.heuresPrevues > 0
              ? `Temps prévu d'après les recettes : ${formaterHeures(r.heuresPrevues)}. `
              : ''}
            À remplir une fois la commande terminée (3.5 = 3 h 30).
          </span>
        </label>
      </div>

      {(alertes.length > 0 || articlesLibres > 0) && (
        <ul className="mt-4 space-y-1 text-sm text-warm-brown/80">
          {alertes.map((a) => (
            <li key={a} className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-caramel" />
              <span>{a}</span>
            </li>
          ))}
          {articlesLibres > 0 && (
            <li className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5 text-caramel" />
              <span>
                {articlesLibres} article{articlesLibres > 1 ? 's' : ''} sans
                recette : {articlesLibres > 1 ? 'leur' : 'son'} coût n'est pas
                compté, le résultat est donc trop optimiste.
              </span>
            </li>
          )}
        </ul>
      )}
    </section>
  )
}

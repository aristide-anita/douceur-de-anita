import { useEffect, useState } from 'react'
import { Receipt } from 'lucide-react'
import type { UniteIngredient } from '../lib/types'
import { UNITE_LABELS } from '../lib/types'
import {
  prixUnitaireDepuisAchat,
  unitesAchatPossibles,
} from '../lib/coutIngredient'

interface Props {
  /** Unité d'achat de l'ingrédient (celle du prix unitaire). */
  unite: UniteIngredient
  /** Appelé avec le prix unitaire calculé, prêt à mettre dans le champ. */
  onPrix: (prixUnitaire: string) => void
  disabled?: boolean
}

/** Quantité « naturelle » sur un ticket : 250 g plutôt que 0.25 kg. */
function uniteParDefaut(unite: UniteIngredient): UniteIngredient {
  if (unite === 'kg') return 'g'
  if (unite === 'l') return 'ml'
  return unite
}

/**
 * Calcule le prix unitaire depuis le ticket de caisse : « j'ai payé 3.95 CHF
 * pour 250 g ». Évite de faire la conversion au kilo de tête.
 */
export default function AidePrixTicket({ unite, onPrix, disabled }: Props) {
  const [paye, setPaye] = useState('')
  const [quantite, setQuantite] = useState('')
  const [uniteQte, setUniteQte] = useState<UniteIngredient>(uniteParDefaut(unite))

  // Si l'unité d'achat change, on repart d'une unité compatible
  useEffect(() => {
    setUniteQte(uniteParDefaut(unite))
  }, [unite])

  const possibles = unitesAchatPossibles(unite)
  const prix = prixUnitaireDepuisAchat(
    Number(paye),
    Number(quantite),
    uniteQte,
    unite
  )

  // Dès que le calcul est possible, on remplit le prix unitaire
  useEffect(() => {
    if (prix !== null) onPrix(String(prix))
    // onPrix est volontairement hors dépendances : seul le résultat compte
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prix])

  return (
    <div className="sm:col-span-2 rounded-2xl bg-soft-taupe/20 p-4">
      <p className="text-sm text-warm-brown flex items-center gap-2 mb-3">
        <Receipt className="h-4 w-4 text-caramel" aria-hidden="true" />
        Calculer le prix depuis le ticket de caisse
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block w-28">
          <span className="text-xs text-warm-brown/70 mb-1 block">
            J'ai payé (CHF)
          </span>
          <input
            type="number"
            min={0}
            step="0.05"
            inputMode="decimal"
            value={paye}
            onChange={(e) => setPaye(e.target.value)}
            disabled={disabled}
            className="input-field"
            placeholder="3.95"
          />
        </label>
        <label className="block w-28">
          <span className="text-xs text-warm-brown/70 mb-1 block">pour</span>
          <input
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            value={quantite}
            onChange={(e) => setQuantite(e.target.value)}
            disabled={disabled}
            className="input-field"
            placeholder={unite === 'kg' || unite === 'l' ? '250' : '6'}
          />
        </label>
        <label className="block w-28">
          <span className="sr-only">Unité de la quantité achetée</span>
          <select
            value={uniteQte}
            onChange={(e) => setUniteQte(e.target.value as UniteIngredient)}
            disabled={disabled || possibles.length === 1}
            className="input-field"
          >
            {possibles.map((u) => (
              <option key={u} value={u}>
                {UNITE_LABELS[u]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-warm-brown/80 pb-3 min-w-[8rem]">
          {prix !== null ? (
            <>
              ={' '}
              <strong className="text-warm-brown">
                {prix.toLocaleString('fr-CH', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 4,
                })}{' '}
                CHF / {UNITE_LABELS[unite]}
              </strong>
            </>
          ) : (
            <span className="text-warm-brown/50">
              Le prix unitaire se remplit tout seul
            </span>
          )}
        </p>
      </div>
    </div>
  )
}

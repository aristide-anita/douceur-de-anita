import { useState } from 'react'

const TAILLES = {
  sm: { px: 36, classe: 'h-9 w-9 rounded-xl text-sm' },
  md: { px: 56, classe: 'h-14 w-14 rounded-2xl text-xl' },
  lg: { px: 96, classe: 'h-24 w-24 rounded-3xl text-3xl' },
} as const

/**
 * Pour une photo hébergée chez Unsplash, demande une image à la bonne taille
 * (deux fois la taille affichée, pour les écrans nets) au lieu de l'originale.
 */
export function urlVignette(url: string, px: number): string {
  if (!url.startsWith('https://images.unsplash.com/')) return url
  const base = url.split('?')[0]
  const cote = px * 2
  return `${base}?auto=format&fit=crop&w=${cote}&h=${cote}&q=70`
}

interface Props {
  nom: string
  photoUrl: string | null | undefined
  taille?: keyof typeof TAILLES
  className?: string
}

/**
 * Photo d'un ingrédient. Sans photo (ou si elle ne se charge pas, par exemple
 * hors connexion), affiche une pastille avec l'initiale.
 */
export default function VignetteIngredient({
  nom,
  photoUrl,
  taille = 'md',
  className = '',
}: Props) {
  const [enErreur, setEnErreur] = useState<string | null>(null)
  const t = TAILLES[taille]
  const classes = `${t.classe} flex-shrink-0 overflow-hidden ${className}`

  if (!photoUrl || enErreur === photoUrl) {
    return (
      <span
        aria-hidden="true"
        className={`${classes} flex items-center justify-center bg-caramel/20 font-serif text-warm-brown/70`}
      >
        {nom.trim().charAt(0).toUpperCase() || '?'}
      </span>
    )
  }

  return (
    <img
      src={urlVignette(photoUrl, t.px)}
      alt=""
      loading="lazy"
      decoding="async"
      width={t.px}
      height={t.px}
      onError={() => setEnErreur(photoUrl)}
      className={`${classes} object-cover bg-soft-taupe/30`}
    />
  )
}

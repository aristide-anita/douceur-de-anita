import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Loader2,
  AlertCircle,
  Trash2,
  Save,
  Star,
  Printer,
  Mail,
  MessageCircle,
  Share2,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  Recette,
  CategorieRecette,
  RecetteIngredient,
} from '../lib/types'
import { UNITE_LABELS } from '../lib/types'
import type { Ingredient } from '../lib/types'
import PhotoUpload from '../components/PhotoUpload'
import CompositionRecette, {
  type LigneCompo,
} from '../components/CompositionRecette'
import TextareaIngredients from '../components/TextareaIngredients'
import BilanRecette, { ResumeRecette } from '../components/BilanRecette'
import BasesRecette, { type LigneBase } from '../components/BasesRecette'
import { useCoutsRecettes } from '../lib/useCoutsRecettes'
import { calculerCoutRecette } from '../lib/rentabilite'
import { useToast } from '../components/Toast'

const CATEGORIE_LABELS: Record<CategorieRecette, string> = {
  patisserie: 'Pâtisserie',
  traiteur_salee: 'Traiteur salé',
  traiteur_sucree: 'Traiteur sucré',
  boisson: 'Boisson',
  autre: 'Autre',
}

function texteRecette(r: Recette, photos: string[]): string {
  const lignes: string[] = []
  lignes.push(`${r.nom}`)
  lignes.push(`${CATEGORIE_LABELS[r.categorie]}`)
  if (r.portions) lignes.push(`Portions : ${r.portions}`)
  if (r.temps_prepa_min)
    lignes.push(`Préparation : ${r.temps_prepa_min} min`)
  if (r.description?.trim()) {
    lignes.push('')
    lignes.push(r.description.trim())
  }
  if (photos[0]) {
    lignes.push('')
    lignes.push(`Photo : ${photos[0]}`)
  }
  lignes.push('')
  lignes.push('— Partagé depuis DouceurDeANITA')
  return lignes.join('\n')
}

function mailtoRecette(r: Recette, photos: string[]): string {
  const sujet = encodeURIComponent(`Recette : ${r.nom}`)
  const corps = encodeURIComponent(texteRecette(r, photos))
  return `mailto:?subject=${sujet}&body=${corps}`
}

function whatsappRecette(r: Recette, photos: string[]): string {
  const txt = encodeURIComponent(texteRecette(r, photos))
  return `https://wa.me/?text=${txt}`
}

async function partagerNatif(r: Recette, photos: string[]) {
  try {
    await (navigator as Navigator & {
      share: (data: { title?: string; text?: string }) => Promise<void>
    }).share({
      title: r.nom,
      text: texteRecette(r, photos),
    })
  } catch {
    // L'utilisateur a annulé le partage, ignore.
  }
}

function lireErreur(err: unknown): string {
  const e = err as {
    message?: string
    details?: string
    hint?: string
    code?: string
  }
  const msg =
    e?.message || (typeof err === 'string' ? err : '') || 'Erreur inconnue'
  const detail = e?.details || e?.hint || ''
  const code = e?.code ? ` (code ${e.code})` : ''
  return `${msg}${detail ? ' — ' + detail : ''}${code}`
}

export default function FicheRecette() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [erreur, setErreur] = useState<string | null>(null)
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)

  // Champs édités
  const [nom, setNom] = useState('')
  const [categorie, setCategorie] = useState<CategorieRecette>('patisserie')
  const [description, setDescription] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [portions, setPortions] = useState<string>('1')
  const [tempsPrepa, setTempsPrepa] = useState<string>('0')
  const [coutMatieres, setCoutMatieres] = useState<string>('0')
  const [coutEmballage, setCoutEmballage] = useState<string>('0')
  const [prixVente, setPrixVente] = useState<string>('0')
  const [actif, setActif] = useState(true)
  const [favori, setFavori] = useState(false)
  const [composition, setComposition] = useState<LigneCompo[]>([])
  const [bases, setBases] = useState<LigneBase[]>([])
  // Coût de toutes les recettes, pour chiffrer les bases utilisées
  const { couts } = useCoutsRecettes()
  const [portionsCible, setPortionsCible] = useState<string>('')

  const { data, isLoading, error } = useQuery<Recette>({
    queryKey: ['recette', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recettes')
        .select('*')
        .eq('id', id!)
        .single()
      if (error) throw error
      return data as Recette
    },
  })

  // Charge la composition (recette_ingredients)
  const { data: compositionDb = [] } = useQuery<RecetteIngredient[]>({
    queryKey: ['recette-ingredients', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recette_ingredients')
        .select('*')
        .eq('recette_id', id!)
        .order('ordre', { ascending: true })
      if (error) throw error
      return (data ?? []) as RecetteIngredient[]
    },
  })

  useEffect(() => {
    if (!data) return
    setNom(data.nom ?? '')
    setCategorie(data.categorie)
    setDescription(data.description ?? '')
    setPhotos(
      data.photos && data.photos.length > 0
        ? data.photos
        : data.photo_url
          ? [data.photo_url]
          : []
    )
    setPortions(String(data.portions ?? 1))
    setTempsPrepa(String(data.temps_prepa_min ?? 0))
    setCoutMatieres(String(data.cout_matieres_forfait ?? 0))
    setCoutEmballage(String(data.cout_emballage ?? 0))
    setPrixVente(String(data.prix_vente ?? 0))
    setActif(!!data.actif)
    setFavori(!!data.favori)
  }, [data])

  // Charge les recettes de base utilisées
  const { data: basesDb } = useQuery<LigneBase[]>({
    queryKey: ['recette-bases', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recette_bases')
        .select('id, sous_recette_id, quantite, unite_quantite, ordre')
        .eq('recette_id', id!)
        .order('ordre', { ascending: true })
      if (error) throw error
      return (data ?? []).map((b) => ({
        uid: b.id as string,
        sous_recette_id: b.sous_recette_id as string,
        quantite: Number(b.quantite) || 0,
        unite_quantite: b.unite_quantite === 'part' ? 'part' : 'recette',
      })) as LigneBase[]
    },
    staleTime: 0,
  })
  useEffect(() => {
    if (basesDb) setBases(basesDb)
  }, [basesDb])

  // Hydrate la composition à partir de la DB
  useEffect(() => {
    setComposition(
      compositionDb.map((c) => ({
        uid: crypto.randomUUID(),
        dbId: c.id,
        ingredient_id: c.ingredient_id,
        quantite: Number(c.quantite),
        unite: c.unite,
        note: c.note ?? '',
      }))
    )
  }, [compositionDb])

  // Charge les ingrédients pour résoudre les noms dans la mise à l'échelle
  const { data: ingredientsListe = [] } = useQuery<Ingredient[]>({
    queryKey: ['ingredients-actifs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ingredients')
        .select('*')
        .eq('actif', true)
        .order('nom', { ascending: true })
      if (error) throw error
      return (data ?? []) as Ingredient[]
    },
    staleTime: 60_000,
  })

  const indexIngredient = useMemo(() => {
    const m = new Map<string, Ingredient>()
    for (const i of ingredientsListe) m.set(i.id, i)
    return m
  }, [ingredientsListe])

  // Aperçu mise à l'échelle
  const facteurScale = useMemo(() => {
    const cible = Number(portionsCible)
    const base = Number(portions) || 1
    if (!cible || cible <= 0 || base <= 0) return 1
    return cible / base
  }, [portionsCible, portions])

  // Dès qu'il y a des ingrédients, le coût matières vient d'eux (au prix du
  // jour). Sans ingrédients, on garde le coût saisi à la main.
  const bilan = useMemo(
    () =>
      calculerCoutRecette(
        {
          id: 'formulaire',
          portions: Number(portions) || 1,
          temps_prepa_min: Number(tempsPrepa) || 0,
          cout_matieres_forfait: Number(coutMatieres) || 0,
          cout_emballage: Number(coutEmballage) || 0,
        },
        composition,
        indexIngredient,
        bases
          .filter((b) => b.sous_recette_id)
          .map((b) => ({
            quantite: Number(b.quantite) || 0,
            unite_quantite: b.unite_quantite,
            cout: couts.get(b.sous_recette_id),
          }))
      ),
    [portions, tempsPrepa, coutMatieres, coutEmballage, composition, indexIngredient, bases, couts]
  )
  const coutDepuisIngredients = bilan.source === 'ingredients'

  const sauver = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('ID manquant')
      if (!nom.trim()) throw new Error('Le nom est obligatoire')
      const { error } = await supabase
        .from('recettes')
        .update({
          nom: nom.trim(),
          categorie,
          description: description.trim() || null,
          photo_url: photos[0] ?? null,
          photos,
          portions: Number(portions) || 1,
          temps_prepa_min: Number(tempsPrepa) || 0,
          // Seulement le coût propre : les bases sont recalculées à part
          cout_matieres_forfait: bilan.coutMatieresPropre,
          cout_emballage: Number(coutEmballage) || 0,
          prix_vente: Number(prixVente) || 0,
          actif,
          favori,
          modifie_le: new Date().toISOString(),
        })
        .eq('id', id)
      if (error) throw error

      // Sync composition: remplace toutes les lignes (simple et fiable pour V1).
      const lignesValides = composition.filter(
        (l) => l.ingredient_id && l.quantite > 0
      )
      const { error: errDel } = await supabase
        .from('recette_ingredients')
        .delete()
        .eq('recette_id', id)
      if (errDel) throw errDel
      if (lignesValides.length > 0) {
        const payload = lignesValides.map((l, i) => ({
          recette_id: id,
          ingredient_id: l.ingredient_id,
          quantite: l.quantite,
          unite: l.unite,
          note: l.note?.trim() || null,
          ordre: i,
        }))
        const { error: errIns } = await supabase
          .from('recette_ingredients')
          .insert(payload)
        if (errIns) throw errIns
      }

      // Recettes de base : même principe, on remplace tout
      const basesValides = bases.filter(
        (b) => b.sous_recette_id && Number(b.quantite) > 0
      )
      const { error: errDelB } = await supabase
        .from('recette_bases')
        .delete()
        .eq('recette_id', id)
      if (errDelB) throw errDelB
      if (basesValides.length > 0) {
        const { error: errInsB } = await supabase.from('recette_bases').insert(
          basesValides.map((b, i) => ({
            recette_id: id,
            sous_recette_id: b.sous_recette_id,
            quantite: Number(b.quantite),
            unite_quantite: b.unite_quantite,
            ordre: i,
          }))
        )
        if (errInsB) throw errInsB
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recettes'] })
      qc.invalidateQueries({ queryKey: ['recette', id] })
      qc.invalidateQueries({ queryKey: ['recette-ingredients', id] })
      qc.invalidateQueries({ queryKey: ['recette-bases', id] })
      qc.invalidateQueries({ queryKey: ['couts-recettes'] })
      toast.succes('Recette enregistrée')
      navigate('/recettes')
    },
    onError: (err: unknown) => {
      setErreur(lireErreur(err))
    },
  })

  const supprimer = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('ID manquant')
      const { error } = await supabase.from('recettes').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['recettes'] })
      toast.succes('Recette supprimée')
      navigate('/recettes')
    },
    onError: (err: unknown) => {
      // 23503 : la recette est encore référencée ailleurs
      if ((err as { code?: string })?.code === '23503') {
        setErreur(
          'Cette recette est encore utilisée ailleurs (comme recette de base dans une autre recette, ou dans une commande). Retire-la d\'abord de là.'
        )
        return
      }
      setErreur(lireErreur(err))
      setConfirmerSuppression(false)
    },
  })

  if (isLoading) {
    return (
      <div className="card flex items-center justify-center py-14 text-warm-brown/60">
        <Loader2 className="h-5 w-5 animate-spin mr-2" aria-hidden="true" />
        Chargement…
      </div>
    )
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="card flex items-start gap-3 py-6 bg-alert-red/5 border-alert-red/30"
      >
        <AlertCircle
          className="h-5 w-5 text-alert-red flex-shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <p className="font-medium text-alert-red">
            Impossible de charger cette recette
          </p>
          <p className="text-sm text-warm-brown/70 mt-1">
            {error
              ? (error as Error).message
              : 'Recette introuvable. Elle a peut-être été supprimée.'}
          </p>
          <Link
            to="/recettes"
            className="text-sm underline text-warm-brown mt-2 inline-block"
          >
            Retour aux recettes
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto">
      <Link
        to="/recettes"
        className="inline-flex items-center gap-1.5 text-sm text-warm-brown/70 hover:text-warm-brown mb-4 print:hidden"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Retour aux recettes
      </Link>

      <header className="mb-8 flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl sm:text-4xl tracking-tight flex items-center gap-2">
            {favori && (
              <Star
                className="h-6 w-6 fill-caramel text-caramel"
                aria-label="Favori"
              />
            )}
            {data.nom}
          </h1>
          <p className="text-sm text-warm-brown/60 mt-1">
            {CATEGORIE_LABELS[data.categorie]}
            {!data.actif && ' · Inactif'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={mailtoRecette(data, photos)}
            className="inline-flex items-center gap-2 rounded-2xl bg-cream/80 hover:bg-soft-taupe/40 border border-soft-taupe/60 px-3 py-2 text-sm font-medium text-warm-brown min-h-[40px]"
            title="Envoyer par email"
          >
            <Mail className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Email</span>
          </a>
          <a
            href={whatsappRecette(data, photos)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-200 px-3 py-2 text-sm font-medium min-h-[40px]"
            title="Partager sur WhatsApp"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">WhatsApp</span>
          </a>
          {typeof navigator !== 'undefined' && 'share' in navigator && (
            <button
              type="button"
              onClick={() => partagerNatif(data, photos)}
              className="inline-flex items-center gap-2 rounded-2xl bg-cream/80 hover:bg-soft-taupe/40 border border-soft-taupe/60 px-3 py-2 text-sm font-medium text-warm-brown min-h-[40px]"
              title="Partager"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Partager</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-2xl bg-cream/80 hover:bg-soft-taupe/40 border border-soft-taupe/60 px-3 py-2 text-sm font-medium text-warm-brown min-h-[40px]"
            title="Imprimer"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Imprimer</span>
          </button>
        </div>
      </header>

      {/* Vue impression : titre + photo + description (le reste est caché par .no-print) */}
      <section className="hidden print:block mb-4">
        <h1 className="font-serif text-3xl text-warm-brown">{data.nom}</h1>
        <p className="text-sm text-warm-brown/70 mt-1">
          {CATEGORIE_LABELS[data.categorie]} · {data.portions} portion
          {data.portions > 1 ? 's' : ''} · {data.temps_prepa_min} min de préparation
        </p>
        {photos[0] && (
          <img
            src={photos[0]}
            alt={data.nom}
            className="mt-4 max-h-72 object-cover rounded"
          />
        )}
        {data.description && (
          <pre className="whitespace-pre-wrap font-sans text-sm text-warm-brown mt-4 leading-relaxed">
            {data.description}
          </pre>
        )}
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          setErreur(null)
          sauver.mutate()
        }}
        className="grid gap-6 print:hidden"
      >
        {/* Identité */}
        <section className="card">
          <h2 className="font-serif text-xl mb-4">Identité</h2>
          <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
            <label className="block sm:col-span-2">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Nom *
              </span>
              <input
                type="text"
                required
                value={nom}
                onChange={(e) => setNom(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="block">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Catégorie
              </span>
              <select
                value={categorie}
                onChange={(e) =>
                  setCategorie(e.target.value as CategorieRecette)
                }
                className="input-field"
              >
                {(Object.keys(CATEGORIE_LABELS) as CategorieRecette[]).map(
                  (c) => (
                    <option key={c} value={c}>
                      {CATEGORIE_LABELS[c]}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="block sm:col-span-3">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Description
              </span>
              <TextareaIngredients
                value={description}
                onChange={setDescription}
                ingredients={ingredientsListe}
                composition={composition}
                rows={6}
                placeholder="Étapes, technique, particularités… Tape @ pour insérer un ingrédient."
              />
            </label>
          </div>
        </section>

        {/* Photos */}
        <section className="card">
          <h2 className="font-serif text-xl mb-4">Photos</h2>
          <PhotoUpload
            value={photos}
            onChange={setPhotos}
            disabled={sauver.isPending || supprimer.isPending}
          />
        </section>

        {/* Composition */}
        <section className="card">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <h2 className="font-serif text-xl">Composition</h2>
            <span className="text-sm text-warm-brown/60">
              Le coût se calcule tout seul à partir des ingrédients
            </span>
          </div>
          <CompositionRecette
            lignes={composition}
            onChange={setComposition}
            disabled={sauver.isPending || supprimer.isPending}
          />

          {composition.length > 0 && (
            <div className="mt-5 pt-5 border-t border-soft-taupe/40">
              <div className="flex flex-wrap items-end gap-3 mb-3">
                <label className="block">
                  <span className="text-sm text-warm-brown/80 mb-2 block">
                    Calculer les quantités pour
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={portionsCible}
                      onChange={(e) => setPortionsCible(e.target.value)}
                      placeholder={String(portions)}
                      className="input-field w-28"
                    />
                    <span className="text-sm text-warm-brown/70">
                      portions{' '}
                      <span className="text-warm-brown/50">
                        (base : {portions || 1})
                      </span>
                    </span>
                  </div>
                </label>
                {Number(portionsCible) > 0 && facteurScale !== 1 && (
                  <span className="text-sm text-warm-brown/80">
                    × {facteurScale.toFixed(2)}
                  </span>
                )}
              </div>

              {Number(portionsCible) > 0 && (
                <ul className="grid sm:grid-cols-2 gap-2 text-sm">
                  {composition.map((l) => {
                    const ing = indexIngredient.get(l.ingredient_id)
                    if (!ing) return null
                    const qScale = l.quantite * facteurScale
                    return (
                      <li
                        key={l.uid}
                        className="flex items-baseline justify-between gap-3 rounded-xl bg-cream/60 px-3 py-2"
                      >
                        <span className="text-warm-brown truncate">
                          {ing.nom}
                        </span>
                        <span className="font-medium text-warm-brown tabular-nums whitespace-nowrap">
                          {qScale.toLocaleString('fr-CH', {
                            maximumFractionDigits: 3,
                          })}{' '}
                          {UNITE_LABELS[l.unite]}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              <p className="mt-2 text-xs text-warm-brown/60">
                💡 Cet aperçu sert à préparer une commande de taille différente.
                Il ne modifie pas la recette de base.
              </p>
            </div>
          )}
        </section>

        {/* Recettes de base utilisées */}
        <section className="card">
          <h2 className="font-serif text-xl mb-1">Recettes de base utilisées</h2>
          <p className="text-sm text-warm-brown/60 mb-4">
            Leur coût, leur temps et leurs ingrédients s'ajoutent tout seuls.
          </p>
          <BasesRecette
            lignes={bases}
            onChange={setBases}
            recetteCouranteId={id}
            couts={couts}
            disabled={sauver.isPending}
          />
        </section>

        {/* Production */}
        <section className="card">
          <h2 className="font-serif text-xl mb-4">Production</h2>
          <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
            <label className="block">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Portions
              </span>
              <input
                type="number"
                min={1}
                step={1}
                value={portions}
                onChange={(e) => setPortions(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="block">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Temps passé (min)
              </span>
              <input
                type="number"
                min={0}
                step={5}
                value={tempsPrepa}
                onChange={(e) => setTempsPrepa(e.target.value)}
                className="input-field"
              />
              <span className="block text-xs text-warm-brown/60 mt-1">
                Le temps où tu travailles vraiment. Sans la cuisson ni le
                repos si tu fais autre chose pendant ce temps
                {bases.length > 0
                  ? ', et sans les recettes de base : leur temps s\'ajoute tout seul.'
                  : '.'}
              </span>
            </label>
          </div>
        </section>

        {/* Coûts & prix */}
        <section className="card">
          <h2 className="font-serif text-xl mb-4">
            Prix de revient, prix de vente et bénéfice
          </h2>
          <div className="grid gap-4 sm:grid-cols-3 sm:items-start">
            {!coutDepuisIngredients && (
              <label className="block">
                <span className="text-sm text-warm-brown/80 mb-2 block">
                  Ingrédients, saisis à la main (CHF)
                </span>
                <input
                  type="number"
                  min={0}
                  step={0.05}
                  value={coutMatieres}
                  onChange={(e) => setCoutMatieres(e.target.value)}
                  className="input-field"
                />
                <span className="block text-xs text-warm-brown/60 mt-1">
                  Inutile si tu ajoutes les ingrédients dans la composition :
                  leur coût se calcule tout seul.
                </span>
              </label>
            )}
            <label className="block">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Emballage (CHF)
              </span>
              <input
                type="number"
                min={0}
                step={0.05}
                value={coutEmballage}
                onChange={(e) => setCoutEmballage(e.target.value)}
                className="input-field"
              />
            </label>
            <label className="block">
              <span className="text-sm text-warm-brown/80 mb-2 block">
                Prix de vente (CHF)
              </span>
              <input
                type="number"
                min={0}
                step={0.05}
                value={prixVente}
                onChange={(e) => setPrixVente(e.target.value)}
                className="input-field"
              />
            </label>
          </div>

          <BilanRecette bilan={bilan} prixVente={Number(prixVente) || 0} />
        </section>

        {/* État */}
        <section className="card">
          <h2 className="font-serif text-xl mb-4">État</h2>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={actif}
                onChange={(e) => setActif(e.target.checked)}
                className="h-4 w-4 rounded border-soft-taupe text-warm-brown focus:ring-dusty-pink/50"
              />
              <span className="text-sm text-warm-brown">
                Recette active
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={favori}
                onChange={(e) => setFavori(e.target.checked)}
                className="h-4 w-4 rounded border-soft-taupe text-warm-brown focus:ring-dusty-pink/50"
              />
              <span className="text-sm text-warm-brown inline-flex items-center gap-1.5">
                <Star
                  className={
                    'h-4 w-4 ' +
                    (favori
                      ? 'fill-caramel text-caramel'
                      : 'text-warm-brown/40')
                  }
                  aria-hidden="true"
                />
                Favori
              </span>
            </label>
          </div>
        </section>

        {erreur && (
          <div
            role="alert"
            className="rounded-2xl bg-alert-red/10 border border-alert-red/30 px-4 py-3 text-sm text-alert-red flex items-start gap-2"
          >
            <AlertCircle
              className="h-5 w-5 flex-shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>{erreur}</div>
          </div>
        )}

        {/* Suppression */}
        <section className="card border-alert-red/30 bg-alert-red/5">
          <h2 className="font-serif text-xl mb-2 text-alert-red">
            Zone dangereuse
          </h2>
          <p className="text-sm text-warm-brown/70 mb-4">
            La suppression est définitive.
          </p>
          {!confirmerSuppression ? (
            <button
              type="button"
              onClick={() => {
                setErreur(null)
                setConfirmerSuppression(true)
              }}
              className="inline-flex items-center gap-2 rounded-2xl border border-alert-red/40 px-4 py-2 text-sm text-alert-red hover:bg-alert-red/10"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Supprimer la recette
            </button>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => supprimer.mutate()}
                disabled={supprimer.isPending}
                className="inline-flex items-center gap-2 rounded-2xl bg-alert-red text-cream px-4 py-2 text-sm font-medium hover:bg-alert-red/90 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {supprimer.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Suppression…
                  </>
                ) : (
                  <>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Oui, supprimer
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setConfirmerSuppression(false)}
                disabled={supprimer.isPending}
                className="btn-secondary"
              >
                Annuler
              </button>
            </div>
          )}
        </section>

        {/* Prix de revient et bénéfice toujours sous les yeux pendant la saisie.
            Sur téléphone, la barre se place au-dessus du menu du bas. */}
        <div className="sticky bottom-[4.75rem] md:bottom-2 z-30 flex flex-wrap items-center gap-3 rounded-2xl border border-soft-taupe/70 bg-cream/95 backdrop-blur px-4 py-2.5 shadow-sm">
          <ResumeRecette bilan={bilan} prixVente={Number(prixVente) || 0} />
          <div className="hidden md:flex gap-3">
            <Link to="/recettes" className="btn-secondary">
              Retour
            </Link>
            <button
              type="submit"
              disabled={sauver.isPending}
              className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {sauver.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Enregistrement…
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Enregistrer
                </>
              )}
            </button>
          </div>
        </div>
        <div className="flex gap-3 justify-end md:hidden">
          <Link to="/recettes" className="btn-secondary">
            Retour
          </Link>
          <button
            type="submit"
            disabled={sauver.isPending}
            className="btn-primary disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {sauver.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Enregistrement…
              </>
            ) : (
              <>
                <Save className="h-4 w-4" aria-hidden="true" />
                Enregistrer
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

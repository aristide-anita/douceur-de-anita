// TypeScript types matching the Supabase schema (Sprint0 DDL).
// Kept hand-written. Can later be replaced with `supabase gen types typescript`.

// ---------- ENUMs ----------

export type StatutCommande =
  | 'brouillon'
  | 'confirmee'
  | 'en_preparation'
  | 'prete'
  | 'livree'
  | 'annulee'

export type StatutPaiement = 'impaye' | 'acompte' | 'paye'

export type CategorieRecette =
  | 'patisserie'
  | 'traiteur_salee'
  | 'traiteur_sucree'
  | 'boisson'
  | 'autre'

export type UniteIngredient =
  | 'g'
  | 'kg'
  | 'ml'
  | 'l'
  | 'piece'
  | 'paquet'
  | 'boite'
  | 'sachet'
  | 'cuillere'
  | 'pincee'

export type CategorieDepense =
  | 'matieres_premieres'
  | 'emballage'
  | 'materiel'
  | 'marketing'
  | 'deplacement'
  | 'abonnement'
  | 'autre'

export type RoleUtilisateur =
  | 'patronne'
  | 'assistant'
  | 'comptable'
  | 'lecture_seule'

// ---------- Profile ----------

export interface Profile {
  id: string
  email: string
  nom_complet: string | null
  role: RoleUtilisateur
  tarif_horaire_chf: number
  cree_le: string
  modifie_le: string
}

// ---------- Client ----------

export interface Client {
  id: string
  nom: string
  telephone: string | null
  email: string | null
  adresse: string | null
  ville: string | null
  code_postal: string | null
  note: string | null
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

// ---------- Fournisseur ----------

export interface Fournisseur {
  id: string
  nom: string
  type: string | null
  telephone: string | null
  email: string | null
  adresse: string | null
  site_web: string | null
  note: string | null
  actif: boolean
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

// ---------- Recette ----------

export interface Recette {
  id: string
  nom: string
  categorie: CategorieRecette
  description: string | null
  /** @deprecated Conservé pour rétro-compat. Utiliser `photos[0]` à la place. */
  photo_url: string | null
  /** Galerie de photos. Le 1er élément sert de vignette. */
  photos: string[] | null
  portions: number
  temps_prepa_min: number
  cout_matieres_forfait: number
  cout_emballage: number
  prix_vente: number
  actif: boolean
  favori: boolean
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

// ---------- Commande ----------

export interface Commande {
  id: string
  numero_commande: string | null
  client_id: string | null
  date_evenement: string
  heure_evenement: string | null
  lieu_livraison: string | null
  statut: StatutCommande
  statut_paiement: StatutPaiement
  prix_total: number
  acompte_recu: number
  /** Heures réellement passées sur la commande. Null = pas encore saisies. */
  heures_passees: number | null
  /** Frais propres à la commande (décor spécial, déplacement…), en CHF. */
  frais_supplementaires: number
  note_interne: string | null
  note_client: string | null
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

export interface CommandeAvecClient extends Commande {
  client: Pick<Client, 'id' | 'nom' | 'telephone'> | null
}

/** Recette de base utilisée dans une autre recette (génoise dans un gâteau). */
export interface RecetteBase {
  id: string
  /** La recette qui utilise la base. */
  recette_id: string
  /** La recette de base utilisée. */
  sous_recette_id: string
  quantite: number
  /** 'recette' = recettes entières ; 'part' = parts de la base. */
  unite_quantite: UniteQuantite
  ordre: number
}

/** Dans quoi la quantité d'un article de commande est comptée. */
export type UniteQuantite = 'recette' | 'part'

export const UNITE_QUANTITE_LABELS: Record<UniteQuantite, string> = {
  recette: 'recette(s)',
  part: 'part(s)',
}

export interface CommandeItem {
  id: string
  commande_id: string
  recette_id: string | null
  nom_libre: string | null
  /** Quantité commandée, exprimée dans `unite_quantite`. */
  quantite: number
  /** 'recette' = recettes entières (1, 1.5…) ; 'part' = parts ou pièces. */
  unite_quantite: UniteQuantite
  prix_unitaire: number
  note: string | null
  ordre: number
  cree_le: string
}

// ---------- Finance ----------

export interface Finance {
  id: string
  date_depense: string
  libelle: string
  montant_chf: number
  categorie: CategorieDepense
  fournisseur_id: string | null
  commande_id: string | null
  recu_url: string | null
  note: string | null
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

// ---------- Ingredient ----------

export interface Ingredient {
  id: string
  nom: string
  unite_achat: UniteIngredient
  prix_unitaire_chf: number
  fournisseur_principal_id: string | null
  stock_actuel: number
  stock_minimum: number
  note: string | null
  /** Photo d'illustration (adresse d'une image). Null = pastille avec l'initiale. */
  photo_url: string | null
  actif: boolean
  cree_par: string | null
  cree_le: string
  modifie_le: string
}

// ---------- Recette ↔ Ingredient (composition d'une recette) ----------

export interface RecetteIngredient {
  id: string
  recette_id: string
  ingredient_id: string
  quantite: number
  unite: UniteIngredient
  note: string | null
  ordre: number
  cree_le: string
}

export interface RecetteIngredientAvecIng extends RecetteIngredient {
  ingredient: Pick<Ingredient, 'id' | 'nom' | 'unite_achat' | 'prix_unitaire_chf'> | null
}

export const UNITE_LABELS: Record<UniteIngredient, string> = {
  g: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'l',
  piece: 'pièce',
  paquet: 'paquet',
  boite: 'boîte',
  sachet: 'sachet',
  cuillere: 'cuillère',
  pincee: 'pincée',
}

// ---------- Labels d'UI ----------

export const STATUT_COMMANDE_LABELS: Record<StatutCommande, string> = {
  brouillon: 'Brouillon',
  confirmee: 'Confirmée',
  en_preparation: 'En préparation',
  prete: 'Prête',
  livree: 'Livrée',
  annulee: 'Annulée',
}

export const STATUT_PAIEMENT_LABELS: Record<StatutPaiement, string> = {
  impaye: 'Impayé',
  acompte: 'Acompte reçu',
  paye: 'Payé',
}

export const STATUT_COMMANDE_ORDRE: StatutCommande[] = [
  'brouillon',
  'confirmee',
  'en_preparation',
  'prete',
  'livree',
  'annulee',
]

import jsPDF from 'jspdf'
import type { Commande, CommandeItem, Recette } from './types'
import {
  LOGO_FACTURE_HAUTEUR_PX,
  LOGO_FACTURE_LARGEUR_PX,
  LOGO_FACTURE_PNG,
} from './logoFacture'

/** Couleur warm-brown (#3b2a1f) en RGB pour jsPDF */
const COULEUR_WARM_BROWN: [number, number, number] = [59, 42, 31]
const COULEUR_GRIS: [number, number, number] = [120, 110, 100]
/** Corail du monogramme KA (#F07F6E), pour les filets */
const COULEUR_CORAIL: [number, number, number] = [240, 127, 110]

/** Nom commercial affiché sur la facture */
const NOM_COMMERCIAL = 'MKA Délices'
/** Hauteur du logo dans l'en-tête, en mm ; la largeur suit les proportions de l'image */
const HAUTEUR_LOGO = 34
const LARGEUR_LOGO = (HAUTEUR_LOGO * LOGO_FACTURE_LARGEUR_PX) / LOGO_FACTURE_HAUTEUR_PX

interface ClientPourFacture {
  nom: string
  adresse?: string | null
  ville?: string | null
  code_postal?: string | null
  email?: string | null
  telephone?: string | null
}

interface LigneFacture {
  designation: string
  quantite: number
  prix_unitaire: number
}

interface FactureParams {
  commande: Commande
  client: ClientPourFacture | null
  items: CommandeItem[]
  /** Recettes pour résoudre les noms à partir de recette_id */
  recettes?: Pick<Recette, 'id' | 'nom'>[]
}

/** Formate un montant en CHF (ex: 12.50 → "12.50 CHF") */
function chf(n: number): string {
  return `${n.toFixed(2)} CHF`
}

/** Formate une date ISO YYYY-MM-DD → "10 juin 2026" */
function dateFR(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('fr-CH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Génère une facture PDF en mémoire et la télécharge automatiquement.
 * Format A4, en français, logo MKA Délices dans l'en-tête.
 */
export function genererFacturePDF(params: FactureParams): { blob: Blob; filename: string } {
  const { commande, client, items, recettes = [] } = params
  const recetteMap = new Map(recettes.map((r) => [r.id, r.nom]))

  const lignes: LigneFacture[] = items
    .slice()
    .sort((a, b) => a.ordre - b.ordre)
    .map((it) => ({
      designation:
        it.nom_libre ||
        (it.recette_id ? recetteMap.get(it.recette_id) ?? 'Article' : 'Article'),
      quantite: it.quantite,
      prix_unitaire: it.prix_unitaire,
    }))

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const margeG = 20
  const margeD = 190
  const largeur = margeD - margeG

  // ---------- En-tête : logo ----------
  const hautLogo = 12
  // 'MEDIUM' : image compressée dans le PDF (sinon la facture pèse 1.5 Mo)
  doc.addImage(
    LOGO_FACTURE_PNG,
    'PNG',
    margeG,
    hautLogo,
    LARGEUR_LOGO,
    HAUTEUR_LOGO,
    'logo',
    'MEDIUM'
  )

  // Filet décoratif
  const filetY = hautLogo + HAUTEUR_LOGO + 6
  doc.setDrawColor(...COULEUR_CORAIL)
  doc.setLineWidth(0.8)
  doc.line(margeG, filetY, margeD, filetY)

  // ---------- Bloc Facture (droite) ----------
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COULEUR_WARM_BROWN)
  doc.setFontSize(16)
  doc.text('FACTURE', margeD, 25, { align: 'right' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...COULEUR_GRIS)
  const dateEmission = new Date().toLocaleDateString('fr-CH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  if (commande.numero_commande) {
    doc.text(`N° ${commande.numero_commande}`, margeD, 31, { align: 'right' })
  }
  doc.text(`Émise le ${dateEmission}`, margeD, commande.numero_commande ? 35.5 : 31, {
    align: 'right',
  })

  // ---------- Destinataire ----------
  let y = filetY + 14
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(...COULEUR_WARM_BROWN)
  doc.text('Facturé à', margeG, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  doc.setTextColor(...COULEUR_WARM_BROWN)

  if (client) {
    doc.text(client.nom, margeG, y)
    y += 5
    if (client.adresse) {
      doc.setFontSize(10)
      doc.setTextColor(...COULEUR_GRIS)
      doc.text(client.adresse, margeG, y)
      y += 4.5
    }
    if (client.code_postal || client.ville) {
      doc.setFontSize(10)
      doc.setTextColor(...COULEUR_GRIS)
      const cp = [client.code_postal, client.ville].filter(Boolean).join(' ')
      doc.text(cp, margeG, y)
      y += 4.5
    }
    if (client.email) {
      doc.setFontSize(10)
      doc.setTextColor(...COULEUR_GRIS)
      doc.text(client.email, margeG, y)
      y += 4.5
    }
  } else {
    doc.setFontSize(10)
    doc.setTextColor(...COULEUR_GRIS)
    doc.text('Client non renseigné', margeG, y)
    y += 5
  }

  y += 5

  // ---------- Événement ----------
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...COULEUR_WARM_BROWN)
  doc.text('Date de l’événement :', margeG, y)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...COULEUR_GRIS)
  doc.text(dateFR(commande.date_evenement), margeG + 38, y)

  if (commande.heure_evenement) {
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...COULEUR_WARM_BROWN)
    doc.text('Heure :', margeG + 95, y)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...COULEUR_GRIS)
    doc.text(commande.heure_evenement, margeG + 108, y)
  }
  y += 6

  if (commande.lieu_livraison) {
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...COULEUR_WARM_BROWN)
    doc.text('Lieu :', margeG, y)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...COULEUR_GRIS)
    doc.text(commande.lieu_livraison, margeG + 38, y, { maxWidth: largeur - 38 })
    y += 6
  }

  y += 4

  // ---------- Tableau des lignes ----------
  // En-têtes
  const colDesignation = margeG
  const colQte = margeG + 100
  const colPU = margeG + 125

  doc.setFillColor(247, 240, 230)
  doc.rect(margeG, y - 4, largeur, 8, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...COULEUR_WARM_BROWN)
  doc.text('Désignation', colDesignation + 2, y + 1)
  doc.text('Qté', colQte + 2, y + 1, { align: 'left' })
  doc.text('Prix unitaire', colPU + 2, y + 1, { align: 'left' })
  doc.text('Total', margeD - 2, y + 1, { align: 'right' })
  y += 8

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...COULEUR_WARM_BROWN)

  let totalCalcule = 0
  for (const l of lignes) {
    const totalLigne = l.quantite * l.prix_unitaire
    totalCalcule += totalLigne

    // Designation peut prendre plusieurs lignes — wrap
    const desigLignes = doc.splitTextToSize(l.designation, colQte - colDesignation - 4)
    const hauteurLigne = Math.max(7, desigLignes.length * 5 + 2)

    if (y + hauteurLigne > 270) {
      doc.addPage()
      y = 25
    }

    doc.text(desigLignes, colDesignation + 2, y)
    doc.text(String(l.quantite), colQte + 2, y)
    doc.text(chf(l.prix_unitaire), colPU + 2, y)
    doc.text(chf(totalLigne), margeD - 2, y, { align: 'right' })

    y += hauteurLigne
    // Filet fin, sous la dernière ligne de texte de l'article
    // (à y - 1 il barrait le texte de l'article suivant)
    doc.setDrawColor(220, 210, 200)
    doc.setLineWidth(0.2)
    doc.line(margeG, y - 4.5, margeD, y - 4.5)
  }

  // ---------- Totaux ----------
  y += 3
  const totalAffiche = commande.prix_total || totalCalcule

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(...COULEUR_WARM_BROWN)
  doc.text('Total', margeG + 110, y)
  doc.text(chf(totalAffiche), margeD - 2, y, { align: 'right' })
  y += 7

  if (commande.acompte_recu && commande.acompte_recu > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(...COULEUR_GRIS)
    doc.text('Acompte reçu', margeG + 110, y)
    doc.text(`- ${chf(commande.acompte_recu)}`, margeD - 2, y, { align: 'right' })
    y += 6

    const restant = totalAffiche - commande.acompte_recu
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...COULEUR_WARM_BROWN)
    doc.text('Reste à payer', margeG + 110, y)
    doc.text(chf(restant), margeD - 2, y, { align: 'right' })
    y += 8
  }

  // Note client (le cas échéant)
  if (commande.note_client) {
    y += 6
    if (y > 250) {
      doc.addPage()
      y = 25
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(10)
    doc.setTextColor(...COULEUR_WARM_BROWN)
    doc.text('Remarques', margeG, y)
    y += 5
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...COULEUR_GRIS)
    const wrap = doc.splitTextToSize(commande.note_client, largeur)
    doc.text(wrap, margeG, y)
    y += wrap.length * 4.5
  }

  // ---------- Pied de page ----------
  const piedY = 285
  doc.setDrawColor(...COULEUR_CORAIL)
  doc.setLineWidth(0.4)
  doc.line(margeG, piedY - 6, margeD, piedY - 6)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...COULEUR_GRIS)
  doc.text('Merci pour votre confiance.', margeG, piedY)
  doc.text(`${NOM_COMMERCIAL} · Pâtisserie & traiteur`, margeD, piedY, {
    align: 'right',
  })

  // ---------- Téléchargement ----------
  const blob = doc.output('blob')
  const numero = commande.numero_commande?.replace(/[^\w-]/g, '_') ?? commande.id.slice(0, 8)
  const filename = `Facture-${numero}.pdf`
  return { blob, filename }
}

/**
 * Déclenche le téléchargement d'un Blob avec un nom de fichier donné.
 * Compatible iOS Safari (qui restreint les téléchargements directs).
 */
export function telechargerBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  // Libère l'URL après un délai pour permettre le téléchargement
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type ResultatPartage = 'partage' | 'annule' | 'indisponible'

/**
 * Ouvre le menu de partage de l'appareil (WhatsApp, Mail…) avec le PDF déjà
 * joint et le texte d'accompagnement.
 *
 * - 'partage' : le menu s'est ouvert et l'envoi a été confié à une application.
 * - 'annule' : le menu a été refermé sans rien choisir.
 * - 'indisponible' : l'appareil ou le navigateur ne sait pas partager un
 *   fichier ; à l'appelant de proposer le téléchargement.
 *
 * `navigator.share` est appelé avant tout `await` : Safari n'accepte le
 * partage que dans la foulée immédiate du clic.
 */
export async function partagerFacture(
  blob: Blob,
  filename: string,
  options: { titre: string; texte: string }
): Promise<ResultatPartage> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function' ||
    typeof File === 'undefined'
  ) {
    return 'indisponible'
  }
  const fichier = new File([blob], filename, { type: 'application/pdf' })
  if (!navigator.canShare({ files: [fichier] })) return 'indisponible'
  try {
    await navigator.share({ files: [fichier], title: options.titre, text: options.texte })
    return 'partage'
  } catch (err) {
    // AbortError : la personne a refermé le menu de partage.
    if (err instanceof Error && err.name === 'AbortError') return 'annule'
    return 'indisponible'
  }
}

/** Texte court résumant la facture pour partage mail / WhatsApp */
export function texteFacture(commande: Commande, client: { nom?: string } | null): string {
  const lignes: string[] = []
  lignes.push(`Bonjour${client?.nom ? ` ${client.nom}` : ''},`)
  lignes.push('')
  lignes.push(
    `Vous trouverez ci-joint votre facture${
      commande.numero_commande ? ` n° ${commande.numero_commande}` : ''
    } pour l'événement du ${dateFR(commande.date_evenement)}.`
  )
  lignes.push('')
  lignes.push(`Montant : ${chf(commande.prix_total ?? 0)}`)
  if (commande.acompte_recu && commande.acompte_recu > 0) {
    const reste = (commande.prix_total ?? 0) - commande.acompte_recu
    lignes.push(`Acompte déjà versé : ${chf(commande.acompte_recu)}`)
    lignes.push(`Reste à payer : ${chf(reste)}`)
  }
  lignes.push('')
  lignes.push('Belle journée,')
  lignes.push('Anita — DouceurDeANITA')
  return lignes.join('\n')
}

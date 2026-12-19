import { afterEach, describe, expect, it, vi } from 'vitest'
import { genererFacturePDF, partagerFacture } from './facture'
import type { Commande, CommandeItem } from './types'

const commande: Commande = {
  id: '0000aaaa-bbbb',
  numero_commande: '2026-014',
  client_id: null,
  date_evenement: '2027-01-09',
  heure_evenement: '15:00',
  lieu_livraison: 'Salle communale',
  statut: 'confirmee' as Commande['statut'],
  statut_paiement: 'acompte' as Commande['statut_paiement'],
  prix_total: 185,
  acompte_recu: 50,
  heures_passees: null,
  frais_supplementaires: 0,
  note_interne: null,
  note_client: null,
  cree_par: null,
  cree_le: '2026-12-19',
  modifie_le: '2026-12-19',
}

function article(ordre: number, nom: string, quantite: number, prix: number): CommandeItem {
  return {
    id: `i${ordre}`,
    commande_id: commande.id,
    recette_id: null,
    nom_libre: nom,
    quantite,
    unite_quantite: 'part',
    prix_unitaire: prix,
    note: null,
    ordre,
    cree_le: '2026-12-19',
  }
}

describe('facture PDF', () => {
  it('se génère avec le logo, sans alourdir le fichier', async () => {
    const { blob, filename } = genererFacturePDF({
      commande,
      client: { nom: 'Client Exemple' },
      items: [article(0, 'Gâteau trois chocolats', 1, 120), article(1, 'Mini-tartelettes', 20, 2.5)],
    })
    expect(filename).toBe('Facture-2026-014.pdf')
    const pdf = new TextDecoder('latin1').decode(await blob.arrayBuffer())
    expect(pdf.startsWith('%PDF')).toBe(true)
    // Le logo est une image de 618 × 720 px dans le PDF.
    expect(pdf).toContain('/Subtype /Image')
    expect(pdf).toContain('/Width 618')
    expect(pdf).toContain('/Height 720')
    // Non compressé, le logo ferait peser la facture 1.5 Mo.
    expect(blob.size).toBeLessThan(200_000)
  })
})

describe('envoi de la facture par le menu de partage', () => {
  const pdf = new Blob(['%PDF-1.3'], { type: 'application/pdf' })
  const options = { titre: 'Facture n° 2026-014', texte: 'Bonjour, voici votre facture.' }

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('joint le PDF et le texte quand l’appareil sait partager un fichier', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share, canShare: () => true })

    expect(await partagerFacture(pdf, 'Facture-2026-014.pdf', options)).toBe('partage')

    const envoye = share.mock.calls[0][0] as ShareData
    expect(envoye.files).toHaveLength(1)
    expect(envoye.files![0].name).toBe('Facture-2026-014.pdf')
    expect(envoye.files![0].type).toBe('application/pdf')
    expect(envoye.text).toBe(options.texte)
    expect(envoye.title).toBe(options.titre)
  })

  it('ne signale rien quand le menu de partage est refermé', async () => {
    const abandon = Object.assign(new Error('fermé'), { name: 'AbortError' })
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(abandon), canShare: () => true })

    expect(await partagerFacture(pdf, 'f.pdf', options)).toBe('annule')
  })

  it('renvoie « indisponible » sans navigateur capable de partager', async () => {
    vi.stubGlobal('navigator', {})
    expect(await partagerFacture(pdf, 'f.pdf', options)).toBe('indisponible')
  })

  it('renvoie « indisponible » quand le partage de fichiers est refusé', async () => {
    const share = vi.fn()
    vi.stubGlobal('navigator', { share, canShare: () => false })

    expect(await partagerFacture(pdf, 'f.pdf', options)).toBe('indisponible')
    expect(share).not.toHaveBeenCalled()
  })

  it('renvoie « indisponible » quand le partage échoue pour une autre raison', async () => {
    const refus = Object.assign(new Error('refusé'), { name: 'NotAllowedError' })
    vi.stubGlobal('navigator', { share: vi.fn().mockRejectedValue(refus), canShare: () => true })

    expect(await partagerFacture(pdf, 'f.pdf', options)).toBe('indisponible')
  })
})

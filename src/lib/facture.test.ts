import { describe, expect, it } from 'vitest'
import { genererFacturePDF } from './facture'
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

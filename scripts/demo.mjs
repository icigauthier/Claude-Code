// CRM de démonstration : 5 clients FICTIFS dans un dossier à part (data-demo/).
// Ne touche jamais à tes données : la base en ligne et Outlook sont débranchés.
//   npm run demo   →  http://localhost:4322   (repart à neuf chaque fois)
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fauxClaude } from '../tests/faux-claude.mjs'
import { plusAns, plusJours } from '../src/parcours.js'

for (const k of ['MONGODB_URI', 'MS_CLIENT_ID', 'CRM_PASSWORD']) delete process.env[k]
process.env.NODE_ENV = 'development'
process.env.PORT ||= '4322'
const dossier = process.env.DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data-demo')

const auj = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date())
const j = (n) => plusJours(auj, n)
const iso = (n) => j(n) + 'T15:00:00.000Z'
const doc = (id, nom, demandeLe, recuLe = '') => ({
  id, nom, demande: true, demandeLe, recu: !!recuLe, recuLe, verifie: false, verifieLe: '',
})
const base = {
  langue: 'francais', province: 'Ontario', emprunteurs: [], documents: [], conditions: [], notes: [],
  rappelsFaits: {}, raisonPerdu: '', prochaineAction: '', prochainSuivi: '', renouvellement: '',
  dateCloture: '', consentementNotes: '', consentementDate: '', dossierFinmo: '', dettes: '',
  source_partner_id: '',
}

const clients = [
  {
    ...base, id: 'cl_demo1', nom: 'Alice Exemple', telephone: '613-555-0101', courriel: 'alice@example.com',
    statut: 'nouveau', etapes: { nouveau: auj }, cree: iso(0), maj: iso(0), ville: 'Ottawa',
    projet: 'Pré-approbation', echeancier: 'D’ici 3 à 6 mois', source: 'Formulaire du site',
  },
  {
    ...base, id: 'cl_demo2', nom: 'Bruno Fictif', telephone: '613-555-0102', courriel: 'bruno@example.com',
    statut: 'documents', etapes: { documents: j(-3) }, cree: iso(-6), maj: iso(-3), ville: 'Rockland',
    projet: 'Achat d’une propriété', echeancier: 'D’ici 1 à 3 mois', prixVise: '480000',
    miseDeFonds: '48000', miseProvenance: 'Épargne + don familial', source: 'Référence', source_partner_id: 'pa_demo1',
    emprunteurs: [
      { nom: '', typeEmploi: 'Salarié temps plein', revenu: '82000' },
      { nom: 'Bianca Fictif', typeEmploi: 'Travailleur autonome', revenu: '54000' },
    ],
    dettes: 'Auto 420 $/mois', consentementNotes: 'oui', consentementDate: j(-6),
    documents: [
      doc('do_1', 'Talons de paie récents', j(-3)), doc('do_2', 'Avis de cotisation', j(-3)),
      doc('do_3', 'Pièce d’identité valide', j(-3), j(-1)),
    ],
  },
  {
    ...base, id: 'cl_demo3', nom: 'Carol Sample', telephone: '613-555-0103', courriel: 'carol@example.com', langue: 'anglais',
    statut: 'approuve', etapes: { approuve: j(-4) }, cree: iso(-30), maj: iso(-4), ville: 'Kanata',
    projet: 'Achat d’une propriété', prixVise: '615000', miseDeFonds: '123000', source: 'Réseaux sociaux',
    conditions: [
      { id: 'co_1', nom: 'Financing', date: j(7), remplie: false, ajouteeLe: j(-4) },
      { id: 'co_2', nom: 'Appraisal', date: j(15), remplie: false, ajouteeLe: j(-4) },
    ],
  },
  {
    ...base, id: 'cl_demo4', nom: 'David Essai', telephone: '613-555-0104', courriel: 'david@example.com',
    statut: 'client_a_vie', etapes: { client_a_vie: j(-29) }, dateCloture: j(-29), renouvellement: plusAns(j(-29), 5),
    cree: iso(-90), maj: iso(-29), ville: 'Orléans', projet: 'Refinancement', source: 'Référence', source_partner_id: 'pa_demo1',
  },
  {
    ...base, id: 'cl_demo5', nom: 'Emma Test', telephone: '613-555-0105', courriel: 'emma@example.com',
    statut: 'client_a_vie', etapes: { client_a_vie: plusAns(j(-245), -4) }, dateCloture: plusAns(j(-245), -4),
    rappelsFaits: { [`vie:${plusAns(j(-245), -4)}:4a`]: j(-245) },
    renouvellement: j(120), cree: iso(-1700), maj: iso(-245), ville: 'Ottawa', projet: 'Renouvellement', source: 'Appel entrant',
  },
]
const partners = [{
  id: 'pa_demo1', nom: 'Agence Immobilière Fictive', industrie: 'agent_immo', langue: 'bilingue',
  telephone: '613-555-0199', site_web: '', notes: '', statut: 'gagne', date_relance: j(3), cree: iso(-60), maj: iso(-6),
}, {
  id: 'pa_demo2', nom: 'Notaire Fictif', industrie: 'notaire', langue: 'francais',
  telephone: '', site_web: '', notes: '', statut: 'a_contacter', date_relance: '', cree: iso(-2), maj: iso(-2),
}, {
  id: 'pa_demo3', nom: 'Sample Accounting', industrie: 'comptable', langue: 'anglais',
  telephone: '613-555-0198', site_web: '', notes: '', statut: 'relancer', date_relance: j(-1), cree: iso(-31), maj: iso(-31),
}]

await fs.rm(dossier, { recursive: true, force: true })
await fs.mkdir(dossier, { recursive: true })
await fs.writeFile(path.join(dossier, 'crm.json'), JSON.stringify({ version: 2, clients, partners }, null, 2))
console.log('\n  DÉMO — clients fictifs seulement')
// Fausse AI : la même réponse d'exemple chaque fois, sans réseau ni frais.
process.env.ANTHROPIC_API_KEY = 'demo'
process.env.ANTHROPIC_BASE_URL = (await fauxClaude()).url
await import('../server.js')

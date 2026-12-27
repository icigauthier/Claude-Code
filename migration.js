// Passage au parcours client (version 2 des fiches).
// Règle d'or : on copie TOUT avant de toucher à quoi que ce soit, on relit la
// copie pour vérifier, et si la copie échoue on ne convertit rien.
import { readData, writeData, kvGet, kvSet } from './storage.js'
import { ANCIENS_STATUTS } from './src/parcours.js'

export const VERSION = 2

export function convertirClient(c) {
  const statut = ANCIENS_STATUTS[c.statut] || c.statut || 'nouveau'
  const depuis = (c.maj || c.cree || '').slice(0, 10)
  const next = { ...c, statut, ancienStatut: c.statut || '' }
  next.etapes = { [statut]: statut === 'nouveau' ? (c.cree || '').slice(0, 10) : depuis, ...c.etapes }
  if (statut === 'perdu' && !c.raisonPerdu) next.raisonPerdu = 'Non précisée (ancien dossier)'
  if (statut === 'client_a_vie' && depuis) {
    // La vraie date de clôture n'existait pas : on part de la dernière mise à
    // jour, et on n'invente pas de relances en retard sur de vieux dossiers.
    next.dateCloture = c.dateCloture || depuis
    next.rappelsFaits = {
      ...c.rappelsFaits,
      [`vie:${next.dateCloture}:30j`]: depuis,
      ...(c.prochainSuivi ? { [`suivi:${c.prochainSuivi}`]: depuis } : {}),
    }
  }
  return next
}

// Première version du CRM (type / contact / courriel) → champs actuels. Ce qui
// n'a plus sa case est recopié dans les notes ; les anciens champs restent.
const INDUSTRIES = {
  'Notaire': 'notaire', 'Courtier immobilier': 'agent_immo', 'Assureur': 'assureur',
}
export function convertirPartenaire(p) {
  if (p.industrie || !(p.type || p.contact || p.courriel)) return p
  const infos = [
    p.type && !INDUSTRIES[p.type] && `Type : ${p.type}`,
    p.contact && `Contact : ${p.contact}`,
    p.courriel && `Courriel : ${p.courriel}`,
  ].filter(Boolean)
  return {
    ...p,
    industrie: INDUSTRIES[p.type] || 'autre',
    statut: p.statut || 'a_contacter',
    notes: [...infos, p.notes].filter(Boolean).join('\n'),
  }
}

async function migrer() {
  const data = await readData()
  if (data.version >= VERSION) return
  const vide = ['clients', 'partners', 'events', 'todos', 'finances'].every((k) => !data[k].length)
  if (!vide) {
    const cle = `sauvegarde-avant-parcours-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
    const copie = JSON.stringify(data)
    await kvSet(cle, copie)
    if ((await kvGet(cle)) !== copie) throw new Error('la sauvegarde relue ne correspond pas')
    data.sauvegardes = [...(data.sauvegardes || []), cle]
    console.log(`  Sauvegarde vérifiée : ${cle} (${data.clients.length} clients, ${data.partners.length} partenaires)`)
  }
  data.clients = data.clients.map(convertirClient)
  data.partners = data.partners.map(convertirPartenaire)
  data.version = VERSION
  await writeData(data)
}

// Une seule conversion à la fois ; en cas d'échec, on réessaie à la requête
// suivante. « revérifier » sert au chargement de la page : une ancienne copie
// peut avoir été restaurée (npm run upload-data) pendant que le serveur tourne.
let encours = null
export function assurerMigration(reverifier = false) {
  if (!encours || reverifier) {
    const precedente = encours || Promise.resolve()
    const p = precedente.catch(() => {}).then(migrer)
    encours = p
    p.catch(() => {
      if (encours === p) encours = null
    })
  }
  return encours
}

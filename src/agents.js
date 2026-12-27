// Agents du CRM : ils PRÉPARENT des brouillons, une personne approuve, et rien
// ne part d'ici. Fonctions pures, partagées par le serveur et l'interface.
import { FIN_SANS_PERMIS, INFOLETTRES, PUBLICATIONS } from './contenu.js'
import { masquerNumeros, plusJours, preparerMessage, rappelsClient, simplifier } from './parcours.js'
import { MENTION_SANS_PERMIS, REGLAGES_DEPART, identiteLigne } from './reglages.js'

export const AGENTS = [
  { key: 'contenu', icon: '✍️', nom: 'Contenu', role: 'Deux publications et une infolettre par semaine' },
  { key: 'relances', icon: '⏰', nom: 'Relances', permis: true, role: 'Un message pour chaque relance due' },
  { key: 'conformite', icon: '🛡️', nom: 'Conformité', role: 'Vérifie chaque brouillon avant toi' },
  { key: 'appels', icon: '📞', nom: 'Appels', bientot: true, role: 'Transformera un appel en fiche' },
  { key: 'documents', icon: '📂', nom: 'Documents', bientot: true, role: 'Suivra ce qui manque au dossier' },
]
export const TYPES = { courriel: 'Courriel', texto: 'Texto', publication: 'Publication', infolettre: 'Infolettre' }

/* ---------- Agent Relances ---------- */
// En pause sans permis : relancer un client pour un prêt demande un permis.
function brouillonsRelances(clients, reglages, today) {
  if (!reglages.aPermis) return []
  return clients.flatMap((c) =>
    rappelsClient(c, today).filter((r) => r.date <= today).map((r) => {
      const m = preparerMessage(c, r, reglages)
      const type = c.courriel || !c.telephone ? 'courriel' : 'texto'
      return {
        agent: 'relances', cle: `relances|${r.id}`, type, clientId: c.id, rappelCle: r.cle,
        sujet: type === 'courriel' ? m.sujet : '',
        texte: type === 'courriel' ? m.courriel : `${m.texto} (${reglages.firme}, ${reglages.permis})`,
      }
    }),
  )
}

/* ---------- Agent Contenu ---------- */
// Lundi de la semaine : les mêmes sujets toute la semaine, puis on avance.
export function lundi(iso) {
  return plusJours(iso, -((new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7))
}
function brouillonsContenu(reglages, today) {
  const debut = lundi(today)
  const semaine = Math.round(Date.parse(debut + 'T00:00:00Z') / (7 * 864e5))
  const fait = (type, [sujetId, titre, corps, invitation]) => ({
    agent: 'contenu', cle: `contenu|${debut}|${type}|${sujetId}`, type,
    sujet: titre,
    texte: [corps, reglages.aPermis ? invitation : FIN_SANS_PERMIS, identiteLigne(reglages) + (reglages.aPermis ? '' : '.')].filter(Boolean).join('\n\n'),
  })
  return [0, 1]
    .map((i) => fait('publication', PUBLICATIONS[(semaine * 2 + i) % PUBLICATIONS.length]))
    .concat(fait('infolettre', INFOLETTRES[semaine % INFOLETTRES.length]))
}

/* ---------- Passage des agents ----------
   Renvoie la nouvelle liste. Une même relance n'est jamais préparée deux fois,
   même refusée. Si le dossier a changé depuis (document reçu, date déplacée),
   le message est refait et doit être approuvé de nouveau. */
const GARDER_JOURS = 180
export function passerAgents({ clients = [], brouillons = [], reglages = REGLAGES_DEPART }, today, nouvelId) {
  const prepares = new Map(
    [...brouillonsRelances(clients, reglages, today), ...brouillonsContenu(reglages, today)].map((b) => [b.cle, b]),
  )
  const idsClients = new Set(clients.map((c) => c.id))
  const limite = plusJours(today, -GARDER_JOURS)
  const liste = []
  let changes = 0
  for (const b of brouillons) {
    const neuf = prepares.get(b.cle)
    prepares.delete(b.cle)
    const ouvert = b.statut === 'a_approuver' || b.statut === 'approuve'
    const perime =
      (b.clientId && !idsClients.has(b.clientId)) ||
      // Relance déjà faite ailleurs, ou contenu d'une semaine passée jamais touché.
      (ouvert && !neuf && (b.agent === 'relances' || (b.statut === 'a_approuver' && !b.modifie))) ||
      (!ouvert && !neuf && b.decideLe < limite)
    if (perime) {
      changes++
      continue
    }
    const origine = neuf && empreinte(neuf)
    if (ouvert && neuf && origine !== b.origine) {
      changes++
      const refait = b.modifie || b.statut === 'approuve'
      liste.push({ ...b, ...neuf, origine, modifie: false, statut: 'a_approuver', refait })
    } else liste.push(b)
  }
  const ajouts = [...prepares.values()].map((b) => ({
    id: nouvelId(), ...b, origine: empreinte(b), modifie: false, statut: 'a_approuver', cree: today, decideLe: '',
  }))
  return { liste: [...ajouts, ...liste], ajoutes: ajouts.length, change: changes + ajouts.length > 0 }
}
const empreinte = (b) => JSON.stringify([b.type, b.sujet, b.texte])

/* ---------- Agent Conformité ----------
   « bloque » empêche l'approbation ; « attention » demande un coup d'œil.
   Aide automatique : ne remplace pas la conformité de la firme. */
const PROMESSES = /garanti|guarantee|approbation (assuree|automatique|certaine)|(assured|automatic) approval|meilleurs? taux|plus bas taux|taux les? plus bas|(best|lowest) rates?|sans refus|jamais refuse|aucun refus|tout le monde est (approuve|accepte)|everyone is approved/
// Sans permis : ne pas se présenter comme agent ni offrir ses services.
const SE_PRESENTE = /\b(je suis|i am|i'm|ton|ta|votre|your|notre)\b[^.!?\n]{0,40}\b(agente?|courtiere?|conseillere?|specialiste|mortgage (agent|broker|specialist))\b[^.!?\n]{0,15}(hypothe|pret)|\b(je suis|i am|i'm) [^.!?\n]{0,15}(agente?|courtiere?)\s*$|your mortgage (agent|broker)|i am a mortgage/
const OFFRE = /\b(ecris|ecrivez|appelle|appelez|contacte|contactez|texte|textez|reponds|repondez)[- ](moi|a ce courriel)|\b(je peux|je vais|on peut|on va)\b[^.!?\n]*\b(aider|regarder|comparer|trouver|financer|magasiner)|\bregarder? ca ensemble|\bm'appeler|\bmes (services|clients)\b|\b(call|text|contact|email) me\b/
const NEGATION = /\b(pas|jamais|aucune?|not|never|no|cannot)\b[^.!?]*garanti|\b(pas|jamais|aucune?|not|never|no|cannot)\b[^.!?]*guarantee/
export function verifier(b, { client, clients = [], reglages = REGLAGES_DEPART } = {}) {
  const out = []
  const bloque = (texte) => out.push({ niveau: 'bloque', texte })
  const attention = (texte) => out.push({ niveau: 'attention', texte })
  const brut = `${b.sujet || ''}\n${b.texte || ''}`
  const t = simplifier(brut).replace(/\s+/g, ' ')
  const contient = (x) => t.includes(simplifier(x).replace(/\s+/g, ' '))
  const phrases = simplifier(brut).split(/[!?\n]|\.(?!\d)/)

  if (!String(b.texte || '').trim()) bloque('Le message est vide.')
  if (masquerNumeros(brut) !== brut || brut.includes('[numéro masqué]')) {
    bloque('Un numéro ressemble à un NAS, un compte ou une carte. Retire-le.')
  }
  if (/\[[^\]\n]{2,40}\]/.test(brut.replaceAll('[numéro masqué]', ''))) bloque('Il reste un champ entre crochets à remplir.')
  const exiges = [['nom', 'ton nom'], ['firme', 'ta firme'], ['permis', 'ton numéro de permis']]
  const manque = exiges.slice(0, reglages.aPermis ? 3 : 1)
    .filter(([k]) => !contient(reglages[k])).map(([, x]) => x)
  if (manque.length) bloque(`Il manque ${manque.join(', ')}.`)
  if (!reglages.aPermis) {
    if (b.clientId) bloque('Tu n’as pas encore ton permis : ne propose pas tes services à un client.')
    else if (!contient(MENTION_SANS_PERMIS)) bloque('Il manque la mention que tu n’as pas de permis et que tu n’offres pas de services.')
    const reste = phrases.filter((p) => !simplifier(MENTION_SANS_PERMIS).includes(p.trim())).map((p) => p.replaceAll('’', "'"))
    if ([reglages.titre, reglages.permis, reglages.firme].some((x) => x && contient(x)) || reste.some((p) => SE_PRESENTE.test(p))) {
      bloque('Tu te présentes comme agent, mais tu n’as pas encore ton permis. Retire le titre, la firme et le numéro.')
    }
    if (reste.some((p) => OFFRE.test(p))) bloque('On dirait une offre de services. Attends d’avoir ton permis.')
  }
  if (phrases.some((p) => PROMESSES.test(p) && !NEGATION.test(p))) {
    bloque('On dirait une promesse de taux ou d’approbation. Reformule.')
  }
  if (phrases.some((p) => /\btaux\b|\brates?\b/.test(p) && /\d\s*%/.test(p))) {
    bloque('Un taux chiffré apparaît. Retire-le ou fais-le valider par ta firme.')
  } else if (/\d\s*%/.test(brut)) attention('Un pourcentage apparaît : vérifie qu’il est exact et à jour.')

  if (b.clientId) {
    if (!client) bloque('Ce client n’existe plus.')
    else {
      if (client.consentementContact === 'non') bloque('Ce client a refusé d’être contacté.')
      else if (client.consentementContact !== 'oui') attention('Aucun consentement à être contacté n’est noté dans la fiche.')
      if (client.province && client.province !== 'Ontario') {
        attention(`Propriété hors Ontario (${client.province}) : confirme que ton permis le couvre.`)
      }
      if (!client[b.type === 'texto' ? 'telephone' : 'courriel']) {
        attention(`Aucun ${b.type === 'texto' ? 'téléphone' : 'courriel'} dans la fiche.`)
      }
    }
  } else if (clients.some((c) => /\S\s+\S/.test((c.nom || '').trim()) && contient(c.nom.trim()))) {
    bloque('Le nom d’un client apparaît dans un texte public.')
  }
  return out
}
export const estBloque = (constats) => constats.some((x) => x.niveau === 'bloque')

// Ouvre le logiciel de courriel ou de texto avec le brouillon ; '' si impossible.
export function lienEnvoi(client, type, sujet, texte) {
  const enc = encodeURIComponent
  if (type === 'courriel' && client?.courriel) {
    return `mailto:${enc(client.courriel)}?subject=${enc(sujet)}&body=${enc(texte.replace(/\n/g, '\r\n'))}`
  }
  if (type === 'texto' && client?.telephone) {
    return `sms:${client.telephone.replace(/[^\d+]/g, '')}?&body=${enc(texte)}`
  }
  return ''
}

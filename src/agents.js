// Agents du CRM : ils PRÉPARENT des brouillons, une personne approuve, et rien
// ne part d'ici. Fonctions pures, partagées par le serveur et l'interface.
import { masquerNumeros, plusJours, preparerMessage, rappelsClient, simplifier } from './parcours.js'
import { messageReferent } from './referents.js'
import { nouvellesCourtier, reponsePartage } from './courtier.js'
import { REGLAGES_DEPART, signature } from './reglages.js'

export const AGENTS = [
  { key: 'relances', icon: '⏰', nom: 'Relances', role: 'Un message pour chaque relance due' },
  { key: 'referents', icon: '🤝', nom: 'Référents', role: 'Un message pour chaque partenaire à contacter' },
  { key: 'courtier', icon: '🏡', nom: 'Courtiers', role: 'Donne des nouvelles au courtier qui a référé un client' },
  { key: 'conformite', icon: '🛡️', nom: 'Conformité', role: 'Vérifie chaque brouillon avant toi' },
  { key: 'appels', icon: '📞', nom: 'Appels', role: 'Transforme tes notes d’appel en fiche' },
  { key: 'documents', icon: '📂', nom: 'Documents', bientot: true, role: 'Suivra ce qui manque au dossier' },
]
export const TYPES = { courriel: 'Courriel', texto: 'Texto' }

/* ---------- Agent Relances ---------- */
// Sans permis, les messages se préparent pour l'essai, mais l'envoi reste fermé.
function brouillonsRelances(clients, reglages, today) {
  return clients.flatMap((c) =>
    rappelsClient(c, today).filter((r) => r.date <= today).map((r) => {
      const m = preparerMessage(c, r, reglages)
      const type = c.courriel || !c.telephone ? 'courriel' : 'texto'
      return {
        agent: 'relances', cle: `relances|${r.id}`, type, clientId: c.id, rappelCle: r.cle,
        sujet: type === 'courriel' ? m.sujet : '',
        texte: type === 'courriel' ? m.courriel : m.texto + (reglages.aPermis ? ` (${reglages.firme}, ${reglages.permis})` : ''),
      }
    }),
  )
}

/* ---------- Agent Référents ----------
   Lit la section Partenaires sans rien y changer. Au plus MAX_INTROS premiers
   contacts ouverts à la fois, pour ne pas t'inonder. */
const MAX_INTROS = 5
function brouillonsReferents(partners, brouillons, reglages, today) {
  const connus = new Map(brouillons.map((b) => [b.cle, b.statut]))
  const enAttente = (cle) => connus.get(cle) === 'a_approuver' || connus.get(cle) === 'approuve'
  const cleIntro = (p) => `referents|${p.id}|intro`
  const du = (p) => !p.date_relance || p.date_relance <= today
  const nouveau = (p) => !['relancer', 'gagne', 'non_interesse'].includes(p.statut)
  let places = MAX_INTROS - partners.filter((p) => nouveau(p) && du(p) && enAttente(cleIntro(p))).length

  return partners.flatMap((p) => {
    if (p.statut === 'non_interesse' || !du(p)) return []
    const moment = nouveau(p) ? 'intro' : p.statut === 'gagne' ? 'gagne' : 'suivi'
    if (moment !== 'intro' && !p.date_relance) return []
    const cle = moment === 'intro' ? cleIntro(p) : `referents|${p.id}|${p.date_relance}`
    if (moment === 'intro' && !connus.has(cle) && places-- <= 0) return []
    const m = messageReferent(p, moment, reglages)
    const type = p.courriel || !p.telephone ? 'courriel' : 'texto'
    return [{
      agent: 'referents', cle, type, partnerId: p.id, moment,
      sujet: type === 'courriel' ? m.sujet : '',
      texte: type === 'courriel'
        ? `${m.salut}\n\n${m.corps}\n\n${m.fin}\n${signature(reglages, m.langue)}`
        : `${m.salut} ${m.corps.replace(/\n+/g, ' ')}\n— ${signature(reglages, m.langue).replace(/\n/g, ', ')}`,
    }]
  })
}

/* ---------- Agent Courtiers ---------- */
function brouillonsCourtier(clients, partners, reglages, today) {
  return nouvellesCourtier(clients, partners, today).map(({ client: c, partenaire: p, ...m }) => {
    const type = p.courriel || !p.telephone ? 'courriel' : 'texto'
    return {
      agent: 'courtier', cle: `courtier|${c.id}|${p.id}|${c.statut}`, type, clientId: c.id, partnerId: p.id,
      sujet: type === 'courriel' ? m.sujet : '',
      texte: type === 'courriel'
        ? `${m.salut}\n\n${m.corps}\n\n${m.fin}\n${signature(reglages, m.langue)}`
        : `${m.salut.replace(',', m.langue === 'en' ? '!' : ' !')} ${m.corps.replace(/\n+/g, ' ')}\n— ${signature(reglages, m.langue).replace(/\n/g, ', ')}`,
    }
  })
}

/* ---------- Passage des agents ----------
   Renvoie la nouvelle liste. Une même relance n'est jamais préparée deux fois,
   même refusée. Si le dossier a changé depuis (document reçu, date déplacée),
   le message est refait et doit être approuvé de nouveau. */
const GARDER_JOURS = 180
export function passerAgents({ clients = [], partners = [], brouillons = [], reglages = REGLAGES_DEPART }, today, nouvelId) {
  const prepares = new Map(
    [...brouillonsRelances(clients, reglages, today), ...brouillonsReferents(partners, brouillons, reglages, today),
      ...brouillonsCourtier(clients, partners, reglages, today)]
      .map((b) => [b.cle, b]),
  )
  const idsClients = new Set(clients.map((c) => c.id))
  const idsPartners = new Set(partners.map((p) => p.id))
  const limite = plusJours(today, -GARDER_JOURS)
  const liste = []
  let changes = 0
  for (const b of brouillons) {
    const neuf = prepares.get(b.cle)
    prepares.delete(b.cle)
    const ouvert = b.statut === 'a_approuver' || b.statut === 'approuve'
    const perime =
      (b.clientId && !idsClients.has(b.clientId)) ||
      (b.partnerId && !idsPartners.has(b.partnerId)) ||
      // Relance déjà faite ailleurs. Le suivi d'un appel, lui, attend ta décision.
      (ouvert && !neuf && b.agent !== 'appels') ||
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
// Sans permis : ne pas se présenter comme agent.
const SE_PRESENTE = /\b(je suis|i am|i'm|ton|ta|votre|your|notre)\b[^.!?\n]{0,40}\b(agente?|courtiere?|conseillere?|specialiste|mortgage (agent|broker|specialist))\b[^.!?\n]{0,15}(hypothe|pret)|\b(je suis|i am|i'm) [^.!?\n]{0,15}(agente?|courtiere?)\s*$|your mortgage (agent|broker)|i am a mortgage/
const DIT_SANS_PERMIS = /pas encore mon permis|don't have my licen[cs]e yet/
const DEMANDE_CLIENTS = /\b(refere|envoie|recommande|presente)[a-z-]*\b[^.!?\n]*\bclient|\bvos clients\b|\btes clients\b|\breferences?\b|\b(refer|send)\b[^.!?\n]*\b(clients?|me)\b|\breferrals?\b|\byour clients\b/
const NEGATION = /\b(pas|jamais|aucune?|not|never|no|cannot)\b[^.!?]*garanti|\b(pas|jamais|aucune?|not|never|no|cannot)\b[^.!?]*guarantee/
// Détails d'un client qu'un courtier immobilier n'a pas à recevoir.
const FINANCES = /\$|\d\s*%|\b(revenus?|salaires?|dettes?|credit|mise de fonds|ratios?|abd|atd|taux|incomes?|salary|debts?|down payment|gds|tds|rates?|dollars?)\b|\b\d{1,3}[ ,]\d{3}\b(?![ -]?\d)|\b\d{5,8}\b/
// Sans permis, écrire au sujet d'un client reste fermé ; se présenter à un référent est permis.
export const peutEnvoyer = (b, reglages) => reglages.aPermis || (!!b.partnerId && b.agent !== 'courtier')

export function verifier(b, { client, partenaire, reglages = REGLAGES_DEPART } = {}) {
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
    if (!peutEnvoyer(b, reglages)) attention('Essai seulement : l’envoi s’ouvrira quand tu auras ton permis.')
    if ([reglages.titre, reglages.titreAnglais, reglages.permis, reglages.firme].some((x) => x && contient(x)) || phrases.some((p) => SE_PRESENTE.test(p.replaceAll('’', "'")))) {
      bloque('Tu te présentes comme agent, mais tu n’as pas encore ton permis. Retire le titre, la firme et le numéro.')
    }
  }
  if (phrases.some((p) => PROMESSES.test(p) && !NEGATION.test(p))) {
    bloque('On dirait une promesse de taux ou d’approbation. Reformule.')
  }
  if (phrases.some((p) => /\btaux\b|\brates?\b/.test(p) && /\d\s*%/.test(p))) {
    bloque('Un taux chiffré apparaît. Retire-le ou fais-le valider par ta firme.')
  } else if (/\d\s*%/.test(brut)) attention('Un pourcentage apparaît : vérifie qu’il est exact et à jour.')

  if (b.partnerId) {
    if (!partenaire) bloque('Ce partenaire n’existe plus.')
    else {
      if (partenaire.statut === 'non_interesse') bloque('Ce partenaire n’est pas intéressé.')
      if (!partenaire[b.type === 'texto' ? 'telephone' : 'courriel']) {
        attention(b.type === 'texto' ? 'Aucun téléphone dans la fiche.' : 'Aucun courriel dans la fiche : utilise « Copier ».')
      }
    }
    if (b.agent === 'courtier') {
      if (!client) bloque('Ce client n’existe plus.')
      else if (client.source_partner_id !== b.partnerId || reponsePartage(client) !== 'oui') bloque('Ce client n’a pas accepté que tu donnes des nouvelles à ce courtier.')
      if (FINANCES.test(reglages.permis ? t.replaceAll(simplifier(reglages.permis), '') : t)) bloque('Un détail financier du client apparaît. Le courtier reçoit seulement l’étape du dossier.')
    } else if (!reglages.aPermis) {
      const u = t.replaceAll('’', "'")
      if (!DIT_SANS_PERMIS.test(u)) bloque('Dis clairement que tu n’as pas encore ton permis (« je n’ai pas encore mon permis »).')
      if (DEMANDE_CLIENTS.test(u)) bloque('Tu sembles demander des clients. Attends d’avoir ton permis.')
    }
    if (b.moment === 'intro') attention('Premier contact par écrit : la loi anti-pourriel peut demander un consentement. Un appel est souvent plus simple.')
  } else if (!client) bloque('Ce client n’existe plus.')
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

// Règles du parcours client — module partagé par le serveur ET l'interface.
// Que des fonctions pures, faciles à tester (tests/).
import { REGLAGES_DEPART, signature, titreEn } from './reglages.js'

/* ---------- Étapes ---------- */
export const STAGES = [
  { key: 'nouveau', label: 'Nouveau', color: '#b8894b' },
  { key: 'appel_fait', label: 'Appel fait', color: '#4f8cae' },
  { key: 'documents', label: 'Documents', color: '#c58b3a' },
  { key: 'soumis', label: 'Soumis', color: '#8459b3' },
  { key: 'approuve', label: 'Approuvé', color: '#7a9a5b' },
  { key: 'notaire', label: 'Notaire', color: '#3f9c94' },
  { key: 'client_a_vie', label: 'Client à vie', color: '#2e7d5b' },
  { key: 'perdu', label: 'Perdu', color: '#98918a' },
]
export const STAGE_MAP = Object.fromEntries(STAGES.map((s) => [s.key, s]))

// Anciennes étapes du CRM → nouvelles.
export const ANCIENS_STATUTS = {
  contacte: 'appel_fait',
  preapprouve: 'documents',
  dossier: 'documents',
  finance: 'client_a_vie',
}

export const RAISONS_PERDU = [
  'Parti avec un autre courtier',
  'Resté avec sa banque',
  'Refusé par le prêteur',
  'Projet annulé ou reporté',
  'Ne répond plus',
  'Taux ou conditions',
  'Autre',
]

export const estActif = (c) => c.statut !== 'client_a_vie' && c.statut !== 'perdu'

/* ---------- Dates (toujours AAAA-MM-JJ, sans fuseau) ---------- */
const pad = (n) => String(n).padStart(2, '0')
const enISO = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const enDate = (iso) => new Date(iso + 'T00:00:00Z')

export function estDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(enDate(v)) && enISO(enDate(v)) === v
}
export function plusJours(iso, n) {
  const d = enDate(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return enISO(d)
}
// Le 29 février devient le 28 les années non bissextiles.
export function plusAns(iso, n) {
  const [y, m, j] = iso.split('-').map(Number)
  const dernier = new Date(Date.UTC(y + n, m, 0)).getUTCDate()
  return `${y + n}-${pad(m)}-${pad(Math.min(j, dernier))}`
}
const max = (a, b) => (!b || a > b ? a : b)

/* ---------- Documents ---------- */
export function documentsSuggeres(client) {
  const p = (client.projet || '').toLowerCase()
  const emplois = (client.emprunteurs || []).map((e) => e?.typeEmploi || '')
  const autonome =
    emplois.some((e) => /autonome|incorpor/i.test(e)) || p.includes('autonome')
  const salarie = emplois.some((e) => /salari|contrat/i.test(e)) || !autonome
  const liste = ['Pièce d’identité valide']
  if (salarie) {
    liste.push('Talons de paie récents', 'Lettre d’emploi', 'T4 et relevé 1')
  }
  if (autonome) {
    liste.push(
      'Déclarations de revenus complètes',
      'États financiers',
      'Preuve d’enregistrement de l’entreprise',
    )
  }
  liste.push('Avis de cotisation')
  if (/renouvellement|refinancement|transfert/.test(p)) {
    liste.push('Relevé hypothécaire', 'Compte de taxes', 'Preuve d’assurance habitation')
  } else {
    liste.push('Preuve de mise de fonds (historique)')
    if (/achat|investissement/.test(p)) {
      liste.push('Promesse d’achat acceptée', 'Fiche de la propriété')
    }
    if (/don/i.test(client.miseProvenance || '')) liste.push('Lettre de don')
  }
  return liste
}

// Coche/décoche en gardant la suite logique : demandé → reçu → vérifié.
const ETATS = ['demande', 'recu', 'verifie']
export function cocherDocument(doc, etat, valeur, today) {
  const cible = ETATS.indexOf(etat)
  const d = { ...doc }
  ETATS.forEach((e, i) => {
    if (valeur ? i <= cible : i >= cible) {
      if (valeur && !d[e]) d[e + 'Le'] = today
      if (!valeur) d[e + 'Le'] = ''
      d[e] = valeur
    }
  })
  return d
}
export const documentsManquants = (c) =>
  (c.documents || []).filter((d) => d.demande && !d.recu)

/* ---------- Relances ----------
   Calculées à la volée à partir des dates du dossier : rien à synchroniser,
   et changer une date déplace la relance. La clé contient la date de
   référence ; « Fait » inscrit cette clé dans client.rappelsFaits. */
export function rappelsClient(c, today) {
  if (c.statut === 'perdu') return []
  const faits = c.rappelsFaits || {}
  const etapes = c.etapes || {}
  const out = []

  // Série d'échéances d'un même sujet : seule la plus récente échue reste
  // affichée (à J+5, on ne montre plus aussi le rappel de J+2).
  const serie = (items) => {
    const echues = items.filter((r) => r.date <= today)
    const derniere = echues[echues.length - 1]
    if (derniere && !faits[derniere.cle]) out.push(derniere)
    out.push(...items.filter((r) => r.date > today && !faits[r.cle]))
  }

  if (c.statut === 'nouveau') {
    const date = etapes.nouveau || (c.cree || '').slice(0, 10) || today
    serie([{ cle: `nouveau:${date}`, type: 'nouveau', date, titre: 'Appeler ce nouveau client' }])
  }

  if (estActif(c)) {
    const groupes = {}
    for (const d of documentsManquants(c)) {
      const le = d.demandeLe
      if (estDate(le)) (groupes[le] || (groupes[le] = [])).push(d.nom)
    }
    for (const [le, noms] of Object.entries(groupes)) {
      serie(
        [2, 5].map((n) => ({
          cle: `docs:${le}:${n}`, type: 'documents', date: plusJours(le, n), documents: noms,
          titre: `Documents manquants (${noms.length}) — relance ${n} jours`,
        })),
      )
    }
  }

  if (c.statut === 'approuve' || c.statut === 'notaire') {
    for (const k of c.conditions || []) {
      if (k.remplie || !estDate(k.date)) continue
      // Condition ajoutée à moins de 7 jours : à faire tout de suite, pas « en retard ».
      const date = max(plusJours(k.date, -7), max(k.ajouteeLe || '', etapes.approuve))
      serie([{
        cle: `cond:${k.id}:${k.date}`, type: 'condition', date, condition: k,
        titre: `Condition « ${k.nom || 'sans nom'} » à remplir pour le ${dateLongue(k.date)}`,
      }])
    }
  }

  if (c.statut === 'client_a_vie') {
    const base = estDate(c.dateCloture) ? c.dateCloture : etapes.client_a_vie
    if (estDate(base)) {
      const items = [{
        cle: `vie:${base}:30j`, type: 'suivi_30', date: plusJours(base, 30),
        titre: 'Suivi à 30 jours',
      }]
      // Toutes les années échues + la prochaine.
      for (let n = 1; n < 60; n++) {
        const date = plusAns(base, n)
        items.push({
          cle: `vie:${base}:${n}a`, type: 'suivi_annuel', date,
          titre: `Suivi annuel (${n} an${n > 1 ? 's' : ''})`,
        })
        if (date > today) break
      }
      serie(items)
    }
  }

  if (estDate(c.renouvellement)) {
    serie(
      [180, 120, 60].map((n) => ({
        cle: `terme:${c.renouvellement}:${n}`, type: 'terme', date: plusJours(c.renouvellement, -n),
        titre: `Fin de terme le ${dateLongue(c.renouvellement)} — rappel ${n} jours`,
      })),
    )
  }

  if (estDate(c.prochainSuivi)) {
    serie([{
      cle: `suivi:${c.prochainSuivi}`, type: 'suivi', date: c.prochainSuivi,
      titre: c.prochaineAction || 'Suivi prévu',
    }])
  }

  return out.map((r) => ({ ...r, id: `${c.id}|${r.cle}`, clientId: c.id, nom: c.nom || 'Sans nom' }))
}

export function tousLesRappels(clients, today) {
  return clients
    .flatMap((c) => rappelsClient(c, today))
    .sort((a, b) => a.date.localeCompare(b.date) || a.nom.localeCompare(b.nom))
}

/* ---------- Relances envoyées dans Outlook ----------
   client.outlookRappels = { [clé de la relance]: { id de l'événement } }.
   L'étiquette, posée aussi sur l'événement, permet de le retrouver même si
   son id est perdu : c'est ce qui empêche les doublons. */
// Sans connexion complète : ouvre Outlook avec la relance déjà remplie. Le
// début du titre permet au CRM de ne pas l'afficher une deuxième fois.
export const TITRE_RELANCE = 'Relance CRM : '
export function lienOutlook(rappel, today, hote) {
  const date = rappel.date < today ? today : rappel.date
  return composerOutlook({
    subject: `${TITRE_RELANCE}${rappel.nom} — ${rappel.titre}`,
    startdt: `${date}T09:00:00`, enddt: `${date}T09:15:00`,
  }, hote)
}
function composerOutlook(champs, hote) {
  const site = hote === 'outlook.live.com' ? hote : 'outlook.office.com'
  const q = { path: '/calendar/action/compose', rru: 'addevent', ...champs }
  const params = Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')
  return `https://${site}/calendar/0/deeplink/compose?${params}`
}

// Rencontre de l'agenda, déjà remplie dans Outlook. Les notes restent dans le CRM.
const titreRencontre = (ev) => (ev.titre || '').trim() || 'Rencontre'
export function lienRencontre(ev, hote) {
  const { date, heureDebut: de, heureFin: a } = ev
  let temps = { startdt: date, enddt: plusJours(date, 1), allday: 'true' }
  if (de) {
    const [h, m] = de.split(':').map(Number)
    // Sans heure de fin valable : une heure, au plus tard à 23 h 59.
    const fin = a > de ? a : h >= 23 ? '23:59' : `${pad(h + 1)}:${pad(m)}`
    temps = { startdt: `${date}T${de}:00`, enddt: `${date}T${fin}:00` }
  }
  return composerOutlook({ subject: titreRencontre(ev), ...temps, ...(ev.lieu ? { location: ev.lieu } : {}) }, hote)
}

// Une rencontre du CRM copiée dans Outlook revient par le lien : on la montre une fois.
export function sansDoubles(locales, outlook) {
  const cle = (ev) => `${ev.date}|${ev.heureDebut || ''}|${simplifier(titreRencontre(ev))}`
  const restants = new Map()
  for (const ev of locales) restants.set(cle(ev), (restants.get(cle(ev)) || 0) + 1)
  return outlook.filter((ev) => {
    const n = restants.get(cle(ev)) || 0
    if (n) restants.set(cle(ev), n - 1)
    return !n
  })
}

export const etiquetteRappel = (clientId, cle) => `${clientId}|${cle}`

// Retire du dossier les événements dont la relance n'existe plus (faite,
// document reçu, date changée, dossier perdu…) et les renvoie pour suppression.
export function detacherOutlook(client, today, toutes = false) {
  const actives = new Set(toutes ? [] : rappelsClient(client, today).map((r) => r.cle))
  const garder = {}
  const retraits = []
  for (const [cle, ev] of Object.entries(client.outlookRappels || {})) {
    if (actives.has(cle)) garder[cle] = ev
    else retraits.push({ id: ev.id || '', etiquette: etiquetteRappel(client.id, cle) })
  }
  return { client: retraits.length ? { ...client, outlookRappels: garder } : client, retraits }
}

/* ---------- Messages préparés (jamais envoyés par le CRM) ---------- */
export function dateLongue(iso, langue = 'fr') {
  return enDate(iso).toLocaleDateString(langue === 'en' ? 'en-CA' : 'fr-CA', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  })
}

export function preparerMessage(client, rappel, reglages = REGLAGES_DEPART) {
  const l = client.langue === 'anglais' ? 'en' : 'fr'
  const fr = l === 'fr'
  const prenom = (client.nom || '').trim().split(/\s+/)[0]
  const docs = (rappel.documents || []).map((d) => `- ${d}`).join('\n')
  const quand = (iso) => (iso ? dateLongue(iso, l) : '')
  const T = {
    nouveau: fr
      ? ['Votre projet hypothécaire', 'Merci de m’avoir contacté au sujet de votre projet hypothécaire. J’aimerais vous appeler pour en discuter et répondre à vos questions. Quel moment vous conviendrait aujourd’hui ?']
      : ['Your mortgage project', 'Thank you for reaching out about your mortgage project. I would like to call you to discuss it and answer your questions. What time works for you today?'],
    documents: fr
      ? ['Documents pour votre dossier hypothécaire', `Pour faire avancer votre dossier, il me manque encore :\n${docs}\n\nMerci de les déposer dans votre portail sécurisé plutôt que par courriel. Une question sur un document ? Je suis là pour vous aider.`]
      : ['Documents for your mortgage file', `To keep your file moving, I am still missing:\n${docs}\n\nPlease upload them to your secure portal rather than by email. If you have a question about a document, I am happy to help.`],
    condition: fr
      ? ['Date de condition à venir', `Un petit rappel : la condition « ${rappel.condition?.nom || ''} » doit être remplie au plus tard le ${quand(rappel.condition?.date)}. Pouvons-nous faire le point ensemble pour respecter cette date ?`]
      : ['Upcoming condition date', `A quick reminder: the condition “${rappel.condition?.nom || ''}” must be met by ${quand(rappel.condition?.date)}. Could we connect to make sure we meet that date?`],
    suivi_30: fr
      ? ['Comment allez-vous ?', 'Voilà environ un mois que votre dossier est conclu. J’espère que tout se passe bien ! Avez-vous des questions sur votre hypothèque ou vos paiements ?']
      : ['How is everything going?', 'It has been about a month since your file closed. I hope everything is going well! Do you have any questions about your mortgage or payments?'],
    suivi_annuel: fr
      ? ['Votre bilan hypothécaire annuel', 'C’est le moment de notre suivi annuel. Votre situation ou vos projets ont-ils changé ? Je vous propose un court appel pour faire le point sur votre hypothèque.']
      : ['Your annual mortgage review', 'It is time for our annual check-in. Has your situation changed, or do you have new plans? I would be glad to set up a short call to review your mortgage.'],
    terme: fr
      ? ['Votre terme hypothécaire arrive à échéance', `Votre terme hypothécaire se termine le ${quand(client.renouvellement)}. C’est un bon moment pour regarder vos options avant de signer un renouvellement. Quand seriez-vous disponible pour un court appel ?`]
      : ['Your mortgage term is ending', `Your mortgage term ends on ${quand(client.renouvellement)}. This is a good time to look at your options before signing a renewal. When would you be available for a short call?`],
    suivi: fr
      ? ['Suivi de votre dossier hypothécaire', 'Je fais un suivi concernant votre projet hypothécaire. Quand seriez-vous disponible pour en discuter ?']
      : ['Following up on your mortgage file', 'I am following up on your mortgage project. When would you be available to discuss it?'],
  }
  const [sujet, corps] = T[rappel.type] || T.suivi
  const salut = `${fr ? 'Bonjour' : 'Hello'}${prenom ? ' ' + prenom : ''},`
  return {
    sujet,
    courriel: `${salut}\n\n${corps}\n\n${fr ? 'Au plaisir,' : 'Best regards,'}\n${signature(reglages, l)}`,
    texto: `${salut} ${corps}\n— ${reglages.nom}${reglages.aPermis ? `, ${titreEn(reglages, l)}` : ''}`,
  }
}

/* ---------- Lecture d'une note d'appel collée ---------- */
export const simplifier = (s) =>
  (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toLowerCase().trim()

const MOIS = {
  janvier: 1, janv: 1, january: 1, jan: 1, fevrier: 2, fevr: 2, fev: 2, february: 2, feb: 2,
  mars: 3, march: 3, avril: 4, avr: 4, april: 4, mai: 5, may: 5, juin: 6, june: 6,
  juillet: 7, juil: 7, july: 7, aout: 8, august: 8, aug: 8, septembre: 9, sept: 9, september: 9,
  octobre: 10, oct: 10, october: 10, novembre: 11, nov: 11, november: 11,
  decembre: 12, dec: 12, december: 12,
}
const JOURS = {
  dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
}

// sens : 'passe' (date d'appel) ou 'futur' (relance) quand l'année manque.
export function lireDate(texte, reference, sens = 'futur') {
  const t = simplifier(texte)
  if (!t) return ''
  const valide = (y, m, j) => {
    const iso = `${y}-${pad(m)}-${pad(j)}`
    return estDate(iso) ? iso : ''
  }
  const sansAnnee = (m, j) => {
    const y = Number(reference.slice(0, 4))
    const iso = valide(y, m, j)
    if (sens === 'passe' && iso > reference) return valide(y - 1, m, j)
    if (sens === 'futur' && iso && iso < reference) return valide(y + 1, m, j)
    return iso
  }
  let r = t.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (r) return valide(+r[1], +r[2], +r[3])
  r = t.match(/\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/) // jour/mois/année
  if (r) return valide(+r[3], +r[2], +r[1])
  const noms = Object.keys(MOIS).sort((a, b) => b.length - a.length).join('|')
  r = t.match(new RegExp(`\\b(\\d{1,2})(?:er)?\\s+(${noms})\\b\\.?(?:,?\\s+(\\d{4}))?`))
  if (r) return r[3] ? valide(+r[3], MOIS[r[2]], +r[1]) : sansAnnee(MOIS[r[2]], +r[1])
  r = t.match(new RegExp(`\\b(${noms})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`))
  if (r) return r[3] ? valide(+r[3], MOIS[r[1]], +r[2]) : sansAnnee(MOIS[r[1]], +r[2])
  if (/\b(aujourd'?hui|today)\b/.test(t)) return reference
  if (/\bapres[- ]demain\b/.test(t)) return plusJours(reference, 2)
  if (/\b(demain|tomorrow)\b/.test(t)) return plusJours(reference, 1)
  if (/\b(hier|yesterday)\b/.test(t)) return plusJours(reference, -1)
  r = t.match(/\b(?:dans|in)\s+(\d{1,3})\s+(jour|semaine|day|week)/)
  if (r) return plusJours(reference, +r[1] * (/semaine|week/.test(r[2]) ? 7 : 1))
  for (const [nom, n] of Object.entries(JOURS)) {
    if (new RegExp(`\\b${nom}\\b`).test(t)) {
      const jour = enDate(reference).getUTCDay()
      return sens === 'passe'
        ? plusJours(reference, -((jour - n + 7) % 7))
        : plusJours(reference, (n - jour + 7) % 7 || 7)
    }
  }
  return ''
}

export function lireStatut(texte) {
  const t = simplifier(texte)
  if (!t) return ''
  const regles = [
    ['perdu', /\bperdue?\b|\blost\b/],
    ['client_a_vie', /client a vie|finance|\bferme\b|\bclosed\b|funded/],
    ['notaire', /notaire|notary/],
    // « pré-approuvé » n'est pas une approbation du prêteur.
    ['documents', /pre-? ?approuv|pre-? ?approv|document/],
    ['approuve', /approuv|approved/],
    ['soumis', /soumis|submitted/],
    ['appel_fait', /appel fait|appele|contacte|called/],
    ['nouveau', /nouveau|nouvelle|\bnew\b/],
  ]
  // Une phrase négative (« pas encore soumis ») ne se devine pas : on laisse
  // vide et la personne choisit.
  if (/\b(pas|non|not)\b/.test(t)) return ''
  return regles.find(([, re]) => re.test(t))?.[0] || ''
}

const LIBELLES = [
  ['relance', /^(date de (la )?(relance|suivi)|relance|prochain suivi|follow[- ]?up( date)?)$/],
  ['date', /^(date|date de l'appel|date d'appel|appel du|call date)$/],
  ['statut', /^(statut|etape|status|stage)$/],
  ['resume', /^(resume|resume de l'appel|sommaire|summary|notes?)$/],
  ['prochaineAction', /^(prochaine action|prochaine etape|prochaines etapes|action|next (action|step))$/],
]
const VIDE = /^(-|—|n\/?a|aucune?|a demander|a confirmer|a determiner|tbd)\.?$/

// Renvoie { date, statut, resume, prochaineAction, relance } ; un champ non
// compris reste vide pour être rempli à la main avant l'enregistrement.
export function lireNote(texte, today) {
  const lignes = String(texte || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/\*\*|__|`/g, '').replace(/^\s*(?:[-*•>#|]+|\d+[.)])\s+/, '').replace(/\s*\|\s*$/, '').trim())
    .filter((l) => l && !/^[-|: ]+$/.test(l))
  const brut = {}
  let courant = null
  const libres = []
  for (const l of lignes) {
    const m = l.match(/^([^:|]{2,30}?)\s*[:|]\s*(.*)$/)
    const champ = m && LIBELLES.find(([, re]) => re.test(simplifier(m[1])))?.[0]
    if (champ) {
      courant = champ
      brut[champ] = [brut[champ], m[2].trim()].filter(Boolean).join('\n')
    } else if (courant) {
      brut[courant] = [brut[courant], l].filter(Boolean).join('\n')
    } else libres.push(l)
  }
  // Cinq lignes sans étiquette, dans l'ordre convenu.
  if (!courant && libres.length === 5 && lireDate(libres[0], today, 'passe')) {
    ;[brut.date, brut.statut, brut.resume, brut.prochaineAction, brut.relance] = libres
  } else if (libres.length) {
    brut.resume = [...libres, brut.resume].filter(Boolean).join('\n')
  }
  const val = (k) => (VIDE.test(simplifier(brut[k])) ? '' : brut[k] || '')
  const date = lireDate(val('date'), today, 'passe')
  return {
    date,
    statut: lireStatut(val('statut')),
    resume: val('resume'),
    prochaineAction: val('prochaineAction'),
    relance: lireDate(val('relance'), date || today, 'futur'),
  }
}

// Ajoute une note d'appel validée au dossier (l'historique n'est jamais réécrit).
export function appliquerNote(client, note) {
  const entree = {
    id: note.id, type: 'appel', date: note.date, text: note.resume,
    statut: note.statut, prochaineAction: note.prochaineAction, relance: note.relance,
  }
  return {
    ...client,
    statut: note.statut || client.statut,
    prochaineAction: note.prochaineAction,
    prochainSuivi: note.relance,
    ...(note.statut === 'perdu' ? { raisonPerdu: note.raisonPerdu } : {}),
    notes: [entree, ...(client.notes || [])],
  }
}

/* ---------- Protection : NAS, comptes et cartes ---------- */
const MASQUE = '[numéro masqué]'
export function masquerNumeros(texte) {
  return String(texte)
    // cartes, et longues suites collées
    .replace(/(?<!\d)\d{4}([ -]?)\d{4}\1\d{4}\1\d{1,7}(?!\d)/g, MASQUE)
    .replace(/(?<!\d)3\d{3}[ -]\d{6}[ -]\d{5}(?!\d)/g, MASQUE)
    .replace(/(?<!\d)\d{12,}(?!\d)/g, MASQUE)
    // transit-institution-compte
    .replace(/(?<!\d)\d{5}[ -]\d{3}[ -]\d{5,12}(?!\d)/g, MASQUE)
    // NAS : 9 chiffres, sauf un montant en dollars
    .replace(/(?<![\d-])\d{3}([ .\u00a0-]?)\d{3}\1\d{3}(?![\d-])(?!\s*\$)/g, MASQUE)
    // numéro annoncé par le mot « compte », « transit », « folio »…
    .replace(
      /\b(comptes?|transit|folio|carte|account|acct|card|NAS|SIN)\b([^\d\n]{0,20})(\d[\d-]{4,}\d)(?!\s*\$)/gi,
      (m, mot, entre) => `${mot}${entre}${MASQUE}`,
    )
}

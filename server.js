import express from 'express'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as outlook from './outlook.js'
import * as calendrier from './calendrier.js'
import { getNews } from './news.js'
import * as netlify from './netlify.js'
import { readData, writeData, kvGet, fileSet, fileGet } from './storage.js'
import { setupAuth } from './auth.js'
import { assurerMigration } from './migration.js'
import {
  STAGE_MAP, ANCIENS_STATUTS, appliquerNote, detacherOutlook, estDate, etiquetteRappel, masquerNumeros, rappelsClient,
  documentsSuggeres, simplifier,
} from './src/parcours.js'
import { brouillonPreteur } from './src/notePreteur.js'
import { lireReglages, signature, validerReglages } from './src/reglages.js'
import { postToHtml } from './infolettre.js'
import { champsDuLead } from './leads.js'
import { MAX_PAR_JOUR, MAX_TEXTE, iaPrete, lireAppel, normaliser } from './appels.js'
import { estBloque, passerAgents, verifier } from './src/agents.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 4321

function newId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

// Un partenaire devient « gagné » dès qu'un client (deal) pointe vers lui.
function markPartnerWon(data, partnerId) {
  if (!partnerId) return
  const i = data.partners.findIndex((p) => p.id === partnerId)
  if (i !== -1 && data.partners[i].statut !== 'gagne') {
    data.partners[i] = { ...data.partners[i], statut: 'gagne', maj: new Date().toISOString() }
  }
}

/* ---------- App ---------- */
const app = express()
app.use(express.json({ limit: '12mb' })) // marge pour les factures (image/PDF) en base64

// Connexion sécurisée (active en ligne dès qu'un mot de passe est défini,
// transparente sur ton PC en local).
setupAuth(app)

// Aucune lecture/écriture avant la sauvegarde + conversion des fiches.
app.use('/api', async (req, res, next) => {
  try {
    await assurerMigration(req.path === '/state')
    next()
  } catch (e) {
    console.error('Préparation des données impossible :', e.message)
    res.status(503).json({ error: 'Données non accessibles : ' + e.message })
  }
})

/* ---- Une écriture à la fois ----
   Chaque enregistrement relit puis réécrit toutes les données : deux en même
   temps, et le second effacerait le premier. Ne jamais attendre Outlook ici. */
let fileDonnees = Promise.resolve()
const exclusif = (fn) => (fileDonnees = fileDonnees.catch(() => {}).then(fn))
async function modifier(fn) {
  return exclusif(async () => {
    const data = await readData()
    const r = await fn(data)
    await writeData(data)
    return r
  })
}
app.use(
  ['clients', 'partners', 'events', 'todos', 'finances', 'subscribers', 'reglages', 'agents', 'accord-firme', 'depot'].map((x) => '/api/' + x),
  (req, res, next) => {
    // Les relances parlent à Outlook : elles prennent le verrou elles-mêmes.
    if (req.method === 'GET' || /\/rappels\b/.test(req.path)) return next()
    exclusif(() => new Promise((fini) => {
      res.once('close', fini)
      next()
    }))
  },
)

/* ---- Sauvegardes ---- */
function envoyerJson(res, nom, texte) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${nom}"`)
  res.setHeader('Cache-Control', 'no-store')
  res.send(texte)
}
app.get('/api/sauvegarde', async (req, res) => {
  envoyerJson(res, `crm-sauvegarde-${aujourdhui()}.json`, JSON.stringify(await readData(), null, 2))
})
app.get('/api/sauvegarde/:cle', async (req, res) => {
  const data = await readData()
  // Seulement les clés inscrites : jamais les jetons Outlook du même stockage.
  const cle = (data.sauvegardes || []).find((k) => k === req.params.cle)
  const texte = cle && (await kvGet(cle))
  if (!texte) return res.status(404).json({ error: 'Introuvable' })
  envoyerJson(res, cle, texte)
})

app.get('/api/state', async (req, res) => {
  const data = await readData()
  data.posts = await readPosts()
  data.reglages = lireReglages(data)
  data.iaPrete = iaPrete()
  res.json(data)
})

/* ---- Réglages ---- */
app.put('/api/reglages', async (req, res) => {
  let reglages
  try {
    reglages = validerReglages(req.body)
  } catch (e) {
    return res.status(400).json({ error: e.message })
  }
  const data = await readData()
  data.reglages = reglages
  await writeData(data)
  res.json(reglages)
})

// Mode essai : une bannière rappelle « clients fictifs seulement » tant que
// l'accord de la firme n'est pas noté ici.
app.put('/api/accord-firme', async (req, res) => {
  if (typeof req.body?.accorde !== 'boolean') return res.status(400).json({ error: 'Réponse invalide.' })
  const data = await readData()
  data.accordFirme = req.body.accorde ? aujourdhui() : ''
  await writeData(data)
  res.json({ accordFirme: data.accordFirme })
})

/* ---- Clients ---- */
// Date du jour au Québec/Ontario, même si l'hébergeur est en temps universel.
function aujourdhui() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.MS_TIMEZONE || 'America/Toronto',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

const CLIENT_VIDE = {
  nom: '', courriel: '', telephone: '', langue: 'francais', province: '', ville: '',
  statut: 'nouveau', raisonPerdu: '', projet: '', echeancier: '',
  prixVise: '', miseDeFonds: '', miseProvenance: '',
  emprunteurs: [], dettes: '', source: '', source_partner_id: '',
  renouvellement: '', dateCloture: '', consentementNotes: '', consentementDate: '',
  consentementPartenaire: '', consentementPartenaireDate: '', consentementPartenairePour: '',
  meilleurMoment: '', consentementContact: '', consentementContactDate: '',
  dossierFinmo: '', prochaineAction: '', prochainSuivi: '',
  documents: [], conditions: [], notes: [], rappelsFaits: {}, calcul: {}, notePreteur: '',
}
// Champs gérés par le serveur : ignorés s'ils reviennent de l'interface.
const CLIENT_INTERNES = ['id', 'cree', 'maj', 'etapes', 'ancienStatut', 'outlookRappels']
const CALCUL = ['taux', 'amortissement', 'taxes', 'chauffage', 'condo', 'paiements', 'soldes']
const EMPRUNTEUR = ['nom', 'typeEmploi', 'revenu']
const refus = (message) => Object.assign(new Error(message), { status: 400 })

// Masque NAS / comptes / cartes dans tous les textes, à toute profondeur.
// Exclus : ce qui est légitimement une suite de chiffres (téléphone, dossier…).
const SANS_MASQUE = new Set(['telephone', 'courriel', 'dossierFinmo', 'source_partner_id', 'id'])
function nettoyer(v, cle) {
  if (typeof v === 'string') return SANS_MASQUE.has(cle) ? v : masquerNumeros(v)
  if (Array.isArray(v)) return v.map((x) => nettoyer(x))
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, nettoyer(x, k)]))
  }
  return v
}

// Valide ce qui entre. Liste fermée : un champ « NAS » ou « compte » est refusé.
function lirePatch(body, existant = {}) {
  const patch = {}
  for (const [k, v] of Object.entries(body || {})) {
    if (CLIENT_INTERNES.includes(k)) continue
    if (!(k in CLIENT_VIDE)) {
      if (k in existant && !/^(nas|sin)$|compte|account/i.test(k)) continue // vieux champ, laissé tel quel
      throw refus(`Champ non permis : ${k}`)
    }
    if (Array.isArray(CLIENT_VIDE[k]) && !Array.isArray(v)) throw refus(`Format invalide : ${k}`)
    patch[k] = nettoyer(v, k)
  }
  if (patch.calcul !== undefined) {
    patch.calcul = Object.fromEntries(CALCUL.map((k) => [k, String(patch.calcul?.[k] ?? '')]))
    if (Object.values(patch.calcul).some((v) => !/^(\d{1,8}(\.\d{0,3})?)?$/.test(v))) throw refus('Calculs : chiffres seulement.')
  }
  if (patch.notePreteur !== undefined) patch.notePreteur = String(patch.notePreteur ?? '').slice(0, 10000)
  if (patch.emprunteurs) {
    if (patch.emprunteurs.length > 2) throw refus('Deux emprunteurs au maximum.')
    patch.emprunteurs = patch.emprunteurs.map((e) =>
      Object.fromEntries(EMPRUNTEUR.map((k) => [k, e?.[k] ?? ''])),
    )
  }
  if (patch.statut !== undefined) {
    patch.statut = ANCIENS_STATUTS[patch.statut] || patch.statut
    if (!STAGE_MAP[patch.statut]) throw refus(`Étape inconnue : ${patch.statut}`)
  }
  return patch
}

// Applique le patch, note la date d'entrée dans l'étape, exige la raison d'une perte.
function finaliserClient(avant, patch) {
  const c = { ...avant, ...patch }
  if (c.statut === 'perdu' && !String(c.raisonPerdu || '').trim()) {
    throw refus('Indique la raison de la perte.')
  }
  if (c.statut !== avant.statut || !avant.etapes) {
    c.etapes = { ...avant.etapes, [c.statut]: aujourdhui() }
    // Un dossier perdu puis repris ne garde pas son ancienne raison.
    if (avant.statut === 'perdu' && c.statut !== 'perdu') c.raisonPerdu = ''
    if (c.statut === 'client_a_vie' && !c.dateCloture) c.dateCloture = aujourdhui()
  }
  c.maj = new Date().toISOString()
  return c
}

const routeClient = (fn) => async (req, res) => {
  try {
    await fn(req, res)
  } catch (e) {
    if (!e.status) console.error(e)
    res.status(e.status || 500).json({ error: e.message })
  }
}

app.post('/api/clients', routeClient(async (req, res) => {
  const patch = lirePatch(req.body)
  const data = await readData()
  const base = { id: newId('cl_'), ...CLIENT_VIDE, cree: new Date().toISOString() }
  const client = finaliserClient(base, patch)
  data.clients.unshift(client)
  markPartnerWon(data, client.source_partner_id)
  await writeData(data)
  res.status(201).json(client)
}))

app.patch('/api/clients/:id', routeClient(async (req, res) => {
  const data = await readData()
  const i = data.clients.findIndex((c) => c.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  data.clients[i] = finaliserClient(data.clients[i], lirePatch(req.body, data.clients[i]))
  retirerPerimes(data, i)
  markPartnerWon(data, data.clients[i].source_partner_id)
  await writeData(data)
  res.json(data.clients[i])
  viderRetraits()
}))

// Note d'appel validée : s'ajoute à l'historique et met le dossier à jour.
app.post('/api/clients/:id/notes', routeClient(async (req, res) => {
  const n = nettoyer(req.body || {})
  if (!estDate(n.date)) throw refus('Date de l’appel manquante ou invalide.')
  if (n.relance && !estDate(n.relance)) throw refus('Date de relance invalide.')
  if (!STAGE_MAP[n.statut]) throw refus('Choisis le statut.')
  if (!String(n.resume || '').trim()) throw refus('Le résumé est vide.')
  const data = await readData()
  const i = data.clients.findIndex((c) => c.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  const avant = data.clients[i]
  data.clients[i] = finaliserClient(avant, appliquerNote(avant, {
    id: newId('no_'), date: n.date, statut: n.statut, resume: String(n.resume).trim(),
    prochaineAction: String(n.prochaineAction || ''), relance: n.relance || '',
    raisonPerdu: n.raisonPerdu || avant.raisonPerdu,
  }))
  retirerPerimes(data, i)
  await writeData(data)
  res.status(201).json(data.clients[i])
  viderRetraits()
}))

/* ---- Agents ----
   Ils préparent, une personne décide. Aucune de ces routes n'envoie quoi que
   ce soit, et la conformité est revérifiée ici au moment d'approuver. */
app.post('/api/agents/preparer', async (req, res) => {
  const data = await readData()
  const r = passerAgents({ ...data, reglages: lireReglages(data) }, aujourdhui(), () => newId('br_'))
  if (r.change) {
    data.brouillons = r.liste
    await writeData(data)
  }
  res.json({ brouillons: r.liste, ajoutes: r.ajoutes })
})
app.patch('/api/agents/brouillons/:id', routeClient(async (req, res) => {
  const data = await readData()
  const b = (data.brouillons || []).find((x) => x.id === req.params.id)
  if (!b) return res.status(404).json({ error: 'Ce brouillon n’existe plus.' })
  const { sujet, texte, statut } = req.body || {}
  for (const v of [sujet, texte]) {
    if (v !== undefined && (typeof v !== 'string' || v.length > 10000)) throw refus('Texte invalide.')
  }
  const nouveau = nettoyer({ sujet: sujet ?? b.sujet, texte: texte ?? b.texte })
  if (nouveau.sujet !== b.sujet || nouveau.texte !== b.texte) {
    // Un texte changé après l'approbation doit être approuvé de nouveau.
    Object.assign(b, nouveau, { modifie: true, statut: 'a_approuver', decideLe: '' })
  }
  if (statut !== undefined) {
    if (!['a_approuver', 'approuve', 'refuse', 'utilise'].includes(statut)) throw refus('Décision inconnue.')
    if (statut === 'utilise' && b.statut !== 'approuve') throw refus('Approuve ce brouillon d’abord.')
    if (statut === 'approuve') {
      const client = data.clients.find((c) => c.id === b.clientId)
      const partenaire = data.partners.find((p) => p.id === b.partnerId)
      const constats = verifier(b, { client, partenaire, reglages: lireReglages(data) })
      if (estBloque(constats)) throw refus(constats.find((x) => x.niveau === 'bloque').texte)
    }
    Object.assign(b, { statut, decideLe: statut === 'a_approuver' ? '' : aujourdhui(), refait: false })
  }
  await writeData(data)
  res.json(b)
}))

/* ---- Agent Appels ----
   « lire » appelle Claude et n'enregistre rien (hors du verrou : c'est lent).
   Limite par jour, pour qu'une erreur ne coûte jamais cher. */
app.post('/api/appels/lire', routeClient(async (req, res) => {
  const texte = typeof req.body?.texte === 'string' ? req.body.texte.trim() : ''
  if (!iaPrete()) throw refus('La clé API Claude n’est pas encore ajoutée.')
  if (req.body?.confirme !== true) throw refus('Coche la case de confirmation d’abord.')
  if (texte.length < 40) throw refus('Colle un peu plus de notes.')
  if (texte.length > MAX_TEXTE) throw refus('Ces notes sont trop longues.')
  const today = aujourdhui()
  const { aPermis } = await modifier((data) => {
    const n = data.lecturesIA?.jour === today ? data.lecturesIA.n : 0
    if (n >= MAX_PAR_JOUR) throw refus(`Limite de ${MAX_PAR_JOUR} lectures par jour atteinte.`)
    data.lecturesIA = { jour: today, n: n + 1 }
    return lireReglages(data)
  })
  res.json(await lireAppel(texte, { today, aPermis }))
}))

// Claude Code dépose ici une fiche déjà lue. Elle attend ta vérification :
// aucun client n'est créé ni modifié, et la réponse ne révèle rien du CRM.
const MAX_PROPOSITIONS = 20
app.post('/api/depot/appels', routeClient(async (req, res) => {
  const p = normaliser(req.body || {}, aujourdhui())
  if (!p.fiche.nom || !p.note.resume) throw refus('Il faut au moins un nom et un résumé.')
  const data = await readData()
  const liste = data.propositions || []
  if (liste.length >= MAX_PROPOSITIONS) throw refus('Trop de fiches attendent déjà une vérification.')
  data.propositions = [...liste, { id: newId('pr_'), recu: aujourdhui(), ...p }]
  await writeData(data)
  res.status(201).json({ ok: true })
}))
app.delete('/api/agents/propositions/:id', routeClient(async (req, res) => {
  const data = await readData()
  data.propositions = (data.propositions || []).filter((p) => p.id !== req.params.id)
  await writeData(data)
  res.json({ propositions: data.propositions })
}))

// Fiche vérifiée par la personne : client + note + courriel de suivi, en une seule écriture.
app.post('/api/agents/appels', routeClient(async (req, res) => {
  const { clientId, fiche, note, suivi, propositionId, ajouterDocuments, ecrireNote } = req.body || {}
  const n = nettoyer(note || {})
  if (!estDate(n.date)) throw refus('Date de l’appel manquante ou invalide.')
  if (n.relance && !estDate(n.relance)) throw refus('Date de relance invalide.')
  if (!STAGE_MAP[n.statut] || n.statut === 'perdu') throw refus('Choisis l’étape.')
  if (!String(n.resume || '').trim()) throw refus('La note est vide.')

  const data = await readData()
  const i = clientId ? data.clients.findIndex((c) => c.id === clientId) : -1
  if (clientId && i === -1) throw refus('Ce client n’existe plus.')
  // Déjà enregistrée (double clic, autre onglet) : pas de doublon.
  if (propositionId && !(data.propositions || []).some((p) => p.id === propositionId)) throw refus('Cette fiche a déjà été traitée. Recharge la page.')
  const avant = i === -1 ? { id: newId('cl_'), ...CLIENT_VIDE, cree: new Date().toISOString() } : data.clients[i]

  // Un champ vide ne remplace jamais ce qui est déjà dans la fiche.
  const patch = Object.fromEntries(Object.entries(lirePatch(fiche)).filter(([, v]) => v !== '' && v !== null))
  if (patch.emprunteurs) {
    const anciens = avant.emprunteurs || []
    patch.emprunteurs = Array.from({ length: Math.max(anciens.length, patch.emprunteurs.length) }, (_, k) =>
      Object.fromEntries(EMPRUNTEUR.map((x) => [x, patch.emprunteurs[k]?.[x] || anciens[k]?.[x] || ''])))
  }
  if (patch.calcul) {
    patch.calcul = Object.fromEntries(CALCUL.map((k) => [k, patch.calcul[k] || avant.calcul?.[k] || '']))
  }
  // Ajoute les conditions nouvelles ; celles déjà suivies ne bougent pas.
  const conditions = avant.conditions || []
  patch.conditions = [...conditions, ...(patch.conditions || [])
    .map((x) => ({ id: newId('co_'), nom: String(x?.nom || '').trim(), date: estDate(x?.date) ? x.date : '', remplie: false, ajouteeLe: aujourdhui() }))
    .filter((x) => x.nom && !conditions.some((y) => simplifier(y.nom || '') === simplifier(x.nom)))]
  delete patch.documents
  if (!String(patch.nom || avant.nom || '').trim()) throw refus('Le nom est vide.')
  const noteId = newId('no_')
  const client = finaliserClient(avant, appliquerNote({ ...avant, ...patch }, {
    id: noteId, date: n.date, statut: n.statut, resume: String(n.resume).trim(),
    prochaineAction: String(n.prochaineAction || ''), relance: n.relance || '',
  }))
  if (ajouterDocuments === true) {
    const docs = client.documents || []
    client.documents = [...docs, ...documentsSuggeres(client).filter((x) => !docs.some((y) => y.nom === x))
      .map((nom) => ({ id: newId('do_'), nom, demande: false, recu: false, verifie: false }))]
  }
  // Une note déjà écrite n'est jamais remplacée.
  if (ecrireNote === true && !client.notePreteur) client.notePreteur = brouillonPreteur(client, aujourdhui())
  if (i === -1) data.clients.unshift(client)
  else {
    data.clients[i] = client
    retirerPerimes(data, i)
  }

  if (patch.source_partner_id) markPartnerWon(data, client.source_partner_id)

  const s = nettoyer({ sujet: String(suivi?.sujet || ''), texte: String(suivi?.texte || '').trim() })
  if (s.texte) {
    const cle = `appels|${noteId}`
    data.brouillons = [{
      id: newId('br_'), agent: 'appels', cle, origine: cle, type: 'courriel', clientId: client.id,
      sujet: s.sujet.slice(0, 300), texte: `${s.texte.slice(0, 9000)}\n${signature(lireReglages(data), client.langue === 'anglais' ? 'en' : 'fr')}`,
      modifie: false, statut: 'a_approuver', cree: aujourdhui(), decideLe: '',
    }, ...(data.brouillons || [])]
  }
  if (propositionId) data.propositions = data.propositions.filter((p) => p.id !== propositionId)
  await writeData(data)
  res.status(201).json({ client: data.clients.find((c) => c.id === client.id), brouillons: data.brouillons || [], propositions: data.propositions || [] })
  viderRetraits()
}))

/* ---- Relances dans Outlook ----
   Une seule opération à la fois (double clic, deux onglets). Les appels à
   Microsoft sont lents : on relit toujours les données avant d'écrire. */
let fileOutlook = Promise.resolve()
const aLaFile = (fn) => (fileOutlook = fileOutlook.catch(() => {}).then(fn))

// Met de côté les événements à supprimer ; ils y restent tant qu'Outlook n'a
// pas confirmé, donc rien n'est oublié si la connexion est coupée.
function retirerPerimes(data, i, toutes = false) {
  const { client, retraits } = detacherOutlook(data.clients[i], aujourdhui(), toutes)
  data.clients[i] = client
  if (retraits.length) data.outlookARetirer = [...(data.outlookARetirer || []), ...retraits]
  return retraits.length
}

// Renvoie le nombre d'événements qui attendent encore d'être retirés.
function viderRetraits() {
  return aLaFile(async () => {
    const attente = (await readData()).outlookARetirer || []
    if (!attente.length) return 0
    const faits = new Set()
    for (const x of attente) {
      try {
        await outlook.retirerRappel(x)
        faits.add(JSON.stringify(x))
      } catch (e) {
        console.error('Retrait Outlook remis à plus tard :', e.message)
        if (!e.status) break // déconnecté ou injoignable : inutile d'insister
      }
    }
    if (!faits.size) return attente.length
    return modifier((data) => {
      data.outlookARetirer = (data.outlookARetirer || []).filter((x) => !faits.has(JSON.stringify(x)))
      return data.outlookARetirer.length
    })
  }).catch((e) => {
    console.error('Retraits Outlook :', e.message)
    return 1
  })
}

// Jamais 401 ici : l'interface y verrait une session du CRM expirée.
function erreurOutlook(e) {
  if (e.name === 'Error' && e.status && !/^Graph /.test(e.message)) return e // nos propres refus
  const aRelier = ['NOCONFIG', 'NOAUTH'].includes(e.code) || e.name === 'InteractionRequiredAuthError' || e.status === 401
  if (!aRelier) console.error('Outlook :', e.message)
  return Object.assign(
    new Error(aRelier ? 'Outlook n’est pas relié. Va dans Agenda pour te connecter.' : 'Outlook ne répond pas. Réessaie dans un instant.'),
    { status: aRelier ? 409 : 502 },
  )
}

app.post('/api/clients/:id/rappels/outlook', routeClient(async (req, res) => {
  const cle = req.body?.cle
  const etiquette = etiquetteRappel(req.params.id, cle)
  // Le client et sa relance, si elle est encore à faire.
  const lire = (data) => {
    const i = data.clients.findIndex((c) => c.id === req.params.id)
    if (i === -1) throw Object.assign(new Error('Introuvable'), { status: 404 })
    const rappel = rappelsClient(data.clients[i], aujourdhui()).find((r) => r.cle === cle)
    if (!rappel) throw refus('Cette relance n’est plus à faire.')
    return { i, rappel }
  }
  const noter = (id) => modifier((data) => {
    const { i } = lire(data)
    const c = data.clients[i]
    // Relance réactivée : un ancien retrait en attente ne doit pas l'effacer.
    data.outlookARetirer = (data.outlookARetirer || []).filter((x) => x.etiquette !== etiquette)
    data.clients[i] = { ...c, outlookRappels: { ...c.outlookRappels, [cle]: { id } } }
    return data.clients[i]
  })
  const resultat = await aLaFile(async () => {
    const data = await readData()
    const { i, rappel } = lire(data)
    try {
      const existant = await outlook.trouverRappel(data.clients[i].outlookRappels?.[cle]?.id, etiquette)
      let id = existant
      if (!id) {
        // Noté AVANT la création : si la réponse se perd, « Fait » saura
        // quand même qu'il y a peut-être un événement à retirer.
        await noter('')
        const jour = aujourdhui()
        id = await outlook.creerRappel({
          titre: `Relance : ${rappel.nom} — ${rappel.titre}`,
          date: rappel.date < jour ? jour : rappel.date, // en retard = aujourd'hui
          etiquette,
        })
      }
      try {
        return { client: await noter(id), deja: !!existant }
      } catch (e) {
        // Marquée faite (ou client supprimé) pendant l'envoi : on la retire.
        await modifier((d) => {
          d.outlookARetirer = [...(d.outlookARetirer || []), { id, etiquette }]
        })
        viderRetraits()
        throw e
      }
    } catch (e) {
      throw erreurOutlook(e)
    }
  })
  res.json(resultat)
  viderRetraits()
}))

// « Fait » : écrit une seule clé, puis retire l'événement d'Outlook s'il existe.
app.post('/api/clients/:id/rappels', routeClient(async (req, res) => {
  const cle = req.body?.cle
  if (typeof cle !== 'string' || !/^[\w:-]{3,80}$/.test(cle)) throw refus('Relance invalide.')
  const { client, retraits } = await modifier((data) => {
    const i = data.clients.findIndex((c) => c.id === req.params.id)
    if (i === -1) throw Object.assign(new Error('Introuvable'), { status: 404 })
    const c = data.clients[i]
    data.clients[i] = { ...c, rappelsFaits: { ...c.rappelsFaits, [cle]: aujourdhui() } }
    const n = retirerPerimes(data, i)
    return { client: data.clients[i], retraits: n }
  })
  // « Fait » est déjà enregistré : si Outlook tarde, on n'attend pas après lui.
  const enAttente = retraits > 0 &&
    (await Promise.race([viderRetraits(), new Promise((r) => setTimeout(r, 6000, 1))])) > 0
  res.json({ client, outlook: !retraits ? '' : enAttente ? 'en_attente' : 'retire' })
}))

app.delete('/api/clients/:id', async (req, res) => {
  const data = await readData()
  const i = data.clients.findIndex((c) => c.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  retirerPerimes(data, i, true)
  data.clients.splice(i, 1)
  await writeData(data)
  res.json({ ok: true })
  viderRetraits()
})

/* ---- Partenaires ---- */
app.post('/api/partners', async (req, res) => {
  const data = await readData()
  const now = new Date().toISOString()
  const partner = {
    id: newId('pa_'),
    nom: '', industrie: 'autre', langue: 'bilingue', telephone: '', site_web: '', notes: '',
    statut: 'a_contacter', date_relance: '',
    ...req.body,
    cree: now, maj: now,
  }
  data.partners.unshift(partner)
  await writeData(data)
  res.status(201).json(partner)
})

app.patch('/api/partners/:id', async (req, res) => {
  const data = await readData()
  const i = data.partners.findIndex((p) => p.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  data.partners[i] = {
    ...data.partners[i], ...req.body,
    id: data.partners[i].id, cree: data.partners[i].cree,
    maj: new Date().toISOString(),
  }
  await writeData(data)
  res.json(data.partners[i])
})

app.delete('/api/partners/:id', async (req, res) => {
  const data = await readData()
  const before = data.partners.length
  data.partners = data.partners.filter((p) => p.id !== req.params.id)
  if (data.partners.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writeData(data)
  res.json({ ok: true })
})

/* ---- Rencontres (agenda) ---- */
app.post('/api/events', async (req, res) => {
  const data = await readData()
  const now = new Date().toISOString()
  const event = {
    id: newId('ev_'),
    titre: '', type: '', date: '', heureDebut: '', heureFin: '',
    clientId: '', lieu: '', notes: '',
    ...req.body,
    cree: now, maj: now,
  }
  data.events.unshift(event)
  await writeData(data)
  res.status(201).json(event)
})

app.patch('/api/events/:id', async (req, res) => {
  const data = await readData()
  const i = data.events.findIndex((e) => e.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  data.events[i] = {
    ...data.events[i], ...req.body,
    id: data.events[i].id, cree: data.events[i].cree,
    maj: new Date().toISOString(),
  }
  await writeData(data)
  res.json(data.events[i])
})

app.delete('/api/events/:id', async (req, res) => {
  const data = await readData()
  const before = data.events.length
  data.events = data.events.filter((e) => e.id !== req.params.id)
  if (data.events.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writeData(data)
  res.json({ ok: true })
})

/* ---- Tâches (to-do) ---- */
app.post('/api/todos', async (req, res) => {
  const data = await readData()
  const now = new Date().toISOString()
  const todo = { id: newId('td_'), text: '', done: false, due: '', ...req.body, cree: now, maj: now }
  data.todos.unshift(todo)
  await writeData(data)
  res.status(201).json(todo)
})
app.patch('/api/todos/:id', async (req, res) => {
  const data = await readData()
  const i = data.todos.findIndex((t) => t.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  data.todos[i] = { ...data.todos[i], ...req.body, id: data.todos[i].id, cree: data.todos[i].cree, maj: new Date().toISOString() }
  await writeData(data)
  res.json(data.todos[i])
})
app.delete('/api/todos/:id', async (req, res) => {
  const data = await readData()
  const before = data.todos.length
  data.todos = data.todos.filter((t) => t.id !== req.params.id)
  if (data.todos.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writeData(data)
  res.json({ ok: true })
})

/* ---- Finances (revenus / dépenses) ---- */
app.post('/api/finances', async (req, res) => {
  const data = await readData()
  const now = new Date().toISOString()
  const tx = {
    id: newId('fi_'),
    date: '', type: 'revenu', categorie: '', description: '', montant: 0,
    ...req.body,
    montant: Number(req.body?.montant) || 0,
    cree: now, maj: now,
  }
  data.finances.unshift(tx)
  await writeData(data)
  res.status(201).json(tx)
})
app.patch('/api/finances/:id', async (req, res) => {
  const data = await readData()
  const i = data.finances.findIndex((t) => t.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  const patch = { ...req.body }
  if (patch.montant !== undefined) patch.montant = Number(patch.montant) || 0
  data.finances[i] = { ...data.finances[i], ...patch, id: data.finances[i].id, cree: data.finances[i].cree, maj: new Date().toISOString() }
  await writeData(data)
  res.json(data.finances[i])
})
app.delete('/api/finances/:id', async (req, res) => {
  const data = await readData()
  const before = data.finances.length
  data.finances = data.finances.filter((t) => t.id !== req.params.id)
  if (data.finances.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writeData(data)
  res.json({ ok: true })
})

/* ---- Fichiers joints (factures : image / PDF) ---- */
app.post('/api/files', async (req, res) => {
  const { name, type, data } = req.body || {}
  if (!data || !type) return res.status(400).json({ error: 'Fichier manquant.' })
  if (!/^image\/|^application\/pdf$/.test(type)) {
    return res.status(400).json({ error: 'Type non supporté : image ou PDF seulement.' })
  }
  const id = newId('fl_')
  await fileSet(id, { name: String(name || 'facture').slice(0, 200), type, data })
  res.status(201).json({ id, name: name || 'facture', type })
})

app.get('/api/files/:id', async (req, res) => {
  const rec = await fileGet(req.params.id)
  if (!rec || !rec.data) return res.status(404).send('Introuvable')
  res.setHeader('Content-Type', rec.type || 'application/octet-stream')
  const safe = String(rec.name || 'facture').replace(/[^\w.\- ]+/g, '_')
  res.setHeader('Content-Disposition', `inline; filename="${safe}"`)
  res.send(Buffer.from(rec.data, 'base64'))
})

/* ---- Journal / blog (écrit dans le contenu du SITE web) ---- */
// Les billets vivent dans le site pour s'y afficher au prochain déploiement.
const POSTS_FILE = path.join(__dirname, '..', 'hypotheque-site', 'src', 'data', 'posts.json')
async function readPosts() {
  try {
    const arr = JSON.parse(await fs.readFile(POSTS_FILE, 'utf8'))
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}
async function writePosts(posts) {
  await fs.mkdir(path.dirname(POSTS_FILE), { recursive: true })
  const tmp = POSTS_FILE + '.tmp'
  await fs.writeFile(tmp, JSON.stringify(posts, null, 2), 'utf8')
  await fs.rename(tmp, POSTS_FILE)
}

app.get('/api/posts', async (req, res) => {
  res.json(await readPosts())
})
app.post('/api/posts', async (req, res) => {
  const posts = await readPosts()
  const now = new Date().toISOString()
  const post = {
    id: newId('po_'),
    titre: '', date: now.slice(0, 10), extrait: '', contenu: '', publie: false,
    ...req.body,
    cree: now, maj: now,
  }
  posts.unshift(post)
  await writePosts(posts)
  res.status(201).json(post)
})
app.patch('/api/posts/:id', async (req, res) => {
  const posts = await readPosts()
  const i = posts.findIndex((p) => p.id === req.params.id)
  if (i === -1) return res.status(404).json({ error: 'Introuvable' })
  posts[i] = { ...posts[i], ...req.body, id: posts[i].id, cree: posts[i].cree, maj: new Date().toISOString() }
  await writePosts(posts)
  res.json(posts[i])
})
app.delete('/api/posts/:id', async (req, res) => {
  const posts = await readPosts()
  const before = posts.length
  const next = posts.filter((p) => p.id !== req.params.id)
  if (next.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writePosts(next)
  res.json({ ok: true })
})

/* ---- Infolettre : abonnés + envoi d'un billet ---- */
app.delete('/api/subscribers/:email', async (req, res) => {
  const data = await readData()
  const email = decodeURIComponent(req.params.email).toLowerCase()
  const before = data.subscribers.length
  data.subscribers = data.subscribers.filter((s) => s.email !== email)
  if (data.subscribers.length === before) return res.status(404).json({ error: 'Introuvable' })
  await writeData(data)
  res.json({ ok: true })
})

app.post('/api/newsletter/send', async (req, res) => {
  try {
    const posts = await readPosts()
    const i = posts.findIndex((p) => p.id === req.body?.postId)
    if (i === -1) return res.status(404).json({ error: 'Billet introuvable' })
    const testEmail = (req.body?.testEmail || '').trim()
    const html = postToHtml(posts[i], lireReglages(await readData()))

    // Envoi de test vers une seule adresse (ne marque pas le billet comme envoyé)
    if (testEmail) {
      try {
        await outlook.sendMail({ subject: `[TEST] ${posts[i].titre}`, html, to: [testEmail] })
      } catch (e) {
        return res.json({ needsAuth: true, error: e.message })
      }
      return res.json({ sent: 1, test: true, to: testEmail })
    }

    const data = await readData()
    const emails = data.subscribers.map((s) => s.email).filter(Boolean)
    if (emails.length === 0) return res.json({ noSubscribers: true })
    try {
      await outlook.sendMail({ subject: posts[i].titre, html, bcc: emails })
    } catch (e) {
      return res.json({ needsAuth: true, error: e.message })
    }
    posts[i] = { ...posts[i], emailedAt: new Date().toISOString(), maj: new Date().toISOString() }
    await writePosts(posts)
    res.json({ sent: emails.length, post: posts[i] })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

/* ---- Connexion Outlook (Microsoft) ---- */
app.get('/api/outlook/status', async (req, res) => {
  try {
    res.json(await outlook.getStatus())
  } catch {
    res.json({ configured: false, connected: false })
  }
})

app.get('/auth/login', async (req, res) => {
  try {
    const url = await outlook.buildAuthUrl()
    if (!url) return res.status(400).send('Client ID Microsoft manquant dans data/config.json.')
    res.redirect(url)
  } catch (e) {
    res.status(500).send('Erreur de connexion : ' + e.message)
  }
})

app.get('/auth/callback', async (req, res) => {
  try {
    await outlook.handleCallback(req.query.code, req.query.state)
    res.redirect('/?outlook=connected')
  } catch (e) {
    res.status(500).send('Échec de la connexion Outlook : ' + e.message)
  }
})

app.get('/auth/logout', async (req, res) => {
  await outlook.logout()
  res.redirect('/')
})

// Événements du calendrier Outlook
app.get('/api/outlook/events', async (req, res) => {
  try {
    res.json(await outlook.listEvents(req.query.start, req.query.end))
  } catch (e) {
    res.status(e.code === 'NOAUTH' ? 401 : 500).json({ error: e.message })
  }
})
app.post('/api/outlook/events', async (req, res) => {
  try {
    res.status(201).json(await outlook.createEvent(req.body))
  } catch (e) {
    res.status(e.code === 'NOAUTH' ? 401 : 500).json({ error: e.message })
  }
})
app.patch('/api/outlook/events/:id', async (req, res) => {
  try {
    res.json(await outlook.updateEvent(req.params.id, req.body))
  } catch (e) {
    res.status(e.code === 'NOAUTH' ? 401 : 500).json({ error: e.message })
  }
})
app.delete('/api/outlook/events/:id', async (req, res) => {
  try {
    await outlook.deleteEvent(req.params.id)
    res.json({ ok: true })
  } catch (e) {
    res.status(e.code === 'NOAUTH' ? 401 : 500).json({ error: e.message })
  }
})

/* ---- Calendrier Outlook par lien privé (lecture seule) ---- */
app.get('/api/calendrier', async (req, res) => res.json(await calendrier.etat()))
app.put('/api/calendrier', routeClient(async (req, res) => {
  res.json(await calendrier.relier(req.body?.lien))
}))
app.delete('/api/calendrier', async (req, res) => {
  await calendrier.delier()
  res.json(await calendrier.etat())
})
app.get('/api/calendrier/rencontres', routeClient(async (req, res) => {
  const { debut, fin, forcer } = req.query
  if (!estDate(debut) || !estDate(fin)) throw refus('Dates invalides.')
  res.json(await calendrier.rencontres(debut, fin, process.env.MS_TIMEZONE || 'America/Toronto', forcer === '1'))
}))

/* ---- Import automatique des leads (courriels du formulaire → fiches) ---- */
function leadToClient(L, now, recuLe) {
  return {
    id: newId('cl_'), ...CLIENT_VIDE,
    ...nettoyer(champsDuLead(L, recuLe, process.env.MS_TIMEZONE)),
    etapes: { nouveau: aujourdhui() },
    notes: L.message ? [{ date: aujourdhui(), text: 'Message du formulaire : ' + masquerNumeros(L.message) }] : [],
    cree: now, maj: now,
  }
}

/* ---- Analyse des commandes vocales (courriels « CRM: … ») ---- */
const WEEKDAYS = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 }
const MONTHS = {
  janvier: 0, 'février': 1, fevrier: 1, mars: 2, avril: 3, mai: 4, juin: 5,
  juillet: 6, 'août': 7, aout: 7, septembre: 8, octobre: 9, novembre: 10,
  'décembre': 11, decembre: 11,
}
const pad2 = (n) => String(n).padStart(2, '0')
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

// Devine une date (AAAA-MM-JJ) et une heure (HH:MM) à partir d'un texte français.
function parseWhen(text) {
  const t = (text || '').toLowerCase()
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  let date = null

  if (/\baujourd'?hui\b/.test(t)) date = new Date(today)
  else if (/\bapr[eè]s[-\s]?demain\b/.test(t)) {
    date = new Date(today)
    date.setDate(date.getDate() + 2)
  } else if (/\bdemain\b/.test(t)) {
    date = new Date(today)
    date.setDate(date.getDate() + 1)
  } else {
    for (const [name, wd] of Object.entries(WEEKDAYS)) {
      if (new RegExp(`\\b${name}\\b`, 'i').test(t)) {
        const d = new Date(today)
        let diff = (wd - d.getDay() + 7) % 7
        if (diff === 0) diff = 7 // prochaine occurrence
        d.setDate(d.getDate() + diff)
        date = d
        break
      }
    }
    if (!date) {
      const md = t.match(
        /\b(\d{1,2})\s+(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)\b/i,
      )
      if (md) {
        const day = parseInt(md[1], 10)
        const mon = MONTHS[md[2].toLowerCase()]
        let d = new Date(today.getFullYear(), mon, day)
        if (d < today) d = new Date(today.getFullYear() + 1, mon, day)
        date = d
      }
    }
  }

  let heure = null
  const hm = t.match(/\b(\d{1,2})\s*[h:]\s*(\d{2})?/i)
  if (hm) {
    const h = parseInt(hm[1], 10)
    const mi = hm[2] ? parseInt(hm[2], 10) : 0
    if (h >= 0 && h < 24 && mi < 60) heure = `${pad2(h)}:${pad2(mi)}`
  }

  return { date: date ? isoOf(date) : null, heure }
}

// Route une commande vocale vers une tâche ou un événement d'agenda.
function parseCommand(command) {
  let text = (command || '').trim()
  const eventKw = /^(agenda|rdv|rendez[-\s]?vous|rencontre|appel|r[ée]union|meeting)\b[\s:,-]*/i
  const todoKw = /^(t[aâ]che|todo|to-?do|[àa]\s*faire|rappelle?|rappel)\b[\s:,-]*/i

  let kind = null
  if (eventKw.test(text)) {
    kind = 'event'
    text = text.replace(eventKw, '').trim()
  } else if (todoKw.test(text)) {
    kind = 'todo'
    text = text.replace(todoKw, '').trim()
  }
  if (!kind) {
    const w = parseWhen(text)
    kind = w.date || w.heure ? 'event' : 'todo'
  }

  if (kind === 'event') {
    const w = parseWhen(text)
    return {
      kind,
      title: text || 'Rendez-vous',
      date: w.date || isoOf(new Date()),
      heureDebut: w.heure || '09:00',
    }
  }
  return { kind, title: text || command }
}

app.post('/api/leads/scan', async (req, res) => {
  try {
    viderRetraits() // relances faites pendant qu'Outlook était injoignable
    const data = await readData()

    // Première fois : ligne de départ = il y a 24 h. On ne risque pas d'importer
    // du vieux (seuls les courriels du nouveau formulaire ont le bloc LEADv1),
    // mais un lead récent (ou un test) rentre tout de suite.
    if (!data.leadWatermark) {
      data.leadWatermark = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    }
    const depuis = data.leadWatermark

    let leads
    try {
      leads = await outlook.fetchLeads(depuis)
    } catch (e) {
      return res.json({ created: 0, needsAuth: true, error: e.message })
    }
    // Commandes vocales, inscriptions, désabonnements : facultatifs.
    const [commands, signups, unsubs] = await Promise.all(
      [outlook.fetchCommands, outlook.fetchSubscriberSignups, outlook.fetchUnsubscribes].map((f) => f(depuis).catch(() => [])),
    )
    let olConnected = false
    if (commands.length) olConnected = await outlook.getStatus().then((x) => x.connected, () => false)

    // Lire les courriels prend du temps : on relit les données maintenant, pour
    // ne pas écraser une fiche enregistrée entre-temps.
    const resultat = await modifier(async (data) => {
      data.leadWatermark ||= depuis

      const now = new Date().toISOString()
      const newClients = []
      let maxTs = data.leadWatermark
      for (const item of leads) {
        if ((item.receivedDateTime || '') > maxTs) maxTs = item.receivedDateTime
        if (data.processedLeadEmails.includes(item.id)) continue
        const client = leadToClient(item.lead || {}, now, item.receivedDateTime)
        data.clients.unshift(client)
        newClients.push(client)
        data.processedLeadEmails.push(item.id)
      }

      // Commandes vocales (courriels « CRM: … » envoyés par le raccourci Siri)
      const voiceTodos = []
      const voiceEvents = []
      for (const item of commands) {
        if ((item.receivedDateTime || '') > maxTs) maxTs = item.receivedDateTime
        if (data.processedLeadEmails.includes(item.id)) continue
        const parsed = parseCommand(item.command)
        if (parsed.kind === 'todo') {
          const todo = { id: newId('td_'), text: parsed.title, done: false, due: '', source: 'voix', cree: now, maj: now }
          data.todos.unshift(todo)
          voiceTodos.push(todo)
        } else {
          const ev = {
            titre: parsed.title,
            type: 'Rencontre client',
            date: parsed.date,
            heureDebut: parsed.heureDebut,
            heureFin: '',
            clientId: '',
            lieu: '',
            notes: 'Créé par commande vocale.',
          }
          let saved = null
          if (olConnected) {
            try {
              saved = await outlook.createEvent(ev)
            } catch {
              saved = null
            }
          }
          if (!saved) {
            saved = { id: newId('ev_'), ...ev, cree: now, maj: now }
            data.events.unshift(saved)
          }
          voiceEvents.push(saved)
        }
        data.processedLeadEmails.push(item.id)
      }

      // Inscriptions à l'infolettre (courriels « Nouvel abonné … »)
      const newSubscribers = []
      const knownEmails = new Set(data.subscribers.map((s) => s.email))
      for (const item of signups) {
        if ((item.receivedDateTime || '') > maxTs) maxTs = item.receivedDateTime
        if (data.processedLeadEmails.includes(item.id)) continue
        data.processedLeadEmails.push(item.id)
        if (item.email && !knownEmails.has(item.email)) {
          knownEmails.add(item.email)
          const sub = { email: item.email, cree: now }
          data.subscribers.push(sub)
          newSubscribers.push(sub)
        }
      }

      // Désabonnements (réponses « STOP » d'un abonné → retrait automatique)
      const unsubscribed = []
      for (const item of unsubs) {
        if ((item.receivedDateTime || '') > maxTs) maxTs = item.receivedDateTime
        if (data.processedLeadEmails.includes(item.id)) continue
        data.processedLeadEmails.push(item.id)
        if (item.email && knownEmails.has(item.email)) {
          knownEmails.delete(item.email)
          data.subscribers = data.subscribers.filter((s) => s.email !== item.email)
          unsubscribed.push(item.email)
        }
      }

      data.leadWatermark = maxTs
      if (data.processedLeadEmails.length > 300) {
        data.processedLeadEmails = data.processedLeadEmails.slice(-300)
      }
      return {
        created: newClients.length,
        newClients,
        voice: { todos: voiceTodos, events: voiceEvents },
        subscribersAdded: newSubscribers.length,
        newSubscribers,
        unsubscribed,
      }
    })
    res.json(resultat)
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

/* ---- Déploiement Netlify (auto : reconstruit + publie le site) ---- */
app.get('/api/deploy/status', async (req, res) => {
  try {
    res.json(await netlify.getStatus())
  } catch {
    res.json({ configured: false })
  }
})
app.post('/api/deploy', async (req, res) => {
  try {
    res.json(await netlify.deploy())
  } catch (e) {
    if (e.code === 'NOCONFIG') return res.json({ needsConfig: true, error: e.message })
    res.status(500).json({ error: e.message })
  }
})

/* ---- Nouvelles (flux RSS agrégés, cache 15 min) ---- */
app.get('/api/news', async (req, res) => {
  try {
    res.json(await getNews(req.query.force === '1'))
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

/* ---------- Frontend (Vite en mode intégré) ---------- */
const isProd = process.env.NODE_ENV === 'production'

if (isProd) {
  // La page n'est jamais gardée par le navigateur : une nouvelle version paraît
  // tout de suite. Les fichiers de /assets changent de nom à chaque version.
  const sansCache = (res) => res.setHeader('Cache-Control', 'no-store')
  app.use('/assets', express.static(path.join(__dirname, 'dist', 'assets'), { immutable: true, maxAge: '1y' }))
  app.use('/assets', (req, res) => { sansCache(res); res.status(404).end() })
  app.use(express.static(path.join(__dirname, 'dist'), { setHeaders: (res, f) => { if (f.endsWith('.html')) sansCache(res) } }))
  app.use((req, res) => { sansCache(res); res.sendFile(path.join(__dirname, 'dist', 'index.html'), { cacheControl: false }) })
} else {
  const { createServer } = await import('vite')
  const vite = await createServer({
    root: __dirname,
    server: { middlewareMode: true },
    appType: 'spa',
  })
  app.use(vite.middlewares)
}

// Sur ton ordi (sans mot de passe) : accessible de cet ordi seulement, jamais
// du réseau. En ligne, l'hébergeur doit pouvoir joindre le serveur.
app.listen(PORT, isProd ? undefined : '127.0.0.1', (err) => {
  if (err) {
    console.error(
      err.code === 'EADDRINUSE'
        ? '\n  Le CRM est deja ouvert dans une autre fenetre. Ferme-la, puis recommence.\n'
        : err.message,
    )
    process.exit(1)
  }
  console.log(`\n  CRM iciGauthier en marche  →  http://localhost:${PORT}\n`)
})

assurerMigration().catch((e) => console.error('Préparation des données :', e.message))

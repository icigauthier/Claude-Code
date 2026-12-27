// Vrai serveur + faux Microsoft (tests/faux-microsoft.mjs). Données fictives.
import test, { after, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const PORT = 4398
let dir, proc, graph
let cal = new Map() // événements du faux calendrier
let courriels = []
let panne = '' // 'tout' | 'reponse' (créé, mais la réponse se perd)
let pendant = null // appelé pendant une requête Graph
let n = 0
let ics = { code: 200, texte: '' } // calendrier publié

const faux = async (req, res) => {
  const u = new URL(req.url, 'http://x')
  let corps = ''
  for await (const x of req) corps += x
  const json = (code, x) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(x && JSON.stringify(x)) }
  if (pendant) { const f = pendant; pendant = null; await f() }
  if (u.pathname.endsWith('.ics')) {
    res.writeHead(ics.code, ics.vers ? { Location: ics.vers } : {})
    return res.end(ics.texte)
  }
  if (panne === 'tout') return json(503, { error: 'panne' })
  if (u.pathname.includes('/inbox/messages')) return json(200, { value: courriels })
  const id = decodeURIComponent(u.pathname.split('/events/')[1] || '')
  if (req.method === 'POST') {
    const ev = { ...JSON.parse(corps), id: 'ev=' + ++n }
    cal.set(ev.id, ev)
    return panne === 'reponse' ? json(504, {}) : json(201, ev)
  }
  if (req.method === 'DELETE') return cal.delete(id) ? json(204) : json(404, {})
  if (id) return cal.has(id) ? json(200, cal.get(id)) : json(404, {})
  const etiquette = u.searchParams.get('$filter').match(/ep\/value eq '(.*)'\)$/)[1]
  json(200, { value: [...cal.values()].filter((e) => e.singleValueExtendedProperties[0].value === etiquette) })
}
const req = async (methode, url, body) => {
  const r = await fetch(`http://localhost:${PORT}${url}`, {
    method: methode, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  })
  return { code: r.status, json: await r.json() }
}
const jour = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(Date.now() + d * 864e5)
const FUTUR = jour(10)
const cle = 'suivi:' + FUTUR
const client = async (x) => (await req('POST', '/api/clients', { nom: 'Lia Fictive', statut: 'soumis', prochainSuivi: FUTUR, ...x })).json
const envoyer = (c, k = cle) => req('POST', `/api/clients/${c.id}/rappels/outlook`, { cle: k })
const fait = (c, k = cle) => req('POST', `/api/clients/${c.id}/rappels`, { cle: k })
const jusqua = async (f) => {
  for (let i = 0; i < 50 && !(await f()); i++) await new Promise((r) => setTimeout(r, 50))
  assert.ok(await f())
}

before(async () => {
  graph = http.createServer(faux).listen(0, '127.0.0.1')
  await new Promise((r) => graph.once('listening', r))
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-outlook-'))
  await fs.writeFile(path.join(dir, 'ms-account.json'), '{"homeAccountId":"x"}')
  const env = {
    ...process.env, DATA_DIR: dir, PORT: String(PORT), NODE_ENV: 'development', MS_CLIENT_ID: 'faux',
    FAUX_GRAPH: `http://127.0.0.1:${graph.address().port}`,
  }
  for (const k of ['MONGODB_URI', 'CRM_PASSWORD', 'MS_TIMEZONE']) delete env[k]
  proc = spawn(process.execPath, ['--import', './tests/faux-microsoft.mjs', 'server.js'], { env, stdio: 'ignore' })
  await jusqua(() => fetch(`http://localhost:${PORT}/healthz`).then(() => true, () => false))
})
after(async () => {
  await new Promise((r) => { proc.once('exit', r); proc.kill() })
  graph.closeAllConnections()
  graph.close()
  await fs.rm(dir, { recursive: true, force: true })
})
beforeEach(() => { cal = new Map(); panne = ''; pendant = null; courriels = [] })

test('envoyer puis « Fait » : un événement, puis zéro', async () => {
  const c = await client()
  const r = await envoyer(c)
  assert.equal(r.code, 200)
  assert.equal(cal.size, 1)
  const [ev] = cal.values()
  assert.match(ev.subject, /Lia Fictive/)
  assert.match(ev.start.dateTime, new RegExp('^' + FUTUR))
  assert.equal(r.json.client.outlookRappels[cle].id, ev.id)
  const f = await fait(c)
  assert.equal(f.json.outlook, 'retire')
  assert.deepEqual(f.json.client.outlookRappels, {})
  assert.equal(cal.size, 0)
  assert.equal((await envoyer(c)).code, 400, 'une relance faite ne repart pas')
})

test('pas de doublon : double clic, id perdu, réponse perdue', async () => {
  const c = await client()
  await Promise.all([envoyer(c), envoyer(c), envoyer(c)])
  assert.equal(cal.size, 1)
  assert.equal((await envoyer(c)).json.deja, true)

  const f = path.join(dir, 'crm.json')
  const data = JSON.parse(await fs.readFile(f, 'utf8'))
  delete data.clients.find((x) => x.id === c.id).outlookRappels // ancienne sauvegarde remise
  await fs.writeFile(f, JSON.stringify(data))
  await envoyer(c)
  assert.equal(cal.size, 1)

  const c2 = await client()
  panne = 'reponse'
  assert.equal((await envoyer(c2)).code, 502)
  panne = ''
  assert.equal(cal.size, 2)
  await envoyer(c2)
  assert.equal(cal.size, 2, 'retrouvé, pas recréé')
})

test('réponse perdue puis « Fait » : retiré quand même', async () => {
  const c = await client()
  panne = 'reponse'
  await envoyer(c)
  panne = ''
  await fait(c)
  assert.equal(cal.size, 0)
})

test('supprimé à la main : « Fait » marche, et on peut le renvoyer', async () => {
  const c = await client()
  await envoyer(c)
  cal.clear()
  await envoyer(c)
  assert.equal(cal.size, 1)
  cal.clear()
  assert.equal((await fait(c)).json.outlook, 'retire')
})

test('Outlook en panne : « Fait » est gardé, le retrait se fait plus tard', async () => {
  const c = await client()
  await envoyer(c)
  panne = 'tout'
  const r = await fait(c)
  assert.equal(r.code, 200)
  assert.equal(r.json.outlook, 'en_attente')
  assert.ok(r.json.client.rappelsFaits[cle])
  panne = ''
  await req('POST', '/api/leads/scan')
  await jusqua(() => cal.size === 0)
})

test('date changée, dossier perdu ou supprimé : l’ancien événement part', async () => {
  for (const agir of [
    (c) => req('PATCH', '/api/clients/' + c.id, { prochainSuivi: jour(20) }),
    (c) => req('PATCH', '/api/clients/' + c.id, { statut: 'perdu', raisonPerdu: 'Autre' }),
    (c) => req('DELETE', '/api/clients/' + c.id),
  ]) {
    const c = await client()
    await envoyer(c)
    assert.equal(cal.size, 1)
    await agir(c)
    await jusqua(() => cal.size === 0)
  }
  const c = await client()
  await envoyer(c)
  await req('PATCH', '/api/clients/' + c.id, { ville: 'Ottawa' })
  await envoyer(c)
  assert.equal(cal.size, 1, 'une autre modification ne touche pas au calendrier')
})

test('retrait en attente puis dossier repris : le nouvel envoi n’est pas effacé', async () => {
  const c = await client()
  await envoyer(c)
  panne = 'tout'
  await req('PATCH', '/api/clients/' + c.id, { statut: 'perdu', raisonPerdu: 'Autre' })
  await req('PATCH', '/api/clients/' + c.id, { statut: 'soumis' })
  await new Promise((r) => setTimeout(r, 200))
  panne = ''
  assert.equal((await envoyer(c)).code, 200)
  await req('POST', '/api/leads/scan')
  await new Promise((r) => setTimeout(r, 300))
  assert.equal(cal.size, 1)
})

test('relance en retard : placée aujourd’hui ; clé inconnue refusée', async () => {
  const c = await client({ prochainSuivi: jour(-5) })
  await envoyer(c, 'suivi:' + jour(-5))
  assert.match([...cal.values()][0].start.dateTime, new RegExp('^' + jour(0)))
  assert.equal((await envoyer(c, 'suivi:1999-01-01')).code, 400)
  assert.equal((await req('PATCH', '/api/clients/' + c.id, { outlookRappels: {} })).json.outlookRappels['suivi:' + jour(-5)].id.length > 0, true)
})

const lead = (x) => 'LEADv1:' + Buffer.from(JSON.stringify(x)).toString('base64url')

test('import d’un lead : consentements séparés, fiche modifiée entre-temps gardée', async () => {
  const c = await client()
  const maintenant = new Date().toISOString()
  courriels = [{
    id: 'm1', subject: 'Nouvelle fiche client', receivedDateTime: maintenant, bodyPreview: '',
    body: { content: `<p>${lead({ nom: 'Noé Fictif', province: 'ON', typeRevenu: 'Incorporé', meilleurMoment: 'Matin', consentementContact: 'oui', message: 'NAS 046 454 286' })}</p>` },
  }]
  pendant = () => req('PATCH', '/api/clients/' + c.id, { ville: 'Rockland' })
  const { json } = await req('POST', '/api/leads/scan')
  assert.equal(json.created, 1)
  const [x] = json.newClients
  assert.deepEqual(
    [x.province, x.emprunteurs[0].typeEmploi, x.meilleurMoment, x.consentementContact, x.consentementContactDate, x.consentementNotes, x.consentementDate],
    ['Ontario', 'Incorporé', 'Matin', 'oui', jour(0), '', ''],
  )
  assert.match(x.notes[0].text, /masqué/)
  const etat = (await req('GET', '/api/state')).json
  assert.equal(etat.clients.find((y) => y.id === c.id).ville, 'Rockland')
  assert.equal((await req('POST', '/api/leads/scan')).json.created, 0, 'pas importé deux fois')
  const y = (await req('PATCH', '/api/clients/' + x.id, { consentementNotes: 'non', consentementDate: '2026-01-01' })).json
  assert.deepEqual([y.consentementContact, y.consentementContactDate], ['oui', jour(0)])
})

test('réglages : enregistrés, refusés si incomplets', async () => {
  assert.ok((await req('GET', '/api/state')).json.reglages.nom)
  const r = { aPermis: true, nom: 'Zoé Fictive', titre: 'Courtière', titreAnglais: '', firme: 'Firme & Test', permis: 'ABC 123' }
  assert.equal((await req('PUT', '/api/reglages', { ...r, permis: '' })).code, 400)
  assert.deepEqual((await req('PUT', '/api/reglages', r)).json, r)
  assert.deepEqual((await req('GET', '/api/state')).json.reglages, r)
})

test('enregistrements simultanés : aucun ne se perd', async () => {
  const avant = (await req('GET', '/api/state')).json.clients.length
  await Promise.all([...Array(15)].map((_, i) => client({ nom: 'Fictif ' + i })))
  assert.equal((await req('GET', '/api/state')).json.clients.length, avant + 15)
})

test('lien privé : relier, lire, panne, jamais dans la sauvegarde', async () => {
  const lien = 'https://outlook.live.com/owa/calendar/SECRET/calendar.ics'
  const d = jour(1).replaceAll('-', '')
  const texte = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:z\r\nSUMMARY:Rendez-vous fictif\r\nDTSTART;VALUE=DATE:${d}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
  const lire = (x = '') => req('GET', `/api/calendrier/rencontres?debut=${jour(0)}&fin=${jour(5)}${x}`)
  const relier = () => req('PUT', '/api/calendrier', { lien })

  ics = { code: 404, texte: '' }
  assert.equal((await relier()).code, 400)
  ics = { code: 200, texte: '<html>' }
  assert.equal((await relier()).code, 400)
  ics = { code: 302, texte: '', vers: 'http://127.0.0.1/x.ics' }
  assert.equal((await relier()).code, 400, 'ne suit pas une redirection hors d’Outlook')
  assert.equal((await req('GET', '/api/calendrier')).json.relie, false)

  ics = { code: 200, texte }
  assert.deepEqual((await relier()).json, { relie: true, hote: 'outlook.live.com' })
  assert.deepEqual((await lire()).json.rencontres.map((e) => e.titre), ['Rendez-vous fictif'])
  ics = { code: 500, texte: '' }
  const r = (await lire('&forcer=1')).json
  assert.equal(r.rencontres.length, 1, 'garde la dernière copie lue')
  assert.match(r.erreur, /ne répond pas/)
  for (const u of ['/api/state', '/api/sauvegarde', '/api/calendrier']) {
    assert.doesNotMatch(JSON.stringify((await req('GET', u)).json), /SECRET/, u)
  }
  assert.equal((await req('DELETE', '/api/calendrier')).json.relie, false)
  assert.deepEqual((await lire()).json.rencontres, [])
})

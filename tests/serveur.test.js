// Démarre le vrai serveur sur un dossier temporaire (données fictives).
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { convertirPartenaire } from '../migration.js'

const PORT = 4397
const URL = `http://localhost:${PORT}`
let dir, proc
const ancien = {
  clients: ['nouveau', 'contacte', 'preapprouve', 'dossier', 'finance', 'perdu'].map((statut, i) => ({
    id: 'c' + i, nom: 'Fictif ' + i, statut, cree: '2025-01-01T00:00:00Z', maj: '2025-02-01T00:00:00Z',
    notes: [{ date: '2025-01-01', text: 'ancienne note' }], source_partner_id: i === 0 ? 'p1' : '',
    prochainSuivi: '2025-01-15',
  })),
  partners: [
    { id: 'p1', nom: 'Partenaire Fictif', statut: 'gagne', notes: 'x' },
    { id: 'p2', nom: 'Autre Fictif', statut: 'a_contacter', notes: '' },
  ],
}

async function demarrer() {
  const env = { ...process.env, DATA_DIR: dir, PORT: String(PORT), NODE_ENV: 'development' }
  for (const k of ['MONGODB_URI', 'MS_CLIENT_ID', 'CRM_PASSWORD']) delete env[k]
  proc = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(URL + '/healthz')
      return
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('serveur non démarré')
}
const arreter = () => new Promise((r) => { proc.once('exit', r); proc.kill() })
const req = async (methode, url, body) => {
  const r = await fetch(URL + url, {
    method: methode, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  })
  return { code: r.status, json: await r.json() }
}

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-test-'))
  await fs.writeFile(path.join(dir, 'crm.json'), JSON.stringify(ancien))
  await demarrer()
})
after(async () => {
  await arreter()
  await fs.rm(dir, { recursive: true, force: true })
})

test('conversion : sauvegarde identique, partenaires intacts, étapes converties', async () => {
  const { json } = await req('GET', '/api/state')
  assert.deepEqual(json.partners, ancien.partners)
  assert.deepEqual(json.clients.map((c) => c.statut), ['nouveau', 'appel_fait', 'documents', 'documents', 'client_a_vie', 'perdu'])
  assert.deepEqual(json.clients.map((c) => c.ancienStatut), ancien.clients.map((c) => c.statut))
  assert.ok(json.clients.every((c) => c.notes[0].text === 'ancienne note'))
  assert.equal(json.sauvegardes.length, 1)
  const copie = (await req('GET', '/api/sauvegarde/' + json.sauvegardes[0])).json
  assert.deepEqual(copie.clients, ancien.clients)
  assert.deepEqual(copie.partners, ancien.partners)
  assert.equal((await req('GET', '/api/sauvegarde/ms-cache.json')).code, 404)
})

test('redémarrage : rien n’est reconverti ni effacé', async () => {
  const avant = await fs.readFile(path.join(dir, 'crm.json'), 'utf8')
  await arreter()
  await demarrer()
  await req('GET', '/api/state')
  assert.equal(await fs.readFile(path.join(dir, 'crm.json'), 'utf8'), avant)
})

test('client : chaque étape, raison exigée, champs interdits refusés', async () => {
  const cree = await req('POST', '/api/clients', { nom: 'Zoé Fictive', source_partner_id: 'p2', dettes: 'NAS 046 454 286' })
  assert.equal(cree.code, 201)
  assert.match(cree.json.dettes, /masqué/)
  const u = '/api/clients/' + cree.json.id
  for (const statut of ['appel_fait', 'documents', 'soumis', 'approuve', 'notaire', 'client_a_vie']) {
    const r = await req('PATCH', u, { statut })
    assert.equal(r.json.statut, statut)
    assert.ok(r.json.etapes[statut])
  }
  assert.equal((await req('PATCH', u, { statut: 'perdu' })).code, 400)
  assert.equal((await req('PATCH', u, { statut: 'perdu', raisonPerdu: 'Autre' })).code, 200)
  assert.equal((await req('PATCH', u, { statut: 'nimporte' })).code, 400)
  for (const champ of ['nas', 'NAS', 'numeroCompte']) assert.equal((await req('PATCH', u, { [champ]: '1' })).code, 400)
  const p = (await req('GET', '/api/state')).json.partners.find((x) => x.id === 'p2')
  assert.equal(p.statut, 'gagne')
})

test('note d’appel : met à jour la fiche et garde l’historique', async () => {
  const n = { date: '2026-03-09', statut: 'soumis', resume: 'Parlé, compte 1234567', prochaineAction: 'Rappeler', relance: '2026-03-12' }
  assert.equal((await req('POST', '/api/clients/c1/notes', { ...n, date: '' })).code, 400)
  const { json } = await req('POST', '/api/clients/c1/notes', n)
  assert.equal(json.statut, 'soumis')
  assert.equal(json.prochainSuivi, '2026-03-12')
  assert.equal(json.notes.length, 2)
  assert.match(json.notes[0].text, /masqué/)
  assert.equal(json.notes[1].text, 'ancienne note')
})

test('partenaires : créer, modifier, supprimer', async () => {
  const p = (await req('POST', '/api/partners', { nom: 'Nouveau Fictif' })).json
  assert.equal((await req('PATCH', '/api/partners/' + p.id, { statut: 'relancer' })).json.statut, 'relancer')
  assert.equal((await req('DELETE', '/api/partners/' + p.id)).code, 200)
})

test('fichier abîmé : erreur, jamais écrasé', async () => {
  await arreter()
  const f = path.join(dir, 'crm.json')
  await fs.writeFile(f, '{abîmé')
  await demarrer()
  assert.equal((await req('GET', '/api/state')).code, 503)
  assert.equal((await req('POST', '/api/partners', { nom: 'X' })).code, 503)
  assert.equal(await fs.readFile(f, 'utf8'), '{abîmé')
})

test('partenaire de la première version : rien n’est perdu', () => {
  const p = convertirPartenaire({ id: 'x', nom: 'P', type: 'Prêteur', contact: 'Léa Fictive', courriel: 'lea@example.com', notes: 'n' })
  assert.equal(p.industrie, 'autre')
  assert.equal(p.notes, 'Type : Prêteur\nContact : Léa Fictive\nCourriel : lea@example.com\nn')
  assert.equal(convertirPartenaire({ type: 'Notaire' }).industrie, 'notaire')
  const actuel = { id: 'y', nom: 'Q', industrie: 'comptable' }
  assert.equal(convertirPartenaire(actuel), actuel)
})

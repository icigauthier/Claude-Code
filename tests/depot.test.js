// Dépôt d'une fiche par jeton : une seule porte ouverte, rien d'autre.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { REPONSE } from './faux-claude.mjs'

const URL_ = 'http://localhost:4409'
const JETON = 'jeton-de-test-assez-long-1234567890'
let dir, proc, cookie
const appel = async (method, url, { body, jeton, session } = {}) => {
  const r = await fetch(URL_ + url, {
    method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(jeton && { Authorization: `Bearer ${jeton}` }), ...(session && { Cookie: cookie }) },
  })
  return { code: r.status, json: await r.json().catch(() => null), r }
}
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-depot-'))
  await fs.writeFile(path.join(dir, 'crm.json'), JSON.stringify({ version: 2, clients: [{ id: 'c1', nom: 'Lia Fictive', statut: 'documents', notes: [] }], partners: [{ id: 'p1', nom: 'P', statut: 'non_interesse' }] }))
  const env = { ...process.env, DATA_DIR: dir, PORT: '4409', NODE_ENV: 'development', CRM_PASSWORD: 'mdp-test', DEPOT_TOKEN: JETON }
  for (const k of ['MONGODB_URI', 'MS_CLIENT_ID', 'ASSISTANT_TOKEN', 'ANTHROPIC_API_KEY']) delete env[k]
  proc = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(URL_ + '/healthz')
      cookie = (await appel('POST', '/api/login', { body: { password: 'mdp-test' } })).r.headers.get('set-cookie').split(';')[0]
      return
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  throw new Error('serveur non démarré')
})
after(async () => {
  await new Promise((r) => { proc.once('exit', r); proc.kill() })
  await fs.rm(dir, { recursive: true, force: true })
})
const etat = async () => (await appel('GET', '/api/state', { session: true })).json

test('dépôt : proposition seulement, puis enregistrée une seule fois', async () => {
  const d = await appel('POST', '/api/depot/appels', { jeton: JETON, body: { ...REPONSE, dettes: 'NAS 123 456 789', nas: '1' } })
  assert.deepEqual([d.code, d.json], [201, { ok: true }])
  let s = await etat()
  assert.equal(s.clients.length, 1, 'aucun client créé')
  const p = s.propositions[0]
  assert.doesNotMatch(JSON.stringify(p), /123 456/)
  assert.equal(p.nas, undefined)
  const x = { fiche: p.fiche, note: { ...p.note, statut: 'appel_fait' }, suivi: p.suivi, propositionId: p.id }
  const [a, b] = await Promise.all([1, 2].map(() => appel('POST', '/api/agents/appels', { session: true, body: x })))
  assert.deepEqual([a.code, b.code].sort(), [201, 400])
  s = await etat()
  assert.deepEqual([s.clients.length, s.propositions.length], [2, 0])
})

test('dépôt : jeter, contenu minimal et maximum en attente', async () => {
  assert.equal((await appel('POST', '/api/depot/appels', { jeton: JETON, body: { nom: 'X' } })).code, 400)
  for (let i = 0; i < 20; i++) assert.equal((await appel('POST', '/api/depot/appels', { jeton: JETON, body: { nom: 'X', resume: 'Y' } })).code, 201)
  assert.equal((await appel('POST', '/api/depot/appels', { jeton: JETON, body: { nom: 'X', resume: 'Y' } })).code, 400)
  const { propositions: [p] } = await etat()
  assert.equal((await appel('DELETE', `/api/agents/propositions/${p.id}`, { session: true })).json.propositions.length, 19)
})

test('dépôt : le jeton n’ouvre rien d’autre, et les mauvais jetons sont bloqués', async () => {
  for (const [m, u] of [['GET', '/api/state'], ['GET', '/api/depot/appels'], ['GET', '/api/sauvegarde'], ['PATCH', '/api/clients/c1'], ['DELETE', '/api/clients/c1'], ['POST', '/api/agents/appels'], ['POST', '/api/depot/appels/'], ['POST', '/api/depot/../clients']])
    assert.equal((await appel(m, u, { jeton: JETON, body: m === 'GET' ? undefined : {} })).code, 401, `${m} ${u}`)
  assert.equal((await appel('POST', '/api/depot/appels', { body: REPONSE })).code, 401)
  for (let i = 0; i < 10; i++) assert.equal((await appel('POST', '/api/depot/appels', { jeton: 'mauvais', body: REPONSE })).code, 401)
  assert.equal((await appel('POST', '/api/depot/appels', { jeton: 'mauvais', body: REPONSE })).code, 429)
})

test('calculs : chiffres seulement, champs fermés, fiche intacte', async () => {
  const patch = (calcul) => appel('PATCH', '/api/clients/c1', { session: true, body: { calcul } })
  const { code, json } = await patch({ taux: '4.5', soldes: '0', nas: '1' })
  assert.equal(code, 200)
  assert.deepEqual([json.nom, json.calcul.taux, json.calcul.soldes, json.calcul.taxes, json.calcul.nas], ['Lia Fictive', '4.5', '0', '', undefined])
  assert.equal((await patch({ taux: 'abc' })).code, 400)
  assert.equal((await patch({ taxes: '123456789' })).code, 400)
})

test('note au prêteur : gardée dans la fiche, numéros masqués', async () => {
  const { code, json } = await appel('PATCH', '/api/clients/c1', { session: true, body: { notePreteur: 'Prix : 480 000 $\nNAS 123 456 789' } })
  assert.equal(code, 200)
  assert.match(json.notePreteur, /480 000 \$/)
  assert.ok(!json.notePreteur.includes('456'))
})

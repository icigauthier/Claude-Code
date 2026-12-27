// Agents : préparation, conformité et approbation. Données fictives.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { estBloque, lienEnvoi, passerAgents, verifier } from '../src/agents.js'
import { REGLAGES_DEPART, signature } from '../src/reglages.js'

const T = '2026-03-10'
const AVEC = { ...REGLAGES_DEPART, aPermis: true }
const pied = `\n\n${signature(AVEC)}`
const doc = (nom, recu = false) => ({ nom, demande: true, demandeLe: '2026-03-07', recu })
const bruno = (x) => ({
  id: 'c1', nom: 'Bruno Fictif', courriel: 'b@example.com', telephone: '613-555-0102', province: 'Ontario',
  statut: 'documents', consentementContact: 'oui', documents: [doc('T4'), doc('Avis de cotisation')], ...x,
})
let n = 0
const passer = (clients, brouillons = [], today = T, reglages = AVEC) =>
  passerAgents({ clients, brouillons, reglages }, today, () => 'b' + ++n)
const relances = (r) => r.liste.filter((b) => b.agent === 'relances')
const bloque = (texte, ctx, b) => estBloque(verifier({ type: 'courriel', sujet: '', texte: texte + pied, ...b }, { client: bruno(), reglages: AVEC, ...ctx }))

test('agents : relances dues, sans doublon', () => {
  const r1 = passer([bruno()])
  assert.equal(relances(r1).length, 1)
  assert.match(relances(r1)[0].texte, /- T4\n- Avis de cotisation/)
  const r2 = passer([bruno()], r1.liste)
  assert.equal(r2.ajoutes, 0)
  assert.equal(r2.change, false)
  const refusee = r1.liste.map((b) => ({ ...b, statut: 'refuse', decideLe: T }))
  assert.equal(passer([bruno()], refusee).ajoutes, 0, 'refusé = pas préparé de nouveau')
  assert.equal(relances(passer([bruno({ prochainSuivi: '2026-04-01', documents: [] })])).length, 0, 'pas avant la date')
  assert.equal(relances(passer([bruno({ courriel: '' })]))[0].type, 'texto')
})

test('agents : le dossier change, le message approuvé est refait ou retiré', () => {
  const r1 = passer([bruno()])
  const approuves = r1.liste.map((b) => ({ ...b, statut: 'approuve', decideLe: T }))
  const [b] = relances(passer([bruno({ documents: [doc('T4', true), doc('Avis de cotisation')] })], approuves))
  assert.equal(b.statut, 'a_approuver')
  assert.equal(b.refait, true)
  assert.doesNotMatch(b.texte, /T4/)
  assert.equal(relances(passer([bruno({ statut: 'perdu' })], approuves)).length, 0)
  assert.equal(relances(passer([], approuves)).length, 0, 'client supprimé')
  assert.equal(relances(passer([], r1.liste.map((x) => ({ ...x, statut: 'refuse', decideLe: T })))).length, 0)
})

test('conformité : tout ce que les agents préparent passe', () => {
  const c = [
    bruno(), bruno({ id: 'c2', langue: 'anglais', courriel: '', documents: [], prochainSuivi: T }),
    bruno({ id: 'c3', statut: 'nouveau', documents: [], etapes: { nouveau: T } }),
    bruno({ id: 'c4', statut: 'client_a_vie', documents: [], dateCloture: '2025-03-10', renouvellement: '2026-05-01' }),
    bruno({ id: 'c5', statut: 'approuve', documents: [], conditions: [{ id: 'k', nom: 'Financement', date: '2026-03-12' }] }),
  ]
  const { liste } = passer(c)
  assert.equal(relances({ liste }).length, 6)
  for (const b of liste) {
    assert.deepEqual(verifier(b, { client: c.find((x) => x.id === b.clientId), reglages: AVEC }), [], b.sujet || b.texte)
  }
})

test('conformité : bloque les textes à risque', () => {
  for (const x of [
    'Ton approbation est garantie.', 'J’ai le meilleur taux en ville !', 'Guaranteed approval!', 'Get the lowest rate today',
    'Un taux de 3,99 % cette semaine', 'Rates from 3.99%', 'Mon NAS est 123 456 789', 'Bonjour [PRÉNOM]',
    'Aucun refus chez nous', 'Rien n’est garanti ailleurs. Ici, approbation garantie.',
  ]) assert.equal(bloque(x), true, x)
  for (const x of ['Aucune approbation n’est garantie.', 'Quel est le meilleur moment ?', 'Mise de fonds de 20 %', 'Appelle au 613-555-0102']) {
    assert.equal(bloque(x), false, x)
  }
  assert.equal(estBloque(verifier({ type: 'courriel', texte: 'Sans signature' }, { client: bruno(), reglages: AVEC })), true)
  assert.equal(estBloque(verifier({ type: 'courriel', texte: '' }, { client: bruno() })), true)
  const perso = (client) => verifier({ type: 'courriel', clientId: 'c1', texte: 'Allo' + pied }, { client, reglages: AVEC })
  assert.equal(estBloque(perso(bruno({ consentementContact: 'non' }))), true)
  assert.equal(estBloque(perso(undefined)), true)
  assert.deepEqual(perso(bruno({ consentementContact: '', province: 'Québec', courriel: '' })).map((x) => x.niveau), ['attention', 'attention', 'attention'])
})

test('sans permis : relances préparées pour l’essai, sans titre', () => {
  const SANS = REGLAGES_DEPART
  const avant = passer([bruno()]).liste.map((b) => ({ ...b, statut: 'approuve', decideLe: T }))
  const [b] = passer([bruno()], avant, T, SANS).liste
  assert.equal(b.statut, 'a_approuver', 'l’ancienne signature n’est plus approuvée')
  const texto = passer([bruno({ courriel: '' })], [], T, SANS).liste[0]
  for (const x of [b, texto]) {
    assert.deepEqual(verifier(x, { client: bruno(), reglages: SANS }).map((c) => c.niveau), ['attention'])
    for (const k of ['titre', 'firme', 'permis']) assert.ok(!x.texte.includes(SANS[k]), k)
  }
  const non = (x) => estBloque(verifier({ type: 'courriel', texte: `${x}\n${SANS.nom}` }, { client: bruno(), reglages: SANS }))
  for (const x of ['Je suis agent hypothécaire', 'Votre courtier hypothécaire', 'Your mortgage agent', SANS.titreAnglais, SANS.permis, SANS.firme]) assert.equal(non(x), true, x)
  for (const x of ['Je suis là pour vous aider.', 'Parlez à votre courtier immobilier.']) assert.equal(non(x), false, x)
})

test('liens : courriel et texto encodés', () => {
  assert.equal(lienEnvoi(bruno(), 'courriel', 'A&B', 'x\ny'), 'mailto:b%40example.com?subject=A%26B&body=x%0D%0Ay')
  assert.match(lienEnvoi(bruno(), 'texto', '', 'é'), /^sms:6135550102\?&body=/)
  assert.equal(lienEnvoi(bruno({ courriel: '' }), 'courriel', '', ''), '')
})

/* ---------- Vrai serveur ---------- */
const URL_ = 'http://localhost:4396'
let dir, proc
const req = async (method, url, body) => {
  const r = await fetch(URL_ + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  return { code: r.status, json: await r.json() }
}
before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-agents-'))
  await fs.writeFile(path.join(dir, 'crm.json'), JSON.stringify({
    version: 2, reglages: AVEC, clients: [bruno({ documents: [], prochainSuivi: '2026-01-05' })], partners: [{ id: 'p1', nom: 'Partenaire' }],
  }))
  const env = { ...process.env, DATA_DIR: dir, PORT: '4396', NODE_ENV: 'development' }
  for (const k of ['MONGODB_URI', 'MS_CLIENT_ID', 'CRM_PASSWORD']) delete env[k]
  proc = spawn(process.execPath, ['server.js'], { env, stdio: 'ignore' })
  for (let i = 0; i < 100; i++) {
    try {
      return void (await fetch(URL_ + '/healthz'))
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

test('serveur : préparer, modifier, approuver, terminer', async () => {
  // Deux onglets en même temps : pas de doublon.
  const [a, z] = await Promise.all([req('POST', '/api/agents/preparer'), req('POST', '/api/agents/preparer')])
  assert.equal(a.json.ajoutes + z.json.ajoutes, 1)
  const b = a.json.brouillons.find((x) => x.agent === 'relances')
  const maj = (patch, id = b.id) => req('PATCH', `/api/agents/brouillons/${id}`, patch)

  assert.equal((await maj({ statut: 'utilise' })).code, 400, 'pas avant l’approbation')
  assert.equal((await maj({ statut: 'envoye' })).code, 400)
  assert.equal((await maj({ texte: 5 })).code, 400)
  const mauvais = await maj({ texte: 'Approbation garantie' + pied, statut: 'approuve' })
  assert.equal(mauvais.code, 400)
  assert.match(mauvais.json.error, /promesse/)
  assert.equal((await req('GET', '/api/state')).json.brouillons.find((x) => x.id === b.id).texte, b.texte, 'rien d’enregistré')

  assert.equal((await maj({ texte: 'Bonjour Bruno, on se parle demain ?' + pied, statut: 'approuve' })).json.statut, 'approuve')
  assert.equal((await maj({ texte: 'Autre texte' + pied })).json.statut, 'a_approuver', 'modifié = à réapprouver')
  await maj({ statut: 'approuve' })
  assert.equal((await maj({ statut: 'utilise' })).json.statut, 'utilise')
  assert.equal((await req('POST', '/api/agents/preparer')).json.ajoutes, 0)
  assert.equal((await maj({ statut: 'refuse' }, 'absent')).code, 404)
  assert.deepEqual((await req('GET', '/api/state')).json.partners, [{ id: 'p1', nom: 'Partenaire' }])
})

test('serveur : mode essai jusqu’à l’accord de la firme', async () => {
  assert.equal((await req('GET', '/api/state')).json.accordFirme, undefined)
  assert.equal((await req('PUT', '/api/accord-firme', { accorde: 'oui' })).code, 400)
  assert.match((await req('PUT', '/api/accord-firme', { accorde: true })).json.accordFirme, /^\d{4}-/)
  assert.equal((await req('PUT', '/api/accord-firme', { accorde: false })).json.accordFirme, '')
})

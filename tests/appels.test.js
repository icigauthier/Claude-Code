// Agent Appels : vrai serveur, fausse API Claude. Notes et clients fictifs.
import test, { after, before, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { normaliser } from '../appels.js'
import { REPONSE, fauxClaude, message } from './faux-claude.mjs'

const URL_ = 'http://localhost:4395'
const NOTES = 'Appel avec Félix Imaginaire, il veut acheter à Ottawa. NAS 123 456 789. Budget 525 000 $.'
const ok = () => ({ code: 200, json: message(REPONSE) })
let dir, proc, claude, repondre, recus
const req = async (method, url, body) => {
  const r = await fetch(URL_ + url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  return { code: r.status, json: await r.json() }
}
const lire = (x) => req('POST', '/api/appels/lire', { texte: NOTES, confirme: true, ...x })
const etat = async () => (await req('GET', '/api/state')).json
const ecrire = (x) => fs.writeFile(path.join(dir, 'crm.json'), JSON.stringify({ version: 2, clients: [], partners: [{ id: 'p1', nom: 'P', statut: 'non_interesse' }], ...x }))

before(async () => {
  claude = await fauxClaude((corps, r) => { recus.push({ corps, cle: r.headers.authorization }); return repondre(corps) })
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-appels-'))
  await ecrire()
  const env = { ...process.env, DATA_DIR: dir, PORT: '4395', NODE_ENV: 'development', ANTHROPIC_API_KEY: ' cle-fausse\n', ANTHROPIC_BASE_URL: claude.url }
  for (const k of ['MONGODB_URI', 'MS_CLIENT_ID', 'CRM_PASSWORD', 'ANTHROPIC_AUTH_TOKEN']) delete env[k]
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
beforeEach(() => { repondre = ok; recus = [] })
after(async () => {
  await new Promise((r) => { proc.once('exit', r); proc.kill() })
  claude.fermer()
  await fs.rm(dir, { recursive: true, force: true })
})

test('lire : propose sans enregistrer, NAS masqué avant l’envoi', async () => {
  const { code, json } = await lire()
  assert.equal(code, 200)
  assert.equal(json.fiche.nom, 'Félix Imaginaire')
  assert.equal(json.cout, 0.028)
  assert.equal(recus.length, 1)
  assert.equal(recus[0].cle, 'Bearer cle-fausse')
  const envoye = JSON.stringify(recus[0].corps)
  assert.ok(!envoye.includes('123 456 789') && envoye.includes('525 000'))
  assert.match(recus[0].corps.system, /n’a pas encore son permis/)
  const s = await etat()
  assert.equal(s.clients.length, 0)
  assert.equal(s.iaPrete, true)
  const fichier = await fs.readFile(path.join(dir, 'crm.json'), 'utf8')
  assert.ok(!fichier.includes('525 000') && !JSON.stringify(s).includes('cle-fausse'), 'ni notes brutes, ni clé')
})

test('lire : refusé avant tout appel payant', async () => {
  for (const x of [{ confirme: false }, { confirme: 'oui' }, { texte: 'court' }, { texte: 'x'.repeat(60001) }]) assert.equal((await lire(x)).code, 400)
  await ecrire({ lecturesIA: { jour: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(new Date()), n: 25 } })
  assert.match((await lire()).json.error, /Limite de 25/)
  assert.equal(recus.length, 0)
  await ecrire()
})

test('lire : erreurs claires, jamais 401 (le CRM te déconnecterait)', async () => {
  const cas = [
    [() => ({ code: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'x' } } }), /clé API n’est pas acceptée/],
    [() => ({ code: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: 'x' } } }), /crédit/],
    [() => ({ code: 200, json: message('{"nom": "coup', {}) }), /illisible/],
    [() => ({ code: 200, json: message('', { stop_reason: 'refusal', content: [] }) }), /pas pu lire/],
    [() => ({ code: 200, json: message(REPONSE, { stop_reason: 'schema_enforcement_failed' }) }), /pas pu lire/],
  ]
  for (const [f, re] of cas) {
    repondre = f
    const r = await lire()
    assert.equal(r.code, 502)
    assert.match(r.json.error, re)
  }
})

test('normaliser : dates, montants et choix revérifiés', () => {
  const r = normaliser({ ...REPONSE, prixVise: 'environ 500', miseDeFonds: '60 000 $', projet: 'Bateau', dateAppel: '2030-01-01', dateRelance: '2020-01-01', courrielSuivi: 'NAS 123 456 789', emprunteurs: [1, 2, 3] }, '2026-03-10')
  assert.deepEqual([r.fiche.prixVise, r.fiche.miseDeFonds, r.fiche.projet, r.note.date, r.note.relance], ['', '60000', '', '2026-03-10', ''])
  assert.ok(r.aConfirmer.includes('Prix visé : environ 500'))
  assert.equal(r.fiche.emprunteurs.length, 2)
  assert.doesNotMatch(r.suivi.texte, /123/)
  assert.equal(normaliser({}, '2026-03-10').fiche.nom, '')
})

test('enregistrer : nouveau client, note et suivi à approuver', async () => {
  await ecrire()
  const { json: p } = await lire()
  const x = { fiche: p.fiche, note: { ...p.note, statut: 'appel_fait' }, suivi: p.suivi }
  const { code, json } = await req('POST', '/api/agents/appels', x)
  assert.equal(code, 201)
  assert.deepEqual([json.client.statut, json.client.prixVise, json.client.notes.length], ['appel_fait', '525000', 1])
  const b = json.brouillons.find((y) => y.agent === 'appels')
  assert.match(b.texte, /Au plaisir,\nAntoine Gauthier$/)
  // Il survit au passage des agents, et la conformité s'applique.
  const apres = (await req('POST', '/api/agents/preparer')).json.brouillons
  assert.ok(apres.some((y) => y.id === b.id))
  assert.equal((await req('PATCH', `/api/agents/brouillons/${b.id}`, { statut: 'approuve' })).code, 200)
  assert.equal((await req('PATCH', `/api/agents/brouillons/${b.id}`, { texte: 'Approbation garantie. Antoine Gauthier', statut: 'approuve' })).code, 400)
  // Client supprimé : son suivi disparaît aussi.
  await fetch(`${URL_}/api/clients/${json.client.id}`, { method: 'DELETE' })
  assert.ok(!(await req('POST', '/api/agents/preparer')).json.brouillons.some((y) => y.id === b.id))
})

test('enregistrer : client existant, rien n’est effacé', async () => {
  await ecrire({ clients: [{ id: 'c1', nom: 'Lia Fictive', ville: 'Kanata', statut: 'documents', emprunteurs: [{ nom: 'Lia', typeEmploi: 'Contractuel', revenu: '50000' }, { nom: 'Max', typeEmploi: '', revenu: '' }], notes: [{ date: '2026-01-01', text: 'vieille note' }] }] })
  const x = { clientId: 'c1', fiche: { nom: '', ville: '', prixVise: '400000', emprunteurs: [{ nom: '', typeEmploi: '', revenu: '60000' }] }, note: { date: '2026-03-01', statut: 'documents', resume: 'Suivi' } }
  const { client } = (await req('POST', '/api/agents/appels', x)).json
  assert.deepEqual([client.nom, client.ville, client.prixVise], ['Lia Fictive', 'Kanata', '400000'])
  assert.deepEqual(client.emprunteurs, [{ nom: 'Lia', typeEmploi: 'Contractuel', revenu: '60000' }, { nom: 'Max', typeEmploi: '', revenu: '' }])
  assert.deepEqual(client.notes.map((y) => y.text), ['Suivi', 'vieille note'])
  assert.equal((await req('POST', '/api/agents/appels', { ...x, clientId: 'absent' })).code, 400)
  assert.equal((await req('POST', '/api/agents/appels', { ...x, fiche: { nas: '1' } })).code, 400)
  assert.equal((await req('POST', '/api/agents/appels', { ...x, clientId: '' })).code, 400, 'nouveau client sans nom')
  assert.equal((await etat()).clients.length, 1)
})

test('normaliser : calculs, provenance et conditions, rien d’inventé', () => {
  const r = normaliser({ ...REPONSE, calcul: { ...REPONSE.calcul, chauffage: 'environ 100', soldes: '0' }, finDeTerme: 'au printemps', conditions: [{ nom: 'Inspection', date: 'vendredi' }, { nom: '', date: '2027-01-01' }] }, '2026-03-10')
  assert.deepEqual(r.fiche.calcul, { taux: '4.5', amortissement: '25', taxes: '4200', chauffage: '', condo: '', paiements: '380', soldes: '0' })
  assert.deepEqual([r.fiche.source, r.referePar, r.fiche.renouvellement], ['Référence', 'agence immobilière fictive', ''])
  assert.deepEqual(r.fiche.conditions, [{ nom: 'Inspection', date: '' }])
  for (const x of ['Chauffage : environ 100', 'Fin de terme : au printemps', 'Date de la condition « Inspection » : vendredi']) assert.ok(r.aConfirmer.includes(x), x)
  const vide = normaliser({}, '2026-03-10')
  assert.ok(Object.values(vide.fiche.calcul).every((x) => x === ''))
  assert.equal(vide.aConfirmer.length, 0)
})

test('enregistrer tout : calculs, documents, conditions, partenaire et note au prêteur', async () => {
  await ecrire()
  const { json: p } = await lire()
  const x = { fiche: { ...p.fiche, source_partner_id: 'p1' }, note: { ...p.note, statut: 'appel_fait' }, ajouterDocuments: true, ecrireNote: true }
  const { client } = (await req('POST', '/api/agents/appels', x)).json
  assert.deepEqual([client.calcul.taxes, client.calcul.taux, client.calcul.chauffage, client.calcul.soldes], ['4200', '4.5', '', '0'])
  assert.ok(client.documents.some((d) => d.nom === 'Lettre d’emploi' && !d.demande && !d.recu))
  assert.deepEqual([client.conditions.length, client.conditions[0].nom, client.conditions[0].date, client.conditions[0].remplie], [1, 'Financement', '2027-01-20', false])
  assert.match(client.notePreteur, /Prix visé : 525 000 \$/)
  assert.match(client.notePreteur, /Il manque : chauffage/)
  assert.equal((await etat()).partners[0].statut, 'gagne')

  // Deuxième appel : complète sans doubler, sans effacer ni remplacer.
  await req('PATCH', `/api/clients/${client.id}`, { notePreteur: 'Ma version', documents: client.documents.map((d) => ({ ...d, recu: true })) })
  const deux = { ...x, clientId: client.id, fiche: { calcul: { chauffage: '120' }, conditions: [{ nom: 'financement', date: '2027-02-02' }, { nom: 'Inspection', date: '' }], documents: [] } }
  const c2 = (await req('POST', '/api/agents/appels', deux)).json.client
  assert.deepEqual([c2.calcul.chauffage, c2.calcul.taxes, c2.calcul.soldes], ['120', '4200', '0'])
  assert.deepEqual(c2.conditions.map((y) => [y.nom, y.date]), [['Financement', '2027-01-20'], ['Inspection', '']])
  assert.equal(c2.documents.length, client.documents.length)
  assert.ok(c2.documents.every((d) => d.recu))
  assert.equal(c2.notePreteur, 'Ma version')
  assert.equal((await req('POST', '/api/agents/appels', { ...x, fiche: { nom: 'X', calcul: { taxes: 'abc' } } })).code, 400)
})

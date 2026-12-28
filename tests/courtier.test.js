import test from 'node:test'
import assert from 'node:assert/strict'
import { estBloque, passerAgents, peutEnvoyer, verifier } from '../src/agents.js'
import { partagesADemander } from '../src/courtier.js'
import { REGLAGES_DEPART } from '../src/reglages.js'

const T = '2026-03-10'
const AVEC = { ...REGLAGES_DEPART, aPermis: true }
const P = { id: 'p1', nom: 'Agence Fictive', industrie: 'agent_immo', langue: 'francais', statut: 'gagne', courriel: 'a@exemple.invalid', date_relance: '' }
const C = {
  id: 'c1', nom: 'Bruno Fictif', statut: 'soumis', etapes: { soumis: '2026-03-08' }, source_partner_id: 'p1', prixVise: '480000', dettes: 'Auto 420 $',
  consentementPartenaire: 'oui', consentementPartenaireDate: '2026-03-01', consentementPartenairePour: 'p1',
}
let n = 0
const passer = (c = {}, p = {}, brouillons = [], reglages = AVEC, today = T) =>
  passerAgents({ clients: [{ ...C, ...c }], partners: [{ ...P, ...p }], brouillons, reglages }, today, () => 'n' + ++n)
const nouvelles = (...a) => passer(...a).liste.filter((b) => b.agent === 'courtier')

test('prépare une nouvelle par étape, sans doublon', () => {
  const r = passer()
  assert.equal(r.liste.length, 1)
  assert.match(r.liste[0].texte, /dossier de Bruno Fictif : il a été soumis/)
  assert.equal(passer({}, {}, r.liste).change, false)
  const faits = r.liste.map((b) => ({ ...b, statut: 'utilise', decideLe: T }))
  assert.equal(passer({}, {}, faits).ajoutes, 0)
  assert.equal(passer({ statut: 'approuve', etapes: { approuve: T } }, {}, faits).ajoutes, 1)
})

test('rien sans consentement pour CE courtier, ni hors délai', () => {
  for (const x of [{ consentementPartenaire: '' }, { consentementPartenaire: 'non' }, { consentementPartenairePour: 'ancien' }, { statut: 'perdu', etapes: { perdu: T } }, { statut: 'nouveau', etapes: { nouveau: T } }, { etapes: { soumis: '2026-02-01' } }, { etapes: undefined }, { source_partner_id: '' }])
    assert.equal(nouvelles(x).length, 0, JSON.stringify(x))
  for (const x of [{ industrie: 'notaire' }, { statut: 'non_interesse' }]) assert.equal(nouvelles({}, x).length, 0, JSON.stringify(x))
  // Consentement retiré après l'approbation : le message disparaît.
  const ok = passer().liste.map((b) => ({ ...b, statut: 'approuve', decideLe: T }))
  assert.equal(nouvelles({ consentementPartenaire: 'non' }, {}, ok).length, 0)
  assert.deepEqual(partagesADemander([{ ...C, consentementPartenairePour: 'ancien' }, { ...C, consentementPartenaire: 'non' }, C], [P], T).length, 1)
})

test('tous les messages passent la conformité, sans aucun détail financier', () => {
  for (const reglages of [AVEC, REGLAGES_DEPART]) for (const langue of ['francais', 'anglais']) for (const courriel of ['', 'a@exemple.invalid'])
    for (const statut of ['appel_fait', 'documents', 'soumis', 'approuve', 'notaire', 'client_a_vie']) {
      const c = { statut, etapes: { [statut]: T } }
      const p = { langue, courriel, telephone: '613-555-0100' }
      const [b] = nouvelles(c, p, [], reglages)
      const constats = verifier(b, { client: { ...C, ...c }, partenaire: { ...P, ...p }, reglages })
      assert.equal(estBloque(constats), false, JSON.stringify([constats, b.texte]))
      assert.ok(!/480|420|\$/.test(b.texte))
      assert.equal(peutEnvoyer(b, reglages), reglages.aPermis, 'fermé sans permis')
      if (statut === 'approuve') assert.match(b.texte, /confirmation écrite|written confirmation/)
    }
})

test('conformité : bloque les détails financiers et le consentement absent', () => {
  const [b] = nouvelles()
  const v = (plus, client = C) => estBloque(verifier({ ...b, texte: `${plus}\n${b.texte}` }, { client, partenaire: P, reglages: AVEC }))
  for (const x of ['On se parle bientôt.', 'Appelez-moi au 613 555 0100.', 'La signature est en mars 2026.']) assert.equal(v(x), false, x)
  for (const x of ['Il gagne 80 000 par année.', 'Sa mise de fonds est prête.', 'Son crédit est bon.', 'Prêt de 400000', 'Her income is fine.', 'Budget : 500 $']) assert.equal(v(x), true, x)
  assert.equal(v('', { ...C, consentementPartenaire: '' }), true)
  assert.equal(v('', { ...C, source_partner_id: 'p2' }), true)
  assert.equal(v('', null), true)
})

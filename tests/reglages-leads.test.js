import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { detacherOutlook, preparerMessage, rappelsClient } from '../src/parcours.js'
import { identiteLigne, lireReglages, signature, validerReglages } from '../src/reglages.js'
import { postToHtml } from '../infolettre.js'
import { champsDuLead, lireConsentement, lireProvince, lireTypeRevenu } from '../leads.js'

const R = { aPermis: true, nom: 'Zoé Fictive', titre: 'Courtière', titreAnglais: 'Broker', firme: 'Firme Test', permis: 'ABC 123' }

test('réglages : utilisés dans tous les messages, dans les deux langues', () => {
  const m = (langue) => preparerMessage({ nom: 'Test Fictif', langue }, { type: 'suivi' }, R)
  assert.match(m('francais').courriel, /Zoé Fictive\nCourtière\nFirme Test, ABC 123$/)
  assert.match(m('anglais').courriel, /Zoé Fictive\nBroker\nFirme Test, ABC 123$/)
  assert.match(m('francais').texto, /— Zoé Fictive, Courtière$/)
  assert.match(m('anglais').texto, /— Zoé Fictive, Broker$/)
  assert.match(signature({ ...R, titreAnglais: '' }, 'en'), /Courtière/, 'sans titre anglais : le titre français')
  assert.equal(identiteLigne(R), 'Zoé Fictive, Courtière (Firme Test, ABC 123)')
})

test('réglages : sans permis, seul le nom paraît', () => {
  for (const r of [lireReglages({}), lireReglages({ reglages: { ...R, aPermis: undefined } }), { ...R, aPermis: false }]) {
    const m = ['francais', 'anglais'].map((langue) => preparerMessage({ nom: 'Test Fictif', langue }, { type: 'suivi' }, r))
    const tout = [signature(r), signature(r, 'en'), identiteLigne(r), postToHtml({ titre: 'x' }, r), ...m.flatMap((x) => [x.courriel, x.texto])].join('\n')
    for (const x of [r.titre, r.titreAnglais, r.firme, r.permis]) assert.ok(!tout.includes(x), x)
    assert.match(identiteLigne(r), /pas de permis/)
  }
  assert.equal(validerReglages({ nom: 'Zoé' }).aPermis, false)
  assert.equal(validerReglages({ ...R, aPermis: 'oui' }).aPermis, false)
})

test('réglages : plus aucune identité en dur hors des valeurs de départ', async () => {
  for (const f of ['src/parcours.js', 'server.js', 'infolettre.js', 'src/components/Overview.jsx', 'src/App.jsx']) {
    assert.doesNotMatch(await fs.readFile(new URL('../' + f, import.meta.url), 'utf8'), /shelto|13568|Antoine/i, f)
  }
})

test('réglages : champs exigés, une ligne, liste fermée', () => {
  assert.throws(() => validerReglages({ ...R, firme: '  ' }), /Firme/)
  assert.throws(() => validerReglages({ ...R, nom: 'x'.repeat(121) }), /120/)
  assert.deepEqual(validerReglages({ ...R, nom: ' Zoé\nFictive ', autre: 'x' }), R)
  assert.equal(lireReglages({ reglages: R }).firme, 'Firme Test')
})

test('lead : nouveaux champs', () => {
  const x = champsDuLead(
    { nom: 'Lia Fictive', province: 'qc', typeRevenu: 'travailleur autonome', meilleurMoment: 'Soir', consentementContact: true, consentementContactDate: '2026-03-08' },
    '2026-03-10T15:00:00Z',
  )
  assert.equal(x.province, 'Québec')
  assert.equal(x.emprunteurs[0].typeEmploi, 'Travailleur autonome')
  assert.equal(x.meilleurMoment, 'Soir')
  assert.deepEqual([x.consentementContact, x.consentementContactDate], ['oui', '2026-03-08'])
  assert.ok(!('consentementNotes' in x) && !('consentementDate' in x), 'jamais le consentement des notes d’appel')
})

test('lead : ancien formulaire, rien n’est inventé', () => {
  const x = champsDuLead({ nom: 'Lia Fictive', ville: 'Ottawa' }, '2026-03-10T15:00:00Z')
  assert.deepEqual(
    [x.province, x.emprunteurs, x.meilleurMoment, x.consentementContact, x.consentementContactDate, x.source],
    ['', [], '', '', '', 'Formulaire du site'],
  )
  assert.equal(champsDuLead({ nom: { a: 1 } }, '').nom, '')
})

test('lead : date de consentement', () => {
  const d = (date, recu = '2026-03-10T15:00:00Z') =>
    champsDuLead({ consentementContact: 'oui', consentementContactDate: date }, recu).consentementContactDate
  assert.equal(d(undefined), '2026-03-10', 'à défaut : réception du courriel')
  assert.equal(d(undefined, '2026-03-10T02:00:00Z'), '2026-03-09', 'jour local, pas UTC')
  assert.equal(d('2026-03-10T02:00:00Z'), '2026-03-09')
  assert.equal(d('2030-01-01'), '2026-03-10', 'date future ignorée')
  assert.equal(d('n’importe quoi'), '2026-03-10')
})

test('lead : valeurs reconnues ou gardées telles quelles', () => {
  assert.deepEqual([true, 'Yes', 'on', false, 'non', '', undefined, 'peut-être'].map(lireConsentement), ['oui', 'oui', 'oui', 'non', 'non', '', '', ''])
  assert.deepEqual(['ONTARIO', 'quebec', 'BC', 'Ohio'].map(lireProvince), ['Ontario', 'Québec', 'Colombie-Britannique', 'Ohio'])
  assert.deepEqual(['Self-employed', 'retraitée', 'Locatif'].map(lireTypeRevenu), ['Travailleur autonome', 'Retraité', 'Locatif'])
})

test('Outlook : seules les relances disparues sont détachées', () => {
  const J = '2026-03-10'
  const c = { id: 'c1', statut: 'soumis', prochainSuivi: '2026-03-12', outlookRappels: { 'suivi:2026-03-12': { id: 'A' }, 'suivi:2026-03-01': { id: 'B' } } }
  assert.equal(rappelsClient(c, J).length, 1)
  const r = detacherOutlook(c, J)
  assert.deepEqual(r.retraits, [{ id: 'B', etiquette: 'c1|suivi:2026-03-01' }])
  assert.deepEqual(r.client.outlookRappels, { 'suivi:2026-03-12': { id: 'A' } })
  assert.equal(detacherOutlook(c, J, true).retraits.length, 2)
})

test('infolettre : pied de page selon les réglages', () => {
  const html = postToHtml({ titre: 'Essai', contenu: 'Bonjour' }, { ...R, firme: 'Firme & Test' })
  assert.match(html, /Zoé Fictive, Courtière \(Firme &amp; Test, ABC 123\)\. Pour te désabonner/)
})

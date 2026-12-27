import test from 'node:test'
import assert from 'node:assert/strict'
import {
  rappelsClient, lireNote, lireDate, lireStatut, masquerNumeros, cocherDocument, plusAns, preparerMessage,
} from '../src/parcours.js'

const J = '2026-03-10' // un mardi
const c = (x) => ({ id: 'x', nom: 'Test Fictif', ...x })
const vu = (x, jour = J) => rappelsClient(c(x), jour).map((r) => `${r.date} ${r.type}`)

test('nouveau : à appeler le jour même', () => {
  assert.deepEqual(vu({ statut: 'nouveau', etapes: { nouveau: J } }), [`${J} nouveau`])
  assert.deepEqual(vu({ statut: 'nouveau', etapes: { nouveau: J }, rappelsFaits: { [`nouveau:${J}`]: J } }), [])
})

test('documents manquants : 2 jours puis 5 jours', () => {
  const d = { statut: 'documents', documents: [{ nom: 'T4', demande: true, recu: false, demandeLe: '2026-03-08' }] }
  assert.deepEqual(vu(d), ['2026-03-10 documents', '2026-03-13 documents'])
  assert.deepEqual(vu(d, '2026-03-13'), ['2026-03-13 documents'], 'à J+5, J+2 disparaît')
  const [premier] = rappelsClient(c(d), J)
  assert.deepEqual(vu({ ...d, rappelsFaits: { [premier.cle]: J } }), ['2026-03-13 documents'])
  d.documents[0] = cocherDocument(d.documents[0], 'recu', true, J)
  assert.deepEqual(vu(d), [])
})

test('condition : 7 jours avant chaque date, seulement une fois approuvé', () => {
  const conditions = [
    { id: 'a', nom: 'Financement', date: '2026-03-20' },
    { id: 'b', nom: 'Évaluation', date: '2026-04-01' },
    { id: 'c', nom: 'Faite', date: '2026-04-01', remplie: true },
    { id: 'd', nom: 'Serrée', date: '2026-03-12', ajouteeLe: J },
  ]
  assert.deepEqual(vu({ statut: 'approuve', conditions }), [
    '2026-03-13 condition', '2026-03-25 condition', `${J} condition`,
  ])
  assert.deepEqual(vu({ statut: 'soumis', conditions }), [])
})

test('client à vie : 30 jours puis chaque année, sans accumulation', () => {
  const x = { statut: 'client_a_vie', dateCloture: '2026-02-08' }
  assert.deepEqual(vu(x), ['2026-03-10 suivi_30', '2027-02-08 suivi_annuel'])
  assert.deepEqual(vu(x, '2029-02-08'), ['2029-02-08 suivi_annuel', '2030-02-08 suivi_annuel'])
  assert.equal(plusAns('2024-02-29', 1), '2025-02-28')
})

test('fin de terme : 180, 120 et 60 jours', () => {
  const x = { statut: 'client_a_vie', renouvellement: '2026-12-31' }
  assert.deepEqual(vu(x), ['2026-07-04 terme', '2026-09-02 terme', '2026-11-01 terme'])
  assert.deepEqual(vu({ ...x, statut: 'perdu' }), [])
})

test('note : format convenu', () => {
  assert.deepEqual(
    lireNote(
      '**Date de l’appel :** 9 mars 2026\n- Statut : Appel fait\nRésumé : Achat à Ottawa.\nBudget 450 000 $.\nProchaine action : Envoyer la liste\nDate de relance : vendredi',
      J,
    ),
    { date: '2026-03-09', statut: 'appel_fait', resume: 'Achat à Ottawa.\nBudget 450 000 $.', prochaineAction: 'Envoyer la liste', relance: '2026-03-13' },
  )
})

test('note : sans étiquettes, tableau, champs inconnus', () => {
  assert.equal(lireNote('2026-03-09\nSoumis\nTout est complet\nAttendre\ndans 3 jours', J).relance, '2026-03-12')
  assert.equal(lireNote('| Date | 2026-03-09 |\n|---|---|\n| Statut | Notaire |', J).statut, 'notaire')
  const n = lireNote('Le client rappelle demain, il hésite.', J)
  assert.deepEqual([n.date, n.statut, n.relance], ['', '', ''], 'rien n’est inventé')
  assert.equal(n.resume, 'Le client rappelle demain, il hésite.')
  assert.equal(lireNote('Date de relance : à confirmer', J).relance, '')
})

test('dates et statuts', () => {
  assert.equal(lireDate('28 décembre', '2026-01-03', 'passe'), '2025-12-28')
  assert.equal(lireDate('5 janvier', '2026-12-27'), '2027-01-05')
  assert.equal(lireDate('March 5, 2026', J), '2026-03-05')
  assert.equal(lireDate('05/03/2026', J), '2026-03-05')
  assert.equal(lireDate('31/02/2026', J), '')
  assert.equal(lireDate('mardi', J), '2026-03-17')
  assert.equal(lireStatut('Pré-approuvé'), 'documents')
  assert.equal(lireStatut('Approuvé'), 'approuve')
  assert.equal(lireStatut('pas encore soumis'), '')
})

test('masque NAS, comptes et cartes, sans toucher au reste', () => {
  for (const t of ['NAS 046 454 286', '046-454-286', '046454286', '4500 1234 5678 9010', '12345-678-1234567', 'compte 1234567', 'NAS: 046454286']) {
    assert.match(masquerNumeros(t), /masqué/, t)
  }
  for (const t of ['613-555-0101', '613 555 0101', '6135550101', '450 000 $', '1 250 000 $', 'compte 45000 $', '450 000 2026-12-27', 'relance 2026-03-09', 'compte de taxes 2026']) {
    assert.equal(masquerNumeros(t), t)
  }
})

test('message : bonne langue, documents listés', () => {
  const x = c({ langue: 'anglais', statut: 'documents', documents: [{ nom: 'T4', demande: true, demandeLe: J }] })
  const m = preparerMessage(x, rappelsClient(x, J)[0])
  assert.match(m.courriel, /^Hello Test,[\s\S]*- T4[\s\S]*secure portal/)
})

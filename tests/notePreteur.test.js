import test from 'node:test'
import assert from 'node:assert/strict'
import { brouillonPreteur, chiffresAbsents, resteAFaire } from '../src/notePreteur.js'

const JOUR = '2026-12-28'
const C = {
  nom: 'Julie Fictive', telephone: '555-0142', courriel: 'julie@exemple.invalid', projet: 'Achat d’une propriété', ville: 'Ottawa', province: 'Ontario',
  echeancier: 'D’ici 3 à 6 mois', prixVise: '480000', miseDeFonds: '48000', miseProvenance: 'Épargne', dettes: 'Prêt auto : 410 $ par mois',
  emprunteurs: [{ nom: '', typeEmploi: 'Salarié temps plein', revenu: '82000' }, { nom: 'Marc Fictif', typeEmploi: 'Travailleur autonome', revenu: '58000' }],
  calcul: { taux: '4.5', amortissement: '25', taxes: '4200', chauffage: '120', condo: '', paiements: '410', soldes: '0' },
  documents: [{ nom: 'Talons de paie', recu: true }, { nom: 'Lettre d’emploi' }],
  notes: [{ text: 'Confidence privée au téléphone' }],
}

test('dossier complet : mêmes chiffres que l’onglet Calculs', () => {
  const t = brouillonPreteur(C, JOUR)
  for (const x of ['Prix visé : 480 000 $', '48 000 $ (10,0 % du prix)', 'Julie Fictive : Salarié temps plein, revenu annuel de 82 000 $', 'ABD 29,6 % et ATD 33,1 %, calculés à 6,5 %', 'paiement de 2 465 $', 'Reçus, à vérifier : Talons de paie', 'À recevoir : Lettre d’emploi', 'Revenu de Marc Fictif (travailleur autonome)']) {
    assert.ok(t.includes(x), `${x}\n${t}`)
  }
  assert.ok(!/à demander/.test(t))
  assert.equal(resteAFaire(t), 1) // les forces, à écrire soi-même
  assert.deepEqual(chiffresAbsents(t, C), [])
})

test('ni notes d’appel, ni coordonnées, ni titre d’agent', () => {
  assert.ok(!/Confidence|555-0142|exemple\.invalid|agent|courtier/i.test(brouillonPreteur(C, JOUR)))
})

test('ce qui manque est à demander, jamais inventé', () => {
  const t = brouillonPreteur({ nom: 'Test Fictif', emprunteurs: [{}, {}] }, JOUR)
  assert.match(t, /Ratios à calculer\. Il manque : prix visé/)
  assert.match(t, /Test Fictif : emploi à demander, revenu annuel à demander/)
  assert.ok(!/ABD|\d \$/.test(t))
  assert.ok(resteAFaire(t) >= 8)
  assert.match(brouillonPreteur({}, JOUR), /emploi et revenu à demander/)
})

test('refinancement : pas de ratios d’achat ni de mise de fonds', () => {
  const t = brouillonPreteur({ ...C, projet: 'Refinancement' }, JOUR)
  assert.ok(!/ABD|MISE DE FONDS|Prix visé/.test(t))
  assert.match(t, /Prix ou valeur : 480 000 \$/)
})

test('fiche changée depuis : les chiffres dépassés sont signalés', () => {
  const t = brouillonPreteur(C, JOUR)
  assert.deepEqual(chiffresAbsents(t, { ...C, prixVise: '900000' }), ['prix', 'paiement', 'ABD', 'ATD'])
  const lourd = brouillonPreteur({ ...C, prixVise: '900000' }, JOUR)
  assert.match(lourd, /Mise de fonds sous le minimum de 65 000 \$/)
  assert.match(lourd, /Ratios au-dessus/)
})

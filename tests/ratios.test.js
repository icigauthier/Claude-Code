import test from 'node:test'
import assert from 'node:assert/strict'
import { avisCalcul, calculer, lireFiche, miseMinimale, nombre, paiementMensuel, prixMaximal, scenarios } from '../src/ratios.js'

const D = { prix: 480000, mise: 48000, revenu: 130000, taux: 4.5, amortissement: 25, taxes: 4200, chauffage: 120, condo: 0, paiements: 410, soldes: 2000 }
const pres = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)

test('mise minimale : exemple officiel de la SCHL et seuil de 1,5 M', () => {
  assert.equal(miseMinimale(760000), 51000)
  assert.equal(miseMinimale(500000), 25000)
  assert.equal(miseMinimale(1499999) < 125001, true)
  assert.equal(miseMinimale(1500000), 300000)
})

test('paiement : composé deux fois par année', () => {
  pres(paiementMensuel(400000, 5, 25), 2326.42)
  // Vérification indépendante : le solde tombe à zéro après 300 paiements.
  const p = paiementMensuel(400000, 5, 25)
  let solde = 400000
  for (let i = 0; i < 300; i++) solde = solde * 1.025 ** (1 / 6) - p
  pres(solde, 0, 0.01)
  assert.equal(paiementMensuel(0, 5, 25), 0)
})

test('ratios : refaits à la main', () => {
  const r = calculer(D)
  assert.deepEqual([r.rpv, r.tauxPrime, r.prime, r.pret, r.tauxTest], [90, 3.1, 13392, 445392, 6.5])
  const logement = paiementMensuel(445392, 6.5, 25) + 350 + 120
  pres(r.abd, (logement / (130000 / 12)) * 100)
  pres(r.atd, ((logement + 410 + 60) / (130000 / 12)) * 100)
  pres(calculer({ ...D, condo: 400 }).abd - r.abd, (200 / (130000 / 12)) * 100)
})

test('primes et taux du test', () => {
  const t = (mise, plus) => calculer({ ...D, prix: 400000, mise, ...plus }).tauxPrime
  assert.deepEqual([t(80000), t(79999), t(60000), t(40000), t(20000)], [0, 2.8, 2.8, 3.1, 4])
  pres(t(20000, { amortissement: 30 }), 4.2, 1e-9)
  assert.equal(t(80000, { amortissement: 30 }), 0)
  assert.deepEqual([3, 3.25, 4].map((taux) => calculer({ ...D, taux }).tauxTest), [5.25, 5.25, 6])
  assert.equal(calculer({ ...D, mise: 23999 }).miseOk, false)
})

test('prix maximal : juste sous la limite, et zéro si les dettes prennent tout', () => {
  for (const x of [D, { ...D, mise: 200000 }, { ...D, amortissement: 30 }, { ...D, mise: 25000, revenu: 400000 }, { ...D, mise: 200000, revenu: 900000 }]) {
    const m = prixMaximal(x)
    const ok = (prix) => { const r = calculer({ ...x, prix }); return r.miseOk && r.ratiosOk }
    assert.ok(m > 0 && ok(m) && !ok(m + 1000), String(m))
  }
  assert.equal(prixMaximal({ ...D, mise: 25000, revenu: 400000 }), 500000)
  assert.equal(prixMaximal({ ...D, paiements: 9000 }), 0)
})

test('fiche : rien n’est supposé, 0 et vide sont différents', () => {
  assert.deepEqual([nombre(''), nombre('0'), nombre('480 000 $'), nombre('4,5'), nombre('environ 5')], [null, 0, 480000, 4.5, null])
  const c = { prixVise: '480000', miseDeFonds: '48000', projet: 'Achat d’une propriété', emprunteurs: [{ nom: 'Sophie', revenu: '82000' }, { nom: 'Marc', typeEmploi: 'Travailleur autonome', revenu: '' }], calcul: { taux: '4.5', taxes: '4200', chauffage: '120', paiements: '410' } }
  const r = lireFiche(c)
  assert.deepEqual(r.manque, ['solde des cartes et marges (0 si aucun)'])
  assert.equal(r.avis.length, 2)
  assert.equal(lireFiche({ ...c, calcul: { ...c.calcul, soldes: '0' } }).manque.length, 0)
  assert.equal(lireFiche({ projet: 'Refinancement' }).horsSujet, true)
  assert.match(lireFiche(c, '2027-09-01').avis.at(-1), /plus de 6 mois/)
  assert.ok(lireFiche({}).manque.length >= 6)
})

test('scénarios et avertissements', () => {
  assert.deepEqual(scenarios(D).map((s) => s.nom), ['Situation actuelle', 'Amortissement de 30 ans', 'Mise de fonds de 20 %', 'Dettes payées au complet'])
  assert.equal(scenarios({ ...D, mise: 96000, paiements: 0, soldes: 0 }).length, 2)
  const a = (x, p) => avisCalcul({ ...D, ...x }, calculer({ ...D, ...x }), p).join('\n')
  assert.match(a({}, 'Ontario'), /1071 \$ à payer comptant/)
  assert.match(a({ amortissement: 30 }, 'Alberta'), /premier achat ou une propriété neuve/)
  assert.match(a({ mise: 96000 }, 'Ontario'), /repères/)
  assert.match(a({ prix: 1600000 }, 'Ontario'), /1,5 million/)
})

// Ratios d'endettement pour l'ACHAT d'une résidence à habiter (1 ou 2 logements).
// Une estimation pour préparer un dossier : jamais une approbation.
//
// Sources : SCHL (« Calculating GDS / TDS », « CMHC Purchase », « CMHC Home
// Start », « Premium information ») et BSIF (taux admissible minimal).
export const REGLES = {
  verifiees: '2026-12-27',
  abdMax: 39,
  atdMax: 44,
  marge: 2, // points ajoutés au taux du contrat
  plancher: 5.25,
  prixMaxAssure: 1500000, // le prix doit être SOUS ce montant
  partCondo: 0.5,
  partSolde: 0.03, // cartes et marges non garanties : 3 % du solde par mois
  primes: [[80, 0], [85, 2.8], [90, 3.1], [95, 4]], // RPV maximal → % du prêt
  surprime30: 0.2,
}
const TAXE_PRIME = { Ontario: 0.08 }
const AUTRES_TAXES = ['Québec', 'Saskatchewan']

// '' = inconnu, à ne jamais confondre avec 0.
export function nombre(v) {
  const x = String(v ?? '').replace(/[\s$\u00a0\u202f]/g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(x) ? Number(x) : null
}
const cents = (x) => Math.round(x * 100) / 100

export function miseMinimale(prix) {
  if (prix >= REGLES.prixMaxAssure) return prix * 0.2
  return Math.min(prix, 500000) * 0.05 + Math.max(0, prix - 500000) * 0.1
}

// Taux fixe canadien : intérêt composé deux fois par année, paiement mensuel.
export function paiementMensuel(pret, taux, annees) {
  if (pret <= 0) return 0
  const n = annees * 12
  const r = (1 + taux / 200) ** (1 / 6) - 1
  return r === 0 ? pret / n : (pret * r) / (1 - (1 + r) ** -n)
}

// d : { prix, mise, revenu, taux, amortissement, taxes (an), chauffage, condo, paiements (mois), soldes }
export function calculer(d) {
  const base = Math.max(0, d.prix - d.mise)
  const rpv = d.prix > 0 ? (base / d.prix) * 100 : 0
  const miseMin = miseMinimale(d.prix)
  const assure = rpv > 80
  const tauxPrime = !assure ? 0
    : (REGLES.primes.find(([max]) => rpv <= max + 1e-9)?.[1] ?? 4) + (d.amortissement > 25 ? REGLES.surprime30 : 0)
  const prime = cents((base * tauxPrime) / 100)
  const pret = base + prime
  const tauxTest = Math.max(d.taux + REGLES.marge, REGLES.plancher)
  const logement = paiementMensuel(pret, tauxTest, d.amortissement) + d.taxes / 12 + d.chauffage + d.condo * REGLES.partCondo
  const dettes = d.paiements + d.soldes * REGLES.partSolde
  const mois = d.revenu / 12
  const abd = (logement / mois) * 100
  const atd = ((logement + dettes) / mois) * 100
  return {
    base, rpv, miseMin, assure, tauxPrime, prime, pret, tauxTest, abd, atd,
    paiement: cents(paiementMensuel(pret, d.taux, d.amortissement)),
    miseOk: d.mise + 0.005 >= miseMin,
    // Même arrondi qu'à l'écran : 39,0 % affiché = respecté.
    ratiosOk: Math.round(abd * 10) / 10 <= REGLES.abdMax && Math.round(atd * 10) / 10 <= REGLES.atdMax,
  }
}

// Prix le plus haut où la mise suffit et où les ratios passent, au millier près.
export function prixMaximal(d) {
  const ok = (prix) => {
    const r = calculer({ ...d, prix })
    return r.miseOk && r.ratiosOk
  }
  let bas = 0
  let haut = 20000 // en milliers
  if (!ok(1000)) return 0
  while (haut - bas > 1) {
    const m = Math.floor((bas + haut) / 2)
    if (ok(m * 1000)) bas = m
    else haut = m
  }
  return bas * 1000
}

const HORS_SUJET = /renouvellement|refinancement|transfert|investissement/i

// Fiche client → données, ce qui manque, avertissements.
export function lireFiche(c, today = REGLES.verifiees) {
  const k = c.calcul || {}
  const emprunteurs = c.emprunteurs || []
  const revenus = emprunteurs.map((e) => nombre(e?.revenu))
  const d = {
    prix: nombre(c.prixVise), mise: nombre(c.miseDeFonds),
    revenu: revenus.some((x) => x > 0) ? revenus.reduce((s, x) => s + (x || 0), 0) : null,
    taux: nombre(k.taux), amortissement: Number(k.amortissement) === 30 ? 30 : 25,
    taxes: nombre(k.taxes), chauffage: nombre(k.chauffage), condo: nombre(k.condo) ?? 0,
    paiements: nombre(k.paiements), soldes: nombre(k.soldes),
  }
  const manque = [
    !d.prix && 'prix visé', d.mise === null && 'mise de fonds', !d.revenu && 'revenu annuel',
    !d.taux && 'taux du prêt', d.taxes === null && 'taxes foncières', d.chauffage === null && 'chauffage',
    d.paiements === null && 'paiements de dettes (0 si aucun)', d.soldes === null && 'solde des cartes et marges (0 si aucun)',
  ].filter(Boolean)
  const avis = []
  emprunteurs.forEach((e, i) => {
    if (i > 0 && (e?.nom || e?.typeEmploi) && !revenus[i]) avis.push(`Le revenu de ${e.nom || `l’emprunteur ${i + 1}`} n’est pas inscrit : il n’est pas compté.`)
    if (/autonome|incorpor/i.test(e?.typeEmploi || '')) avis.push(`${e.nom || `Emprunteur ${i + 1}`} : revenu de travailleur autonome ou incorporé, le prêteur décide du montant accepté.`)
  })
  if (Date.parse(today) - Date.parse(REGLES.verifiees) > 183 * 864e5) avis.push('Les règles de ce calcul datent de plus de 6 mois : demande à Claude de les revérifier.')
  return { d, manque, avis, horsSujet: HORS_SUJET.test(c.projet || '') }
}

export function scenarios(d) {
  const autre = d.amortissement === 30 ? 25 : 30
  const vingt = Math.ceil(d.prix * 0.2)
  return [
    { nom: 'Situation actuelle', d },
    { nom: `Amortissement de ${autre} ans`, d: { ...d, amortissement: autre } },
    d.mise < vingt && { nom: 'Mise de fonds de 20 %', d: { ...d, mise: vingt } },
    d.paiements + d.soldes > 0 && { nom: 'Dettes payées au complet', d: { ...d, paiements: 0, soldes: 0 } },
  ].filter(Boolean).map((s) => ({ ...s, r: calculer(s.d), max: prixMaximal(s.d) }))
}

export function avisCalcul(d, r, province) {
  const out = []
  if (r.assure && d.prix >= REGLES.prixMaxAssure) out.push('À 1,5 million ou plus, l’assurance prêt n’est pas offerte : il faut au moins 20 % de mise de fonds.')
  if (r.assure) out.push('30 ans avec moins de 20 % de mise : seulement pour un premier achat ou une propriété neuve.')
  if (r.prime && TAXE_PRIME[province]) out.push(`Taxe de 8 % sur la prime (${province}) : ${Math.round(r.prime * TAXE_PRIME[province])} $ à payer comptant, elle ne s’ajoute pas au prêt.`)
  if (r.prime && AUTRES_TAXES.includes(province)) out.push(`Une taxe provinciale s’applique à la prime (${province}) : à payer comptant, montant à vérifier.`)
  if (!r.assure) out.push('Prêt non assuré : 39 % et 44 % sont des repères, chaque prêteur fixe ses limites.')
  return out
}

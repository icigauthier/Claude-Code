import { REGLES, avisCalcul, calculer, lireFiche, prixMaximal, scenarios } from '../ratios.js'
import { fmtDate, fmtMoney, todayISO } from '../format.js'

const pct = (x) => `${x.toLocaleString('fr-CA', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
const taux = (x) => `${x.toLocaleString('fr-CA', { maximumFractionDigits: 3 })} %`

function Ratio({ nom, aide, valeur, max }) {
  const ok = Math.round(valeur * 10) / 10 <= max
  return (
    <div className={`ratio ${ok ? 'ratio--ok' : 'ratio--non'}`}>
      <span className="field__label">{nom}</span>
      <strong>{pct(valeur)}</strong>
      <small>{ok ? '✓ Sous' : '✕ Au-dessus de'} {max} %</small>
      <small>{aide}</small>
    </div>
  )
}

// Onglet « Calculs » : tout vient de la fiche, rien n'est supposé.
export default function Ratios({ f, maj, Montant }) {
  const k = f.calcul || {}
  const set = (cle, v) => maj({ calcul: { ...k, [cle]: v } })
  const { d, manque, avis, horsSujet } = lireFiche(f, todayISO())
  const champ = (cle, libelle) => (
    <label className="field"><span className="field__label">{libelle}</span><Montant value={k[cle]} onChange={(v) => set(cle, v)} /></label>
  )
  if (horsSujet) {
    return <p className="avis">Ce calcul vise l’achat d’une résidence à habiter. Il ne convient pas à un projet « {f.projet} ».</p>
  }
  const r = manque.length ? null : calculer(d)
  return (
    <>
      <p className="aide">Prix : {fmtMoney(d.prix)} · Mise de fonds : {fmtMoney(d.mise)} · Revenu total : {fmtMoney(d.revenu)}. Ces montants se changent dans l’onglet Fiche.</p>
      <div className="grid2">
        <label className="field">
          <span className="field__label">Taux du prêt (%)</span>
          <input inputMode="decimal" value={k.taux || ''} placeholder="Ex. : 4,5" onChange={(e) => set('taux', e.target.value.replace(',', '.').replace(/[^\d.]/g, '').match(/^\d{0,2}(\.\d{0,3})?/)[0])} />
        </label>
        <label className="field">
          <span className="field__label">Amortissement</span>
          <select value={d.amortissement} onChange={(e) => set('amortissement', e.target.value)}>
            <option value={25}>25 ans</option><option value={30}>30 ans</option>
          </select>
        </label>
        {champ('taxes', 'Taxes foncières par année')}
        {champ('chauffage', 'Chauffage par mois')}
        {champ('condo', 'Frais de condo par mois (vide si aucun)')}
        {champ('paiements', 'Paiements par mois : auto, prêts (0 si aucun)')}
        {champ('soldes', 'Solde total des cartes et marges (0 si aucun)')}
      </div>
      {f.dettes && <p className="aide">Dettes notées dans la fiche : {f.dettes}</p>}

      {!r ? <p className="avis">À demander avant de calculer : {manque.join(', ')}.</p> : (
        <>
          <div className="ratios">
            <Ratio nom="ABD" aide="Logement ÷ revenu" valeur={r.abd} max={REGLES.abdMax} />
            <Ratio nom="ATD" aide="Logement + dettes ÷ revenu" valeur={r.atd} max={REGLES.atdMax} />
            <div className="ratio">
              <span className="field__label">Paiement par mois</span>
              <strong>{fmtMoney(r.paiement)}</strong>
              <small>au taux de {taux(d.taux)}</small>
              <small>Ratios testés à {taux(r.tauxTest)}</small>
            </div>
            <div className="ratio">
              <span className="field__label">Prix maximal estimé</span>
              <strong>{prixMaximal(d) ? fmtMoney(prixMaximal(d)) : 'Aucun'}</strong>
              <small>mêmes mise, taxes et dettes</small>
            </div>
          </div>
          {!r.miseOk && <p className="avis">Mise de fonds trop basse : il faut au moins {fmtMoney(Math.ceil(r.miseMin))} pour ce prix.</p>}
          <p className="aide">
            Prêt : {fmtMoney(r.base)}{r.prime > 0 && ` + prime d’assurance de ${fmtMoney(r.prime)} (${taux(r.tauxPrime)})`} = {fmtMoney(r.pret)}.
          </p>
          <div className="tableau">
            <table>
              <thead><tr><th>Scénario</th><th>Paiement</th><th>ABD</th><th>ATD</th><th>Prix maximal</th></tr></thead>
              <tbody>
                {scenarios(d).map((s) => (
                  <tr key={s.nom}>
                    <td>{s.nom}</td><td>{fmtMoney(s.r.paiement)}</td><td>{pct(s.r.abd)}</td><td>{pct(s.r.atd)}</td>
                    <td>{s.max ? fmtMoney(s.max) : 'Aucun'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {[...avis, ...(r ? avisCalcul(d, r, f.province) : [])].map((x) => <p className="aide" key={x}>• {x}</p>)}
      <p className="aide">
        Estimation pour te préparer, à taux fixe. Ce n’est ni une approbation ni une recommandation : le prêteur décide.
        Règles SCHL et BSIF vérifiées le {fmtDate(REGLES.verifiees)}.
      </p>
    </>
  )
}

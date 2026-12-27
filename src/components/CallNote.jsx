import { useState } from 'react'
import { STAGES, RAISONS_PERDU } from '../constants.js'
import { lireNote, masquerNumeros } from '../parcours.js'
import { fmtDate, todayISO } from '../format.js'

const EXEMPLE = `Date : 
Statut : 
Résumé : 
Prochaine action : 
Date de relance : `

// Coller une note → le CRM remplit → tu valides → c'est ajouté à l'historique.
export default function CallNote({ consentement, onSave }) {
  const [texte, setTexte] = useState('')
  const [n, setN] = useState(null)
  const [masque, setMasque] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  function analyser() {
    const propre = masquerNumeros(texte)
    setMasque(propre !== texte)
    setTexte(propre)
    setN({ raisonPerdu: '', ...lireNote(propre, todayISO()) })
    setErr('')
  }
  const set = (k) => (e) => setN((s) => ({ ...s, [k]: e.target.value }))

  const manque = n
    ? [
        !n.date && 'date', !n.statut && 'statut', !n.resume.trim() && 'résumé',
        n.statut === 'perdu' && !n.raisonPerdu && 'raison de la perte',
      ].filter(Boolean)
    : []

  async function enregistrer() {
    setSaving(true)
    setErr('')
    try {
      await onSave(n)
      setN(null)
      setTexte('')
      setMasque(false)
    } catch (e) {
      setErr(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="note-appel">
      {consentement !== 'oui' && (
        <p className="avis">
          {consentement === 'non'
            ? 'Ce client a refusé les notes d’appel.'
            : 'Consentement aux notes d’appel non inscrit dans la fiche.'}
        </p>
      )}
      {!n ? (
        <>
          <label className="field">
            <span className="field__label">Coller une note d’appel</span>
            <textarea rows={7} placeholder={EXEMPLE} value={texte} onChange={(e) => setTexte(e.target.value)} />
          </label>
          <button type="button" className="btn btn--primary" onClick={analyser} disabled={!texte.trim()}>
            Remplir les champs
          </button>
        </>
      ) : (
        <>
          <h3>Vérifie avant d’enregistrer</h3>
          {masque && <p className="avis">Un numéro qui ressemblait à un NAS, un compte ou une carte a été masqué.</p>}
          <div className="grid2">
            <label className="field">
              <span className="field__label">Date de l’appel</span>
              <input type="date" value={n.date} onChange={set('date')} />
            </label>
            <label className="field">
              <span className="field__label">Nouveau statut</span>
              <select value={n.statut} onChange={set('statut')}>
                <option value="">— À choisir —</option>
                {STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </label>
          </div>
          {n.statut === 'perdu' && (
            <label className="field">
              <span className="field__label">Raison de la perte</span>
              <select value={n.raisonPerdu} onChange={set('raisonPerdu')}>
                <option value="">— Choisir —</option>
                {RAISONS_PERDU.map((r) => <option key={r}>{r}</option>)}
              </select>
            </label>
          )}
          <label className="field">
            <span className="field__label">Résumé</span>
            <textarea rows={4} value={n.resume} onChange={set('resume')} />
          </label>
          <div className="grid2">
            <label className="field">
              <span className="field__label">Prochaine action</span>
              <input value={n.prochaineAction} onChange={set('prochaineAction')} />
            </label>
            <label className="field">
              <span className="field__label">Date de relance {n.relance ? `(${fmtDate(n.relance)})` : '(vide)'}</span>
              <input type="date" value={n.relance} onChange={set('relance')} />
            </label>
          </div>
          {manque.length > 0 && <p className="avis">À compléter : {manque.join(', ')}.</p>}
          {err && <p className="avis" role="alert">{err}</p>}
          <div className="ligne-boutons">
            <button type="button" className="btn btn--ghost" onClick={() => setN(null)}>Revenir au texte</button>
            <button type="button" className="btn btn--primary" onClick={enregistrer} disabled={saving || manque.length > 0}>
              {saving ? 'Enregistrement…' : 'Valider et enregistrer la note'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

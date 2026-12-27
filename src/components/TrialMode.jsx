import { useState } from 'react'
import { fmtDate } from '../format.js'

export default function TrialMode({ accordFirme, onChange }) {
  const [err, setErr] = useState('')
  async function changer(accorde) {
    if (accorde && !confirm('Ta firme t’a donné son accord ÉCRIT pour garder des renseignements de clients dans ce CRM ?')) return
    setErr('')
    try {
      await onChange(accorde)
    } catch (e) {
      setErr(e.message)
    }
  }
  return (
    <section className="reglages__bloc" aria-label="Mode essai">
      <h3>Mode essai</h3>
      {accordFirme ? (
        <p>Accord de la firme noté le {fmtDate(accordFirme)}. La bannière disparaît quand ton permis est aussi noté.</p>
      ) : (
        <p className="aide">Une bannière rappelle de garder seulement des clients fictifs. Garde l’accord écrit de ta firme dans tes dossiers.</p>
      )}
      {err && <p className="avis" role="alert">{err}</p>}
      <div>
        <button type="button" className="btn btn--ghost" onClick={() => changer(!accordFirme)}>
          {accordFirme ? 'Revenir au mode essai' : 'Ma firme a donné son accord'}
        </button>
      </div>
    </section>
  )
}

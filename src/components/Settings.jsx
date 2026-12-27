import { useState } from 'react'
import { REGLAGES_LIBELLES, champObligatoire, identiteLigne, signature } from '../reglages.js'

const EXEMPLES = {
  titreAnglais: 'Pour les clients anglophones',
  permis: 'Vérifie que c’est le bon numéro, avec l’organisme',
}

export default function Settings({ reglages, onSave, children }) {
  const [f, setF] = useState(reglages)
  const [info, setInfo] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const change = f.aPermis !== reglages.aPermis || Object.keys(REGLAGES_LIBELLES).some((k) => f[k] !== reglages[k])

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    setErr('')
    setInfo('')
    try {
      setF(await onSave(f))
      setInfo('Enregistré.')
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="reglages">
      <form className="reglages__bloc" onSubmit={submit}>
        <h3>Ton identité</h3>
        <p className="aide">Utilisée dans la signature des messages préparés et au bas de l’infolettre.</p>
        <label className="case">
          <input
            type="checkbox"
            checked={f.aPermis}
            onChange={(e) => {
              setF((s) => ({ ...s, aPermis: e.target.checked }))
              setInfo('')
            }}
          />
          J’ai mon permis et je suis rattaché à ma firme
        </label>
        {!f.aPermis && (
          <p className="avis">Sans permis, seul ton nom paraît. Le contenu dit que tu n’offres pas de services, et l’agent Relances est en pause.</p>
        )}
        {Object.entries(REGLAGES_LIBELLES).filter(([k]) => k === 'nom' || f.aPermis).map(([k, libelle]) => (
          <label className="field" key={k}>
            <span className="field__label">{libelle}</span>
            <input
              value={f[k]}
              maxLength={120}
              required={champObligatoire(k, f.aPermis)}
              onChange={(e) => {
                setF((s) => ({ ...s, [k]: e.target.value }))
                setInfo('')
              }}
            />
            {EXEMPLES[k] && <small className="aide">{EXEMPLES[k]}</small>}
          </label>
        ))}
        {err && <p className="avis" role="alert">{err}</p>}
        <div className="reglages__pied">
          <button className="btn btn--primary" disabled={saving || !change}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          <span role="status">{info || (change ? 'Changements non enregistrés' : '')}</span>
        </div>
      </form>
      <section className="reglages__bloc" aria-label="Aperçu">
        <h3>Aperçu</h3>
        <span className="field__label">Courriel en français</span>
        <pre>{signature(f, 'fr')}</pre>
        <span className="field__label">Courriel en anglais</span>
        <pre>{signature(f, 'en')}</pre>
        <span className="field__label">Bas de l’infolettre</span>
        <pre>{identiteLigne(f)}</pre>
      </section>
      {children}
    </div>
  )
}

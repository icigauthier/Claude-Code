import { useState } from 'react'
import { REGLAGES_LIBELLES, identiteLigne, signature } from '../reglages.js'

const EXEMPLES = {
  titreAnglais: 'Pour les clients anglophones',
  permis: 'Écris-le comme il doit paraître, avec l’organisme',
}

export default function Settings({ reglages, onSave, children }) {
  const [f, setF] = useState(reglages)
  const [info, setInfo] = useState('')
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const change = Object.keys(REGLAGES_LIBELLES).some((k) => f[k] !== reglages[k])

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
        {Object.entries(REGLAGES_LIBELLES).map(([k, libelle]) => (
          <label className="field" key={k}>
            <span className="field__label">{libelle}</span>
            <input
              value={f[k]}
              maxLength={120}
              required={k !== 'titreAnglais'}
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

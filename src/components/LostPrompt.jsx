import { useEffect, useState } from 'react'
import { RAISONS_PERDU } from '../constants.js'

// Demande la raison avant de déplacer un dossier vers « Perdu ».
export default function LostPrompt({ client, onConfirm, onCancel }) {
  const [raison, setRaison] = useState('')
  const [detail, setDetail] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    await onConfirm([raison, detail.trim()].filter(Boolean).join(' — '))
    setSaving(false)
  }

  return (
    <div className="overlay" onClick={onCancel}>
      <div className="sheet sheet--sm" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__head">
          <h2>Dossier perdu</h2>
          <button className="icon-btn" onClick={onCancel} aria-label="Fermer">✕</button>
        </header>
        <form className="sheet__body" onSubmit={submit}>
          <p className="prompt-text">Pourquoi le dossier de <strong>{client.nom || 'ce client'}</strong> est-il perdu ?</p>
          <label className="field">
            <span className="field__label">Raison</span>
            <select value={raison} onChange={(e) => setRaison(e.target.value)} required autoFocus>
              <option value="">— Choisir —</option>
              {RAISONS_PERDU.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field__label">Détail (facultatif)</span>
            <input value={detail} onChange={(e) => setDetail(e.target.value)} />
          </label>
          <footer className="sheet__foot">
            <div className="sheet__foot-right">
              <button type="button" className="btn btn--ghost" onClick={onCancel}>Annuler</button>
              <button className="btn btn--primary" disabled={saving || !raison}>Classer perdu</button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  )
}

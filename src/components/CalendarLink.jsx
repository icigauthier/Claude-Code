import { useState } from 'react'

// Relie le calendrier Outlook par lien privé (lecture seule).
export default function CalendarLink({ calendrier, onConnect, onDisconnect }) {
  const [lien, setLien] = useState('')
  const [err, setErr] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function agir(fn) {
    setEnvoi(true)
    setErr('')
    try {
      await fn()
      setLien('')
    } catch (e) {
      setErr(e.message)
    } finally {
      setEnvoi(false)
    }
  }

  if (calendrier.relie) {
    return (
      <section className="reglages__bloc">
        <h3>Calendrier Outlook</h3>
        <p className="avis avis--ok">🟢 Relié. Tes rendez-vous Outlook s’affichent dans le CRM, en lecture seule.</p>
        {calendrier.erreur && <p className="avis" role="alert">{calendrier.erreur}</p>}
        <p className="aide">
          Outlook peut prendre quelques heures avant de montrer un changement. Pour couper l’accès pour de bon,
          annule aussi la publication dans Outlook.
        </p>
        <div>
          <button type="button" className="btn btn--ghost" disabled={envoi} onClick={() => agir(onDisconnect)}>Retirer le lien</button>
        </div>
        {err && <p className="avis" role="alert">{err}</p>}
      </section>
    )
  }
  return (
    <form className="reglages__bloc" onSubmit={(e) => { e.preventDefault(); agir(() => onConnect(lien)) }}>
      <h3>Calendrier Outlook</h3>
      <ol className="etapes">
        <li>Ouvre <a href="https://outlook.live.com/calendar/" target="_blank" rel="noreferrer">ton calendrier Outlook</a>, puis la roue d’engrenage.</li>
        <li>Va dans <strong>Calendrier → Calendriers partagés</strong>.</li>
        <li>Sous <strong>Publier un calendrier</strong>, choisis ton calendrier et l’option qui montre <strong>tous les détails</strong>, puis <strong>Publier</strong>.</li>
        <li>Copie le lien <strong>ICS</strong> (pas le lien HTML) et colle-le ici.</li>
      </ol>
      <label className="field">
        <span className="field__label">Lien ICS</span>
        <input type="password" autoComplete="off" value={lien} onChange={(e) => setLien(e.target.value)} placeholder="https://outlook.live.com/….ics" />
        <small className="aide">Toute personne qui a ce lien peut voir ton calendrier : ne l’envoie à personne.</small>
      </label>
      {err && <p className="avis" role="alert">{err}</p>}
      <div>
        <button className="btn btn--primary" disabled={envoi || !lien.trim()}>{envoi ? 'Vérification…' : 'Relier mon calendrier'}</button>
      </div>
    </form>
  )
}

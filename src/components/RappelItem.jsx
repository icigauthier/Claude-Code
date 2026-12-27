import { fmtDate, todayISO } from '../format.js'
import OutlookButton from './OutlookButton.jsx'

// Une relance client : ouvrir la fiche, appeler, préparer le message, marquer fait.
export default function RappelItem({ rappel: r, client, onOpen, onPrepare, onDone, onOutlook }) {
  const today = todayISO()
  const retard = r.date < today
  return (
    <li className="rappel">
      <div className="rappel__main">
        <button type="button" className="ref-link" onClick={() => onOpen(client)}>{r.nom}</button>
        <span className="rappel__titre">{r.titre}</span>
        <small className={retard ? 'rappel__date is-late' : 'rappel__date'}>
          {retard ? 'En retard · ' : ''}{r.date === today ? 'Aujourd’hui' : fmtDate(r.date)}
        </small>
        {client.meilleurMoment && <small className="rappel__date">Meilleur moment : {client.meilleurMoment}</small>}
        {client.consentementContact === 'non' && <small className="rappel__date is-late">A refusé d’être contacté</small>}
      </div>
      <div className="rappel__actions">
        {client.telephone && (
          <a className="btn btn--ghost" href={`tel:${client.telephone}`} aria-label={`Appeler ${r.nom}`}>📞</a>
        )}
        <button type="button" className="btn btn--ghost" onClick={() => onPrepare(r)}>Préparer</button>
        <OutlookButton rappel={r} client={client} onSend={onOutlook} />
        <button type="button" className="btn btn--ghost" onClick={() => onDone(r)}>Fait</button>
      </div>
    </li>
  )
}

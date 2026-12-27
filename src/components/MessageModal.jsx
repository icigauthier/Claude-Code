import { useEffect, useState } from 'react'
import { preparerMessage } from '../parcours.js'
import OutlookButton from './OutlookButton.jsx'

// Prépare un message. Le CRM n'envoie RIEN : il ouvre ton logiciel de courriel
// ou de texto avec le brouillon, et c'est toi qui appuies sur Envoyer.
export default function MessageModal({ client, rappel, reglages, onClose, onDone, onOutlook }) {
  const [init] = useState(() => preparerMessage(client, rappel, reglages))
  const [canal, setCanal] = useState(client.courriel || !client.telephone ? 'courriel' : 'texto')
  const [sujet, setSujet] = useState(init.sujet)
  const [courriel, setCourriel] = useState(init.courriel)
  const [texto, setTexto] = useState(init.texto)
  const [info, setInfo] = useState('')

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const parCourriel = canal === 'courriel'
  const corps = parCourriel ? courriel : texto
  const enc = encodeURIComponent
  const lien = parCourriel
    ? client.courriel &&
      `mailto:${enc(client.courriel)}?subject=${enc(sujet)}&body=${enc(corps.replace(/\n/g, '\r\n'))}`
    : client.telephone && `sms:${client.telephone.replace(/[^\d+]/g, '')}?&body=${enc(corps)}`

  async function copier() {
    try {
      await navigator.clipboard.writeText(parCourriel ? `${sujet}\n\n${corps}` : corps)
      setInfo('Copié.')
    } catch {
      setInfo('Copie impossible : sélectionne le texte à la main.')
    }
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label="Message préparé" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__head">
          <h2>Message pour {client.nom || 'ce client'}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">✕</button>
        </header>
        <div className="sheet__body">
          <p className="prompt-text">
            {rappel.titre}. <strong>Rien n’est envoyé par le CRM</strong> : relis, ouvre, puis envoie toi-même.
          </p>
          {client.province && client.province !== 'Ontario' && (
            <p className="avis">Propriété hors Ontario ({client.province}) : confirme que ton permis le couvre avant d’envoyer.</p>
          )}
          {client.consentementContact === 'non' && (
            <p className="avis">Ce client a refusé d’être contacté. Vérifie avant d’envoyer.</p>
          )}
          <div className="onglets">
            <button type="button" className={parCourriel ? 'is-active' : ''} onClick={() => setCanal('courriel')}>Courriel</button>
            <button type="button" className={parCourriel ? '' : 'is-active'} onClick={() => setCanal('texto')}>Texto</button>
          </div>
          {parCourriel && (
            <label className="field">
              <span className="field__label">Objet</span>
              <input value={sujet} onChange={(e) => setSujet(e.target.value)} />
            </label>
          )}
          <label className="field">
            <span className="field__label">Message</span>
            <textarea
              rows={parCourriel ? 12 : 5}
              value={corps}
              onChange={(e) => (parCourriel ? setCourriel : setTexto)(e.target.value)}
            />
          </label>
          {!lien && (
            <p className="avis">Aucun {parCourriel ? 'courriel' : 'téléphone'} dans la fiche.</p>
          )}
          <footer className="sheet__foot">
            <button type="button" className="btn btn--ghost" onClick={copier}>Copier</button>
            <span role="status">{info}</span>
            <div className="sheet__foot-right">
              <OutlookButton rappel={rappel} client={client} onSend={onOutlook} />
              <button type="button" className="btn btn--ghost" onClick={() => onDone(rappel)}>Marquer fait</button>
              {lien && (
                <a className="btn btn--primary" href={lien}>
                  {parCourriel ? 'Ouvrir le courriel' : 'Ouvrir le texto'}
                </a>
              )}
            </div>
          </footer>
        </div>
      </div>
    </div>
  )
}

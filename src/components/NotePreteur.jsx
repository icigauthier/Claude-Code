import { useState } from 'react'
import { brouillonPreteur, chiffresAbsents, resteAFaire } from '../notePreteur.js'
import { masquerNumeros } from '../parcours.js'
import { todayISO } from '../format.js'

// Onglet « Note au prêteur » : écrit à partir de la fiche, relu et copié à la main.
export default function NotePreteur({ f, maj }) {
  const [info, setInfo] = useState('')
  const texte = f.notePreteur || ''
  const reste = resteAFaire(texte)
  const absents = texte ? chiffresAbsents(texte, f) : []

  function ecrire() {
    if (texte.trim() && !confirm('Remplacer le texte actuel par un nouveau brouillon ? Tes corrections seront perdues.')) return
    maj({ notePreteur: brouillonPreteur(f, todayISO()) })
    setInfo('')
  }
  async function copier() {
    try {
      await navigator.clipboard.writeText(masquerNumeros(texte))
      setInfo('Copié.')
    } catch {
      setInfo('Copie impossible : sélectionne le texte à la main.')
    }
  }

  return (
    <>
      <p className="aide">Le CRM écrit un brouillon avec les chiffres de la fiche. Relis-le et corrige-le : rien n’est envoyé. Tes notes d’appel et les coordonnées du client n’y sont pas copiées.</p>
      <div className="ligne-boutons">
        <button type="button" className="btn btn--ghost" onClick={ecrire}>{texte.trim() ? 'Refaire le brouillon' : 'Écrire le brouillon'}</button>
        {texte.trim() && <button type="button" className="btn btn--ghost" onClick={copier}>Copier</button>}
        {info && <span className="aide" role="status">{info}</span>}
      </div>
      {texte && (
        <>
          {absents.length > 0 && <p className="avis">La fiche dit autre chose maintenant : {absents.join(', ')}. Corrige le texte ou refais le brouillon.</p>}
          {reste > 0 && <p className="avis">Il reste {reste} {reste > 1 ? 'endroits' : 'endroit'} à compléter : cherche « à demander », « Il manque » et « [à compléter] ».</p>}
          <label className="field">
            <span className="field__label">Brouillon</span>
            <textarea rows={29} value={texte} onChange={(e) => { maj({ notePreteur: e.target.value }); setInfo('') }} />
          </label>
        </>
      )}
    </>
  )
}

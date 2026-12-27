import { useState } from 'react'

// Copie une relance dans le calendrier Outlook. Recliquer vérifie seulement
// qu'elle y est encore : jamais de doublon.
export default function OutlookButton({ rappel, client, onSend }) {
  const [envoi, setEnvoi] = useState(false)
  const dedans = !!client.outlookRappels?.[rappel.cle]?.id

  async function envoyer() {
    setEnvoi(true)
    try {
      await onSend(rappel)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <button
      type="button"
      className="btn btn--ghost"
      disabled={envoi}
      onClick={envoyer}
      title={dedans ? 'Dans ton calendrier. « Fait » la retire.' : 'Ajouter cette relance à ton calendrier Outlook'}
    >
      {envoi ? 'Envoi…' : dedans ? '✓ Dans Outlook' : 'Envoyer à Outlook'}
    </button>
  )
}

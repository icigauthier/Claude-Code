// Mise en page d'un billet envoyé par infolettre.
import { identiteLigne } from './src/reglages.js'

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
export function postToHtml(post, reglages) {
  const paras = String(post.contenu || '')
    .split(/\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#191309;">${escHtml(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('')
  const url = 'https://icigauthier-journal.netlify.app'
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;padding:8px 4px;">
    <p style="font-family:monospace;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#b8894b;margin:0 0 6px;">Blog iciGauthier</p>
    <h1 style="font-size:24px;line-height:1.2;color:#191309;margin:0 0 8px;">${escHtml(post.titre)}</h1>
    ${post.extrait ? `<p style="font-style:italic;color:#173b34;font-size:16px;margin:0 0 18px;">${escHtml(post.extrait)}</p>` : ''}
    ${paras}
    <p style="margin:24px 0;"><a href="${url}" style="background:#173b34;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:100px;font-weight:bold;display:inline-block;">Lire sur le site →</a></p>
    <hr style="border:none;border-top:1px solid #e2dbc9;margin:24px 0;">
    <p style="font-size:12px;color:#6b6156;line-height:1.6;">Tu reçois ce courriel parce que tu t'es abonné au blog d'iciGauthier — ${escHtml(identiteLigne(reglages))}. Pour te désabonner, réponds « STOP » à ce courriel.</p>
  </div>`
}

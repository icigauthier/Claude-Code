import { estActif } from './parcours.js'

const money = new Intl.NumberFormat('fr-CA', {
  style: 'currency',
  currency: 'CAD',
  maximumFractionDigits: 0,
})

export function fmtMoney(v) {
  if (v == null || v === '' || isNaN(v)) return '—'
  return money.format(Number(v))
}

export function todayISO() {
  // Date locale (toISOString donnerait déjà demain en soirée).
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function fmtDate(iso) {
  if (!iso) return ''
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''))
  if (isNaN(d)) return iso
  return d.toLocaleDateString('fr-CA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// Un suivi est « dû » si sa date est aujourd'hui ou passée, qu'il n'est pas
// marqué fait et que le dossier est encore actif.
export function isFollowUpDue(client) {
  if (!client.prochainSuivi || !estActif(client)) return false
  if (client.rappelsFaits?.[`suivi:${client.prochainSuivi}`]) return false
  return client.prochainSuivi <= todayISO()
}

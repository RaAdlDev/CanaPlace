import { BadgeCheck } from 'lucide-react'

/** Insignia Local Verificada (la otorgan los administradores). */
export default function VerifiedBadge({ compacta = false }) {
  return (
    <span className={`badge-verificado ${compacta ? 'compacta' : ''}`} title="Insignia Local Verificada" data-testid="insignia-verificada">
      <BadgeCheck size={compacta ? 16 : 18} aria-hidden="true" />
      <span className={compacta ? 'solo-lector' : ''}>Verificado</span>
    </span>
  )
}

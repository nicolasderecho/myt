import { useState } from 'react'
import { nextReset } from '../shared/outage'
import type { ServerProblem } from './api'
import { ConfirmDialog } from './ConfirmDialog'

/** When the daily limit starts again: "hoy a las 21:00". `timeZone` is only for the tests. */
export function resetTime(now: Date, timeZone?: string): string {
  const reset = nextReset(now)
  const day = (date: Date) => date.toLocaleDateString('es-AR', { timeZone })
  const time = reset.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })
  return `${day(now) === day(reset) ? 'hoy' : 'mañana'} ${time.startsWith('01') ? 'a la' : 'a las'} ${time}`
}

/** A dialog that explains it. Once closed, a banner stays, so the table can be looked at. */
export function OutageNotice({ problem, onRetry }: { problem: ServerProblem; onRetry: () => void }) {
  // The problem itself and not a boolean, so that the next one opens the dialog again.
  const [closed, setClosed] = useState<ServerProblem | null>(null)
  const isLimit = problem.outage === 'dailyLimit'
  const reset = resetTime(problem.at)

  if (closed !== problem) {
    return (
      <ConfirmDialog
        question={{
          title: isLimit ? 'Se alcanzó el límite diario del servidor' : 'El servidor no está disponible',
          text: isLimit ? `Vas a poder volver a jugar ${reset}.` : 'Probá de nuevo en un rato.',
          cancel: 'Cerrar',
          confirm: 'Reintentar',
          onConfirm: onRetry,
        }}
        onClose={() => setClosed(problem)}
      />
    )
  }
  return (
    <div className="banner outage" role="status">
      {isLimit ? `Límite diario alcanzado. Vuelve ${reset}.` : 'El servidor no está disponible.'}
      <button onClick={onRetry}>Reintentar</button>
    </div>
  )
}

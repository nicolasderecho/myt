import type { PlayerSummary } from '../shared/view'

const cards = (n: number) => `${n} ${n === 1 ? 'carta' : 'cartas'}`

/** Which hidden cards a player is looking at now. Everybody is told, as they would see it at a real table. */
export function activitiesOf(player: PlayerSummary, players: PlayerSummary[]): string[] {
  const activities = players
    .filter((owner) => owner.showing?.to === player.id)
    .map((owner) => `mirando ${cards(owner.showing!.count)} de ${owner.name}`)
  if (player.peekCount) activities.unshift(`mirando ${cards(player.peekCount)} del mazo`)
  if (player.searchingDeck) activities.push('buscando en el mazo')
  return activities
}

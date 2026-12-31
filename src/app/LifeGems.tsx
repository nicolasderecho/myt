/** The red gems of an object on the table. See docs/architecture.md, §35. */
import { PRINTED_LIFE_GEMS, lifeGemsOf } from '../shared/cards'
import type { TableCardView } from '../shared/view'

const IMAGE = '/tokens/life.svg'
/** More than these would cover the card, so then it's one and a number. */
const MAX_ICONS = 3

/** For screen readers. Undefined when red gems have nothing to do with this card. */
export function describeLifeGems({ kind, ...card }: TableCardView): string | undefined {
  if (!kind) return undefined
  const count = lifeGemsOf(kind, card)
  if (count > 0) return count === 1 ? '1 gema roja' : `${count} gemas rojas`
  return PRINTED_LIFE_GEMS[kind] ? 'Sin gemas rojas' : undefined
}

/** Drawn on the card. If it has lost them all, a faded one says that it should be discarded. */
export function LifeGems({ card }: { card: TableCardView }) {
  if (!card.kind || !describeLifeGems(card)) return null
  const count = lifeGemsOf(card.kind, card)
  const icons = count > MAX_ICONS ? 1 : Math.max(count, 1)
  return (
    // The key makes it a new element, which plays the CSS animation again, so everybody notices a change.
    <div key={count} className={`life-gems${count === 0 ? ' none' : ''}`}>
      {Array.from({ length: icons }, (_, i) => (
        <img key={i} src={IMAGE} alt="" draggable={false} />
      ))}
      {count > MAX_ICONS && <span>{count}</span>}
    </div>
  )
}

/** − ◆ 2 +, in the action bar. */
export function LifeGemStepper({ count, onChange }: { count: number; onChange: (by: 1 | -1) => void }) {
  return (
    <span className="life-stepper">
      <button aria-label="Quitar gema roja" title="Quitar gema roja" disabled={count === 0} onClick={() => onChange(-1)}>
        −
      </button>
      <img src={IMAGE} alt="" draggable={false} />
      {count}
      <button aria-label="Agregar gema roja" title="Agregar gema roja" onClick={() => onChange(1)}>
        +
      </button>
    </span>
  )
}

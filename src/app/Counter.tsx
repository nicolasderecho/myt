/** The counter of a card on the table, such as the turns of the Bomba. See docs/architecture.md, §37. */
import { CARD_COUNTERS, counterImage } from '../shared/cards'
import type { TableCardView } from '../shared/view'
import { Stepper } from './Stepper'

/** For screen readers. Undefined if the card doesn't count anything. */
export function describeCounter({ kind, counter = 0 }: TableCardView): string | undefined {
  return kind && CARD_COUNTERS[kind] ? `contador: ${counter}` : undefined
}

/** Drawn on the card, also at zero: a reminder that there is something to count. */
export function Counter({ card: { kind, counter = 0 } }: { card: TableCardView }) {
  const config = kind && CARD_COUNTERS[kind]
  if (!config) return null
  return (
    // The key plays the animation again, as with the red gems.
    <div key={counter} className="card-counter">
      <img src={counterImage(config)} alt="" draggable={false} />
      <span>{counter}</span>
    </div>
  )
}

export function CounterStepper(props: { card: TableCardView; onChange: (by: 1 | -1) => void }) {
  const { kind, counter = 0 } = props.card
  const config = kind && CARD_COUNTERS[kind]
  if (!config) return null
  return (
    <Stepper
      image={counterImage(config)}
      count={counter}
      addLabel="Sumar al contador"
      removeLabel="Restar del contador"
      onChange={props.onChange}
    />
  )
}
